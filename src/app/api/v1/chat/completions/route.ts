import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

function getGroqKeys(): string[] {
  return (process.env.GROQ_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (!token || !token.startsWith("ax_live_")) {
    return NextResponse.json(
      { error: { message: "Invalid or missing API key." } },
      { status: 401 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: { message: "Database unavailable." } },
      { status: 500 }
    );
  }

  const keyDoc = await db.collection("user_api_keys").findOne({ key: token });
  if (!keyDoc) {
    return NextResponse.json(
      { error: { message: "API key not found or revoked." } },
      { status: 401 }
    );
  }

  const email = String(keyDoc.email || "");
  const userId = String(keyDoc.user_id || "");
  const plan = await getUserPlanConfig(email);

  if (!plan.apiKeyAccess) {
    return NextResponse.json(
      { error: { message: "Active Pro or Ultra plan required." } },
      { status: 403 }
    );
  }

  // Enforce shared daily quota across website & external IDE
  const today = new Date().toISOString().slice(0, 10);
  const usageCol = db.collection("usage_logs");
  const existing = await usageCol.findOne({ user_id: userId, date: today });
  if (existing && (existing.count as number) >= plan.messagesPerDay) {
    return NextResponse.json(
      {
        error: {
          message: `Daily ${plan.name} limit reached (${plan.messagesPerDay} requests/day).`,
        },
      },
      { status: 429 }
    );
  }

  await usageCol.updateOne(
    { user_id: userId, date: today },
    { $inc: { count: 1 }, $set: { updated_at: new Date().toISOString() } },
    { upsert: true }
  );

  const body = (await req.json()) as {
    messages?: Array<{ role: string; content: string }>;
    stream?: boolean;
    max_tokens?: number;
  };

  const groqKeys = getGroqKeys();
  if (groqKeys.length === 0) {
    return NextResponse.json(
      { error: { message: "Model backend not configured." } },
      { status: 500 }
    );
  }

  const requestedMax = Math.min(
    Number(body.max_tokens || plan.maxOutputTokens),
    plan.maxOutputTokens
  );
  const groqModels = [
    "openai/gpt-oss-120b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
  ];

  for (const groqModel of groqModels) {
    for (const key of groqKeys) {
      const attempt = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: groqModel,
            messages: body.messages || [],
            stream: Boolean(body.stream),
            max_tokens: requestedMax,
          }),
        }
      );

      if (attempt.ok) {
        if (body.stream && attempt.body) {
          return new NextResponse(attempt.body, {
            status: 200,
            headers: {
              "Content-Type": "text/event-stream; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
            },
          });
        }
        const json = await attempt.json();
        return NextResponse.json(json, { status: 200 });
      }
    }
  }

  return NextResponse.json(
    { error: { message: "Claude API temporarily busy. Please retry." } },
    { status: 503 }
  );
}
