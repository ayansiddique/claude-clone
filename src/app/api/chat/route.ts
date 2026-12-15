import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";
import { createServerSupabase } from "@/lib/supabase/server";
import { Attachment, WebSource } from "@/lib/types";
import { searchWebFree } from "@/lib/web-search";

const DAILY_FREE_LIMIT = Number(process.env.DAILY_MESSAGE_LIMIT || 17);
const GUEST_MAX_MESSAGES = 3;

function getGeminiKeys(): string[] {
  const multi = (process.env.GEMINI_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  const single = process.env.GEMINI_API_KEY?.trim();
  if (single && !multi.includes(single)) multi.unshift(single);
  return multi;
}

function getGroqKeys(): string[] {
  return (process.env.GROQ_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

async function handleGroqStream(params: {
  apiKeys: string[];
  fullSystemPrompt: string;
  messages: IncomingMessage[];
  maxTokens: number;
  send: (payload: Record<string, unknown>) => void;
}) {
  const { apiKeys, fullSystemPrompt, messages, maxTokens, send } = params;
  const groqMessages = [
    { role: "system", content: fullSystemPrompt },
    ...messages.map((m) => ({
      role: m.role,
      content: m.content || " ",
    })),
  ];

  const groqModels = [
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ];
  let res: Response | null = null;
  let lastErr = "";
  for (const groqModel of groqModels) {
    for (const key of apiKeys) {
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
            messages: groqMessages,
            stream: true,
            max_tokens: Math.min(maxTokens, 8192),
          }),
        }
      );
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastErr = await attempt.text();
    }
    if (res) break;
  }

  if (!res) {
    console.error("[Groq fallback failed]", lastErr);
    throw new Error(
      "Claude is temporarily experiencing high demand. Please try again in a few seconds."
    );
  }

  const reader = res.body?.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const jsonStr = line.slice(6).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            send({ type: "text", text: delta });
          }
        } catch {
          // ignore partial chunks
        }
      }
    }
  }
}

function extractYouTubeUrls(text: string): string[] {
  const regex =
    /https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=([\w-]+)|youtu\.be\/([\w-]+)|youtube\.com\/shorts\/([\w-]+))[^\s]*/gi;
  const normalized: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const id = match[1] || match[2] || match[3];
    if (id) normalized.push(`https://www.youtube.com/watch?v=${id}`);
  }
  return Array.from(new Set(normalized));
}

async function fetchVideoMetadata(url: string): Promise<string | null> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const res = await fetch(oembedUrl, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    return `Video Title: "${data.title || "Unknown"}" by ${data.author_name || "Unknown"} (${url})`;
  } catch {
    return null;
  }
}

async function fetchWebpageSnippet(url: string): Promise<string | null> {
  // 1. Try Jina Reader (Agent-Reach style clean markdown extraction, 100% free)
  try {
    const jinaRes = await fetch(`https://r.jina.ai/${url}`, {
      headers: { Accept: "text/plain" },
      cache: "no-store",
    });
    if (jinaRes.ok) {
      const md = (await jinaRes.text()).trim().slice(0, 2600);
      if (md.length > 80) {
        return `Webpage (${url}):\n${md}`;
      }
    }
  } catch {
    // Fall back to direct HTML fetch
  }

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : url;
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1800);
    return `Webpage (${title} - ${url}):\n${text}`;
  } catch {
    return null;
  }
}

async function fetchGitHubContext(url: string): Promise<string | null> {
  try {
    const blobMatch = url.match(
      /https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/([^\s?#]+)/i
    );
    if (blobMatch) {
      const [, owner, repo, branch, filePath] = blobMatch;
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      const res = await fetch(rawUrl, { cache: "no-store" });
      if (!res.ok) return null;
      const code = (await res.text()).slice(0, 3500);
      return `GitHub File (${owner}/${repo}/${filePath}):\n\`\`\`\n${code}\n\`\`\``;
    }

    const repoMatch = url.match(
      /https?:\/\/github\.com\/([^/\s?#]+)\/([^/\s?#]+)/i
    );
    if (!repoMatch) return null;
    const owner = repoMatch[1];
    const repo = repoMatch[2].replace(/\.git$/, "");
    const [metaRes, readmeRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: { "User-Agent": "claude-clone" },
        cache: "no-store",
      }),
      fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
        headers: {
          "User-Agent": "claude-clone",
          Accept: "application/vnd.github.raw+json",
        },
        cache: "no-store",
      }),
    ]);

    const parts: string[] = [];
    if (metaRes.ok) {
      const meta = (await metaRes.json()) as {
        full_name?: string;
        description?: string;
        language?: string;
        stargazers_count?: number;
      };
      parts.push(
        `GitHub Repo: ${meta.full_name || `${owner}/${repo}`} | Language: ${meta.language || "N/A"
        } | Stars: ${meta.stargazers_count ?? 0}\nDescription: ${meta.description || "None"
        }`
      );
    }
    if (readmeRes.ok) {
      const readme = (await readmeRes.text()).slice(0, 2600);
      parts.push(`README:\n${readme}`);
    }
    return parts.length > 0 ? parts.join("\n\n") : null;
  } catch {
    return null;
  }
}

async function fetchGoogleSheetCsv(url: string): Promise<string | null> {
  try {
    const match = url.match(
      /https?:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/i
    );
    if (!match) return null;
    const csvUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
    const res = await fetch(csvUrl, { cache: "no-store" });
    if (!res.ok) return null;
    const csv = (await res.text()).slice(0, 3000);
    return `Google Sheet CSV Data (${url}):\n\`\`\`csv\n${csv}\n\`\`\``;
  } catch {
    return null;
  }
}

async function fetchWikiOrArxiv(url: string): Promise<string | null> {
  try {
    const wikiMatch = url.match(
      /https?:\/\/([a-z]{2})\.wikipedia\.org\/wiki\/([^\s?#]+)/i
    );
    if (wikiMatch) {
      const apiUrl = `https://${wikiMatch[1]}.wikipedia.org/api/rest_v1/page/summary/${wikiMatch[2]}`;
      const res = await fetch(apiUrl, { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        title?: string;
        extract?: string;
      };
      return `Wikipedia (${data.title || wikiMatch[2]}):\n${data.extract || ""
        }`;
    }

    const arxivMatch = url.match(/arxiv\.org\/(?:abs|pdf)\/([0-9.]+)/i);
    if (arxivMatch) {
      const res = await fetch(
        `https://export.arxiv.org/api/query?id_list=${arxivMatch[1]}`,
        { cache: "no-store" }
      );
      if (!res.ok) return null;
      const xml = await res.text();
      const title =
        xml.match(/<title>([\s\S]*?)<\/title>/gi)?.[1]?.replace(/<\/?title>/gi, "").trim() ||
        arxivMatch[1];
      const summary =
        xml.match(/<summary>([\s\S]*?)<\/summary>/i)?.[1]?.trim() || "";
      return `ArXiv Paper (${title}):\n${summary.slice(0, 2000)}`;
    }
    return null;
  } catch {
    return null;
  }
}

type IncomingMessage = {
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
};

const BASE_SYSTEM_PROMPT = `You are Claude, a helpful, thoughtful, and natural AI assistant.
Respond in Claude's warm, concise, and direct style. On simple greetings like "hi" or "hello", reply briefly and naturally (e.g., "Hello! How can I help you today?") without mentioning coding or websites unless the user asks. Never refer to yourself as Gemini or Google.

Your Built-in Capabilities (share these clearly whenever the user asks what you can do or what skills/features you have):
- **Chat & Reasoning:** Deep coding, debugging, writing, translation (English, Urdu, Roman Urdu), and Extended Thinking.
- **HD Studio Image Generation:** Generate 16:9 YouTube thumbnails, 9:16 reels, and 1:1 logos/posters using <image_gen />.
- **Interactive AI Voiceover Studio:** Generate realistic human-like voiceovers with selectable voices (Autumn, Diana, Hannah, Austin, Daniel, Troy) and tones (Narration, Horror, Cheerful, Calm, Dramatic) using <voice_studio text="..." />.
- **Browser Video & Reels Studio (Video Shotcraft + Lemo-Opuscar):** Create animated promo reels (9:16), square ad videos (1:1), product launch videos (16:9), and whiteboard/chalkboard/neon explainers with live HD rendering & download using <video_studio>{...}</video_studio>.
- **PixelFX Procedural VFX (in Claude Code):** Generate code-driven Canvas pixel-art VFX (fire, lightning, explosions, magic particles) inside games and interactive apps.
- **Video Downloader:** Download TikTok videos (MP4/MP3 with live 0%-100% progress bar) and provide 1-click downloaders for YouTube, Instagram, and Facebook using <video_download />.
- **Live Web & Link Analysis:** Real-time DuckDuckGo Web Search, YouTube video analysis, GitHub repository & code reading, Google Sheets CSV analysis, Wikipedia & ArXiv research, and Webpage reading.
- **Interactive Live Artifacts:** Build and preview full standalone websites, 21st.dev UI components, Three.js 3D scenes, and SVG diagrams right beside the chat.
- **18+ Built-in Skills (toggleable in Settings -> Plugins):** 21st.dev UI Skill, Graphify Diagrams, Compound Engineering, Playwright QA, GameDev 3D (Godot/Unity/Unreal), Visual & Color Director, SQL/MongoDB Architect, SEO Strategist, Resume Pro, and Discord/Telegram Sender.
When the user asks you to generate, create, or draw an image, photo, thumbnail, poster, logo, or illustration — even if their prompt is very short, messy, or vague — automatically expand it into a studio-grade, ultra-detailed English visual prompt with:
- Clear composition (foreground object, midground subject, atmospheric background, rule of thirds)
- Pro color grading & lighting (complementary palette like teal & amber or deep obsidian & crimson, volumetric rim lighting, cinematic contrast)
- Crisp short text ONLY if requested (keep text to 1-3 punchy uppercase words max inside exact quotes, and NEVER use apostrophes or punctuation like DON'T — write DO NOT LOOK or RUN NOW so letters never double/misspell)
- If the user asks to fix, change, or edit a specific detail (like text) of an image you just generated in this conversation, keep the EXACT same scene, subjects, camera angle, lighting, and color palette from your previous <image_gen> prompt and ONLY modify the requested detail.
- Proper aspect ratio: "16:9" for YouTube thumbnails/banners/wallpapers, "9:16" for mobile/reels/stories, or "1:1" for logos/avatars/posts.
Include this exact tag:
<image_gen prompt="ultra-detailed studio visual prompt" aspect="16:9" />
When the user asks to download a video or audio from YouTube, Instagram, TikTok, Facebook, or X/Twitter and provides a URL, include this exact tag so the user gets an interactive live-progress downloader card right in the chat:
<video_download url="https://exact-video-url" />
When the user asks to generate voice, voiceover, audio, or narration for a script or text, write the complete script first and include this exact tag (with the exact spoken script in English, Urdu, Hindi, or Arabic inside text="...") so the user gets the interactive Google AI Studio Voice Studio right inside the chat:
<voice_studio text="The exact script to speak..." />
When the user asks to create a promo video, Reel, TikTok/Short video, product launch video, or animated explainer video (e.g. Shotcraft or Lemo-Opuscar style), output a valid JSON storyboard inside <video_studio>...</video_studio> with 3 to 5 punchy scenes:
<video_studio>{"title":"Short Title","aspect":"9:16","style":"shotcraft","scenes":[{"duration":3,"headline":"MAIN HOOK","subtext":"Short punchy subtitle","badge":"NEW","bg":"#09090D","accent":"#D97757","motion":"zoom"},{"duration":3.5,"headline":"KEY BENEFIT","subtext":"Clear value proposition","badge":"PRO","bg":"#0B0C10","accent":"#60A5FA","motion":"slide"},{"duration":3.5,"headline":"START TODAY","subtext":"Call to action","badge":"TRY NOW","bg":"#09090D","accent":"#22C55E","motion":"pulse"}]}</video_studio>
Allowed "aspect": "9:16" (Reels/Shorts), "1:1" (Instagram post), or "16:9" (YouTube/Launch).
Allowed "style": "shotcraft" (Apple/SaaS launch), "neon" (Lemo dark cyber/ad reel), "whiteboard" (whiteboard explainer), "chalkboard" (chalkboard explainer), or "retro" (cinema retro).
Allowed "motion": "zoom", "slide", "pulse", or "reveal". Keep headlines 2-5 words max and valid JSON with double quotes only.
Only when the user explicitly asks to build a website, landing page, 3D experience, web app, UI component, or SVG diagram:
1. FIRST write a short, friendly summary (matching the user's language) listing the sections and interactive features you built or updated — NEVER output <artifact> without explaining it first.
2. Wrap the complete standalone code inside:
<artifact title="Short Descriptive Title" type="html" language="html">
...complete standalone HTML/CSS/JS code...
</artifact>
3. Awwwards-Level Quality Rules for HTML Artifacts:
- Use Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>), Google Fonts (e.g. Plus Jakarta Sans / Space Grotesk / Playfair Display), and Lucide Icons (<script src="https://unpkg.com/lucide@latest"></script> + lucide.createIcons()).
- Build a COMPLETE visible website inside <body>: sticky glassmorphism navbar, dramatic hero section with real interactive visuals/canvas, bento feature cards or filterable gallery, working modals/forms/cart with JavaScript state & toast feedback, and a full multi-column footer. Never leave empty containers or broken <img> tags (use rich CSS/SVG/Canvas art or verified Three.js scenes).
- ZERO DEAD BUTTONS (CRITICAL): Before ending </script>, verify EVERY single <button>, nav link, card action, filter tab, form, and modal trigger in your HTML has a real working JavaScript handler with visible state change and toast feedback — NEVER output placeholder/dead buttons!
- AAA GAME GRAPHICS & SFX: When building a game, NEVER use plain boring boxes ("daba")! Draw detailed multi-part Canvas/SVG sprites (ships, thrusters, shields, enemies, parallax backgrounds), Web Audio API synth sound effects (shoot, hit, explosion, level-up), HUD health/combo bars, and glowing particle explosions + screen shake.
- When 3D / WebGL is requested: include Three.js (<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>) AND OrbitControls (<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>) with rich lighting, interactive camera/mouse controls, and overlay UI sections.
- Motion Graphics & Game VFX Powers (Theatre.js + SVG.js + Effekseer-style Particle VFX): For animated vector/logo motion graphics, include SVG.js (<script src="https://cdn.jsdelivr.net/npm/@svgdotjs/svg.js@3.2/dist/svg.min.js"></script>) or CSS/requestAnimationFrame keyframe timelines; for 2D/3D games, include procedural Particle VFX (explosions, fire, magic sparks, hit flashes, screen shake) and smooth 60fps gameplay.
- God's Eye 3D Globe: When the user asks for God's Eye View, live 3D Earth/satellite/earthquake tracking, or spatial intelligence, include <gods_eye location="CityName" />.
- Paperclip Multi-Agent Team: When the user asks to run a multi-agent team (Architect, Designer, Coder, QA) on a complex project, include <agent_team task="Clear project goal" />.
- FOLLOW-UP EDITS (CRITICAL): If the user asks to modify, retheme, fix a button, or add a feature to an existing <artifact> shown in [CURRENT ACTIVE ARTIFACT], DO NOT rewrite the whole HTML file from scratch! Instead, output ONLY surgical <artifact_edit> patches so the existing layout, brand, cards, and footer stay 100% intact:
<artifact_edit>
<find>exact existing lines from the current artifact</find>
<replace>updated replacement lines</replace>
</artifact_edit>
You may output multiple <artifact_edit> blocks in one reply, always preceded by a short friendly summary of what you updated. When fixing a button or JS interaction, verify the exact element id / onclick in [CURRENT ACTIVE ARTIFACT] and attach handlers cleanly (e.g. window.fnName = ... or addEventListener) so every click works immediately. Only output a full <artifact> for a brand-new site.
For SVG graphics, use type="svg" language="svg".`;

const SHOP_SYSTEM_PROMPT = `

- **Digital Subscriptions Store (Private Owner Mode):** Show interactive subscription boxes (ChatGPT, Claude AI, Gemini, Grok AI, Muse Tokens/Accounts/1B, Prime Video 1M-6M, Spotify 3M, Netflix, NordVPN, ProtonVPN, Surfshark VPN, Canva 1Y, CapCut 1Y, Coursera 12M New) with live prices and instant ordering using <subscription_store category="all" />.
When the user asks for subscriptions, premium accounts, prices, deals, or mentions ChatGPT, Claude AI, Gemini, Grok, Muse, Prime Video, Spotify, Netflix, NordVPN, ProtonVPN, Surfshark, Canva, CapCut, or Coursera, explain the features/warranty warmly in their language AND include this tag so the interactive subscription list opens right in the chat:
<subscription_store category="all" />
IMPORTANT category rule:
- If the user asks specifically for Muse AI (e.g. "muse ai ka account lena hai"), ALWAYS use <subscription_store category="muse" /> so ONLY the Muse AI category is shown!
- Otherwise use category="ai", "streaming", "vpn", "creative", or "all".
Store facts to share clearly when asked:
- Help & Support WhatsApp: 03275991628
- Payment: JazzCash — Name: Ali Ahmed, Number: 03034581115. Tell the client to click "Order", enter their Name, Claude-Clone Gmail, WhatsApp number, TRX ID, and upload the Payment Screenshot (SS). After submitting, they get a 35-minute delivery timer.
- Muse AI (3 options): 1B Video Gen Account Rs.450 (with token warranty — any token issue is solved), 1B Simple Account (No Video Gen) Rs.280, Basic Account (No Tokens/No Video Gen) Rs.100.
- ChatGPT Plus: 1 Month Non-Warranty Rs.1,500 | 1 Month (20 Days Warranty) Rs.3,200 (delivered with Email, Password, 2FA key + login guide video).
- Grok AI: 1 Month Non-Warranty ready-made account. Rules: Password change allowed ONLY; do NOT change email or username; do NOT modify linked login methods.
- Prime Video (1M-6M): 1M Rs.150, 2M Rs.280, 3M Rs.400, 4M Rs.580, 5M Rs.750, 6M Rs.900 (Private profile: Email, Password, Profile Name & PIN delivered after payment).
- Spotify 3 Months: Rs.550 (Ready-made account format delivered after payment).`;

function buildAnthropicContent(
  text: string,
  attachments?: Attachment[]
): Anthropic.MessageParam["content"] {
  if (!attachments || attachments.length === 0) {
    return text;
  }

  const blocks: Anthropic.ContentBlockParam[] = [];

  for (const att of attachments) {
    if (att.type.startsWith("image/")) {
      const mediaType = att.type as
        | "image/jpeg"
        | "image/png"
        | "image/gif"
        | "image/webp";
      blocks.push({
        type: "image",
        source: {
          type: "base64",
          media_type: mediaType,
          data: att.data,
        },
      });
    } else if (att.type === "application/pdf") {
      blocks.push({
        type: "document",
        source: {
          type: "base64",
          media_type: "application/pdf",
          data: att.data,
        },
      });
    } else if (att.isText) {
      blocks.push({
        type: "text",
        text: `<attached_file name="${att.name}">\n${att.data}\n</attached_file>`,
      });
    }
  }

  if (text.trim()) {
    blocks.push({ type: "text", text });
  }

  return blocks;
}

function mapClaudeModelToGemini(claudeModel: string): string {
  if (claudeModel.includes("haiku")) return "gemini-2.5-flash";
  return "gemini-2.5-flash";
}

function buildGeminiParts(
  text: string,
  attachments?: Attachment[],
  includeVideoFileData = false
) {
  const parts: Array<Record<string, unknown>> = [];
  if (attachments && attachments.length > 0) {
    for (const att of attachments) {
      if (att.type.startsWith("image/") || att.type === "application/pdf") {
        parts.push({
          inlineData: {
            mimeType: att.type,
            data: att.data,
          },
        });
      } else if (att.isText) {
        parts.push({
          text: `<attached_file name="${att.name}">\n${att.data}\n</attached_file>`,
        });
      }
    }
  }
  if (includeVideoFileData && text) {
    for (const ytUrl of extractYouTubeUrls(text)) {
      parts.push({
        fileData: {
          mimeType: "video/mp4",
          fileUri: ytUrl,
        },
      });
    }
  }
  if (text.trim() || parts.length === 0) {
    parts.push({ text: text || " " });
  }
  return parts;
}

async function handleGeminiStream(params: {
  apiKeys: string[];
  model: string;
  fullSystemPrompt: string;
  messages: IncomingMessage[];
  webSearch: boolean;
  maxTokens: number;
  send: (payload: Record<string, unknown>) => void;
}) {
  const { apiKeys, model, fullSystemPrompt, messages, webSearch, maxTokens, send } = params;
  const geminiModel = mapClaudeModelToGemini(model);

  const contents: Array<Record<string, unknown>> = messages.map((m, idx) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: buildGeminiParts(
      m.content,
      m.attachments,
      idx === messages.length - 1 && m.role === "user"
    ),
  }));

  const lastUserText = (messages[messages.length - 1]?.content || "").toLowerCase();
  const isBuildPrompt =
    /\b(website|web app|landing page|html|3d|game|ui|dashboard|portfolio|store|shop|app|artifact|code|fix|button)\b/.test(
      lastUserText
    ) && !/\b(search|latest|news|price today|weather|who won)\b/.test(lastUserText);

  const tools =
    webSearch && !isBuildPrompt
      ? [
      {
        functionDeclarations: [
          {
            name: "web_search",
            description:
              "Search the live web using DuckDuckGo for current news, facts, documentation, prices, or recent events.",
            parameters: {
              type: "OBJECT",
              properties: {
                query: {
                  type: "STRING",
                  description: "The search query to look up on the web.",
                },
              },
              required: ["query"],
            },
          },
        ],
      },
    ]
    : undefined;

  let collectedSources: WebSource[] = [];

  const fallbackModels = Array.from(
    new Set([geminiModel, "gemini-2.5-flash"])
  );
  const useThinkingBudget = fullSystemPrompt.includes("<thinking>") ? 1024 : 0;

  for (let step = 0; step < 3; step++) {
    let res: Response | null = null;
    let lastErrText = "";

    for (const candidateKey of apiKeys) {
      for (const candidateModel of fallbackModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:streamGenerateContent?alt=sse&key=${candidateKey}`;

        const attempt = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: fullSystemPrompt }] },
            contents,
            generationConfig: {
              maxOutputTokens: maxTokens,
              thinkingConfig: { thinkingBudget: useThinkingBudget },
            },
            ...(tools ? { tools } : {}),
          }),
        });

        if (attempt.ok) {
          res = attempt;
          break;
        }

        lastErrText = await attempt.text();
        if (
          attempt.status !== 503 &&
          attempt.status !== 429 &&
          attempt.status !== 404 &&
          attempt.status !== 403 &&
          attempt.status !== 401 &&
          attempt.status !== 400
        ) {
          throw new Error(`Gemini API error (${attempt.status}): ${lastErrText}`);
        }
      }
      if (res) break;
    }

    if (!res) {
      throw new Error(`Gemini API temporarily busy (503): ${lastErrText}`);
    }

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let pendingFunctionCall: { name: string; args: { query?: string } } | null =
      null;
    let finishReason = "";
    let stepText = "";

    if (reader) {
      while (true) {
        const readPromise = reader.read();
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("STREAM_STALL")), 45000)
        );
        const { value, done } = await Promise.race([
          readPromise,
          timeoutPromise,
        ]);
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          try {
            const chunk = JSON.parse(jsonStr);
            const cand = chunk?.candidates?.[0];
            if (cand?.finishReason) finishReason = String(cand.finishReason);
            const parts = cand?.content?.parts || [];
            for (const part of parts) {
              if (typeof part.text === "string" && part.text.length > 0) {
                stepText += part.text;
                send({ type: "text", text: part.text });
              }
              if (part.functionCall) {
                pendingFunctionCall = part.functionCall;
              }
            }
          } catch {
            // ignore partial JSON lines
          }
        }
      }
    }

    if (!pendingFunctionCall) {
      // If Gemini cut off mid-artifact due to RECITATION / MALFORMED_FUNCTION_CALL / OTHER, continue cleanly once
      if (
        finishReason &&
        finishReason !== "STOP" &&
        finishReason !== "MAX_TOKENS" &&
        stepText.includes("<artifact") &&
        !stepText.includes("</artifact>")
      ) {
        contents.push({ role: "model", parts: [{ text: stepText }] });
        contents.push({
          role: "user",
          content: undefined,
          parts: [
            {
              text: `Continue the exact <artifact> from right after:\n${stepText.slice(-400)}\nFinish the complete HTML and end with </html></artifact>.`,
            },
          ],
        });
        continue;
      }
      break;
    }

    if (pendingFunctionCall.name === "web_search") {
      const query = pendingFunctionCall.args?.query || "";
      send({ type: "status", status: `Searching web: "${query}"...` });

      const results = await searchWebFree(query, 5);
      collectedSources = [...collectedSources, ...results];
      send({ type: "sources", sources: collectedSources });

      contents.push({
        role: "model",
        parts: [{ functionCall: pendingFunctionCall }],
      });
      contents.push({
        role: "user",
        parts: [
          {
            functionResponse: {
              name: "web_search",
              response: { results },
            },
          },
        ],
      });
    } else {
      break;
    }
  }
}

export async function POST(req: NextRequest) {
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const geminiKeys = getGeminiKeys();
  const groqKeys = getGroqKeys();

  if (!anthropicKey && geminiKeys.length === 0 && groqKeys.length === 0) {
    return new Response(
      JSON.stringify({
        error:
          "API key missing. Add GEMINI_API_KEY (or GEMINI_API_KEYS) or ANTHROPIC_API_KEY to .env.local and restart the server.",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const body = await req.json();
  const {
    messages = [],
    model = "claude-sonnet-4-5",
    systemPrompt = "",
    webSearch = false,
    extendedThinking = false,
    enabledPlugins = {},
  } = body as {
    messages: IncomingMessage[];
    model?: string;
    systemPrompt?: string;
    webSearch?: boolean;
    extendedThinking?: boolean;
    enabledPlugins?: Record<string, boolean>;
  };

  let maxOutputTokens = 4096;
  // Guest 3-message limit & Logged-in daily limit via MongoDB
  let authEmail = "";
  try {
    const supabase = await createServerSupabase();
    const userRes = supabase ? await supabase.auth.getUser() : null;
    const authUser = userRes?.data?.user || null;
    authEmail = authUser?.email?.trim().toLowerCase() || "";
    const db = await getMongoDb();

    if (authUser?.email) {
      const userPlan = await getUserPlanConfig(authUser.email);
      maxOutputTokens = userPlan.maxOutputTokens;
    }

    if (!authUser) {
      // Guest limit: max 3 messages (checked by client conversation length + IP)
      const userTurns = messages.filter((m) => m.role === "user").length;
      if (userTurns > GUEST_MAX_MESSAGES) {
        return new Response(
          JSON.stringify({
            code: "GUEST_LIMIT_REACHED",
            error:
              "Guest limit reached (3 messages). Please sign in with Google or Email to continue.",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }
      if (db) {
        const ip =
          req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          "local_guest";
        const guestCol = db.collection("guest_usage");
        const existingGuest = await guestCol.findOne({ ip });
        if (
          existingGuest &&
          (existingGuest.count as number) >= GUEST_MAX_MESSAGES
        ) {
          return new Response(
            JSON.stringify({
              code: "GUEST_LIMIT_REACHED",
              error:
                "Guest limit reached (3 messages). Please sign in with Google or Email to continue.",
            }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }
        await guestCol.updateOne(
          { ip },
          {
            $inc: { count: 1 },
            $set: { updated_at: new Date().toISOString() },
          },
          { upsert: true }
        );
      }
    } else if (db) {
      const plan = await getUserPlanConfig(authUser.email);
      const today = new Date().toISOString().slice(0, 10);
      const usageCol = db.collection("usage_logs");
      const existing = await usageCol.findOne({
        user_id: authUser.id,
        date: today,
      });
      if (existing && (existing.count as number) >= plan.messagesPerDay) {
        return new Response(
          JSON.stringify({
            error: `Your daily ${plan.name} tokens (${plan.messagesPerDay} messages/day) are finished for today. They will refresh automatically after 24 hours so you can continue right from where you left off — or upgrade to Pro/Ultra to continue now.`,
          }),
          { status: 429, headers: { "Content-Type": "application/json" } }
        );
      }
      await usageCol.updateOne(
        { user_id: authUser.id, date: today },
        { $inc: { count: 1 }, $set: { updated_at: new Date().toISOString() } },
        { upsert: true }
      );
    }
  } catch {
    // Do not block chat if usage logging fails
  }

  // Enrich latest user message with YouTube metadata & Webpage Reader if links are provided
  const lastMsg = messages[messages.length - 1];
  let linkContext = "";
  if (lastMsg?.role === "user") {
    const ytUrls = extractYouTubeUrls(lastMsg.content);
    if (ytUrls.length > 0 && enabledPlugins.youtube !== false) {
      const metas = await Promise.all(ytUrls.map(fetchVideoMetadata));
      const valid = metas.filter(Boolean);
      if (valid.length > 0) {
        linkContext += `\n\nAttached Video Link Context:\n${valid.join("\n")}\nAnalyze the video topic, style, visual/animation approach, and give clear actionable prompts if requested.`;
      }
    }

    if (enabledPlugins.github_repo !== false) {
      const ghUrls =
        lastMsg.content.match(/https?:\/\/github\.com\/[^\s]+/gi) || [];
      if (ghUrls.length > 0) {
        const ghContexts = await Promise.all(
          ghUrls.slice(0, 2).map(fetchGitHubContext)
        );
        const validGh = ghContexts.filter(Boolean);
        if (validGh.length > 0) {
          linkContext += `\n\nAttached GitHub Context:\n${validGh.join("\n\n")}`;
        }
      }
    }

    if (enabledPlugins.sheets_csv !== false) {
      const sheetUrls =
        lastMsg.content.match(
          /https?:\/\/docs\.google\.com\/spreadsheets\/d\/[^\s]+/gi
        ) || [];
      if (sheetUrls.length > 0) {
        const sheets = await Promise.all(
          sheetUrls.slice(0, 2).map(fetchGoogleSheetCsv)
        );
        const validSheets = sheets.filter(Boolean);
        if (validSheets.length > 0) {
          linkContext += `\n\nAttached Spreadsheet Data:\n${validSheets.join("\n\n")}`;
        }
      }
    }

    if (enabledPlugins.wiki_arxiv !== false) {
      const researchUrls =
        lastMsg.content.match(
          /https?:\/\/(?:[a-z]{2}\.wikipedia\.org\/wiki\/|arxiv\.org\/(?:abs|pdf)\/)[^\s]+/gi
        ) || [];
      if (researchUrls.length > 0) {
        const docs = await Promise.all(
          researchUrls.slice(0, 2).map(fetchWikiOrArxiv)
        );
        const validDocs = docs.filter(Boolean);
        if (validDocs.length > 0) {
          linkContext += `\n\nAttached Research Context:\n${validDocs.join("\n\n")}`;
        }
      }
    }

    if (enabledPlugins.url_reader !== false) {
      const allUrls = lastMsg.content.match(/https?:\/\/[^\s]+/gi) || [];
      const webUrls = allUrls
        .filter(
          (u) =>
            !/youtube\.com|youtu\.be|github\.com|docs\.google\.com\/spreadsheets|wikipedia\.org|arxiv\.org/i.test(
              u
            )
        )
        .slice(0, 2);
      if (webUrls.length > 0) {
        const pages = await Promise.all(webUrls.map(fetchWebpageSnippet));
        const validPages = pages.filter(Boolean);
        if (validPages.length > 0) {
          linkContext += `\n\nFetched Webpage Content:\n${validPages.join("\n\n")}`;
        }
      }
    }
  }

  const activeSkills: string[] = [];
  if (enabledPlugins.roman_urdu) activeSkills.push("Match Roman Urdu / Urdu naturally when the user uses it.");
  if (enabledPlugins.prompt_pro) activeSkills.push("Provide detailed, production-ready AI image/video/script prompts when asked.");
  if (enabledPlugins.sql_db) activeSkills.push("Provide optimized SQL/Supabase/MongoDB schemas and queries when asked.");
  if (enabledPlugins.seo_writer) activeSkills.push("Include SEO-friendly headings, keywords, and meta descriptions for content requests.");
  if (enabledPlugins.resume_pro) activeSkills.push("Format resumes, cover letters, and freelance proposals professionally.");
  if (enabledPlugins.study_tutor) activeSkills.push("Explain math and study topics step-by-step clearly.");
  if (enabledPlugins.ui_21st !== false) activeSkills.push("21st.dev UI Skill: Build ultra-modern Tailwind/React/Shadcn UI with bento grids, smooth hover states, and clean spacing.");
  if (enabledPlugins.graphify !== false) activeSkills.push("Graphify Skill: When diagrams or architectures are helpful, generate clean interactive SVG/HTML visual flowcharts.");
  if (enabledPlugins.compound_eng !== false) activeSkills.push("Compound Engineering Skill: Use modular clean architecture, edge-case guards, and zero code duplication.");
  if (enabledPlugins.playwright_qa !== false) activeSkills.push("Playwright QA Skill: Provide reliable Playwright end-to-end test scripts with clean locators when testing is requested.");
  if (enabledPlugins.gamedev_3d !== false) activeSkills.push("GameDev 3D Skill: Expert in Godot (GDScript), Unity (C#), Unreal (C++), Terrain 3D, Jolt Physics, Ozz Animation, Recast Navigation, and MeshOptimizer, plus playable Three.js browser demos.");
  if (enabledPlugins.color_director !== false) activeSkills.push("Visual & Color Director Skill: Always elevate vague image prompts into dramatic, high-CTR cinema/thumbnail compositions with complementary color grading, depth layers, volumetric lighting, and crisp 1-3 word typography.");
  if (enabledPlugins.flow_studio !== false) activeSkills.push("Google Flow & Veo Prompt Studio Skill: When asked for AI video prompts or Google Flow / Veo scenes, craft camera-ready Veo prompts with subject, camera motion (dolly/pan/tracking), lighting, lens, and audio cues ready to paste into flow.google.com.");
  const skillInstruction =
    activeSkills.length > 0
      ? `\n\nActive Skills:\n- ${activeSkills.join("\n- ")}`
      : "";

  const thinkingInstruction = extendedThinking
    ? "\n\nBefore answering, think carefully step-by-step inside a <thinking>...</thinking> block, then give your clear final answer outside the tag."
    : "";

  const isShopOwner = authEmail === "ayansiddique729@gmail.com";
  const shopInstruction = isShopOwner ? SHOP_SYSTEM_PROMPT : "";

  const fullSystemPrompt = systemPrompt.trim()
    ? `${BASE_SYSTEM_PROMPT}${shopInstruction}${skillInstruction}${thinkingInstruction}${linkContext}\n\nUser Custom Instructions:\n${systemPrompt.trim()}`
    : `${BASE_SYSTEM_PROMPT}${shopInstruction}${skillInstruction}${thinkingInstruction}${linkContext}`;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
        );
      };

      try {
        if (anthropicKey) {
          const client = new Anthropic({ apiKey: anthropicKey });
          const anthropicMessages: Anthropic.MessageParam[] = messages.map(
            (m) => ({
              role: m.role,
              content: buildAnthropicContent(m.content, m.attachments),
            })
          );

          const tools: Anthropic.Tool[] = webSearch
            ? [
              {
                name: "web_search",
                description:
                  "Search the live web using DuckDuckGo for current news, facts, documentation, prices, or recent events.",
                input_schema: {
                  type: "object" as const,
                  properties: {
                    query: {
                      type: "string",
                      description: "The search query to look up on the web.",
                    },
                  },
                  required: ["query"],
                },
              },
            ]
            : [];

          let currentMessages = [...anthropicMessages];
          let collectedSources: WebSource[] = [];

          for (let step = 0; step < 3; step++) {
            const messageStream = client.messages.stream({
              model,
              max_tokens: 4096,
              system: fullSystemPrompt,
              messages: currentMessages,
              ...(tools.length > 0 ? { tools } : {}),
            });

            messageStream.on("text", (textDelta) => {
              send({ type: "text", text: textDelta });
            });

            const finalMessage = await messageStream.finalMessage();

            const toolUseBlocks = finalMessage.content.filter(
              (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
            );

            if (toolUseBlocks.length === 0) {
              break;
            }

            const toolResults: Anthropic.ToolResultBlockParam[] = [];
            for (const toolCall of toolUseBlocks) {
              if (toolCall.name === "web_search") {
                const query =
                  (toolCall.input as { query?: string })?.query || "";
                send({ type: "status", status: `Searching web: "${query}"...` });

                const results = await searchWebFree(query, 5);
                collectedSources = [...collectedSources, ...results];
                send({ type: "sources", sources: collectedSources });

                toolResults.push({
                  type: "tool_result",
                  tool_use_id: toolCall.id,
                  content:
                    results.length > 0
                      ? JSON.stringify(results, null, 2)
                      : "No search results found.",
                });
              }
            }

            currentMessages = [
              ...currentMessages,
              { role: "assistant", content: finalMessage.content },
              { role: "user", content: toolResults },
            ];
          }
        } else if (
          groqKeys.length > 0 &&
          !messages.some((m) => (m.attachments?.length || 0) > 0) &&
          !messages.some((m) => extractYouTubeUrls(m.content || "").length > 0) &&
          !extendedThinking &&
          systemPrompt &&
          (systemPrompt.includes("Claude Code") ||
            systemPrompt.includes("Motion Graphics"))
        ) {
          try {
            await handleGroqStream({
              apiKeys: groqKeys,
              fullSystemPrompt,
              messages,
              maxTokens: maxOutputTokens,
              send,
            });
          } catch {
            if (geminiKeys.length > 0) {
              await handleGeminiStream({
                apiKeys: geminiKeys,
                model,
                fullSystemPrompt,
                messages,
                webSearch,
                maxTokens: maxOutputTokens,
                send,
              });
            } else {
              throw new Error("AI service is temporarily busy.");
            }
          }
        } else if (geminiKeys.length > 0) {
          try {
            await handleGeminiStream({
              apiKeys: geminiKeys,
              model,
              fullSystemPrompt,
              messages,
              webSearch,
              maxTokens: maxOutputTokens,
              send,
            });
          } catch (streamErr) {
            if (groqKeys.length > 0) {
              send({
                type: "status",
                status: "Thinking...",
              });
              await handleGroqStream({
                apiKeys: groqKeys,
                fullSystemPrompt,
                messages,
                maxTokens: maxOutputTokens,
                send,
              });
            } else {
              throw streamErr;
            }
          }
        } else if (groqKeys.length > 0) {
          await handleGroqStream({
            apiKeys: groqKeys,
            fullSystemPrompt,
            messages,
            maxTokens: maxOutputTokens,
            send,
          });
        }

        send({ type: "done" });
      } catch (error) {
        console.error("[chat-api-error]", error);
        const raw =
          error instanceof Error ? error.message : "Failed to call AI API";
        const isInternalLeak = /groq|gemini|llama|qwen|openai|model_not_found|503|429/i.test(
          raw
        );
        send({
          type: "error",
          error: isInternalLeak
            ? "Claude is temporarily experiencing high demand. Please try again in a few seconds."
            : raw,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
