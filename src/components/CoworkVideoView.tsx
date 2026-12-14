"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Upload,
} from "lucide-react";

type AspectMode = "9:16" | "1:1" | "16:9";
type CameraMotion = "static" | "zoom" | "pan" | "pulse";
type ColorGrade =
  | "original"
  | "cinematic"
  | "neon"
  | "clean"
  | "retro"
  | "noir"
  | "moody";
type CapCutEffect =
  | "none"
  | "beat-zoom"
  | "shake"
  | "glitch"
  | "flash"
  | "film-grain";
type AudioMode = "mute" | "clean" | "keep";

type MotionOverlay = {
  start: number;
  end: number;
  headline: string;
  subtext?: string;
  badge?: string;
  position: "top" | "center" | "lower-third";
  style: "hook-card" | "lower-third" | "neon-pill";
};

type TimeSegment = { start: number; end: number };

type EditPlan = {
  aspect: AspectMode;
  colorGrade: ColorGrade;
  cameraMotion: CameraMotion;
  effect: CapCutEffect;
  audioMode: AudioMode;
  autoCutSilence: boolean;
  accentColor: string;
  showProgressBar: boolean;
  captionsText: string;
  overlays: MotionOverlay[];
};

type ChatItem = {
  id: string;
  role: "user" | "assistant";
  text: string;
  quickChips?: Array<{ label: string; prompt: string }>;
};

type UsageData = {
  planTier?: string;
  planName?: string;
  videoEditsUsed?: number;
  videoEditsLimit?: number;
  videoEditMaxSeconds?: number;
};

type Props = {
  selectedModel: string;
  initialPrompt?: string;
  initialFile?: File | null;
  onClearInitialPrompt?: () => void;
  onClearInitialFile?: () => void;
  onUpgradeClick?: () => void;
};

const DIRECTOR_SYSTEM_PROMPT = `You are Claude Cowork — an expert CapCut-style AI Video Editor & Motion Graphics Director.
The user uploaded a video (duration: DURATION_SEC seconds) and is chatting with you in English or Roman Urdu.
If the user's request is vague or missing preferences (e.g., first message "edit this video"), ask 2-3 friendly short questions (color theme, CapCut effect like beat-zoom/shake/glitch, captions script, mute/noise clean, auto-cut silent scenes, 9:16 Reel vs 16:9 YouTube) and DO NOT output <video_edit> yet.
Once you know what they want (or if they gave clear instructions), reply warmly in their language explaining the exact edits you applied, AND include ONE <video_edit>{...}</video_edit> JSON block:
<video_edit>
{
  "aspect": "9:16",
  "colorGrade": "cinematic",
  "cameraMotion": "zoom",
  "effect": "beat-zoom",
  "audioMode": "clean",
  "autoCutSilence": true,
  "accentColor": "#D97757",
  "showProgressBar": true,
  "captionsText": "",
  "overlays": [
    {"start": 0, "end": 3.5, "headline": "HOOK TITLE", "subtext": "Short crisp subtitle", "badge": "WATCH", "position": "top", "style": "hook-card"},
    {"start": 4, "end": 8, "headline": "KEY POINT", "subtext": "Clean animated lower third", "badge": "PRO", "position": "lower-third", "style": "lower-third"}
  ]
}
</video_edit>
Allowed: aspect ("9:16"|"1:1"|"16:9"), colorGrade ("original"|"cinematic"|"neon"|"clean"|"retro"|"noir"|"moody"), cameraMotion ("static"|"zoom"|"pan"|"pulse"), effect ("none"|"beat-zoom"|"shake"|"glitch"|"flash"|"film-grain"), audioMode ("mute"|"clean"|"keep"), autoCutSilence (boolean). Keep headlines 2-5 words and timestamps inside 0..DURATION_SEC.`;

function getDimensions(aspect: AspectMode) {
  if (aspect === "16:9") return { width: 1280, height: 720 };
  if (aspect === "1:1") return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

async function detectActiveSegments(file: File, totalDuration: number): Promise<TimeSegment[]> {
  if (!totalDuration || totalDuration < 2) {
    return [{ start: 0, end: totalDuration || 10 }];
  }
  try {
    const buf = await file.arrayBuffer();
    const ctx = new AudioContext();
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    const channel = decoded.getChannelData(0);
    const sampleRate = decoded.sampleRate;
    const winSec = 0.25;
    const winSamples = Math.floor(sampleRate * winSec);
    const threshold = 0.015;

    const windows: Array<{ start: number; end: number; loud: boolean }> = [];
    for (let i = 0; i < channel.length; i += winSamples) {
      let sum = 0;
      const endIdx = Math.min(channel.length, i + winSamples);
      for (let j = i; j < endIdx; j++) {
        sum += channel[j] * channel[j];
      }
      const rms = Math.sqrt(sum / Math.max(1, endIdx - i));
      windows.push({
        start: i / sampleRate,
        end: endIdx / sampleRate,
        loud: rms >= threshold,
      });
    }
    await ctx.close().catch(() => {});

    // Merge loud regions (keep short <0.7s pauses for natural pacing, cut long dead gaps)
    const segments: TimeSegment[] = [];
    let cur: TimeSegment | null = null;
    for (const w of windows) {
      if (w.loud) {
        if (!cur) {
          cur = { start: Math.max(0, w.start - 0.15), end: w.end };
        } else if (w.start - cur.end <= 0.75) {
          cur.end = w.end;
        } else {
          segments.push(cur);
          cur = { start: Math.max(0, w.start - 0.15), end: w.end };
        }
      }
    }
    if (cur) segments.push(cur);

    if (segments.length === 0) {
      return [{ start: 0, end: totalDuration }];
    }
    return segments;
  } catch {
    return [{ start: 0, end: totalDuration }];
  }
}

function drawEditedFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
  opts: {
    time: number;
    duration: number;
    plan: EditPlan;
  }
) {
  const { time, duration, plan } = opts;
  ctx.save();
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, width, height);

  if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    if (plan.colorGrade === "cinematic") {
      ctx.filter = "contrast(1.14) saturate(1.18) brightness(0.97)";
    } else if (plan.colorGrade === "neon") {
      ctx.filter = "contrast(1.22) saturate(1.42) brightness(1.03)";
    } else if (plan.colorGrade === "clean") {
      ctx.filter = "contrast(1.08) brightness(1.06) saturate(1.08)";
    } else if (plan.colorGrade === "retro") {
      ctx.filter = "contrast(1.1) sepia(0.26) saturate(1.12)";
    } else if (plan.colorGrade === "noir") {
      ctx.filter = "grayscale(1) contrast(1.32) brightness(0.96)";
    } else if (plan.colorGrade === "moody") {
      ctx.filter = "contrast(1.2) saturate(0.82) brightness(0.88)";
    } else {
      ctx.filter = "none";
    }

    const coverScale = Math.max(width / vw, height / vh);
    const bgW = vw * coverScale;
    const bgH = vh * coverScale;
    ctx.save();
    ctx.filter = "blur(28px) brightness(0.42)";
    ctx.drawImage(video, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
    ctx.restore();

    const fitScale = Math.min(width / vw, height / vh);
    const prog = duration > 0 ? Math.min(1, time / duration) : 0;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    if (plan.cameraMotion === "zoom") {
      zoom = 1 + 0.14 * Math.sin(prog * Math.PI);
    } else if (plan.cameraMotion === "pan") {
      zoom = 1.1;
      panX = Math.sin(time * 0.7) * 28;
    } else if (plan.cameraMotion === "pulse") {
      zoom = 1.03 + 0.03 * Math.abs(Math.sin(time * 3.1));
    }

    // CapCut Effects
    if (plan.effect === "beat-zoom") {
      const beatPhase = (time * 1.4) % 1;
      zoom += Math.pow(1 - beatPhase, 3) * 0.12;
    } else if (plan.effect === "shake") {
      zoom = Math.max(zoom, 1.06);
      panX += Math.sin(time * 27) * 9;
      panY += Math.cos(time * 23) * 7;
    } else if (plan.effect === "glitch" && Math.sin(time * 11) > 0.85) {
      panX += (Math.sin(time * 90) > 0 ? 1 : -1) * 18;
    }

    const drawW = vw * fitScale * zoom;
    const drawH = vh * fitScale * zoom;
    ctx.drawImage(
      video,
      (width - drawW) / 2 + panX,
      (height - drawH) / 2 + panY,
      drawW,
      drawH
    );

    if (plan.effect === "glitch" && Math.sin(time * 11) > 0.85) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#FF0055";
      ctx.fillRect(0, ((time * 320) % height), width, 16);
      ctx.fillStyle = "#00F0FF";
      ctx.fillRect(0, ((time * 540 + 180) % height), width, 10);
      ctx.restore();
    } else if (plan.effect === "flash") {
      const beatFlash = (time * 0.8) % 1;
      if (beatFlash < 0.09) {
        ctx.fillStyle = `rgba(255,255,255,${(1 - beatFlash / 0.09) * 0.45})`;
        ctx.fillRect(0, 0, width, height);
      }
    } else if (plan.effect === "film-grain") {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      for (let g = 0; g < 18; g++) {
        const gx = ((Math.sin(time * 43 + g * 19) + 1) * 0.5) * width;
        const gy = ((Math.cos(time * 37 + g * 29) + 1) * 0.5) * height;
        ctx.fillRect(gx, gy, 3, 3);
      }
      ctx.restore();
    }
    ctx.filter = "none";
  }

  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    width * 0.3,
    width / 2,
    height / 2,
    width * 0.85
  );
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(0,0,0,0.4)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  for (const ov of plan.overlays) {
    if (time < ov.start || time > ov.end) continue;
    const localT = time - ov.start;
    const ease = 1 - Math.pow(1 - Math.min(1, localT / 0.35), 3);

    ctx.save();
    ctx.globalAlpha = ease;
    const yAnchor =
      ov.position === "top"
        ? height * 0.15
        : ov.position === "center"
          ? height * 0.5
          : height * 0.82;
    const slideOffset = (1 - ease) * 32;

    if (ov.style === "lower-third") {
      const boxW = Math.min(width * 0.84, 780);
      const boxH = 112;
      const x = width * 0.08;
      const y = yAnchor - boxH / 2 + slideOffset;
      ctx.fillStyle = "rgba(15, 15, 20, 0.84)";
      ctx.strokeStyle = `${plan.accentColor}AA`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = plan.accentColor;
      ctx.beginPath();
      ctx.roundRect(x + 14, y + 18, 8, boxH - 36, 4);
      ctx.fill();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `800 ${Math.round(width * 0.036)}px Inter, system-ui, sans-serif`;
      ctx.fillText(ov.headline, x + 38, y + (ov.subtext ? 40 : boxH / 2));
      if (ov.subtext) {
        ctx.fillStyle = "#D4D4D8";
        ctx.font = `500 ${Math.round(width * 0.024)}px Inter, system-ui, sans-serif`;
        ctx.fillText(ov.subtext, x + 38, y + 78);
      }
    } else if (ov.style === "neon-pill") {
      ctx.font = `800 ${Math.round(width * 0.038)}px Inter, system-ui, sans-serif`;
      const tw = ctx.measureText(ov.headline.toUpperCase()).width;
      const pillW = Math.min(width * 0.88, tw + 80);
      const pillH = 74;
      const x = (width - pillW) / 2;
      const y = yAnchor - pillH / 2 + slideOffset;
      ctx.fillStyle = plan.accentColor;
      ctx.beginPath();
      ctx.roundRect(x, y, pillW, pillH, 999);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ov.headline.toUpperCase(), width / 2, y + pillH / 2);
    } else {
      const cardW = Math.min(width * 0.86, 820);
      const cardH = ov.subtext ? 156 : 116;
      const x = (width - cardW) / 2;
      const y = yAnchor - cardH / 2 + slideOffset;
      ctx.fillStyle = "rgba(12, 12, 16, 0.86)";
      ctx.strokeStyle = plan.accentColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, 24);
      ctx.fill();
      ctx.stroke();

      if (ov.badge) {
        ctx.font = `700 ${Math.round(width * 0.02)}px Inter, system-ui, sans-serif`;
        const bw = ctx.measureText(ov.badge.toUpperCase()).width + 32;
        ctx.fillStyle = plan.accentColor;
        ctx.beginPath();
        ctx.roundRect(width / 2 - bw / 2, y - 16, bw, 32, 999);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ov.badge.toUpperCase(), width / 2, y);
      }

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 ${Math.round(width * 0.044)}px Inter, system-ui, sans-serif`;
      ctx.fillText(ov.headline, width / 2, y + (ov.subtext ? 58 : cardH / 2));
      if (ov.subtext) {
        ctx.fillStyle = "#D4D4D8";
        ctx.font = `500 ${Math.round(width * 0.026)}px Inter, system-ui, sans-serif`;
        ctx.fillText(ov.subtext, width / 2, y + 112);
      }
    }
    ctx.restore();
  }

  // Hormozi / CapCut Animated Word-by-Word Captions
  if (plan.captionsText && plan.captionsText.trim() && duration > 0) {
    const words = plan.captionsText.trim().split(/\s+/);
    if (words.length > 0) {
      const wordsPerSec = Math.max(1.2, words.length / Math.max(2, duration));
      const activeIdx = Math.min(words.length - 1, Math.floor(time * wordsPerSec));
      const groupStart = Math.floor(activeIdx / 3) * 3;
      const group = words.slice(groupStart, groupStart + 3);
      const activeInGroup = activeIdx - groupStart;

      ctx.save();
      const fontSize = Math.round(width * 0.056);
      ctx.font = `900 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      const totalWidths = group.map((w) => ctx.measureText(w.toUpperCase()).width);
      const gap = Math.round(width * 0.022);
      const rowWidth =
        totalWidths.reduce((a, b) => a + b, 0) + gap * Math.max(0, group.length - 1);
      let curX = (width - rowWidth) / 2;
      const capY = height * 0.72;

      for (let gi = 0; gi < group.length; gi++) {
        const word = group[gi].toUpperCase();
        const w = totalWidths[gi];
        const isActive = gi === activeInGroup;
        ctx.save();
        ctx.translate(curX + w / 2, capY);
        if (isActive) ctx.scale(1.12, 1.12);
        ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.18));
        ctx.strokeStyle = "rgba(0,0,0,0.92)";
        ctx.lineJoin = "round";
        ctx.textAlign = "center";
        ctx.strokeText(word, 0, 0);
        ctx.fillStyle = isActive ? "#FACC15" : "#FFFFFF";
        ctx.fillText(word, 0, 0);
        ctx.restore();
        curX += w + gap;
      }
      ctx.restore();
    }
  }

  if (plan.showProgressBar && duration > 0) {
    const prog = Math.min(1, time / duration);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(0, height - 10, width, 10);
    ctx.fillStyle = plan.accentColor;
    ctx.fillRect(0, height - 10, width * prog, 10);
  }

  ctx.restore();
}

export function CoworkVideoView({
  selectedModel,
  initialPrompt,
  initialFile,
  onClearInitialPrompt,
  onClearInitialFile,
  onUpgradeClick,
}: Props) {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "preview">("chat");

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState("");
  const [duration, setDuration] = useState(0);
  const [activeSegments, setActiveSegments] = useState<TimeSegment[]>([]);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState("");

  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceScript, setVoiceScript] = useState("");
  const [voiceGenerating, setVoiceGenerating] = useState(false);

  const [plan, setPlan] = useState<EditPlan>({
    aspect: "9:16",
    colorGrade: "cinematic",
    cameraMotion: "zoom",
    effect: "none",
    audioMode: "clean",
    autoCutSilence: false,
    accentColor: "#D97757",
    showProgressBar: true,
    captionsText: "",
    overlays: [],
  });

  const [chatMessages, setChatMessages] = useState<ChatItem[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Salam! Apni video upload karein aur mujhe batayein kaise edit karni hai — main khud color theme, noise clean/mute, bekaar silent scenes cut aur motion graphics laga dunga.",
    },
  ]);
  const [input, setInput] = useState(initialPrompt || "");
  const [aiLoading, setAiLoading] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const customSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadUsage = useCallback(() => {
    fetch("/api/usage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setUsage(d);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadUsage();
  }, [loadUsage]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  const handleVideoUpload = useCallback((file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setVideoFile(file);
    setVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setVideoName(file.name);
    setPlaying(false);
    setCurrentTime(0);
    setActiveSegments([]);
    setChatMessages((prev) => [
      ...prev,
      {
        id: `up-${Date.now()}`,
        role: "assistant",
        text: `Video "${file.name}" load ho gayi hai! Batayein main is par kya edits lagaaun?\n• Color theme kaunsa rakhun (Cinematic Dark, Neon, Clean Bright)?\n• Voice mute karni hai ya background noise saaf karun?\n• Bekaar silent scenes auto-cut karun aur 9:16 Reel / 16:9 YouTube banau?`,
        quickChips: [
          {
            label: "9:16 Reel · Mute · Cut Silence · Neon",
            prompt:
              "Isay 9:16 Reel banao, original voice mute karo, bekaar silent scenes auto-cut karo, neon color theme aur bold motion graphics lagao.",
          },
          {
            label: "16:9 YouTube · Clean Noise · Cinematic",
            prompt:
              "16:9 YouTube format rakhna, background noise clean karo, silent gaps cut karo, cinematic color grade aur lower-third motion graphics lagao.",
          },
          {
            label: "1:1 Post · Keep Voice · Smooth Zoom",
            prompt:
              "1:1 Square post banao, clean bright color theme, smooth zoom aur hook title motion graphics lagao.",
          },
        ],
      },
    ]);
  }, []);

  useEffect(() => {
    if (initialFile) {
      handleVideoUpload(initialFile);
      onClearInitialFile?.();
    }
  }, [initialFile, handleVideoUpload, onClearInitialFile]);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  const dims = getDimensions(plan.aspect);
  const maxAllowedSec = usage?.videoEditMaxSeconds ?? 60;

  // Live preview + auto-cut silence skip
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const tick = () => {
      if (!exporting) {
        const t = video.currentTime || 0;
        if (
          playing &&
          plan.autoCutSilence &&
          activeSegments.length > 0 &&
          !video.paused
        ) {
          const inSeg = activeSegments.some((s) => t >= s.start && t <= s.end);
          if (!inSeg) {
            const nextSeg = activeSegments.find((s) => s.start > t);
            if (nextSeg) {
              video.currentTime = nextSeg.start;
            } else {
              video.pause();
              setPlaying(false);
            }
          }
        }
        setCurrentTime(video.currentTime || 0);
        drawEditedFrame(ctx, video, dims.width, dims.height, {
          time: video.currentTime || 0,
          duration: duration || video.duration || 10,
          plan,
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activeSegments, dims.height, dims.width, duration, exporting, plan, playing]);

  const handleSendChat = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || aiLoading) return;

    if (!overrideText) setInput("");
    setErrorMsg(null);
    const userItem: ChatItem = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    const nextHistory = [...chatMessages, userItem];
    setChatMessages(nextHistory);
    setAiLoading(true);

    try {
      const dur = Math.max(5, Math.round(duration || 15));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: selectedModel,
          systemPrompt: DIRECTOR_SYSTEM_PROMPT.replace(/DURATION_SEC/g, String(dur)),
          messages: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            content: m.text,
          })),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to contact AI Video Director.");
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let fullReply = "";
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const p = JSON.parse(raw) as { text?: string };
              if (p.text) fullReply += p.text;
            } catch {
              // ignore
            }
          }
        }
      }

      const editMatch = fullReply.match(/<video_edit>([\s\S]*?)<\/video_edit>/i);
      const cleanReply = fullReply
        .replace(/<video_edit>[\s\S]*?<\/video_edit>/gi, "")
        .trim();

      if (editMatch) {
        try {
          const parsed = JSON.parse(editMatch[1].trim()) as Partial<EditPlan>;
          const nextPlan: EditPlan = {
            aspect: parsed.aspect || plan.aspect,
            colorGrade: parsed.colorGrade || plan.colorGrade,
            cameraMotion: parsed.cameraMotion || plan.cameraMotion,
            effect: parsed.effect || plan.effect,
            audioMode: parsed.audioMode || plan.audioMode,
            autoCutSilence:
              typeof parsed.autoCutSilence === "boolean"
                ? parsed.autoCutSilence
                : plan.autoCutSilence,
            accentColor: parsed.accentColor || plan.accentColor,
            showProgressBar:
              typeof parsed.showProgressBar === "boolean"
                ? parsed.showProgressBar
                : plan.showProgressBar,
            captionsText:
              typeof parsed.captionsText === "string"
                ? parsed.captionsText
                : plan.captionsText,
            overlays: Array.isArray(parsed.overlays) ? parsed.overlays : plan.overlays,
          };
          setPlan(nextPlan);

          if (nextPlan.autoCutSilence && videoFile) {
            const segs = await detectActiveSegments(videoFile, duration);
            setActiveSegments(segs);
          } else {
            setActiveSegments([]);
          }
        } catch {
          // keep previous plan if JSON failed
        }
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text:
            cleanReply ||
            "Edits apply kar diye hain! Right side par Play Preview daba kar dekh lein, aur Export par click karke download kar lein.",
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: err instanceof Error ? err.message : "Error applying edits.",
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const handleTogglePlay = () => {
    const video = videoRef.current;
    const audio = audioRef.current;
    if (!video) return;

    if (video.paused) {
      video.muted = plan.audioMode === "mute";
      if (plan.autoCutSilence && activeSegments.length > 0) {
        const cur = video.currentTime || 0;
        const inside = activeSegments.some((s) => cur >= s.start && cur <= s.end);
        if (!inside) video.currentTime = activeSegments[0].start;
      }
      video.play().catch(() => {});
      if (audio && audioUrl) {
        audio.currentTime = video.currentTime;
        audio.play().catch(() => {});
      }
      setPlaying(true);
    } else {
      video.pause();
      audio?.pause();
      setPlaying(false);
    }
  };

  const handleExportVideo = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !videoUrl || exporting) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setErrorMsg(null);
    const totalDur = duration || video.duration || 0;
    if (totalDur > maxAllowedSec) {
      setErrorMsg(
        `Video is ${Math.ceil(totalDur)}s long. Your ${usage?.planName || "Free"} plan supports up to ${Math.round(maxAllowedSec / 60)} min.`
      );
      return;
    }

    setExporting(true);
    setExportProgress(0);

    try {
      const quotaRes = await fetch("/api/cowork-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSeconds: totalDur }),
      });
      const quotaJson = (await quotaRes.json().catch(() => ({}))) as { error?: string };
      if (!quotaRes.ok) {
        throw new Error(quotaJson.error || "Cowork video edit quota reached.");
      }
      loadUsage();

      if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
        throw new Error("Video export requires Chrome, Edge, or a modern browser.");
      }

      video.pause();
      const startAt =
        plan.autoCutSilence && activeSegments.length > 0 ? activeSegments[0].start : 0;
      video.currentTime = startAt;
      video.muted = plan.audioMode === "mute";
      await new Promise<void>((r) => {
        video.onseeked = () => r();
        setTimeout(r, 300);
      });

      const stream = canvas.captureStream(30);

      if (audioUrl && audioRef.current) {
        try {
          const audioEl = audioRef.current;
          audioEl.currentTime = 0;
          const actx = audioCtxRef.current || new AudioContext();
          audioCtxRef.current = actx;
          if (!customSrcRef.current) {
            customSrcRef.current = actx.createMediaElementSource(audioEl);
          }
          const dest = actx.createMediaStreamDestination();
          customSrcRef.current.connect(dest);
          customSrcRef.current.connect(actx.destination);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
          audioEl.play().catch(() => {});
        } catch {
          // ignore
        }
      } else if (plan.audioMode !== "mute") {
        try {
          const actx = audioCtxRef.current || new AudioContext();
          audioCtxRef.current = actx;
          if (!videoSrcRef.current) {
            videoSrcRef.current = actx.createMediaElementSource(video);
          }
          const dest = actx.createMediaStreamDestination();
          if (plan.audioMode === "clean") {
            const hp = actx.createBiquadFilter();
            hp.type = "highpass";
            hp.frequency.value = 100;
            const lp = actx.createBiquadFilter();
            lp.type = "lowpass";
            lp.frequency.value = 7500;
            const comp = actx.createDynamicsCompressor();
            videoSrcRef.current.connect(hp);
            hp.connect(lp);
            lp.connect(comp);
            comp.connect(dest);
            comp.connect(actx.destination);
          } else {
            videoSrcRef.current.connect(dest);
            videoSrcRef.current.connect(actx.destination);
          }
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        } catch {
          // ignore
        }
      }

      const mimeType = MediaRecorder.isTypeSupported("video/mp4")
        ? "video/mp4"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm";
      const fileExt = mimeType.includes("mp4") ? "mp4" : "webm";

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      await video.play();

      await new Promise<void>((resolve) => {
        let raf = 0;
        const step = () => {
          let t = video.currentTime || 0;
          if (plan.autoCutSilence && activeSegments.length > 0) {
            const inSeg = activeSegments.some((s) => t >= s.start && t <= s.end);
            if (!inSeg) {
              const nextSeg = activeSegments.find((s) => s.start > t);
              if (nextSeg) {
                video.currentTime = nextSeg.start;
                t = nextSeg.start;
              } else {
                cancelAnimationFrame(raf);
                resolve();
                return;
              }
            }
          }

          drawEditedFrame(ctx, video, dims.width, dims.height, {
            time: t,
            duration: totalDur,
            plan,
          });
          setExportProgress(Math.min(99, Math.round((t / Math.max(1, totalDur)) * 100)));
          if (video.ended || t >= totalDur - 0.05) {
            cancelAnimationFrame(raf);
            resolve();
            return;
          }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      });

      video.pause();
      audioRef.current?.pause();
      recorder.stop();
      await stopped;
      setExportProgress(100);

      const blob = new Blob(chunks, { type: mimeType });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `cowork-${videoName.replace(/\.[^.]+$/, "") || "edited"}.${fileExt}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#141416] text-[#F5F5F5]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A2E] bg-[#1A1A1D] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold">Cowork AI Video Studio</h1>
              {usage && (
                <span className="rounded-full border border-[#34343B] bg-[#222228] px-2.5 py-0.5 text-[10px] font-medium text-[#D4D4D8]">
                  {usage.planName || "Free"} · Max{" "}
                  {Math.round((usage.videoEditMaxSeconds || 120) / 60)} min ·{" "}
                  {usage.videoEditsUsed ?? 0}/
                  {(usage.videoEditsLimit || 1) >= 9999
                    ? "∞"
                    : usage.videoEditsLimit || 1}{" "}
                  edits/day
                </span>
              )}
            </div>
            <p className="hidden text-[11px] text-[#9A9AA0] sm:block">
              Chat with Claude to auto-cut silence, clean/mute voice, grade colors &amp; add motion graphics
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[#2E2E34] bg-[#141416] p-0.5 text-[11px] lg:hidden">
            {(["chat", "preview"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setMobilePane(p)}
                className={`rounded-md px-2.5 py-1 capitalize ${
                  mobilePane === p
                    ? "bg-[#D97757] text-white"
                    : "text-[#A0A0A0]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {usage?.planTier === "free" && onUpgradeClick && (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="rounded-lg bg-[#D97757]/20 px-3 py-1.5 text-xs font-medium text-[#D97757] hover:bg-[#D97757]/30"
            >
              Upgrade
            </button>
          )}
        </div>
      </div>

      {/* 2-Pane Split: AI Chat Left | Live Preview Right */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: AI Chat */}
        <div
          className={`${
            mobilePane === "chat" ? "flex" : "hidden"
          } min-h-0 w-full flex-col border-r border-[#2A2A2E] bg-[#17171A] lg:flex lg:w-[400px]`}
        >
          {/* Active AI Edits Summary Bar */}
          {videoUrl && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#2A2A2E] bg-[#1D1D22] px-3 py-2 text-[10px] text-[#D4D4D8]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                <CheckCircle2 className="h-2.5 w-2.5" /> {plan.aspect}
              </span>
              <span className="rounded-full bg-[#2A2A32] px-2 py-0.5 capitalize">
                {plan.colorGrade}
              </span>
              <span className="rounded-full bg-[#2A2A32] px-2 py-0.5 capitalize">
                Audio: {plan.audioMode}
              </span>
              {plan.autoCutSilence && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#D97757]/20 px-2 py-0.5 text-[#D97757]">
                  <Scissors className="h-2.5 w-2.5" />{" "}
                  {activeSegments.length > 0
                    ? `${activeSegments.length} active clips`
                    : "Auto-cut"}
                </span>
              )}
              {plan.overlays.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#2A2A32] px-2 py-0.5">
                  <Sparkles className="h-2.5 w-2.5 text-[#D97757]" />{" "}
                  {plan.overlays.length} motion layers
                </span>
              )}
            </div>
          )}

          {/* Chat Thread */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {chatMessages.map((m) => (
              <div
                key={m.id}
                className={`whitespace-pre-wrap rounded-xl px-3 py-2.5 leading-relaxed ${
                  m.role === "user"
                    ? "ml-6 bg-[#2C2C32] text-[#F5F5F5]"
                    : "border border-[#2A2A2E] bg-[#1E1E22] text-[#D4D4D8]"
                }`}
              >
                {m.text}
                {m.quickChips && m.quickChips.length > 0 && (
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    {m.quickChips.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleSendChat(chip.prompt)}
                        className="rounded-lg border border-[#34343B] bg-[#25252B] px-2.5 py-1.5 text-left text-[11px] font-medium text-[#F5F5F5] transition hover:border-[#D97757] hover:bg-[#2E2E36]"
                      >
                        ✨ {chip.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {aiLoading && (
              <div className="flex items-center gap-2 rounded-xl border border-[#2A2A2E] bg-[#1E1E22] px-3 py-2.5 text-xs text-[#A0A0A0]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97757]" />
                Claude edits &amp; motion graphics prepare kar raha hai...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Upload + Prompt Bar */}
          <div className="border-t border-[#2A2A2E] p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#34343B] bg-[#222228] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F5F5] hover:border-[#D97757]">
                <Upload className="h-3.5 w-3.5 text-[#D97757]" />
                <span>{videoName ? videoName.slice(0, 18) : "Upload Video"}</span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleVideoUpload(e.target.files?.[0])}
                />
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#34343B] bg-[#222228] px-2.5 py-1.5 text-[11px] text-[#D4D4D8] hover:border-[#D97757]">
                <Music className="h-3.5 w-3.5 text-[#D97757]" />
                <span>{audioName ? audioName.slice(0, 14) : "Add Song/Audio"}</span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (audioUrl) URL.revokeObjectURL(audioUrl);
                    setAudioUrl(URL.createObjectURL(f));
                    setAudioName(f.name);
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setVoiceModalOpen((v) => !v)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  voiceModalOpen
                    ? "border-[#D97757] bg-[#D97757]/15 text-[#F3A68C]"
                    : "border-[#34343B] bg-[#222228] text-[#D4D4D8] hover:border-[#D97757]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D97757]" />
                <span>AI Voice + Captions</span>
              </button>
            </div>

            {voiceModalOpen && (
              <div className="mb-2.5 rounded-xl border border-[#34343B] bg-[#1D1D22] p-2.5 text-xs">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#BDBDBD]">
                  <span>Script for Google AI Voiceover + Hormozi Captions</span>
                  <button
                    type="button"
                    onClick={() => setVoiceModalOpen(false)}
                    className="text-[#8E8E96] hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={voiceScript}
                  onChange={(e) => setVoiceScript(e.target.value)}
                  placeholder="Apna script likhein (Urdu/English/Hindi) — voiceover + animated captions dono lag jayenge..."
                  className="mb-2 w-full resize-none rounded-lg border border-[#34343B] bg-[#141418] p-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={plan.effect}
                    onChange={(e) =>
                      setPlan((p) => ({ ...p, effect: e.target.value as CapCutEffect }))
                    }
                    className="rounded-lg border border-[#34343B] bg-[#141418] px-2 py-1 text-[11px] text-[#F5F5F5]"
                  >
                    <option value="none">Effect: None</option>
                    <option value="beat-zoom">Effect: Beat-Sync Zoom</option>
                    <option value="shake">Effect: Dynamic Shake</option>
                    <option value="glitch">Effect: RGB Glitch</option>
                    <option value="flash">Effect: Beat Flash</option>
                    <option value="film-grain">Effect: 35mm Film Grain</option>
                  </select>
                  <button
                    type="button"
                    disabled={voiceGenerating || !voiceScript.trim()}
                    onClick={async () => {
                      setVoiceGenerating(true);
                      setErrorMsg(null);
                      try {
                        const res = await fetch("/api/voice", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            text: voiceScript.trim(),
                            voice: "zephyr",
                            tone: "cheerful",
                            language: "auto",
                          }),
                        });
                        if (!res.ok) {
                          const err = await res.json().catch(() => ({}));
                          throw new Error(err.error || "Voice generation failed");
                        }
                        const blob = await res.blob();
                        if (audioUrl) URL.revokeObjectURL(audioUrl);
                        setAudioUrl(URL.createObjectURL(blob));
                        setAudioName("AI Voiceover.wav");
                        setPlan((p) => ({ ...p, captionsText: voiceScript.trim() }));
                        setVoiceModalOpen(false);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : "Voice generation failed"
                        );
                      } finally {
                        setVoiceGenerating(false);
                      }
                    }}
                    className="rounded-lg bg-[#D97757] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
                  >
                    {voiceGenerating ? "Generating..." : "Apply Voice + Captions"}
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex items-end gap-2 rounded-xl border border-[#34343B] bg-[#202025] p-2.5 focus-within:border-[#D97757]"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                placeholder="Claude ko batayein kya edit karna hai (color, noise, cut, motion graphics)..."
                className="min-w-0 flex-1 resize-none bg-transparent text-xs text-[#F5F5F5] placeholder-[#8E8E96] outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || aiLoading}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D97757] text-white disabled:opacity-40"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Right: Clean Live Preview */}
        <div
          className={`${
            mobilePane === "preview" ? "flex" : "hidden"
          } min-h-0 flex-1 flex-col bg-[#111113] p-4 lg:flex`}
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#A0A0A0]">
            <span>
              Live Preview ({dims.width}×{dims.height})
            </span>
            <span>
              {currentTime.toFixed(1)}s / {(duration || 0).toFixed(1)}s
            </span>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center rounded-2xl border border-[#2A2A2E] bg-[#09090B] p-3">
            {videoUrl ? (
              <canvas
                ref={canvasRef}
                width={dims.width}
                height={dims.height}
                className={`rounded-lg shadow-xl ${
                  plan.aspect === "9:16"
                    ? "max-h-full w-auto"
                    : plan.aspect === "1:1"
                      ? "max-h-full w-auto"
                      : "max-h-full w-full object-contain"
                }`}
              />
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center p-10 text-center">
                <Upload className="mb-3 h-8 w-8 text-[#D97757]" />
                <p className="text-sm font-medium text-[#F5F5F5]">
                  Upload your video to start AI editing
                </p>
                <p className="mt-1 text-xs text-[#9A9AA0]">
                  Max {Math.round(maxAllowedSec / 60)} min on{" "}
                  {usage?.planName || "Free"} plan (.mp4, .mov, .webm)
                </p>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleVideoUpload(e.target.files?.[0])}
                />
              </label>
            )}
          </div>

          {videoUrl && (
            <video
              ref={videoRef}
              src={videoUrl}
              muted={plan.audioMode === "mute"}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration || 0;
                setDuration(d);
                if (d > maxAllowedSec) {
                  setErrorMsg(
                    `Video is ${Math.ceil(d)}s long. Your ${usage?.planName || "Free"} plan max is ${Math.round(maxAllowedSec / 60)} min.`
                  );
                }
              }}
              onEnded={() => {
                setPlaying(false);
                audioRef.current?.pause();
              }}
              className="pointer-events-none absolute h-px w-px opacity-0"
            />
          )}
          {audioUrl && <audio ref={audioRef} src={audioUrl} className="hidden" />}

          {errorMsg && (
            <p className="mt-2 rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-400">
              {errorMsg}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!videoUrl || exporting}
                className="flex items-center gap-1.5 rounded-xl border border-[#34343B] bg-[#222228] px-3.5 py-2 text-xs font-medium hover:bg-[#2C2C34] disabled:opacity-40"
              >
                {playing ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {playing ? "Pause" : "Play Preview"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) videoRef.current.currentTime = 0;
                  if (audioRef.current) audioRef.current.currentTime = 0;
                  setCurrentTime(0);
                }}
                disabled={!videoUrl || exporting}
                className="flex items-center gap-1 rounded-xl border border-[#34343B] bg-[#222228] px-3 py-2 text-xs text-[#D4D4D8] hover:bg-[#2C2C34] disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportVideo}
              disabled={!videoUrl || exporting || duration > maxAllowedSec}
              className="flex items-center gap-1.5 rounded-xl bg-[#D97757] px-4 py-2 text-xs font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting
                ? `Rendering Video ${exportProgress}%...`
                : "Export Edited Video"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
