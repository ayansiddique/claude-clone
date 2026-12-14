
"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArtifactItem } from "@/lib/types";
import { Check, ChevronDown, ChevronRight, Copy, Download, Eye, Film, Mic, Sparkles } from "lucide-react";
import { VideoStudioCard } from "./VideoStudioCard";
import { SubscriptionStoreCard } from "./SubscriptionStoreCard";
import { FlowStudioCard } from "./FlowStudioCard";
import { GodsEyeCard } from "./GodsEyeCard";
import { AgentTeamCard } from "./AgentTeamCard";

type Props = {
  content: string;
  onOpenArtifact: (artifact: ArtifactItem) => void;
};

type Segment =
  | { kind: "markdown"; text: string }
  | { kind: "thinking"; text: string }
  | { kind: "image"; prompt: string; aspect?: string }
  | { kind: "video_download"; url: string }
  | { kind: "voice_studio"; text: string }
  | { kind: "video_studio"; rawJson: string }
  | { kind: "flow_studio"; prompt: string; duration: number; aspect: string }
  | { kind: "subscription_store"; category: string }
  | { kind: "gods_eye"; location: string }
  | { kind: "agent_team"; task: string }
  | { kind: "artifact_edit" }
  | { kind: "artifact"; artifact: ArtifactItem };

function ThinkingBlock({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 font-sans text-xs text-[#A0A0A0] outline-none hover:text-[#F5F5F5]"
      >
        <span>Thought process</span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
      </button>
      {open && (
        <div className="mt-1.5 rounded-xl border border-[#343434] bg-[#202020] px-3 py-2.5 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#A0A0A0]">
          {text}
        </div>
      )}
    </div>
  );
}

function splitArtifacts(raw: string): Segment[] {
  const segments: Segment[] = [];
  const regex =
    /<thinking>([\s\S]*?)<\/thinking>|<image_gen\s+prompt="([^"]*)"(?:\s+aspect="([^"]*)")?\s*\/?>|<video_download\s+url="([^"]*)"\s*\/?>|<voice_studio\s+text="([^"]*)"\s*\/?>|<video_studio>([\s\S]*?)<\/video_studio>|<flow_studio\s+prompt="([^"]*)"(?:\s+duration="([^"]*)")?(?:\s+aspect="([^"]*)")?\s*\/?>|<subscription_store(?:\s+category="([^"]*)")?\s*\/?>|<gods_eye(?:\s+location="([^"]*)")?\s*\/?>|<agent_team(?:\s+task="([^"]*)")?\s*\/?>|<artifact_edit>[\s\S]*?<\/artifact_edit>|<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/artifact>/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: "markdown",
        text: raw.slice(lastIndex, match.index),
      });
    }

    if (match[1] !== undefined) {
      segments.push({
        kind: "thinking",
        text: match[1].trim(),
      });
    } else if (match[2] !== undefined) {
      segments.push({
        kind: "image",
        prompt: match[2].trim(),
        aspect: match[3]?.trim() || "1:1",
      });
    } else if (match[4] !== undefined) {
      segments.push({
        kind: "video_download",
        url: match[4].trim(),
      });
    } else if (match[5] !== undefined) {
      segments.push({
        kind: "voice_studio",
        text: match[5].trim(),
      });
    } else if (match[6] !== undefined) {
      segments.push({
        kind: "video_studio",
        rawJson: match[6].trim(),
      });
    } else if (match[0].toLowerCase().startsWith("<flow_studio")) {
      segments.push({
        kind: "flow_studio",
        prompt: (match[7] || "").trim(),
        duration: Number(match[8]) || 30,
        aspect: (match[9] || "9:16").trim(),
      });
    } else if (match[0].toLowerCase().startsWith("<subscription_store")) {
      segments.push({
        kind: "subscription_store",
        category: (match[10] || "all").trim().toLowerCase(),
      });
    } else if (match[0].toLowerCase().startsWith("<gods_eye")) {
      segments.push({
        kind: "gods_eye",
        location: (match[11] || "Lahore").trim(),
      });
    } else if (match[0].toLowerCase().startsWith("<agent_team")) {
      segments.push({
        kind: "agent_team",
        task: (match[12] || "").trim(),
      });
    } else if (match[0].toLowerCase().startsWith("<artifact_edit")) {
      segments.push({ kind: "artifact_edit" });
    } else {
      const title = match[13] || "Interactive Artifact";
      const rawType = (match[14] || "html").toLowerCase();
      const type: ArtifactItem["type"] =
        rawType === "svg" ? "svg" : rawType === "html" ? "html" : "code";
      const language = match[15] || type;
      const body = match[16].trim();

      segments.push({
        kind: "artifact",
        artifact: {
          id: `art-${idx++}-${title}`,
          title,
          type,
          language,
          content: body,
        },
      });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    const remaining = raw.slice(lastIndex);
    const unclosedArt = remaining.match(
      /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*)$/i
    );
    if (unclosedArt && unclosedArt.index !== undefined) {
      const before = remaining.slice(0, unclosedArt.index);
      if (before.trim()) {
        segments.push({ kind: "markdown", text: before });
      }
      const title = unclosedArt[1] || "Interactive Artifact";
      const rawType = (unclosedArt[2] || "html").toLowerCase();
      const type: ArtifactItem["type"] =
        rawType === "svg" ? "svg" : rawType === "html" ? "html" : "code";
      segments.push({
        kind: "artifact",
        artifact: {
          id: `art-streaming-${idx++}`,
          title,
          type,
          language: unclosedArt[3] || type,
          content: unclosedArt[4],
        },
      });
    } else {
      segments.push({ kind: "markdown", text: remaining });
    }
  }

  return segments;
}

function CodeBlock({
  language,
  code,
  onOpenArtifact,
}: {
  language: string;
  code: string;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const canPreview = language === "html" || language === "svg";

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#E5E2DC] bg-[#F3F1EC] dark:border-[#34322C] dark:bg-[#171613]">
      <div className="flex items-center justify-between border-b border-[#E5E2DC] px-3 py-1.5 text-xs text-[#6E6B63] dark:border-[#34322C] dark:text-[#9D9A90]">
        <span className="font-mono">{language || "code"}</span>
        <div className="flex items-center gap-2">
          {canPreview && (
            <button
              onClick={() =>
                onOpenArtifact({
                  id: `code-${Date.now()}`,
                  title: `${language.toUpperCase()} Preview`,
                  type: language === "svg" ? "svg" : "html",
                  language,
                  content: code,
                })
              }
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[#D97757] hover:bg-[#E7E4DC] dark:hover:bg-[#282621]"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
          )}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[#E7E4DC] dark:hover:bg-[#282621]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 text-[13px] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function GeneratedImage({
  prompt,
  aspect = "1:1",
}: {
  prompt: string;
  aspect?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errMsg, setErrMsg] = useState(
    "Image server is busy right now. Please try again."
  );
  const imgUrl = `/api/image?prompt=${encodeURIComponent(
    prompt
  )}&aspect=${encodeURIComponent(aspect)}&v=${attempt}`;

  const handleImgError = async () => {
    setStatus("error");
    try {
      const res = await fetch(imgUrl);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (data.error) setErrMsg(data.error);
      }
    } catch {
      // Keep default message
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-[#343434] bg-[#202020]">
      {status === "loading" && (
        <div className="flex h-64 w-full flex-col items-center justify-center gap-2 bg-[#1B1B1B] font-sans text-xs text-[#A0A0A0]">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#414141] border-t-[#D97757]" />
          <span>Creating studio-grade image...</span>
        </div>
      )}
      {status === "error" && (
        <div className="flex h-52 w-full flex-col items-center justify-center gap-3 bg-[#1B1B1B] px-4 text-center font-sans text-xs text-[#A0A0A0]">
          <span>{errMsg}</span>
          {!errMsg.toLowerCase().includes("limit reached") && (
            <button
              type="button"
              onClick={() => {
                setStatus("loading");
                setAttempt((a) => a + 1);
              }}
              className="rounded-lg bg-[#D97757] px-3.5 py-1.5 font-medium text-white hover:bg-[#c56849]"
            >
              Retry Image
            </button>
          )}
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imgUrl}
        alt={prompt}
        onLoad={() => setStatus("ready")}
        onError={handleImgError}
        className={`max-h-[460px] w-full object-contain bg-[#141414] ${status === "ready" ? "block" : "hidden"
          }`}
      />
      <div className="flex items-center justify-between px-3 py-2 font-sans text-xs text-[#A0A0A0]">
        <span className="truncate pr-3">{prompt}</span>
        {status === "ready" && (
          <a
            href={imgUrl}
            target="_blank"
            rel="noreferrer"
            download="claude-image.png"
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#383838] px-2.5 py-1 text-[#F5F5F5] hover:bg-[#454545]"
          >
            <Download className="h-3.5 w-3.5" />
            Open / Save
          </a>
        )}
      </div>
    </div>
  );
}

function VideoDownloaderCard({ url }: { url: string }) {
  const [format, setFormat] = useState<"mp4" | "mp3">("mp4");
  const [status, setStatus] = useState<
    "idle" | "resolving" | "downloading" | "done" | "error"
  >("idle");
  const [progress, setProgress] = useState(0);
  const [downloadedMb, setDownloadedMb] = useState("0.0");
  const [totalMb, setTotalMb] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const platform = /youtube\.com|youtu\.be/i.test(url)
    ? "YouTube"
    : /instagram\.com/i.test(url)
      ? "Instagram"
      : /tiktok\.com/i.test(url)
        ? "TikTok"
        : /facebook\.com|fb\.watch/i.test(url)
          ? "Facebook"
          : "Video";

  const handleDownload = async () => {
    setStatus("resolving");
    setProgress(5);
    setErrorMsg(null);
    setDownloadedMb("0.0");
    setTotalMb(null);

    try {
      const res = await fetch("/api/video-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, format }),
      });
      const data = (await res.json()) as {
        mediaUrl?: string;
        filename?: string;
        title?: string;
        error?: string;
      };
      if (!res.ok || !data.mediaUrl) {
        throw new Error(data.error || "Unable to fetch video link.");
      }

      if (data.title) setTitle(data.title);
      setStatus("downloading");
      setProgress(15);

      const streamRes = await fetch(
        `/api/video-download?mediaUrl=${encodeURIComponent(
          data.mediaUrl
        )}&filename=${encodeURIComponent(data.filename || `video.${format}`)}`
      );

      if (!streamRes.ok || !streamRes.body) {
        throw new Error("Failed to stream video file.");
      }

      const contentLen = Number(streamRes.headers.get("content-length") || "0");
      if (contentLen > 0) {
        setTotalMb((contentLen / (1024 * 1024)).toFixed(1));
      }

      const reader = streamRes.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          setDownloadedMb((received / (1024 * 1024)).toFixed(1));
          if (contentLen > 0) {
            setProgress(
              Math.min(99, Math.max(15, Math.round((received / contentLen) * 100)))
            );
          } else {
            setProgress((p) => Math.min(95, p + 4));
          }
        }
      }

      setProgress(100);
      setStatus("done");

      const blob = new Blob(chunks as BlobPart[], {
        type: format === "mp3" ? "audio/mpeg" : "video/mp4",
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = data.filename || `claude-${platform.toLowerCase()}.${format}`;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Download failed. Please retry."
      );
    }
  };

  return (
    <div className="my-2 rounded-2xl border border-[#343434] bg-[#202020] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Film className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium text-[#F5F5F5]">
              <span>{platform} Downloader</span>
              <span className="rounded bg-[#303030] px-1.5 py-0.5 text-[10px] uppercase text-[#A0A0A0]">
                {format}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#A0A0A0]">
              {title || url}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[#343434] bg-[#171717] p-0.5 text-[11px]">
            <button
              type="button"
              disabled={status === "resolving" || status === "downloading"}
              onClick={() => setFormat("mp4")}
              className={`rounded-md px-2 py-1 font-medium ${format === "mp4"
                ? "bg-[#303030] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                }`}
            >
              MP4
            </button>
            <button
              type="button"
              disabled={status === "resolving" || status === "downloading"}
              onClick={() => setFormat("mp3")}
              className={`rounded-md px-2 py-1 font-medium ${format === "mp3"
                ? "bg-[#303030] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                }`}
            >
              MP3
            </button>
          </div>

          <button
            type="button"
            disabled={status === "resolving" || status === "downloading"}
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3.5 py-1.5 font-medium text-white hover:bg-[#c56849] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {status === "resolving"
              ? "Preparing..."
              : status === "downloading"
                ? `${progress}%`
                : status === "done"
                  ? "Download Again"
                  : "Download"}
          </button>
        </div>
      </div>

      {(status === "resolving" ||
        status === "downloading" ||
        status === "done") && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-[#A0A0A0]">
              <span>
                {status === "resolving"
                  ? "Fetching video stream..."
                  : status === "done"
                    ? "Download complete!"
                    : `Downloading... ${downloadedMb} MB${totalMb ? ` / ${totalMb} MB` : ""}`}
              </span>
              <span className="font-semibold text-[#F5F5F5]">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#171717]">
              <div
                className={`h-full rounded-full transition-all duration-200 ${status === "done" ? "bg-emerald-500" : "bg-[#D97757]"
                  }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

      {status === "error" && errorMsg && (
        <div className="mt-2.5 flex flex-col gap-2 rounded-lg bg-red-500/10 px-3 py-2.5 text-[11px] text-red-300 sm:flex-row sm:items-center sm:justify-between">
          <span>{errorMsg}</span>
          <a
            href={
              /youtube\.com|youtu\.be/i.test(url)
                ? url
                  .replace(/https?:\/\/(?:www\.)?youtube\.com/i, "https://ssyoutube.com")
                  .replace(/https?:\/\/youtu\.be\/([\w-]+)/i, "https://ssyoutube.com/watch?v=$1")
                : /instagram\.com/i.test(url)
                  ? "https://snapinsta.app/"
                  : /facebook\.com|fb\.watch/i.test(url)
                    ? "https://fdown.net/"
                    : `https://cobalt.tools/`
            }
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              navigator.clipboard?.writeText(url).catch(() => { });
            }}
            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D97757] px-3 py-1.5 font-medium text-white hover:bg-[#c56849]"
          >
            <Download className="h-3 w-3" />
            {/youtube\.com|youtu\.be/i.test(url)
              ? "Download YouTube"
              : /instagram\.com/i.test(url)
                ? "Copy & Open IG"
                : /facebook\.com|fb\.watch/i.test(url)
                  ? "Copy & Open FB"
                  : "Open Downloader"}
          </a>
        </div>
      )}
    </div>
  );
}

const VOICE_OPTIONS = [
  { id: "zephyr", label: "Zephyr (Bright · Clear)" },
  { id: "puck", label: "Puck (Upbeat · Energetic)" },
  { id: "charon", label: "Charon (Deep · Informative)" },
  { id: "kore", label: "Kore (Firm · Confident)" },
  { id: "fenrir", label: "Fenrir (Bold · Trailer)" },
  { id: "aoede", label: "Aoede (Warm · Natural)" },
  { id: "leda", label: "Leda (Friendly · Youthful)" },
  { id: "orus", label: "Orus (Calm · Authoritative)" },
];

const LANGUAGE_OPTIONS = [
  { id: "auto", label: "Auto-Detect (Any Language)" },
  { id: "ur", label: "Urdu / Roman Urdu" },
  { id: "hi", label: "Hindi" },
  { id: "en", label: "English" },
  { id: "ar", label: "Arabic" },
];

const TONE_OPTIONS = [
  { id: "narration", label: "Narration / Documentary" },
  { id: "horror", label: "Horror / Suspense" },
  { id: "cheerful", label: "Energetic / YouTube" },
  { id: "calm", label: "Calm Storyteller" },
  { id: "dramatic", label: "Dramatic / Cinema" },
];

function VoiceStudioCard({ initialText }: { initialText: string }) {
  const [scriptText, setScriptText] = useState(initialText);
  const [voice, setVoice] = useState("zephyr");
  const [tone, setTone] = useState("narration");
  const [language, setLanguage] = useState("auto");
  const [loading, setLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [needsTerms, setNeedsTerms] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleBrowserSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setErrMsg("Browser speech synthesis is not supported on this device.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(scriptText);
    utterance.rate = tone === "energetic" || tone === "promo" ? 1.08 : tone === "calm" ? 0.92 : 1.0;
    utterance.pitch = voice === "autumn" || voice === "diana" || voice === "hannah" ? 1.08 : 0.92;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const handleStopSpeak = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const handleGenerate = async () => {
    if (!scriptText.trim()) return;
    setLoading(true);
    setErrMsg(null);
    setNeedsTerms(false);
    handleStopSpeak();
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }

    try {
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: scriptText, voice, tone, language }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = data.error || "Failed to generate voiceover.";
        if (msg.toLowerCase().includes("terms") || msg.toLowerCase().includes("orpheus")) {
          setNeedsTerms(true);
          handleBrowserSpeak();
        }
        throw new Error(msg);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
    } catch (err) {
      setErrMsg(
        err instanceof Error ? err.message : "Voice generation failed."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="my-2 rounded-2xl border border-[#343434] bg-[#202020] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Mic className="h-4 w-4" />
          </div>
          <div>
            <div className="font-semibold text-[#F5F5F5]">
              AI Voiceover Studio
            </div>
            <div className="text-[11px] text-[#A0A0A0]">
              Google AI Studio Native Voice (Gemini TTS)
            </div>
          </div>
        </div>
        <span className="text-[11px] text-[#A0A0A0]">
          {scriptText.length} chars
        </span>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] text-[#A0A0A0]">
            Select Voice
          </label>
          <select
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            className="w-full rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-[#A0A0A0]">
            Language
          </label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-[#A0A0A0]">
            Select Tone / Style
          </label>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="w-full rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
          >
            {TONE_OPTIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <textarea
        rows={3}
        value={scriptText}
        onChange={(e) => setScriptText(e.target.value)}
        className="mb-3 w-full resize-none rounded-xl border border-[#343434] bg-[#171717] px-3 py-2 text-xs leading-relaxed text-[#F5F5F5] outline-none focus:border-[#D97757]"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !scriptText.trim()}
            className="flex items-center gap-1.5 rounded-lg bg-[#D97757] px-4 py-2 font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
          >
            <Mic className="h-3.5 w-3.5" />
            {loading ? "Generating Voice..." : "Generate Voice"}
          </button>

          {isSpeaking ? (
            <button
              type="button"
              onClick={handleStopSpeak}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20"
            >
              Stop Preview
            </button>
          ) : (
            <button
              type="button"
              onClick={handleBrowserSpeak}
              disabled={!scriptText.trim()}
              className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#171717] px-3 py-2 text-xs text-[#D4D4D8] hover:bg-[#2A2A2A] disabled:opacity-50"
            >
              Instant Preview
            </button>
          )}
        </div>

        {audioUrl && (
          <a
            href={audioUrl}
            download={`claude-voice-${voice}.wav`}
            className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#171717] px-3 py-2 text-xs text-[#F5F5F5] hover:bg-[#303030]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Audio
          </a>
        )}
      </div>

      {audioUrl && (
        <audio controls src={audioUrl} className="mt-3 w-full" />
      )}

      {errMsg && (
        <div className="mt-2.5 rounded-lg bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
          <p>{errMsg}</p>
          {needsTerms && (
            <p className="mt-1 text-[#D4D4D8]">
              Playing instant browser voice preview. To unlock studio WAV downloads,{" "}
              <a
                href="https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#D97757] underline"
              >
                accept Orpheus terms once on Groq Console
              </a>
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function MessageContent({ content, onOpenArtifact }: Props) {
  const segments = splitArtifacts(content);

  return (
    <div className="space-y-3 font-serif text-[16px] leading-[1.7] text-[#F5F5F5]">
      {segments.map((seg, i) => {
        if (seg.kind === "thinking") {
          return <ThinkingBlock key={i} text={seg.text} />;
        }
        if (seg.kind === "image") {
          return <GeneratedImage key={i} prompt={seg.prompt} aspect={seg.aspect} />;
        }
        if (seg.kind === "video_download") {
          return <VideoDownloaderCard key={i} url={seg.url} />;
        }
        if (seg.kind === "voice_studio") {
          return <VoiceStudioCard key={i} initialText={seg.text} />;
        }
        if (seg.kind === "video_studio") {
          return <VideoStudioCard key={i} rawJson={seg.rawJson} />;
        }
        if (seg.kind === "flow_studio") {
          return (
            <FlowStudioCard
              key={i}
              initialPrompt={seg.prompt}
              initialDuration={seg.duration}
              initialAspect={seg.aspect}
            />
          );
        }
        if (seg.kind === "subscription_store") {
          return <SubscriptionStoreCard key={i} initialCategory={seg.category} />;
        }
        if (seg.kind === "gods_eye") {
          return <GodsEyeCard key={i} initialLocation={seg.location} />;
        }
        if (seg.kind === "agent_team") {
          return <AgentTeamCard key={i} initialTask={seg.task} />;
        }
        if (seg.kind === "artifact_edit") {
          return (
            <div
              key={i}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-sans text-[11px] text-emerald-300"
            >
              <Check className="h-3 w-3" />
              Updated artifact live
            </div>
          );
        }
        if (seg.kind === "artifact") {
          return (
            <button
              key={i}
              onClick={() => onOpenArtifact(seg.artifact)}
              className="flex w-full items-center justify-between rounded-xl border border-[#DEDAD0] bg-white px-4 py-3 text-left shadow-xs transition hover:border-[#D97757] dark:border-[#35332D] dark:bg-[#252420]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D97757]/15 text-[#D97757]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">{seg.artifact.title}</div>
                  <div className="text-xs text-[#737068] dark:text-[#9D9A90]">
                    Click to open {seg.artifact.type.toUpperCase()} preview
                  </div>
                </div>
              </div>
              <span className="rounded-lg bg-[#F3F1EC] px-2.5 py-1 text-xs font-medium text-[#525049] dark:bg-[#32302B] dark:text-[#D5D2C8]">
                Open
              </span>
            </button>
          );
        }

        return (
          <ReactMarkdown
            key={i}
            remarkPlugins={[remarkGfm]}
            components={{
              code({ className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || "");
                const codeStr = String(children).replace(/\n$/, "");
                const isBlock = Boolean(match) || codeStr.includes("\n");
                if (isBlock) {
                  return (
                    <CodeBlock
                      language={match ? match[1] : "text"}
                      code={codeStr}
                      onOpenArtifact={onOpenArtifact}
                    />
                  );
                }
                return (
                  <code
                    className="rounded bg-[#EDEBE4] px-1.5 py-0.5 font-mono text-[13px] dark:bg-[#2E2C27]"
                    {...props}
                  >
                    {children}
                  </code>
                );
              },
              p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
              ul: ({ children }) => (
                <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>
              ),
              ol: ({ children }) => (
                <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>
              ),
              a: ({ href, children }) => (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#D97757] underline underline-offset-2"
                >
                  {children}
                </a>
              ),
            }}
          >
            {seg.text}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}
