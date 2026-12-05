import { getMongoDb } from "@/lib/mongodb";

export type PlanTier = "free" | "pro" | "ultra";

export type PlanConfig = {
  tier: PlanTier;
  name: string;
  messagesPerDay: number;
  maxOutputTokens: number;
  codeProjectsLimit: number;
  apiKeyAccess: boolean;
  imagesPerDay: number;
  videoDownloadsPerDay: number;
  voiceoversPerDay: number;
  voiceMaxChars: number;
  videoEditsPerDay: number;
  videoEditMaxSeconds: number;
  storageBytes: number;
};

export const PLAN_CONFIGS: Record<PlanTier, PlanConfig> = {
  free: {
    tier: "free",
    name: "Free",
    messagesPerDay: Number(process.env.DAILY_MESSAGE_LIMIT || "17"),
    maxOutputTokens: 4096,
    codeProjectsLimit: 3,
    apiKeyAccess: false,
    imagesPerDay: 5,
    videoDownloadsPerDay: 3,
    voiceoversPerDay: 2,
    voiceMaxChars: 750,
    videoEditsPerDay: 1,
    videoEditMaxSeconds: 120,
    storageBytes: 150 * 1024 * 1024, // 150 MB
  },
  pro: {
    tier: "pro",
    name: "Pro",
    messagesPerDay: 200,
    maxOutputTokens: 8192,
    codeProjectsLimit: 25,
    apiKeyAccess: true,
    imagesPerDay: 50,
    videoDownloadsPerDay: 30,
    voiceoversPerDay: 30,
    voiceMaxChars: 4000,
    videoEditsPerDay: 10,
    videoEditMaxSeconds: 300,
    storageBytes: 2 * 1024 * 1024 * 1024, // 2 GB
  },
  ultra: {
    tier: "ultra",
    name: "Ultra",
    messagesPerDay: 9999,
    maxOutputTokens: 13000,
    codeProjectsLimit: 9999,
    apiKeyAccess: true,
    imagesPerDay: 9999,
    videoDownloadsPerDay: 9999,
    voiceoversPerDay: 9999,
    voiceMaxChars: 12000,
    videoEditsPerDay: 9999,
    videoEditMaxSeconds: 900,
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
