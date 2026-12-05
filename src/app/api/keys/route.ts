import crypto from "crypto";
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

export async function GET() {
  const supabase = await createServerSupabase();
  const userRes = supabase ? await supabase.auth.getUser() : null;
  const user = userRes?.data?.user || null;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const plan = await getUserPlanConfig(user.email);
  const db = await getMongoDb();
  const existing = db
    ? await db.collection("user_api_keys").findOne({ user_id: user.id })
    : null;

  return NextResponse.json({
    apiKeyAccess: plan.apiKeyAccess,
    planName: plan.name,
    maxOutputTokens: plan.maxOutputTokens,
    keyPreview: existing?.key_preview || null,
    createdAt: existing?.created_at || null,
  });
}

export async function POST() {
  const supabase = await createServerSupabase();
  const userRes = supabase ? await supabase.auth.getUser() : null;
  const user = userRes?.data?.user || null;

  if (!user || !user.email) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }

  const plan = await getUserPlanConfig(user.email);
  if (!plan.apiKeyAccess) {
    return NextResponse.json(
      {
        error:
          "Pro or Ultra plan is required to generate an external IDE API key.",
      },
      { status: 403 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "Database unavailable" },
      { status: 500 }
    );
  }

  const rawKey = `ax_live_${crypto.randomBytes(20).toString("hex")}`;
  const keyPreview = `${rawKey.slice(0, 12)}...${rawKey.slice(-4)}`;
  const now = new Date().toISOString();

  await db.collection("user_api_keys").updateOne(
    { user_id: user.id },
    {
      $set: {
        user_id: user.id,
        email: user.email.toLowerCase(),
        key: rawKey,
        key_preview: keyPreview,
        created_at: now,
      },
    },
    { upsert: true }
  );

  return NextResponse.json({
    apiKey: rawKey,
    keyPreview,
    createdAt: now,
  });
}

export async function DELETE() {
  const supabase = await createServerSupabase();
  const userRes = supabase ? await supabase.auth.getUser() : null;
  const user = userRes?.data?.user || null;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (db) {
    await db.collection("user_api_keys").deleteOne({ user_id: user.id });
  }

  return NextResponse.json({ ok: true });
}
