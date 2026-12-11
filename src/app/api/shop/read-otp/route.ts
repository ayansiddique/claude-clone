import { NextRequest, NextResponse } from "next/server";
import { ImapFlow } from "imapflow";
import { getMongoDb } from "@/lib/mongodb";
import { createServerSupabase } from "@/lib/supabase/server";
import { isAdminRequest } from "@/lib/adminAuth";

export async function POST(req: NextRequest) {
  try {
    let authEmail = "";
    try {
      const supabase = await createServerSupabase();
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        authEmail = (data?.user?.email || "").trim().toLowerCase();
      }
    } catch {
      // ignore
    }
    if (!isAdminRequest(req) && authEmail !== "ayansiddique729@gmail.com") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = (await req.json()) as { orderId?: string };
    const orderId = (body.orderId || "").trim();
    if (!orderId) {
      return NextResponse.json(
        { error: "Order ID is required." },
        { status: 400 }
      );
    }

    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 500 }
      );
    }

    const order = await db.collection("shop_orders").findOne({ id: orderId });
    if (!order || order.delivery_status !== "delivered") {
      return NextResponse.json(
        { error: "OTP is only available after order delivery." },
        { status: 403 }
      );
    }

    const creds = String(order.delivered_credentials || "");
    const emailMatch = creds.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const accountEmail = emailMatch ? emailMatch[0].toLowerCase() : "";

    // 1. Try temp-mail.io public inbox API for non-Gmail temp addresses (e.g. meetincome.com)
    if (accountEmail && !accountEmail.endsWith("@gmail.com")) {
      try {
        const tmRes = await fetch(
          `https://api.internal.temp-mail.io/api/v3/email/${encodeURIComponent(accountEmail)}/messages`,
          { cache: "no-store" }
        );
        if (tmRes.ok) {
          const msgs = (await tmRes.json()) as Array<{
            subject?: string;
            body_text?: string;
            body_html?: string;
            created_at?: string;
          }>;
          if (Array.isArray(msgs)) {
            for (const m of msgs) {
              const subj = m.subject || "";
              const bodyTxt = (m.body_text || m.body_html || "")
                .replace(/<[^>]+>/g, " ")
                .replace(/\s+/g, " ");
              const otpMatch =
                bodyTxt.match(/(?:code|otp|pin|passcode)[^0-9]{0,20}(\d{4,8})/i) ||
                subj.match(/\b(\d{4,8})\b/) ||
                bodyTxt.match(/\b(\d{6})\b/);
              if (otpMatch?.[1]) {
                return NextResponse.json({
                  ok: true,
                  otp: otpMatch[1],
                  subject: subj,
                  receivedAt: m.created_at || "",
                });
              }
            }
          }
        }
      } catch {
        // Fall through to Gmail IMAP
      }
    }

    const cfg = await db.collection("shop_config").findOne({ id: "default" });
    const imapEmail = (
      cfg?.otpImapEmail ||
      process.env.OTP_IMAP_EMAIL ||
      ""
    ).trim();
    const imapPass = (
      cfg?.otpImapAppPassword ||
      process.env.OTP_IMAP_APP_PASSWORD ||
      ""
    ).trim();

    if (!imapEmail || !imapPass) {
      return NextResponse.json(
        {
          error:
            "Auto-OTP inbox is not configured yet. Please contact support on WhatsApp 03275991628.",
        },
        { status: 400 }
      );
    }

    const client = new ImapFlow({
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      auth: { user: imapEmail, pass: imapPass },
      logger: false,
    });

    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const status = await client.status("INBOX", { messages: true });
      const total =
        status && typeof status === "object" ? status.messages || 0 : 0;
      if (total === 0) {
        return NextResponse.json(
          { error: "No recent OTP emails found yet. Try again in 10s." },
          { status: 404 }
        );
      }

      const startSeq = Math.max(1, total - 5);
      const messages: Array<{
        subject: string;
        date: string;
        text: string;
      }> = [];

      for await (const msg of client.fetch(`${startSeq}:${total}`, {
        envelope: true,
        source: true,
      })) {
        const raw = msg.source ? msg.source.toString("utf8") : "";
        const subj = msg.envelope?.subject || "";
        const dt = msg.envelope?.date
          ? new Date(msg.envelope.date).toISOString()
          : "";
        messages.push({ subject: subj, date: dt, text: raw });
      }

      messages.reverse();
      for (const m of messages) {
        const combined = `${m.subject}\n${m.text}`;
        const isOtpMail =
          /otp|code|verif|login|sign\s*in|passcode|pin|security/i.test(combined);
        if (!isOtpMail) continue;

        // Strip HTML tags and look for 4-8 digit OTP code
        const plain = m.text
          .replace(/<[^>]+>/g, " ")
          .replace(/=\r?\n/g, "")
          .replace(/\s+/g, " ");
        const otpMatch =
          plain.match(/(?:code|otp|pin|passcode)[^0-9]{0,20}(\d{4,8})/i) ||
          m.subject.match(/\b(\d{4,8})\b/) ||
          plain.match(/\b(\d{6})\b/);

        if (otpMatch?.[1]) {
          return NextResponse.json({
            ok: true,
            otp: otpMatch[1],
            subject: m.subject,
            receivedAt: m.date,
          });
        }
      }

      return NextResponse.json(
        { error: "No fresh OTP code found yet. Please wait 10s and retry." },
        { status: 404 }
      );
    } finally {
      lock.release();
      await client.logout().catch(() => {});
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `OTP check failed: ${err.message}`
            : "Failed to read OTP.",
      },
      { status: 500 }
    );
  }
}
