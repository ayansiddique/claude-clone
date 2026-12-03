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

  const body = (await req.json()) as { email?: string; plan?: PlanTier };
  const email = (body.email || "").trim().toLowerCase();
  const plan = body.plan;

  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Valid user email is required" },
      { status: 400 }
    );
  }
  if (plan !== "free" && plan !== "pro" && plan !== "ultra") {
    return NextResponse.json(
      { error: "Plan must be free, pro, or ultra" },
      { status: 400 }
    );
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
          updated_at: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
  }

  return NextResponse.json({ ok: true, email, plan });
}
