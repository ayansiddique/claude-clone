import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { DEFAULT_SHOP_SETTINGS, ShopSettings } from "@/lib/shopCatalog";

function getGroqKeys(): string[] {
  return (process.env.GROQ_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

function formatCatalogForPrompt(settings: ShopSettings): string {
  const lines = settings.products
    .filter((p) => p.inStock !== false)
    .map((p) => {
      const vars = p.variants
        .map((v) => `${v.label}: ${settings.currency} ${v.price}`)
        .join(" | ");
      return `- ${p.name}: ${vars} (${p.description})`;
    });
  return lines.join("\n");
}

export async function POST(req: NextRequest) {
  const secret =
    process.env.WHATSAPP_BRIDGE_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    "";
  const provided = req.headers.get("x-bridge-secret") || "";
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    from: string;
    senderName?: string;
    text?: string;
    hasMedia?: boolean;
    mediaBase64?: string;
  };

  const clientPhone = (body.from || "").replace(/[^0-9]/g, "");
  const clientName = (body.senderName || "Client").trim();
  const text = (body.text || "").trim();

  if (!clientPhone) {
    return NextResponse.json({ error: "from phone required" }, { status: 400 });
  }

  const db = await getMongoDb();
  let settings = DEFAULT_SHOP_SETTINGS;
  if (db) {
    const doc = await db.collection("shop_config").findOne({ id: "default" });
    if (doc?.products) {
      settings = {
        shopName: doc.shopName || DEFAULT_SHOP_SETTINGS.shopName,
        whatsappNumber: doc.whatsappNumber || "923275991628",
        currency: doc.currency || "Rs.",
        paymentDetails:
          doc.paymentDetails || DEFAULT_SHOP_SETTINGS.paymentDetails,
        chatgptLoginVideoUrl: doc.chatgptLoginVideoUrl || "",
        products: doc.products,
      };
    }
  }

  const ownerClean = (settings.whatsappNumber || "923275991628").replace(
    /[^0-9]/g,
    ""
  );
  const authorizedOwners = new Set([ownerClean, "923275991628", "923034581115"]);

  // Owner security kill-switch: "/stop" or "/disconnect"
  if (
    authorizedOwners.has(clientPhone) &&
    /^\/(stop|disconnect|panic)\b/i.test(text)
  ) {
    return NextResponse.json({
      disconnectNow: true,
      reply:
        "Security Kill-Switch triggered! WhatsApp AI Bridge is disconnecting immediately.",
    });
  }

  // Owner command: "/stock" -> list available stock counts
  if (
    authorizedOwners.has(clientPhone) &&
    /^\/stock\b/i.test(text) &&
    db
  ) {
    const items = await db
      .collection("shop_stock")
      .find({ status: "available" })
      .toArray();
    const counts = new Map<string, number>();
    for (const it of items) {
      const name = String(it.product_name || "Other");
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    const summary =
      counts.size === 0
        ? "Stock Vault khali hai."
        : Array.from(counts.entries())
            .map(([k, v]) => `• ${k}: ${v} available`)
            .join("\n");
    return NextResponse.json({
      reply: `Available Stock:\n${summary}`,
    });
  }

  // Owner command: "/addstock Muse 1B | email | pass | 2fa"
  if (
    authorizedOwners.has(clientPhone) &&
    text.toLowerCase().startsWith("/addstock")
  ) {
    const rest = text.replace(/^\/addstock\s+/i, "").trim();
    const pipeIdx = rest.indexOf("|");
    if (pipeIdx > 0 && db) {
      const prodName = rest.slice(0, pipeIdx).trim();
      const creds = rest.slice(pipeIdx + 1).trim();
      await db.collection("shop_stock").insertOne({
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: "",
        product_name: prodName.slice(0, 80),
        credentials: creds.slice(0, 1000),
        status: "available",
        assigned_order_id: "",
        created_at: new Date().toISOString(),
      });
      return NextResponse.json({
        reply: `Added to ${prodName} Stock Vault!`,
      });
    }
  }

  // Owner command: "/deliver 923001234567 email | pass | 2fa"
  if (
    authorizedOwners.has(clientPhone) &&
    text.toLowerCase().startsWith("/deliver")
  ) {
    const parts = text.replace(/^\/deliver\s+/i, "").trim();
    const firstSpace = parts.indexOf(" ");
    if (firstSpace > 0) {
      const targetPhone = parts.slice(0, firstSpace).replace(/[^0-9]/g, "");
      const creds = parts.slice(firstSpace + 1).trim();
      if (db) {
        await db.collection("shop_orders").updateOne(
          { whatsapp: { $regex: targetPhone.slice(-10) }, delivery_status: "pending" },
          {
            $set: {
              delivery_status: "delivered",
              payment_status: "paid",
              delivered_credentials: creds,
              updated_at: new Date().toISOString(),
            },
          }
        );
      }
      const videoLine = settings.chatgptLoginVideoUrl
        ? `\n\nLogin Guide Video: ${settings.chatgptLoginVideoUrl}`
        : "";
      return NextResponse.json({
        reply: `Delivered to ${targetPhone}!`,
        sendToClient: {
          to: targetPhone,
          message: `Assalam o Alaikum! Aapka account ready hai:\n\n${creds}${videoLine}\n\nThank you for ordering from ${settings.shopName}!`,
        },
      });
    }
  }

  // Load recent WhatsApp conversation history
  let history: Array<{ role: "user" | "assistant"; content: string }> = [];
  if (db) {
    const sess = await db
      .collection("whatsapp_sessions")
      .findOne({ phone: clientPhone });
    if (Array.isArray(sess?.messages)) {
      history = sess.messages.slice(-8);
    }
  }

  // If client sent a payment screenshot, record pending order & forward slip to owner
  let forwardToOwner: {
    to: string;
    message: string;
    mediaBase64?: string;
  } | null = null;

  if (body.hasMedia && body.mediaBase64) {
    const orderId = `wa-${Date.now().toString().slice(-6)}`;
    if (db) {
      await db.collection("shop_orders").insertOne({
        id: orderId,
        client_name: clientName,
        client_email: "",
        whatsapp: clientPhone,
        product_name: "WhatsApp Order",
        variant: text.slice(0, 60) || "See slip",
        amount: 0,
        currency: settings.currency,
        payment_note: text.slice(0, 160) || "WhatsApp Payment Slip",
        payment_screenshot: `data:image/jpeg;base64,${body.mediaBase64.slice(0, 420_000)}`,
        payment_status: "unpaid",
        delivery_status: "pending",
        created_at: new Date().toISOString(),
      });
    }
    forwardToOwner = {
      to: ownerClean,
      message: `New Payment Slip (${orderId})\nClient: ${clientName}\nWhatsApp: +${clientPhone}\nNote: ${text || "Payment screenshot sent"}\n\nReply with:\n/deliver ${clientPhone} Email: ... | Pass: ... | 2FA: ...`,
      mediaBase64: body.mediaBase64,
    };
  }

  const systemPrompt = `You are ${settings.shopName}'s friendly WhatsApp AI Sales Agent.
Reply in concise, warm Roman Urdu (or English if client writes in English). Keep replies short and clear for WhatsApp.
Always mention that clients can also visit our AI Website to browse & order directly: https://claude-clone-liart.vercel.app
Help & Support WhatsApp: 03275991628

Payment Details:
${settings.paymentDetails}

Live Product Catalog & Rules:
${formatCatalogForPrompt(settings)}

Rules:
- If client asks for prices/subscriptions, share exact rates cleanly.
- For Grok AI: clearly state 1 Month Non-Warranty ready-made account, password change allowed ONLY, email & username change NOT allowed, do not modify linked login methods.
- For ChatGPT Plus: clearly mention both options (1 Month Non-Warranty Rs. 1,500 & 1 Month 20-Day Warranty Rs. 3,200).
- If client sent a payment screenshot/slip, thank them and confirm: "Aapki payment slip receive ho gayi hai aur owner ko verify karne ke liye bhej di hai. 35-minute delivery timer shuru ho gaya hai — aapko yahin WhatsApp par Email, Password aur 2FA key mil jayegi!"`;

  const userContent = body.hasMedia
    ? `${text || "Client sent a payment screenshot image."} [Payment Screenshot Attached]`
    : text || "Salam";

  let aiReply =
    "Assalam o Alaikum! Aapka message mil gaya hai. Aap hamari website https://claude-clone-liart.vercel.app par bhi plans dekh kar order kar sakte hain!";

  const groqKeys = getGroqKeys();
  for (const key of groqKeys) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages: [
            { role: "system", content: systemPrompt },
            ...history,
            { role: "user", content: userContent },
          ],
          max_tokens: 700,
        }),
      });
      if (r.ok) {
        const d = (await r.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = d.choices?.[0]?.message?.content?.trim();
        if (out) {
          aiReply = out;
          break;
        }
      }
    } catch {
      // try next key
    }
  }

  if (db) {
    const nextMsgs = [
      ...history,
      { role: "user", content: userContent },
      { role: "assistant", content: aiReply },
    ].slice(-12);
    await db.collection("whatsapp_sessions").updateOne(
      { phone: clientPhone },
      {
        $set: {
          phone: clientPhone,
          name: clientName,
          messages: nextMsgs,
          updated_at: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
  }

  return NextResponse.json({
    reply: aiReply,
    forwardToOwner,
  });
}
