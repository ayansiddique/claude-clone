import { getMongoDb } from "@/lib/mongodb";

export type PlanTier = "free" | "pro" | "ultra";

export type PlanConfig = {
  tier: PlanTier;
  name: string;
  messagesPerDay: number;
  imagesPerDay: number;
  videoDownloadsPerDay: number;
  storageBytes: number;
};

export const PLAN_CONFIGS: Record<PlanTier, PlanConfig> = {
  free: {
    tier: "free",
    name: "Free",
    messagesPerDay: Number(process.env.DAILY_MESSAGE_LIMIT || "17"),
    imagesPerDay: 5,
    videoDownloadsPerDay: 3,
    storageBytes: 150 * 1024 * 1024, // 150 MB
  },
  pro: {
    tier: "pro",
    name: "Pro",
    messagesPerDay: 200,
    imagesPerDay: 50,
    videoDownloadsPerDay: 30,
    storageBytes: 2 * 1024 * 1024 * 1024, // 2 GB
  },
  ultra: {
    tier: "ultra",
    name: "Ultra",
    messagesPerDay: 9999,
    imagesPerDay: 9999,
    videoDownloadsPerDay: 9999,
    storageBytes: 10 * 1024 * 1024 * 1024, // 10 GB
  },
};

export async function getUserPlanConfig(
  email?: string | null
): Promise<PlanConfig> {
  if (!email) return PLAN_CONFIGS.free;
  try {
    const db = await getMongoDb();
    if (!db) return PLAN_CONFIGS.free;
    const doc = await db
      .collection("user_plans")
      .findOne({ email: email.trim().toLowerCase() });
    const tier = doc?.plan as PlanTier | undefined;
    if (tier && PLAN_CONFIGS[tier]) {
      return PLAN_CONFIGS[tier];
    }
  } catch {
    // Default to free if DB lookup fails
  }
  return PLAN_CONFIGS.free;
}
