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

  const today = new Date().toISOString().slice(0, 10);
  const nowMs = Date.now();

  const [activities, plans, msgLogs, imgLogs] = await Promise.all([
    db
      .collection("user_activity")
      .find({})
      .sort({ last_seen: -1 })
      .limit(200)
      .toArray(),
    db.collection("user_plans").find({}).toArray(),
    db.collection("usage_logs").find({ date: today }).toArray(),
    db.collection("image_usage_logs").find({ date: today }).toArray(),
  ]);

  const planMap = new Map<string, PlanTier>();
  for (const p of plans) {
    if (typeof p.email === "string") {
      planMap.set(p.email.toLowerCase(), (p.plan as PlanTier) || "free");
    }
  }

  const seenEmails = new Set<string>();
  const users: Array<{
    key: string;
    email: string;
    isGuest: boolean;
    online: boolean;
    plan: PlanTier;
    loginCount: number;
    totalSeconds: number;
    lastSeen: string | null;
  }> = [];

  for (const act of activities) {
    const email = String(act.email || "Unknown");
    const isGuest = Boolean(act.is_guest);
    if (!isGuest) seenEmails.add(email.toLowerCase());
    const lastSeen = typeof act.last_seen === "string" ? act.last_seen : null;
    const online = lastSeen
      ? nowMs - new Date(lastSeen).getTime() <= 90_000
      : false;

    users.push({
      key: String(act.key || email),
      email,
      isGuest,
      online,
      plan: isGuest ? "free" : planMap.get(email.toLowerCase()) || "free",
      loginCount: Number(act.login_count || 1),
      totalSeconds: Number(act.total_seconds || 0),
      lastSeen,
    });
  }

  // Include any upgraded users who haven't triggered a heartbeat yet
  for (const [email, plan] of planMap.entries()) {
    if (!seenEmails.has(email)) {
      users.push({
        key: `user:${email}`,
        email,
        isGuest: false,
        online: false,
        plan,
        loginCount: 0,
        totalSeconds: 0,
        lastSeen: null,
      });
    }
  }

  const totalMessagesToday = msgLogs.reduce(
    (sum, doc) => sum + Number(doc.count || 0),
    0
  );
  const totalImagesToday = imgLogs.reduce(
    (sum, doc) => sum + Number(doc.count || 0),
    0
  );

  const registeredUsers = users.filter((u) => !u.isGuest).length;
  const onlineNow = users.filter((u) => u.online).length;
  const paidUsers = users.filter(
    (u) => !u.isGuest && (u.plan === "pro" || u.plan === "ultra")
  ).length;

  return NextResponse.json({
    stats: {
      registeredUsers,
      onlineNow,
      paidUsers,
      totalMessagesToday,
      totalImagesToday,
    },
    users,
  });
}
