"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";

export type MotionOverlay = {
  id: string;
  start: number;
  end: number;
  headline: string;
  subtext?: string;
  badge?: string;
  position: "top" | "center" | "lower-third";
  style: "hook-card" | "lower-third" | "neon-pill";
};

type AspectMode = "9:16" | "1:1" | "16:9";
type CameraMotion = "static" | "zoom" | "pan" | "pulse";
type ColorGrade = "original" | "cinematic" | "neon" | "clean";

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

const MOTION_DIRECTOR_PROMPT = `You are Claude Cowork Motion Graphics Director.
The user uploaded a video of duration DURATION_SEC seconds and wants it edited with motion graphics.
Return ONLY valid JSON (no markdown, no explanation) matching this schema:
{
  "muteOriginal": true,
  "aspect": "9:16",
  "cameraMotion": "zoom",
  "colorGrade": "cinematic",
  "accentColor": "#D97757",
  "showProgressBar": true,
  "overlays": [
    {
      "start": 0,
      "end": 3,
      "headline": "WAIT FOR THIS",
      "subtext": "Pro breakdown inside",
      "badge": "WATCH",
      "position": "top",
      "style": "hook-card"
    },
    {
      "start": 3,
      "end": 7,
      "headline": "KEY FEATURE",
      "subtext": "Clean animated lower third",
      "badge": "PRO",
      "position": "lower-third",
      "style": "lower-third"
    }
  ]
}
Keep headlines 2-5 punchy words, valid timestamps inside 0..DURATION_SEC, and choose aspect ("9:16", "1:1", or "16:9"), cameraMotion ("static", "zoom", "pan", or "pulse"), and colorGrade ("original", "cinematic", "neon", or "clean").`;

function getDimensions(aspect: AspectMode) {
  if (aspect === "16:9") return { width: 1280, height: 720 };
  if (aspect === "1:1") return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

function drawEditedFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
  opts: {
    time: number;
    duration: number;
    cameraMotion: CameraMotion;
    colorGrade: ColorGrade;
    accentColor: string;
    showProgressBar: boolean;
    overlays: MotionOverlay[];
  }
) {
  const { time, duration, cameraMotion, colorGrade, accentColor, showProgressBar, overlays } = opts;

  ctx.save();
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, width, height);

  if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // Color grade filter
    if (colorGrade === "cinematic") {
      ctx.filter = "contrast(1.12) saturate(1.15) brightness(0.96)";
    } else if (colorGrade === "neon") {
      ctx.filter = "contrast(1.18) saturate(1.35) brightness(1.02)";
    } else if (colorGrade === "clean") {
      ctx.filter = "contrast(1.06) brightness(1.04) saturate(1.05)";
    } else {
      ctx.filter = "none";
    }

    // Blurred backdrop fill so aspect conversion looks studio-grade
    const coverScale = Math.max(width / vw, height / vh);
    const bgW = vw * coverScale;
    const bgH = vh * coverScale;
    ctx.save();
    ctx.filter = "blur(28px) brightness(0.45)";
    ctx.drawImage(video, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
    ctx.restore();

    // Foreground sharp video with camera motion
    const fitScale = Math.min(width / vw, height / vh);
    const prog = duration > 0 ? Math.min(1, time / duration) : 0;
    let zoom = 1;
    let panX = 0;
    if (cameraMotion === "zoom") {
      zoom = 1 + 0.14 * Math.sin(prog * Math.PI);
    } else if (cameraMotion === "pan") {
      zoom = 1.1;
      panX = Math.sin(time * 0.7) * 28;
    } else if (cameraMotion === "pulse") {
      zoom = 1.03 + 0.03 * Math.abs(Math.sin(time * 3.1));
    }

    const drawW = vw * fitScale * zoom;
    const drawH = vh * fitScale * zoom;
    ctx.drawImage(
      video,
      (width - drawW) / 2 + panX,
      (height - drawH) / 2,
      drawW,
      drawH
    );
    ctx.filter = "none";
  }

  // Subtle vignette
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    width * 0.3,
    width / 2,
    height / 2,
    width * 0.85
  );
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Motion Graphics Overlays
  for (const ov of overlays) {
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
      const boxW = Math.min(width * 0.82, 760);
      const boxH = 112;
      const x = width * 0.08;
      const y = yAnchor - boxH / 2 + slideOffset;

      ctx.fillStyle = "rgba(15, 15, 20, 0.82)";
      ctx.strokeStyle = `${accentColor}AA`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 20);
      ctx.fill();
      ctx.stroke();

      // Left accent bar
      ctx.fillStyle = accentColor;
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

      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(x, y, pillW, pillH, 999);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ov.headline.toUpperCase(), width / 2, y + pillH / 2);
    } else {
      // hook-card
      const cardW = Math.min(width * 0.86, 820);
      const cardH = ov.subtext ? 156 : 116;
      const x = (width - cardW) / 2;
      const y = yAnchor - cardH / 2 + slideOffset;

      ctx.fillStyle = "rgba(12, 12, 16, 0.84)";
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, 24);
      ctx.fill();
      ctx.stroke();

      if (ov.badge) {
        ctx.font = `700 ${Math.round(width * 0.02)}px Inter, system-ui, sans-serif`;
        const bw = ctx.measureText(ov.badge.toUpperCase()).width + 32;
        ctx.fillStyle = accentColor;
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

  // Animated progress bar
  if (showProgressBar && duration > 0) {
    const prog = Math.min(1, time / duration);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(0, height - 10, width, 10);
    ctx.fillStyle = accentColor;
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
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>("");
  const [duration, setDuration] = useState<number>(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>("");

  const [prompt, setPrompt] = useState(
    initialPrompt ||
      "Original voice mute karo, 9:16 Reel banao, smooth zoom aur bold motion graphics hook titles lagao"
  );
  const [aiLoading, setAiLoading] = useState(false);

  const [muteOriginal, setMuteOriginal] = useState(true);
  const [aspect, setAspect] = useState<AspectMode>("9:16");
  const [cameraMotion, setCameraMotion] = useState<CameraMotion>("zoom");
  const [colorGrade, setColorGrade] = useState<ColorGrade>("cinematic");
  const [accentColor, setAccentColor] = useState("#D97757");
  const [showProgressBar, setShowProgressBar] = useState(true);
  const [overlays, setOverlays] = useState<MotionOverlay[]>([
    {
      id: "ov-1",
      start: 0,
      end: 3.5,
      headline: "WATCH THIS",
      subtext: "Edited with Claude Cowork",
      badge: "NEW",
      position: "top",
      style: "hook-card",
    },
  ]);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoAudioSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const customAudioSrcRef = useRef<MediaElementAudioSourceNode | null>(null);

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
    if (initialPrompt) {
      setPrompt(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  const dims = getDimensions(aspect);
  const maxAllowedSec = usage?.videoEditMaxSeconds ?? 120;

  // Render preview loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const render = () => {
      if (!exporting) {
        setCurrentTime(video.currentTime || 0);
        drawEditedFrame(ctx, video, dims.width, dims.height, {
          time: video.currentTime || 0,
          duration: duration || video.duration || 10,
          cameraMotion,
          colorGrade,
          accentColor,
          showProgressBar,
          overlays,
        });
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    dims.width,
    dims.height,
    duration,
    cameraMotion,
    colorGrade,
    accentColor,
    showProgressBar,
    overlays,
    exporting,
  ]);

  const handleVideoUpload = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      setErrorMsg(null);
      setVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setVideoName(file.name);
      setPlaying(false);
      setCurrentTime(0);
    },
    []
  );

  useEffect(() => {
    if (initialFile) {
      handleVideoUpload(initialFile);
      onClearInitialFile?.();
    }
  }, [initialFile, handleVideoUpload, onClearInitialFile]);

  const handleAudioUpload = (file: File | undefined) => {
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(file));
    setAudioName(file.name);
  };

  const handleTogglePlay = () => {
    const video = videoRef.current;
    const audio = audioRef.current;
    if (!video) return;

    if (video.paused) {
      video.muted = muteOriginal;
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

  const handleAiEditPlan = async () => {
    if (!prompt.trim() || aiLoading) return;
    setAiLoading(true);
    setErrorMsg(null);

    try {
      const dur = Math.max(5, Math.round(duration || 15));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: selectedModel,
          systemPrompt: MOTION_DIRECTOR_PROMPT.replace(/DURATION_SEC/g, String(dur)),
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) throw new Error("AI Motion Director is busy.");

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let fullText = "";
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
              if (p.text) fullText += p.text;
            } catch {
              // ignore
            }
          }
        }
      }

      const jsonMatch = fullText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("Could not parse AI motion timeline.");
      const parsed = JSON.parse(jsonMatch[0]) as {
        muteOriginal?: boolean;
        aspect?: AspectMode;
        cameraMotion?: CameraMotion;
        colorGrade?: ColorGrade;
        accentColor?: string;
        showProgressBar?: boolean;
        overlays?: Omit<MotionOverlay, "id">[];
      };

      if (typeof parsed.muteOriginal === "boolean") setMuteOriginal(parsed.muteOriginal);
      if (parsed.aspect === "9:16" || parsed.aspect === "1:1" || parsed.aspect === "16:9") {
        setAspect(parsed.aspect);
      }
      if (
        parsed.cameraMotion === "static" ||
        parsed.cameraMotion === "zoom" ||
        parsed.cameraMotion === "pan" ||
        parsed.cameraMotion === "pulse"
      ) {
        setCameraMotion(parsed.cameraMotion);
      }
      if (
        parsed.colorGrade === "original" ||
        parsed.colorGrade === "cinematic" ||
        parsed.colorGrade === "neon" ||
        parsed.colorGrade === "clean"
      ) {
        setColorGrade(parsed.colorGrade);
      }
      if (parsed.accentColor) setAccentColor(parsed.accentColor);
      if (typeof parsed.showProgressBar === "boolean") {
        setShowProgressBar(parsed.showProgressBar);
      }
      if (Array.isArray(parsed.overlays) && parsed.overlays.length > 0) {
        setOverlays(
          parsed.overlays.map((o, idx) => ({
            id: `ai-${Date.now()}-${idx}`,
            start: Number(o.start) || 0,
            end: Number(o.end) || 3,
            headline: o.headline || "HIGHLIGHT",
            subtext: o.subtext || "",
            badge: o.badge || "",
            position: o.position || "top",
            style: o.style || "hook-card",
          }))
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to apply AI edits.");
    } finally {
      setAiLoading(false);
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
      // Check & record server quota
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
      video.currentTime = 0;
      video.muted = muteOriginal;
      await new Promise<void>((r) => {
        video.onseeked = () => r();
        setTimeout(r, 300);
      });

      const stream = canvas.captureStream(30);

      // Attach replacement audio, OR original video audio when muteOriginal is false
      if (audioUrl && audioRef.current) {
        try {
          const audioEl = audioRef.current;
          audioEl.currentTime = 0;
          const actx = audioCtxRef.current || new AudioContext();
          audioCtxRef.current = actx;
          if (!customAudioSrcRef.current) {
            customAudioSrcRef.current = actx.createMediaElementSource(audioEl);
          }
          const dest = actx.createMediaStreamDestination();
          customAudioSrcRef.current.connect(dest);
          customAudioSrcRef.current.connect(actx.destination);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
          audioEl.play().catch(() => {});
        } catch {
          // Proceed video-only if audio capture fails
        }
      } else if (!muteOriginal) {
        try {
          const actx = audioCtxRef.current || new AudioContext();
          audioCtxRef.current = actx;
          if (!videoAudioSrcRef.current) {
            videoAudioSrcRef.current = actx.createMediaElementSource(video);
          }
          const dest = actx.createMediaStreamDestination();
          videoAudioSrcRef.current.connect(dest);
          videoAudioSrcRef.current.connect(actx.destination);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        } catch {
          // Proceed video-only if audio capture fails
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
          const t = video.currentTime || 0;
          drawEditedFrame(ctx, video, dims.width, dims.height, {
            time: t,
            duration: totalDur,
            cameraMotion,
            colorGrade,
            accentColor,
            showProgressBar,
            overlays,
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
      a.download = `cowork-edited-${videoName.replace(/\.[^.]+$/, "") || "video"}.${fileExt}`;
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
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-[#141416] text-[#F5F5F5]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A2E] bg-[#1A1A1D] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold">
                Cowork Video &amp; Motion Graphics Studio
              </h1>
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
            <p className="text-[11px] text-[#9A9AA0]">
              Upload your video · Mute/remove voice · Add AI motion graphics &amp; export
            </p>
          </div>
        </div>

        {usage?.planTier === "free" && onUpgradeClick && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="rounded-lg bg-[#D97757]/20 px-3 py-1.5 text-xs font-medium text-[#D97757] hover:bg-[#D97757]/30"
          >
            Upgrade for 5–15 min videos
          </button>
        )}
      </div>

      {/* Main Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-4 lg:col-span-5">
          {/* Upload Box */}
          <div className="rounded-2xl border border-[#2A2A2E] bg-[#1B1B1F] p-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#3A3A42] bg-[#141417] p-5 text-center transition hover:border-[#D97757]">
              <Upload className="mb-2 h-6 w-6 text-[#D97757]" />
              <span className="text-xs font-medium text-[#F5F5F5]">
                {videoName || "Upload Video (.mp4, .mov, .webm)"}
              </span>
              <span className="mt-1 text-[11px] text-[#9A9AA0]">
                Max {Math.round(maxAllowedSec / 60)} min on {usage?.planName || "Free"} plan
                {duration > 0 ? ` · Loaded ${duration.toFixed(1)}s` : ""}
              </span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => handleVideoUpload(e.target.files?.[0])}
              />
            </label>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMuteOriginal((m) => !m)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  muteOriginal
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-[#34343B] bg-[#222228] text-[#D4D4D8]"
                }`}
              >
                {muteOriginal ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                {muteOriginal ? "Original Voice Muted" : "Original Voice On"}
              </button>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#34343B] bg-[#222228] px-3 py-1.5 text-xs text-[#D4D4D8] hover:bg-[#2C2C34]">
                <Music className="h-3.5 w-3.5 text-[#D97757]" />
                <span>{audioName ? audioName.slice(0, 16) : "Add Voiceover / Music"}</span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => handleAudioUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          {/* AI Motion Director Prompt */}
          <div className="rounded-2xl border border-[#2A2A2E] bg-[#1B1B1F] p-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-[#D97757]" />
              AI Motion Graphics Director
            </div>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Voice mute karo, 9:16 Reel banao, zoom-in aur animated titles lagao..."
              className="w-full resize-none rounded-xl border border-[#2E2E34] bg-[#141417] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
            />
            <button
              type="button"
              onClick={handleAiEditPlan}
              disabled={aiLoading}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#D97757] py-2 text-xs font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
            >
              {aiLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {aiLoading ? "Generating Motion Graphics..." : "Apply AI Motion Graphics"}
            </button>
          </div>

          {/* Style Controls */}
          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#2A2A2E] bg-[#1B1B1F] p-4 text-xs">
            <div>
              <label className="mb-1 block text-[11px] text-[#9A9AA0]">Aspect Ratio</label>
              <select
                value={aspect}
                onChange={(e) => setAspect(e.target.value as AspectMode)}
                className="w-full rounded-lg border border-[#2E2E34] bg-[#141417] px-2.5 py-1.5 text-xs outline-none"
              >
                <option value="9:16">9:16 Reel (1080×1920)</option>
                <option value="1:1">1:1 Post (1080×1080)</option>
                <option value="16:9">16:9 YouTube (1280×720)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9A9AA0]">Camera Motion</label>
              <select
                value={cameraMotion}
                onChange={(e) => setCameraMotion(e.target.value as CameraMotion)}
                className="w-full rounded-lg border border-[#2E2E34] bg-[#141417] px-2.5 py-1.5 text-xs outline-none"
              >
                <option value="zoom">Smooth Zoom-In</option>
                <option value="pan">Dynamic Pan</option>
                <option value="pulse">Beat Pulse</option>
                <option value="static">Static</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9A9AA0]">Color Grade</label>
              <select
                value={colorGrade}
                onChange={(e) => setColorGrade(e.target.value as ColorGrade)}
                className="w-full rounded-lg border border-[#2E2E34] bg-[#141417] px-2.5 py-1.5 text-xs outline-none"
              >
                <option value="cinematic">Cinematic</option>
                <option value="neon">Neon Punch</option>
                <option value="clean">Clean Bright</option>
                <option value="original">Original</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9A9AA0]">Accent &amp; Bar</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border border-[#2E2E34] bg-transparent"
                />
                <label className="flex items-center gap-1.5 text-[11px] text-[#D4D4D8]">
                  <input
                    type="checkbox"
                    checked={showProgressBar}
                    onChange={(e) => setShowProgressBar(e.target.checked)}
                  />
                  Progress bar
                </label>
              </div>
            </div>
          </div>

          {/* Overlays Editor */}
          <div className="rounded-2xl border border-[#2A2A2E] bg-[#1B1B1F] p-4 text-xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">Motion Graphic Overlays ({overlays.length})</span>
              <button
                type="button"
                onClick={() =>
                  setOverlays((prev) => [
                    ...prev,
                    {
                      id: `ov-${Date.now()}`,
                      start: Math.floor(currentTime),
                      end: Math.floor(currentTime) + 3,
                      headline: "NEW CALLOUT",
                      subtext: "Animated motion overlay",
                      badge: "PRO",
                      position: "lower-third",
                      style: "lower-third",
                    },
                  ])
                }
                className="flex items-center gap-1 rounded-lg bg-[#2A2A32] px-2.5 py-1 text-[11px] hover:bg-[#34343E]"
              >
                <Plus className="h-3 w-3" /> Add Layer
              </button>
            </div>
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {overlays.map((ov) => (
                <div
                  key={ov.id}
                  className="space-y-1.5 rounded-xl border border-[#2E2E34] bg-[#141417] p-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      value={ov.headline}
                      onChange={(e) =>
                        setOverlays((prev) =>
                          prev.map((x) =>
                            x.id === ov.id ? { ...x, headline: e.target.value } : x
                          )
                        )
                      }
                      className="flex-1 rounded bg-[#1E1E24] px-2 py-1 text-xs outline-none"
                      placeholder="Headline"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setOverlays((prev) => prev.filter((x) => x.id !== ov.id))
                      }
                      className="text-[#9A9AA0] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <input
                      type="number"
                      step="0.5"
                      value={ov.start}
                      onChange={(e) =>
                        setOverlays((prev) =>
                          prev.map((x) =>
                            x.id === ov.id ? { ...x, start: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="w-14 rounded bg-[#1E1E24] px-1.5 py-0.5 outline-none"
                    />
                    <span>to</span>
                    <input
                      type="number"
                      step="0.5"
                      value={ov.end}
                      onChange={(e) =>
                        setOverlays((prev) =>
                          prev.map((x) =>
                            x.id === ov.id ? { ...x, end: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="w-14 rounded bg-[#1E1E24] px-1.5 py-0.5 outline-none"
                    />
                    <span>s</span>
                    <select
                      value={ov.style}
                      onChange={(e) =>
                        setOverlays((prev) =>
                          prev.map((x) =>
                            x.id === ov.id
                              ? { ...x, style: e.target.value as MotionOverlay["style"] }
                              : x
                          )
                        )
                      }
                      className="rounded bg-[#1E1E24] px-1.5 py-0.5 outline-none"
                    >
                      <option value="hook-card">Hook Card</option>
                      <option value="lower-third">Lower Third</option>
                      <option value="neon-pill">Neon Pill</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Live Preview & Export */}
        <div className="flex flex-col rounded-2xl border border-[#2A2A2E] bg-[#1B1B1F] p-4 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">
              Live Motion Preview ({dims.width}×{dims.height})
            </span>
            <span className="text-[11px] text-[#9A9AA0]">
              {currentTime.toFixed(1)}s / {(duration || 0).toFixed(1)}s
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center rounded-xl border border-[#2A2A2E] bg-[#0B0B0D] p-3">
            {videoUrl ? (
              <canvas
                ref={canvasRef}
                width={dims.width}
                height={dims.height}
                className={`rounded-lg shadow-xl ${
                  aspect === "9:16"
                    ? "max-h-[460px] w-auto"
                    : aspect === "1:1"
                      ? "max-h-[400px] w-auto"
                      : "max-h-[380px] w-full object-contain"
                }`}
              />
            ) : (
              <div className="py-16 text-center text-xs text-[#7A7A85]">
                Upload a video on the left to preview motion graphics &amp; export.
              </div>
            )}
          </div>

          {/* Media elements (1x1 opacity-0 instead of display:none so mobile browsers decode frames) */}
          {videoUrl && (
            <video
              ref={videoRef}
              src={videoUrl}
              muted={muteOriginal}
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
            <p className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-400">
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
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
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
