import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

const DAILY_GUEST_VIDEO_LIMIT = 1;
const memoryVideoUsage = new Map<string, number>();

async function checkVideoQuota(req: NextRequest) {
  const today = new Date().toISOString().slice(0, 10);
  let usageKey = "";
  let limit = DAILY_GUEST_VIDEO_LIMIT;
  let planName = "Guest";

  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) {
        usageKey = `user:${data.user.id}`;
        const plan = await getUserPlanConfig(data.user.email);
        limit = plan.videoDownloadsPerDay;
        planName = plan.name;
      }
    }
  } catch {
    // Fall back to guest IP quota
  }

  if (!usageKey) {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
    usageKey = `guest:${ip}`;
  }

  try {
    const db = await getMongoDb();
    if (db) {
      const doc = await db
        .collection("video_usage_logs")
        .findOne({ key: usageKey, date: today });
      const used = (doc?.count as number) || 0;
      return { allowed: used < limit, limit, used, usageKey, today, planName };
    }
  } catch {
    // Fall back to in-memory counter
  }

  const memKey = `${usageKey}:${today}`;
  const used = memoryVideoUsage.get(memKey) || 0;
  return { allowed: used < limit, limit, used, usageKey, today, planName };
}

async function recordVideoUsage(usageKey: string, today: string) {
  try {
    const db = await getMongoDb();
    if (db) {
      await db.collection("video_usage_logs").updateOne(
        { key: usageKey, date: today },
        { $inc: { count: 1 }, $set: { updated_at: new Date().toISOString() } },
        { upsert: true }
      );
      return;
    }
  } catch {
    // Fall back to in-memory counter
  }
  const memKey = `${usageKey}:${today}`;
  memoryVideoUsage.set(memKey, (memoryVideoUsage.get(memKey) || 0) + 1);
}

async function tryCobaltEndpoints(
  url: string,
  format: "mp4" | "mp3"
): Promise<{ mediaUrl: string; filename: string } | null> {
  const customCobalt = process.env.COBALT_API_URL?.trim();
  const endpoints = [
    ...(customCobalt ? [customCobalt] : []),
    "https://api.cobalt.tools",
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url,
          downloadMode: format === "mp3" ? "audio" : "auto",
          audioFormat: "mp3",
          videoQuality: "720",
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        status?: string;
        url?: string;
        filename?: string;
        picker?: Array<{ url?: string }>;
      };
      const resolvedUrl = data.url || data.picker?.[0]?.url;
      if (resolvedUrl) {
        return {
          mediaUrl: resolvedUrl,
          filename:
            data.filename ||
            `claude-video.${format === "mp3" ? "mp3" : "mp4"}`,
        };
      }
    } catch {
      // Try next endpoint
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url?: string;
      format?: "mp4" | "mp3";
    };
    const videoUrl = (body.url || "").trim();
    const format = body.format === "mp3" ? "mp3" : "mp4";

    if (!videoUrl || !/^https?:\/\//i.test(videoUrl)) {
      return NextResponse.json(
        { error: "Valid video URL is required" },
        { status: 400 }
      );
    }

    const quota = await checkVideoQuota(req);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Daily video download limit reached (${quota.used}/${quota.limit} on ${quota.planName} plan). Upgrade or try again tomorrow.`,
          code: "VIDEO_LIMIT_REACHED",
        },
        { status: 429 }
      );
    }

    // 1. TikTok fast native resolver (TikWM)
    if (/tiktok\.com/i.test(videoUrl)) {
      try {
        const res = await fetch(
          `https://www.tikwm.com/api/?url=${encodeURIComponent(videoUrl)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            code?: number;
            data?: {
              title?: string;
              play?: string;
              hdplay?: string;
              music?: string;
            };
          };
          const mediaUrl =
            format === "mp3"
              ? data.data?.music
              : data.data?.hdplay || data.data?.play;
          if (data.code === 0 && mediaUrl) {
            await recordVideoUsage(quota.usageKey, quota.today);
            const safeTitle = (data.data?.title || "tiktok-video")
              .replace(/[^a-z0-9]+/gi, "-")
              .slice(0, 40);
            return NextResponse.json({
              mediaUrl,
              title: data.data?.title || "TikTok Video",
              filename: `${safeTitle}.${format}`,
              remaining: Math.max(0, quota.limit - quota.used - 1),
            });
          }
        }
      } catch {
        // Fall through to Cobalt
      }
    }

    // 2. Cobalt / general resolver (YT, Instagram, Facebook, X, etc.)
    const cobaltResult = await tryCobaltEndpoints(videoUrl, format);
    if (cobaltResult) {
      await recordVideoUsage(quota.usageKey, quota.today);
      return NextResponse.json({
        mediaUrl: cobaltResult.mediaUrl,
        title: cobaltResult.filename,
        filename: cobaltResult.filename,
        remaining: Math.max(0, quota.limit - quota.used - 1),
      });
    }

    return NextResponse.json(
      {
        error:
          "This platform blocked direct server extraction right now. Try TikTok links or configure a Cobalt instance (COBALT_API_URL) for full YT/IG/FB support.",
        code: "EXTRACTION_UNAVAILABLE",
      },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to process video download" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const mediaUrl = req.nextUrl.searchParams.get("mediaUrl")?.trim();
  const filename =
    req.nextUrl.searchParams.get("filename")?.trim() || "video.mp4";

  if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) {
    return NextResponse.json({ error: "Invalid mediaUrl" }, { status: 400 });
  }

  try {
    const upstream = await fetch(mediaUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: `Failed to stream video (${upstream.status})` },
        { status: 502 }
      );
    }

    const headers = new Headers();
    const contentType =
      upstream.headers.get("content-type") || "application/octet-stream";
    const contentLength = upstream.headers.get("content-length");
    headers.set("Content-Type", contentType);
    if (contentLength) headers.set("Content-Length", contentLength);
    headers.set(
      "Content-Disposition",
      `attachment; filename="${filename.replace(/[^a-z0-9._-]/gi, "_")}"`
    );

    return new NextResponse(upstream.body, { status: 200, headers });
  } catch {
    return NextResponse.json(
      { error: "Failed to stream media file" },
      { status: 500 }
    );
  }
}
