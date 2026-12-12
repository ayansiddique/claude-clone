import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

export type FlowScene = {
  index: number;
  duration: number;
  prompt: string;
  status: "pending" | "processing" | "completed" | "failed";
  clipUrl: string | null;
  error?: string;
};

async function getFlowUserContext(req: NextRequest) {
  const today = new Date().toISOString().slice(0, 10);
  let userId = "";
  let email = "";
  let planName = "Guest";
  let tier = "guest";
  let dailyLimitSeconds = 10;
  let maxVideoSeconds = 10;

  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) {
        userId = data.user.id;
        email = (data.user.email || "").trim().toLowerCase();
        const plan = await getUserPlanConfig(email);
        planName = plan.name;
        tier = plan.tier;
        dailyLimitSeconds = plan.flowSecondsPerDay;
        maxVideoSeconds = plan.flowMaxVideoSeconds;
      }
    }
  } catch {
    // Guest fallback
  }

  if (!userId) {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
    userId = `guest:${ip}`;
  }

  return {
    today,
    userId,
    email,
    planName,
    tier,
    dailyLimitSeconds,
    maxVideoSeconds,
  };
}

function getGeminiKeys(): string[] {
  const list = (process.env.GEMINI_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  const single = process.env.GEMINI_API_KEY?.trim();
  if (single && !list.includes(single)) list.unshift(single);
  return list;
}

function getGroqKeys(): string[] {
  return (process.env.GROQ_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

async function splitPromptInto10sScenes(
  rawPrompt: string,
  sceneCount: number,
  aspect: string
): Promise<string[]> {
  const sys = `You are a Google Veo / Flow Video Director. Split the user's video idea into exactly ${sceneCount} continuous 10-second scenes for ${aspect} video.
Rules:
1. Keep the EXACT same main character, outfit, style, lighting, and world across all ${sceneCount} scenes for visual continuity.
2. Each scene prompt must be rich, cinematic English (40-70 words) with camera movement (dolly, tracking, drone, close-up), lighting, and action.
3. Return ONLY a valid JSON array of ${sceneCount} strings, no markdown fences or extra text.`;

  for (const key of getGeminiKeys().slice(0, 3)) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${sys}\n\nUser prompt: ${rawPrompt}` }] }],
            generationConfig: { temperature: 0.7 },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const cleaned = text.replace(/```json|```/gi, "").trim();
        const parsed = JSON.parse(cleaned) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, sceneCount).map((s) => String(s));
        }
      }
    } catch {
      // Try next key
    }
  }

  for (const key of getGroqKeys().slice(0, 2)) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: sys },
            { role: "user", content: rawPrompt },
          ],
          temperature: 0.7,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content || "";
        const cleaned = text.replace(/```json|```/gi, "").trim();
        const parsed = JSON.parse(cleaned) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, sceneCount).map((s) => String(s));
        }
      }
    } catch {
      // Fallback below
    }
  }

  const shots = [
    "Wide establishing cinematic shot, dramatic volumetric lighting, slow forward dolly",
    "Dynamic medium tracking shot keeping the exact same subject, crisp motion blur, rich color grading",
    "Close-up hero shot with shallow depth of field, golden rim light, epic finale motion",
    "Smooth orbiting camera shot, atmospheric particles, ultra-detailed 4K realism",
  ];
  return Array.from({ length: sceneCount }, (_, i) => {
    const shot = shots[i % shots.length];
    return `Scene ${i + 1}/${sceneCount} (10s): ${rawPrompt}. ${shot}, ${aspect} framing, consistent character and environment.`;
  });
}

async function pingWorkersNonBlocking(db: Awaited<ReturnType<typeof getMongoDb>>) {
  if (!db) return;
  try {
    const workers = await db
      .collection("flow_workers")
      .find({ enabled: { $ne: false } })
      .limit(25)
      .toArray();
    for (const w of workers) {
      const url = String(w.url || "").replace(/\/+$/, "");
      if (!url) continue;
      fetch(`${url}/trigger`, {
        method: "POST",
        signal: AbortSignal.timeout(2000),
      }).catch(() => {});
    }
  } catch {
    // Ignore ping errors
  }
}

export async function GET(req: NextRequest) {
  const ctx = await getFlowUserContext(req);
  const jobId = req.nextUrl.searchParams.get("jobId");

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({
      plan: ctx.planName,
      tier: ctx.tier,
      usedSeconds: 0,
      dailyLimitSeconds: ctx.dailyLimitSeconds,
      maxVideoSeconds: ctx.maxVideoSeconds,
      poolCredits: 0,
      activeAccounts: 0,
      onlineWorkers: 0,
      jobs: [],
    });
  }

  if (jobId) {
    try {
      const job = await db
        .collection("flow_jobs")
        .findOne({ _id: new ObjectId(jobId), user_id: ctx.userId });
      if (!job) {
        return NextResponse.json({ error: "Job not found" }, { status: 404 });
      }
      return NextResponse.json({
        job: {
          id: String(job._id),
          prompt: job.prompt,
          duration: job.duration,
          aspect: job.aspect,
          mode: job.mode,
          status: job.status,
          scenes: job.scenes || [],
          created_at: job.created_at,
          error: job.error || null,
        },
      });
    } catch {
      return NextResponse.json({ error: "Invalid jobId" }, { status: 400 });
    }
  }

  const [usageDoc, jobs, accounts, workers] = await Promise.all([
    db.collection("flow_usage_logs").findOne({ user_id: ctx.userId, date: ctx.today }),
    db
      .collection("flow_jobs")
      .find({ user_id: ctx.userId })
      .sort({ created_at: -1 })
      .limit(10)
      .toArray(),
    db.collection("flow_accounts").find({ enabled: { $ne: false } }).toArray(),
    db.collection("flow_workers").find({ enabled: { $ne: false } }).toArray(),
  ]);

  const poolCredits = accounts.reduce(
    (sum, a) => sum + Math.max(0, Number(a.credits || 0)),
    0
  );
  const activeAccounts = accounts.filter((a) => Number(a.credits || 0) >= 10).length;

  return NextResponse.json({
    plan: ctx.planName,
    tier: ctx.tier,
    usedSeconds: Number(usageDoc?.seconds || 0),
    dailyLimitSeconds: ctx.dailyLimitSeconds,
    maxVideoSeconds: ctx.maxVideoSeconds,
    poolCredits,
    activeAccounts,
    onlineWorkers: workers.length,
    jobs: jobs.map((j) => ({
      id: String(j._id),
      prompt: j.prompt,
      duration: j.duration,
      aspect: j.aspect,
      mode: j.mode,
      status: j.status,
      scenes: j.scenes || [],
      created_at: j.created_at,
      error: j.error || null,
    })),
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getFlowUserContext(req);
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      prompt?: string;
      duration?: number;
      aspect?: string;
      mode?: "single_10s" | "stitched";
    };

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json(
        { error: "Video prompt is required" },
        { status: 400 }
      );
    }

    const requestedDuration = Math.max(
      10,
      Math.min(ctx.maxVideoSeconds, Math.round((Number(body.duration) || 10) / 10) * 10)
    );
    const aspect = ["9:16", "16:9", "1:1"].includes(String(body.aspect))
      ? String(body.aspect)
      : "9:16";
    const mode =
      requestedDuration <= 10 || body.mode === "single_10s"
        ? "single_10s"
        : "stitched";

    const usageDoc = await db
      .collection("flow_usage_logs")
      .findOne({ user_id: ctx.userId, date: ctx.today });
    const usedSeconds = Number(usageDoc?.seconds || 0);

    if (usedSeconds + requestedDuration > ctx.dailyLimitSeconds) {
      const remaining = Math.max(0, ctx.dailyLimitSeconds - usedSeconds);
      return NextResponse.json(
        {
          error: `Daily Flow quota exceeded (${usedSeconds}s/${ctx.dailyLimitSeconds}s used on ${ctx.planName} plan, ${remaining}s left today). Upgrade to Pro/Ultra for longer videos.`,
          code: "FLOW_LIMIT_REACHED",
        },
        { status: 429 }
      );
    }

    const sceneCount = Math.max(1, Math.round(requestedDuration / 10));
    const scenePrompts = await splitPromptInto10sScenes(prompt, sceneCount, aspect);
    const scenes: FlowScene[] = scenePrompts.map((p, idx) => ({
      index: idx,
      duration: 10,
      prompt: p,
      status: "pending",
      clipUrl: null,
    }));

    const now = new Date().toISOString();
    const insertRes = await db.collection("flow_jobs").insertOne({
      user_id: ctx.userId,
      email: ctx.email || null,
      plan: ctx.tier,
      prompt,
      duration: requestedDuration,
      aspect,
      mode,
      status: "queued",
      scenes,
      created_at: now,
      updated_at: now,
    });

    await db.collection("flow_usage_logs").updateOne(
      { user_id: ctx.userId, date: ctx.today },
      {
        $inc: { seconds: requestedDuration },
        $set: { updated_at: now },
      },
      { upsert: true }
    );

    void pingWorkersNonBlocking(db);

    return NextResponse.json({
      job: {
        id: String(insertRes.insertedId),
        prompt,
        duration: requestedDuration,
        aspect,
        mode,
        status: "queued",
        scenes,
        created_at: now,
      },
      remainingSeconds: Math.max(0, ctx.dailyLimitSeconds - usedSeconds - requestedDuration),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to create Flow video job" },
      { status: 500 }
    );
  }
}
