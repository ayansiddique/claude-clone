import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import qrcode from "qrcode-terminal";
import fs from "fs";

const API_URL =
  process.env.CLAUDE_AGENT_URL ||
  "https://claude-clone-liart.vercel.app/api/whatsapp/agent";
const BRIDGE_SECRET =
  process.env.WHATSAPP_BRIDGE_SECRET ||
  "9f3a8c7e1b4d2f6a0e5c8b9d3a7f1e4c2b6a9d8e5f1c3b7a4d2e9f8c6b1a3d5e";
const SUPPORT_JID = "923275991628@s.whatsapp.net";

// Per-user rate limiter (anti-spam / anti-abuse)
const rateMap = new Map();
let consecutiveErrors = 0;

function isRateLimited(phone) {
  const now = Date.now();
  const entry = rateMap.get(phone) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    rateMap.set(phone, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  rateMap.set(phone, entry);
  return entry.count > 12;
}

const silentLogger = {
  level: "silent",
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {},
  child: () => silentLogger,
};

async function emergencyDisconnect(sock, reason) {
  console.error("SECURITY ALERT — Disconnecting:", reason);
  try {
    await sock.sendMessage(SUPPORT_JID, {
      text: `SECURITY ALERT: WhatsApp AI Bridge auto-disconnected!\nReason: ${reason}\nCheck Linked Devices on your phone.`,
    });
  } catch {
    // ignore
  }
  try {
    await sock.logout();
  } catch {
    // ignore
  }
  try {
    fs.rmSync("./auth_info", { recursive: true, force: true });
  } catch {
    // ignore
  }
  process.exit(1);
}

async function startBridge() {
  const { state, saveCreds } = await useMultiFileAuthState("./auth_info");
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: silentLogger,
    printQRInTerminal: false,
    browser: Browsers.macOS("Chrome"),
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.clear();
      console.log(
        "\nScan this QR Code from WhatsApp -> Settings -> Linked Devices:\n"
      );
      qrcode.generate(qr, { small: true });
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        console.log(
          "Device unlinked/logged out from WhatsApp. Auth session cleared."
        );
        fs.rmSync("./auth_info", { recursive: true, force: true });
        process.exit(0);
      } else {
        console.log("Reconnecting in 3s...");
        setTimeout(startBridge, 3000);
      }
    } else if (connection === "open") {
      consecutiveErrors = 0;
      console.log(
        "\nWhatsApp AI Sales Agent CONNECTED! (Check Linked Devices on your phone)"
      );
      try {
        await sock.sendMessage(SUPPORT_JID, {
          text: 'Advertyx Claude AI Agent is now CONNECTED to your WhatsApp.\nSend "/stop" anytime to instantly disconnect & unlink.',
        });
      } catch {
        // ignore
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        "";

      const isOwnerSlashCmd = /^\/(addstock|deliver|stop|disconnect|panic|stock)\b/i.test(
        text.trim()
      );
      if (!msg.message || (msg.key.fromMe && !isOwnerSlashCmd)) continue;
      const remoteJid = msg.key.remoteJid || "";
      if (
        remoteJid.endsWith("@g.us") ||
        remoteJid.endsWith("@newsletter") ||
        remoteJid === "status@broadcast"
      ) {
        continue;
      }

      const fromPhone = remoteJid.replace(/@s\.whatsapp\.net$/, "");
      if (isRateLimited(fromPhone)) continue;

      const senderName = msg.pushName || "Client";
      const hasImage = Boolean(msg.message.imageMessage);
      let mediaBase64 = "";
      if (hasImage) {
        try {
          const buffer = await downloadMediaMessage(msg, "buffer", {});
          mediaBase64 = Buffer.from(buffer).toString("base64");
        } catch {
          // ignore
        }
      }

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-bridge-secret": BRIDGE_SECRET,
          },
          body: JSON.stringify({
            from: fromPhone,
            senderName,
            text,
            hasMedia: hasImage,
            mediaBase64,
          }),
        });

        if (res.status === 401) {
          await emergencyDisconnect(sock, "Unauthorized API secret mismatch (401)");
          return;
        }
        if (!res.ok) throw new Error(`Agent API HTTP ${res.status}`);

        consecutiveErrors = 0;
        const data = await res.json();

        if (data.disconnectNow) {
          await emergencyDisconnect(sock, "Owner triggered /stop kill-switch");
          return;
        }
        if (data.reply) {
          await sock.sendMessage(remoteJid, { text: data.reply });
        }
        if (data.forwardToOwner?.to) {
          const ownerJid = `${data.forwardToOwner.to}@s.whatsapp.net`;
          if (data.forwardToOwner.mediaBase64) {
            await sock.sendMessage(ownerJid, {
              image: Buffer.from(data.forwardToOwner.mediaBase64, "base64"),
              caption: data.forwardToOwner.message,
            });
          } else {
            await sock.sendMessage(ownerJid, {
              text: data.forwardToOwner.message,
            });
          }
        }
        if (data.sendToClient?.to && data.sendToClient?.message) {
          const clientJid = `${data.sendToClient.to}@s.whatsapp.net`;
          await sock.sendMessage(clientJid, {
            text: data.sendToClient.message,
          });
        }
      } catch (err) {
        consecutiveErrors += 1;
        console.error("Bridge error:", err.message || err);
        if (consecutiveErrors >= 5) {
          await emergencyDisconnect(
            sock,
            "5+ consecutive API/security errors detected"
          );
          return;
        }
      }
    }
  });
}

startBridge();
