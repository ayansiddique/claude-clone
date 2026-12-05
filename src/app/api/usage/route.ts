import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

const DAILY_GUEST_IMAGE_LIMIT = 1;
const DAILY_GUEST_VIDEO_LIMIT = 1;
const DAILY_GUEST_VOICE_LIMIT = 1;
const DAILY_GUEST_VIDEO_EDIT_LIMIT = 1;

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
  let videosUsed = 0;
  let voicesUsed = 0;
  let videoEditsUsed = 0;
  let codeProjectsUsed = 0;
  let storageUsedBytes = 0;

  try {
    const db = await getMongoDb();
    if (db) {
      if (userId) {
        const [msgDoc, imgDoc, vidDoc, voiceDoc, editDoc, codeProjCount, storageDoc] =
          await Promise.all([
            db.collection("usage_logs").findOne({ user_id: userId, date: today }),
            db
              .collection("image_usage_logs")
              .findOne({ key: `user:${userId}`, date: today }),
            db
              .collection("video_usage_logs")
              .findOne({ key: `user:${userId}`, date: today }),
            db
              .collection("voice_usage_logs")
              .findOne({ key: `user:${userId}`, date: today }),
            db
              .collection("cowork_video_logs")
              .findOne({ key: `user:${userId}`, date: today }),
            db.collection("code_projects").countDocuments({ owner_id: userId }),
            db.collection("user_storage").findOne({ owner_id: userId }),
          ]);
        messagesUsed = (msgDoc?.count as number) || 0;
        imagesUsed = (imgDoc?.count as number) || 0;
        videosUsed = (vidDoc?.count as number) || 0;
        voicesUsed = (voiceDoc?.count as number) || 0;
        videoEditsUsed = (editDoc?.count as number) || 0;
        codeProjectsUsed = codeProjCount || 0;
        storageUsedBytes = (storageDoc?.bytes_used as number) || 0;
      } else {
        const forwarded = req.headers.get("x-forwarded-for");
        const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
        const [imgDoc, vidDoc, voiceDoc] = await Promise.all([
          db
            .collection("image_usage_logs")
            .findOne({ key: `guest:${ip}`, date: today }),
          db
            .collection("video_usage_logs")
            .findOne({ key: `guest:${ip}`, date: today }),
          db
            .collection("voice_usage_logs")
            .findOne({ key: `guest:${ip}`, date: today }),
        ]);
        imagesUsed = (imgDoc?.count as number) || 0;
        videosUsed = (vidDoc?.count as number) || 0;
        voicesUsed = (voiceDoc?.count as number) || 0;
      }
    }
  } catch {
    // Return zeroed stats if DB is temporarily unavailable
  }

  const plan = await getUserPlanConfig(email);

  return NextResponse.json({
    signedIn: Boolean(userId),
    email,
    planTier: plan.tier,
    planName: plan.name,
    maxOutputTokens: plan.maxOutputTokens,
    apiKeyAccess: plan.apiKeyAccess,
    codeProjectsUsed,
    codeProjectsLimit: plan.codeProjectsLimit,
    messagesUsed,
    messagesLimit: userId ? plan.messagesPerDay : 3,
    imagesUsed,
    imagesLimit: userId ? plan.imagesPerDay : DAILY_GUEST_IMAGE_LIMIT,
    videosUsed,
    videosLimit: userId ? plan.videoDownloadsPerDay : DAILY_GUEST_VIDEO_LIMIT,
    voicesUsed,
    voicesLimit: userId ? plan.voiceoversPerDay : DAILY_GUEST_VOICE_LIMIT,
    videoEditsUsed,
    videoEditsLimit: userId ? plan.videoEditsPerDay : DAILY_GUEST_VIDEO_EDIT_LIMIT,
    videoEditMaxSeconds: userId ? plan.videoEditMaxSeconds : 120,
    storageUsedBytes,
    storageLimitBytes: plan.storageBytes,
  });
}
