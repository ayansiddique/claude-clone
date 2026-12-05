import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

const memoryEditUsage = new Map<string, number>();

export async function POST(req: NextRequest) {
  const today = new Date().toISOString().slice(0, 10);
  let usageKey = "";
  let limit = 1;
  let maxSeconds = 120;
  let planName = "Free";

  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) {
        usageKey = `user:${data.user.id}`;
        const plan = await getUserPlanConfig(data.user.email);
        limit = plan.videoEditsPerDay;
        maxSeconds = plan.videoEditMaxSeconds;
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

  const body = (await req.json().catch(() => ({}))) as {
    durationSeconds?: number;
    dryRun?: boolean;
  };
  const durationSeconds = Number(body.durationSeconds || 0);

  if (durationSeconds > maxSeconds) {
    const maxMins = Math.round(maxSeconds / 60);
    return NextResponse.json(
      {
        error: `Video is too long for ${planName} plan (max ${maxMins} min). Upgrade to Pro (5 min) or Ultra (15 min).`,
        code: "DURATION_LIMIT",
      },
      { status: 403 }
    );
  }

  let used = 0;
  try {
    const db = await getMongoDb();
    if (db) {
      const doc = await db
        .collection("cowork_video_logs")
        .findOne({ key: usageKey, date: today });
      used = (doc?.count as number) || 0;
      if (used >= limit) {
        return NextResponse.json(
          {
            error: `Daily Cowork video edit limit reached (${used}/${limit} on ${planName} plan). Upgrade to Pro (10/day) or Ultra (Unlimited).`,
            code: "EDIT_LIMIT_REACHED",
          },
          { status: 429 }
        );
      }
      if (!body.dryRun) {
        await db.collection("cowork_video_logs").updateOne(
          { key: usageKey, date: today },
          { $inc: { count: 1 }, $set: { updated_at: new Date().toISOString() } },
          { upsert: true }
        );
        used += 1;
      }
      return NextResponse.json({ ok: true, used, limit, maxSeconds, planName });
    }
  } catch {
    // Fallback to memory
  }

  const memKey = `${usageKey}:${today}`;
  used = memoryEditUsage.get(memKey) || 0;
  if (used >= limit) {
    return NextResponse.json(
      {
        error: `Daily Cowork video edit limit reached (${used}/${limit} on ${planName} plan).`,
        code: "EDIT_LIMIT_REACHED",
      },
      { status: 429 }
    );
  }
  if (!body.dryRun) {
    used += 1;
    memoryEditUsage.set(memKey, used);
  }
  return NextResponse.json({ ok: true, used, limit, maxSeconds, planName });
}
