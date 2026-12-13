import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const userRes = supabase ? await supabase.auth.getUser() : null;
    const authUser = userRes?.data?.user || null;

    if (!authUser?.email) {
      return NextResponse.json({
        signedIn: false,
        eligible: true,
        alreadyClaimed: false,
        plan: "free",
        expiresAt: null,
      });
    }

    const email = authUser.email.trim().toLowerCase();
    const currentPlan = await getUserPlanConfig(email);
    const db = await getMongoDb();

    if (!db) {
      return NextResponse.json({
        signedIn: true,
        eligible: currentPlan.tier === "free",
        alreadyClaimed: false,
        plan: currentPlan.tier,
        expiresAt: null,
      });
    }

    const [claimDoc, planDoc] = await Promise.all([
      db.collection("trial_claims").findOne({
        $or: [{ email }, { user_id: authUser.id }],
      }),
      db.collection("user_plans").findOne({ email }),
    ]);

    return NextResponse.json({
      signedIn: true,
      eligible: !claimDoc && currentPlan.tier === "free",
      alreadyClaimed: Boolean(claimDoc),
      plan: currentPlan.tier,
      isTrial: Boolean(planDoc?.is_trial),
      expiresAt: planDoc?.expires_at ? String(planDoc.expires_at) : null,
    });
  } catch {
    return NextResponse.json({
      signedIn: false,
      eligible: false,
      alreadyClaimed: false,
      plan: "free",
      expiresAt: null,
    });
  }
}

export async function POST() {
  try {
    const supabase = await createServerSupabase();
    const userRes = supabase ? await supabase.auth.getUser() : null;
    const authUser = userRes?.data?.user || null;

    if (!authUser?.email) {
      return NextResponse.json(
        {
          error:
            "Please sign in with Google/Gmail first to start your 7-day free Pro trial (no credit card required).",
          code: "AUTH_REQUIRED",
        },
        { status: 401 }
      );
    }

    const email = authUser.email.trim().toLowerCase();
    const currentPlan = await getUserPlanConfig(email);
    if (currentPlan.tier !== "free") {
      return NextResponse.json(
        { error: `You already have the ${currentPlan.name} plan active!` },
        { status: 400 }
      );
    }

    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json(
        { error: "Database unavailable right now." },
        { status: 500 }
      );
    }

    const existingClaim = await db.collection("trial_claims").findOne({
      $or: [{ email }, { user_id: authUser.id }],
    });
    if (existingClaim) {
      return NextResponse.json(
        {
          error:
            "Your 7-day free Pro trial has already been used on this account. Contact WhatsApp 03275991628 to upgrade!",
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + SEVEN_DAYS_MS).toISOString();

    await db.collection("trial_claims").insertOne({
      email,
      user_id: authUser.id,
      claimed_at: now.toISOString(),
      expires_at: expiresAt,
    });

    await db.collection("user_plans").updateOne(
      { email },
      {
        $set: {
          email,
          plan: "pro",
          is_trial: true,
          expires_at: expiresAt,
          updated_at: now.toISOString(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({
      ok: true,
      plan: "pro",
      expiresAt,
      message: "7-Day Free Pro Trial activated! Reloading your Pro benefits...",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to activate 7-day Pro trial." },
      { status: 500 }
    );
  }
}
