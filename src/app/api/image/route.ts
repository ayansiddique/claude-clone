import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

const DAILY_GUEST_IMAGE_LIMIT = 1;
const memoryImageUsage = new Map<string, number>();

function getCloudflareAccounts(): Array<{ id: string; token: string }> {
  const accounts: Array<{ id: string; token: string }> = [];
  const seen = new Set<string>();

  const multi = (process.env.CLOUDFLARE_ACCOUNTS || "").trim();
  if (multi) {
    for (const pair of multi.split(",")) {
      const [id, token] = pair.split(":").map((s) => s.trim());
      if (id && token && !seen.has(id)) {
        seen.add(id);
        accounts.push({ id, token });
      }
    }
  }

  const singleId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const singleToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (singleId && singleToken && !seen.has(singleId)) {
    accounts.push({ id: singleId, token: singleToken });
  }

  return accounts;
}

function getDimensions(aspect: string | null): { width: number; height: number } {
  if (aspect === "16:9") return { width: 1280, height: 720 };
  if (aspect === "9:16") return { width: 720, height: 1280 };
  return { width: 1024, height: 1024 };
}

async function checkImageQuota(req: NextRequest): Promise<{
  allowed: boolean;
  limit: number;
  used: number;
  usageKey: string;
  today: string;
}> {
  const today = new Date().toISOString().slice(0, 10);
  let usageKey = "";
  let limit = DAILY_GUEST_IMAGE_LIMIT;

  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) {
        usageKey = `user:${data.user.id}`;
        const plan = await getUserPlanConfig(data.user.email);
        limit = plan.imagesPerDay;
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
      const col = db.collection("image_usage_logs");
      const doc = await col.findOne({ key: usageKey, date: today });
      const used = (doc?.count as number) || 0;
      return { allowed: used < limit, limit, used, usageKey, today };
    }
  } catch {
    // Fall back to in-memory counter
  }

  const memKey = `${usageKey}:${today}`;
  const used = memoryImageUsage.get(memKey) || 0;
  return { allowed: used < limit, limit, used, usageKey, today };
}

async function recordImageUsage(usageKey: string, today: string) {
  try {
    const db = await getMongoDb();
    if (db) {
      await db.collection("image_usage_logs").updateOne(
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
  memoryImageUsage.set(memKey, (memoryImageUsage.get(memKey) || 0) + 1);
}

export async function GET(req: NextRequest) {
  const prompt = req.nextUrl.searchParams.get("prompt")?.trim();
  const aspect = req.nextUrl.searchParams.get("aspect");
  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  const quota = await checkImageQuota(req);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: `Daily image limit reached (${quota.used}/${quota.limit}). Sign in or try again tomorrow.`,
        code: "IMAGE_LIMIT_REACHED",
      },
      { status: 429 }
    );
  }

  const { width, height } = getDimensions(aspect);
  const cfAccounts = getCloudflareAccounts();
  const enhancedPrompt =
    prompt.length < 80
      ? `${prompt}, ultra detailed, crisp lighting, sharp focus, 8k photorealistic quality`
      : prompt;

  // 1. Primary: Rotate across configured Cloudflare Workers AI accounts
  for (const { id: cfAccountId, token: cfToken } of cfAccounts) {
    try {
      const lucidRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/leonardo/lucid-origin`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: enhancedPrompt,
            width,
            height,
            num_steps: 28,
            guidance: 7.5,
          }),
        }
      );

      if (lucidRes.ok) {
        const contentType = lucidRes.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = (await lucidRes.json()) as { result?: { image?: string } };
          if (data.result?.image) {
            await recordImageUsage(quota.usageKey, quota.today);
            const bytes = Buffer.from(data.result.image, "base64");
            return new NextResponse(bytes, {
              status: 200,
              headers: {
                "Content-Type": "image/png",
                "Cache-Control": "public, max-age=3600",
                "X-Images-Remaining": String(Math.max(0, quota.limit - quota.used - 1)),
              },
            });
          }
        } else {
          await recordImageUsage(quota.usageKey, quota.today);
          const buf = await lucidRes.arrayBuffer();
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": contentType || "image/png",
              "Cache-Control": "public, max-age=3600",
              "X-Images-Remaining": String(Math.max(0, quota.limit - quota.used - 1)),
            },
          });
        }
      }
    } catch {
      // Fall through to FLUX.1-Schnell
    }

    // 2. Secondary Cloudflare: @cf/black-forest-labs/flux-1-schnell (8 steps for sharp details)
    try {
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt: enhancedPrompt, steps: 8 }),
        }
      );

      if (cfRes.ok) {
        const contentType = cfRes.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = (await cfRes.json()) as { result?: { image?: string } };
          if (data.result?.image) {
            await recordImageUsage(quota.usageKey, quota.today);
            const bytes = Buffer.from(data.result.image, "base64");
            return new NextResponse(bytes, {
              status: 200,
              headers: {
                "Content-Type": "image/png",
                "Cache-Control": "public, max-age=3600",
                "X-Images-Remaining": String(Math.max(0, quota.limit - quota.used - 1)),
              },
            });
          }
        } else {
          await recordImageUsage(quota.usageKey, quota.today);
          const buf = await cfRes.arrayBuffer();
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": contentType || "image/png",
              "Cache-Control": "public, max-age=3600",
              "X-Images-Remaining": String(Math.max(0, quota.limit - quota.used - 1)),
            },
          });
        }
      }
    } catch {
      // Fall through to Pollinations
    }
  }

  // 3. Pollinations Fallback
  try {
    const seed = Math.floor(Math.random() * 1_000_000);
    const pollKey = process.env.POLLINATIONS_API_KEY?.trim();
    const publicUrl = pollKey
      ? `https://gen.pollinations.ai/image/${encodeURIComponent(
          prompt
        )}?model=flux&width=${width}&height=${height}&nologo=true&seed=${seed}`
      : `https://image.pollinations.ai/prompt/${encodeURIComponent(
          prompt
        )}?model=flux&width=${width}&height=${height}&nologo=true&seed=${seed}`;
    const pubRes = await fetch(
      publicUrl,
      pollKey ? { headers: { Authorization: `Bearer ${pollKey}` } } : undefined
    );

    if (pubRes.ok && pubRes.headers.get("content-type")?.startsWith("image/")) {
      await recordImageUsage(quota.usageKey, quota.today);
      const buf = await pubRes.arrayBuffer();
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": pubRes.headers.get("content-type") || "image/jpeg",
          "Cache-Control": "public, max-age=3600",
          "X-Images-Remaining": String(Math.max(0, quota.limit - quota.used - 1)),
        },
      });
    }

    return NextResponse.json(
      {
        error: "Image server is busy. Please retry in a few seconds.",
        code: "RATE_LIMIT",
      },
      { status: 429 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 }
    );
  }
}
