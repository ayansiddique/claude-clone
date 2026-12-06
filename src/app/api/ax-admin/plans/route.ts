import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { getMongoDb } from "@/lib/mongodb";
import { PlanTier } from "@/lib/plans";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "MongoDB not configured" },
      { status: 500 }
    );
  }

  const plans = await db
    .collection("user_plans")
    .find({})
    .sort({ updated_at: -1 })
    .limit(100)
    .toArray();

  return NextResponse.json({
    users: plans.map((p) => ({
      email: p.email,
      plan: p.plan,
      updated_at: p.updated_at,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "MongoDB not configured" },
      { status: 500 }
    );
  }

  const body = (await req.json()) as {
    email?: string;
    plan?: PlanTier;
    duration?: "1m" | "1y" | "lifetime";
    action?: "reset_usage";
  };
  const email = (body.email || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Valid user email is required" },
      { status: 400 }
    );
  }

  if (body.action === "reset_usage") {
    const today = new Date().toISOString().slice(0, 10);
    const act = await db.collection("user_activity").findOne({ email });
    const userId = act?.user_id as string | undefined;
    if (userId) {
      await Promise.all([
        db.collection("usage_logs").deleteOne({ user_id: userId, date: today }),
        db.collection("image_usage_logs").deleteOne({ key: `user:${userId}`, date: today }),
        db.collection("voice_usage_logs").deleteOne({ key: `user:${userId}`, date: today }),
        db.collection("cowork_video_logs").deleteOne({ key: `user:${userId}`, date: today }),
      ]);
    }
    return NextResponse.json({ ok: true, email, refilled: true });
  }

  const plan = body.plan;
  if (plan !== "free" && plan !== "pro" && plan !== "ultra") {
    return NextResponse.json(
      { error: "Plan must be free, pro, or ultra" },
      { status: 400 }
    );
  }

  const duration = body.duration || "1m";
  let expiresAt: string | null = null;
  if (duration === "1m") {
    expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  } else if (duration === "1y") {
    expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  }

  if (plan === "free") {
    await db.collection("user_plans").deleteOne({ email });
  } else {
    await db.collection("user_plans").updateOne(
      { email },
      {
        $set: {
          email,
          plan,
          duration,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
  }

  return NextResponse.json({ ok: true, email, plan, duration, expiresAt });
}
