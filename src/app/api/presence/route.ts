import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      event?: "login" | "heartbeat";
      sessionId?: string;
    };

    const supabase = await createServerSupabase();
    const userRes = supabase ? await supabase.auth.getUser() : null;
    const authUser = userRes?.data?.user || null;

    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json({ ok: true });
    }

    const now = new Date().toISOString();
    const col = db.collection("user_activity");

    if (authUser?.email) {
      const email = authUser.email.trim().toLowerCase();
      const inc: Record<string, number> =
        body.event === "heartbeat" ? { total_seconds: 30 } : { login_count: 1 };

      await col.updateOne(
        { key: `user:${email}` },
        {
          $set: {
            key: `user:${email}`,
            email,
            user_id: authUser.id,
            is_guest: false,
            last_seen: now,
            ...(body.event === "login" ? { last_login: now } : {}),
          },
          $inc: inc,
          $setOnInsert: { first_seen: now },
        },
        { upsert: true }
      );
    } else if (body.sessionId) {
      const sid = body.sessionId.slice(0, 64);
      const inc: Record<string, number> =
        body.event === "heartbeat" ? { total_seconds: 30 } : { login_count: 1 };

      await col.updateOne(
        { key: `guest:${sid}` },
        {
          $set: {
            key: `guest:${sid}`,
            email: `Guest (${sid.slice(0, 6)})`,
            is_guest: true,
            last_seen: now,
          },
          $inc: inc,
          $setOnInsert: { first_seen: now },
        },
        { upsert: true }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
