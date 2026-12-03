import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";

const DAILY_MESSAGE_LIMIT = Number(process.env.DAILY_MESSAGE_LIMIT || "17");
const DAILY_USER_IMAGE_LIMIT = 5;
const DAILY_GUEST_IMAGE_LIMIT = 1;
const MAX_USER_STORAGE_BYTES = 150 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const today = new Date().toISOString().slice(0, 10);
  let userId: string | null = null;
  let email: string | null = null;

  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) {
        userId = data.user.id;
        email = data.user.email ?? null;
      }
    }
  } catch {
    // Ignore auth errors
  }

  let messagesUsed = 0;
  let imagesUsed = 0;
  let storageUsedBytes = 0;

  try {
    const db = await getMongoDb();
    if (db) {
      if (userId) {
        const [msgDoc, imgDoc, storageDoc] = await Promise.all([
          db.collection("usage_logs").findOne({ user_id: userId, date: today }),
          db
            .collection("image_usage_logs")
            .findOne({ key: `user:${userId}`, date: today }),
          db.collection("user_storage").findOne({ owner_id: userId }),
        ]);
        messagesUsed = (msgDoc?.count as number) || 0;
        imagesUsed = (imgDoc?.count as number) || 0;
        storageUsedBytes = (storageDoc?.bytes_used as number) || 0;
      } else {
        const forwarded = req.headers.get("x-forwarded-for");
        const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
        const imgDoc = await db
          .collection("image_usage_logs")
          .findOne({ key: `guest:${ip}`, date: today });
        imagesUsed = (imgDoc?.count as number) || 0;
      }
    }
  } catch {
    // Return zeroed stats if DB is temporarily unavailable
  }

  return NextResponse.json({
    signedIn: Boolean(userId),
    email,
    messagesUsed,
    messagesLimit: userId ? DAILY_MESSAGE_LIMIT : 3,
    imagesUsed,
    imagesLimit: userId ? DAILY_USER_IMAGE_LIMIT : DAILY_GUEST_IMAGE_LIMIT,
    storageUsedBytes,
    storageLimitBytes: MAX_USER_STORAGE_BYTES,
  });
}
