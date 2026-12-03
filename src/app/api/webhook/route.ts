import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      target?: "discord" | "telegram";
      webhookUrl?: string;
      botToken?: string;
      chatId?: string;
      message?: string;
    };

    const message = (body.message || "").trim();
    if (!message) {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 }
      );
    }

    if (body.target === "discord") {
      const url = (body.webhookUrl || "").trim();
      if (
        !/^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\//i.test(
          url
        )
      ) {
        return NextResponse.json(
          { error: "Valid Discord Webhook URL is required" },
          { status: 400 }
        );
      }
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: message.slice(0, 1950) }),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `Discord webhook failed (${res.status})` },
          { status: 502 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (body.target === "telegram") {
      const token = (body.botToken || "").trim();
      const chatId = (body.chatId || "").trim();
      if (!token || !chatId) {
        return NextResponse.json(
          { error: "Telegram Bot Token and Chat ID are required" },
          { status: 400 }
        );
      }
      const res = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: message.slice(0, 4000),
          }),
        }
      );
      if (!res.ok) {
        return NextResponse.json(
          { error: `Telegram API failed (${res.status})` },
          { status: 502 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid target" }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "Failed to send webhook message" },
      { status: 500 }
    );
  }
}
