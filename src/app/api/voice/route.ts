import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

const DAILY_GUEST_VOICE_LIMIT = 1;
const GUEST_MAX_CHARS = 500;
const memoryVoiceUsage = new Map<string, number>();

function getGroqKeys(): string[] {
  return (process.env.GROQ_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

const TONE_PREFIX: Record<string, string> = {
  narration: "",
  horror: "[whisper] ",
  cheerful: "[cheerful] ",
  calm: "[gentle] ",
  dramatic: "[dramatic] ",
};

async function checkVoiceQuota(req: NextRequest) {
  const today = new Date().toISOString().slice(0, 10);
  let usageKey = "";
  let limit = DAILY_GUEST_VOICE_LIMIT;
  let maxChars = GUEST_MAX_CHARS;
  let planName = "Guest";

  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) {
        usageKey = `user:${data.user.id}`;
        const plan = await getUserPlanConfig(data.user.email);
        limit = plan.voiceoversPerDay;
        maxChars = plan.voiceMaxChars;
        planName = plan.name;
      }
    }
  } catch {
    // Fall back to guest IP quota
  }

  if (!usageKey) {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
    usageKey = `guest:${ip}`;
  }

  try {
    const db = await getMongoDb();
    if (db) {
      const doc = await db
        .collection("voice_usage_logs")
        .findOne({ key: usageKey, date: today });
      const used = (doc?.count as number) || 0;
      return {
        allowed: used < limit,
        limit,
        used,
        maxChars,
        usageKey,
        today,
        planName,
      };
    }
  } catch {
    // Fall back to in-memory counter
  }

  const memKey = `${usageKey}:${today}`;
  const used = memoryVoiceUsage.get(memKey) || 0;
  return {
    allowed: used < limit,
    limit,
    used,
    maxChars,
    usageKey,
    today,
    planName,
  };
}

async function recordVoiceUsage(usageKey: string, today: string) {
  try {
    const db = await getMongoDb();
    if (db) {
      await db.collection("voice_usage_logs").updateOne(
        { key: usageKey, date: today },
        { $inc: { count: 1 }, $set: { updated_at: new Date().toISOString() } },
        { upsert: true }
      );
      return;
    }
  } catch {
    // Fall back to in-memory counter
  }
  const memKey = `${usageKey}:${today}`;
  memoryVoiceUsage.set(memKey, (memoryVoiceUsage.get(memKey) || 0) + 1);
}

export async function POST(req: NextRequest) {
  const groqKeys = getGroqKeys();
  if (groqKeys.length === 0) {
    return NextResponse.json(
      { error: "Voice service is not configured yet." },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      text?: string;
      voice?: string;
      tone?: string;
    };
    const rawText = (body.text || "").trim();
    const rawVoice = (body.voice || "autumn").trim().toLowerCase();
    const VALID_VOICES = new Set([
      "autumn",
      "diana",
      "hannah",
      "austin",
      "daniel",
      "troy",
    ]);
    const voice = VALID_VOICES.has(rawVoice) ? rawVoice : "autumn";
    const tone = (body.tone || "narration").trim().toLowerCase();

    if (!rawText) {
      return NextResponse.json(
        { error: "Script text is required" },
        { status: 400 }
      );
    }

    const quota = await checkVoiceQuota(req);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Daily voiceover limit reached (${quota.used}/${quota.limit} on ${quota.planName} plan). Upgrade to Pro or Ultra for more.`,
          code: "VOICE_LIMIT_REACHED",
        },
        { status: 429 }
      );
    }

    const clippedText = rawText.slice(0, quota.maxChars);
    const prefix = TONE_PREFIX[tone] || "";
    const finalInput = `${prefix}${clippedText}`;

    let lastErrText = "";
    for (const key of groqKeys) {
      const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "canopylabs/orpheus-v1-english",
          input: finalInput,
          voice,
          response_format: "wav",
        }),
      });

      if (res.ok) {
        await recordVoiceUsage(quota.usageKey, quota.today);
        const buf = await res.arrayBuffer();
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": "audio/wav",
            "Content-Disposition": `attachment; filename="claude-voice-${voice}.wav"`,
            "X-Voice-Remaining": String(
              Math.max(0, quota.limit - quota.used - 1)
            ),
          },
        });
      }

      lastErrText = await res.text();
    }

    if (lastErrText.includes("model_terms_required")) {
      return NextResponse.json(
        {
          error:
            "Voice model terms need one-time acceptance on Groq Console (canopylabs/orpheus-v1-english).",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Voice server is busy right now. Please try again shortly." },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to generate voiceover" },
      { status: 500 }
    );
  }
}
