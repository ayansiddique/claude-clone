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

function getGeminiKeys(): string[] {
  const list = (process.env.GEMINI_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  const single = process.env.GEMINI_API_KEY?.trim();
  if (single && !list.includes(single)) list.unshift(single);
  return list;
}

const GEMINI_VOICE_MAP: Record<string, string> = {
  zephyr: "Zephyr",
  puck: "Puck",
  charon: "Charon",
  kore: "Kore",
  fenrir: "Fenrir",
  aoede: "Aoede",
  leda: "Leda",
  orus: "Orus",
  // Legacy Groq voice fallbacks
  autumn: "Aoede",
  diana: "Zephyr",
  hannah: "Leda",
  austin: "Puck",
  daniel: "Charon",
  troy: "Fenrir",
};

const GROQ_VOICE_MAP: Record<string, string> = {
  zephyr: "diana",
  puck: "austin",
  charon: "daniel",
  kore: "hannah",
  fenrir: "troy",
  aoede: "autumn",
  leda: "hannah",
  orus: "daniel",
  autumn: "autumn",
  diana: "diana",
  hannah: "hannah",
  austin: "austin",
  daniel: "daniel",
  troy: "troy",
};

const TONE_PREFIX: Record<string, string> = {
  narration: "",
  horror: "[whisper] ",
  cheerful: "[cheerful] ",
  calm: "[gentle] ",
  dramatic: "[dramatic] ",
};

const TONE_DIRECTOR: Record<string, string> = {
  narration: "clear, engaging documentary narrator",
  horror: "eerie, suspenseful, low-voiced horror storyteller",
  cheerful: "energetic, upbeat YouTube creator",
  calm: "warm, calm, soothing podcast host",
  dramatic: "bold, cinematic movie trailer narrator",
};

const LANG_DIRECTOR: Record<string, string> = {
  auto: "",
  en: " in natural English",
  ur: " in natural Urdu",
  hi: " in natural Hindi",
  ar: " in natural Arabic",
};

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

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
  const geminiKeys = getGeminiKeys();
  const groqKeys = getGroqKeys();
  if (geminiKeys.length === 0 && groqKeys.length === 0) {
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
      language?: string;
    };
    const rawText = (body.text || "").trim();
    const rawVoice = (body.voice || "zephyr").trim().toLowerCase();
    const geminiVoice = GEMINI_VOICE_MAP[rawVoice] || "Zephyr";
    const groqVoice = GROQ_VOICE_MAP[rawVoice] || "diana";
    const tone = (body.tone || "narration").trim().toLowerCase();
    const language = (body.language || "auto").trim().toLowerCase();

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

    // 1. Primary Engine: Google AI Studio Native TTS (gemini-2.5-flash-preview-tts)
    const toneStyle = TONE_DIRECTOR[tone] || TONE_DIRECTOR.narration;
    const langStyle = LANG_DIRECTOR[language] || "";
    const directorPrompt = `Speak the following script as a ${toneStyle}${langStyle}. Deliver only the spoken words naturally without extra commentary:\n\n${clippedText}`;

    for (const key of geminiKeys) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: directorPrompt }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: geminiVoice,
                    },
                  },
                },
              },
            }),
          }
        );

        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{
              content?: {
                parts?: Array<{
                  inlineData?: { mimeType?: string; data?: string };
                }>;
              };
            }>;
          };
          const inline = data.candidates?.[0]?.content?.parts?.find(
            (p) => p.inlineData?.data
          )?.inlineData;

          if (inline?.data) {
            const rawBuf = Buffer.from(inline.data, "base64");
            const mime = (inline.mimeType || "").toLowerCase();
            const rateMatch = mime.match(/rate=(\d+)/);
            const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
            const outBuf =
              mime.includes("wav") || mime.includes("mpeg") || mime.includes("mp3")
                ? rawBuf
                : wrapPcmAsWav(rawBuf, sampleRate);
            const outMime = mime.includes("mp3") || mime.includes("mpeg") ? "audio/mpeg" : "audio/wav";
            const outExt = outMime === "audio/mpeg" ? "mp3" : "wav";

            await recordVoiceUsage(quota.usageKey, quota.today);
            return new NextResponse(new Uint8Array(outBuf), {
              status: 200,
              headers: {
                "Content-Type": outMime,
                "Content-Disposition": `attachment; filename="claude-ai-studio-${geminiVoice.toLowerCase()}.${outExt}"`,
                "X-Voice-Engine": "gemini-tts",
                "X-Voice-Remaining": String(Math.max(0, quota.limit - quota.used - 1)),
              },
            });
          }
        }
      } catch {
        // Try next Gemini key or fall back to Groq
      }
    }

    // 2. Fallback Engine: Groq Orpheus (English)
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
          voice: groqVoice,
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
            "Content-Disposition": `attachment; filename="claude-voice-${groqVoice}.wav"`,
            "X-Voice-Engine": "groq-orpheus",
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
