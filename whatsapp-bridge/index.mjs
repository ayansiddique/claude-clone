import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import qrcode from "qrcode-terminal";

const API_URL =
  process.env.CLAUDE_AGENT_URL ||
  "https://claude-clone-liart.vercel.app/api/whatsapp/agent";
const BRIDGE_SECRET = process.env.WHATSAPP_BRIDGE_SECRET || "";

async function startBridge() {
  const { state, saveCreds } = await useMultiFileAuthState("./auth_info");
  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: false,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.log("\nScan this QR Code from WhatsApp -> Linked Devices:\n");
      qrcode.generate(qr, { small: true });
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) {
        console.log("Reconnecting WhatsApp bridge...");
        startBridge();
      } else {
        console.log("Logged out. Delete auth_info folder and scan again.");
      }
    } else if (connection === "open") {
      console.log("WhatsApp AI Sales Agent Connected!");
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;
      const remoteJid = msg.key.remoteJid || "";
      if (remoteJid.endsWith("@g.us") || remoteJid === "status@broadcast") {
        continue;
      }

      const fromPhone = remoteJid.replace(/@s\.whatsapp\.net$/, "");
      const senderName = msg.pushName || "Client";
      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        "";

      const hasImage = Boolean(msg.message.imageMessage);
      let mediaBase64 = "";
      if (hasImage) {
        try {
          const buffer = await downloadMediaMessage(msg, "buffer", {});
          mediaBase64 = Buffer.from(buffer).toString("base64");
        } catch {
          // ignore media download error
        }
      }

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(BRIDGE_SECRET ? { "x-bridge-secret": BRIDGE_SECRET } : {}),
          },
          body: JSON.stringify({
            from: fromPhone,
            senderName,
            text,
            hasMedia: hasImage,
            mediaBase64,
          }),
        });

        const data = await res.json();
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
        console.error("Bridge error:", err);
      }
    }
  });
}

startBridge();
