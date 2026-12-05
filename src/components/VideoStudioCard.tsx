"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Film, Pause, Play, RotateCcw, Sparkles } from "lucide-react";

export type VideoScene = {
  duration: number;
  headline: string;
  subtext?: string;
  badge?: string;
  bg?: string;
  accent?: string;
  motion?: "zoom" | "slide" | "pulse" | "reveal";
};

export type VideoStoryboard = {
  title: string;
  aspect?: "9:16" | "1:1" | "16:9";
  style?: "neon" | "shotcraft" | "whiteboard" | "chalkboard" | "retro";
  scenes: VideoScene[];
};

const STYLE_LABELS: Record<NonNullable<VideoStoryboard["style"]>, string> = {
  neon: "Lemo Neon Reel",
  shotcraft: "Video Shotcraft",
  whiteboard: "Whiteboard Explainer",
  chalkboard: "Chalkboard",
  retro: "Retro Cinema",
};

function getCanvasSize(aspect: NonNullable<VideoStoryboard["aspect"]>) {
  if (aspect === "16:9") return { width: 1280, height: 720 };
  if (aspect === "1:1") return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  storyboard: VideoStoryboard,
  style: NonNullable<VideoStoryboard["style"]>,
  elapsed: number
) {
  const scenes = storyboard.scenes.length > 0 ? storyboard.scenes : [
    { duration: 4, headline: storyboard.title || "Promo Video", subtext: "Created with Claude Video Studio" }
  ];

  let acc = 0;
  let scene = scenes[0];
  let sceneElapsed = 0;
  let sceneIndex = 0;

  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(1.5, Number(scenes[i].duration) || 3.5);
    if (elapsed <= acc + dur || i === scenes.length - 1) {
      scene = scenes[i];
      sceneElapsed = Math.max(0, elapsed - acc);
      sceneIndex = i;
      break;
    }
    acc += dur;
  }

  const dur = Math.max(1.5, Number(scene.duration) || 3.5);
  const p = Math.min(1, sceneElapsed / dur);
  const ease = 1 - Math.pow(1 - Math.min(1, p * 2.2), 3);

  const isLight = style === "whiteboard";
  const bg =
    scene.bg ||
    (style === "whiteboard"
      ? "#F8F7F4"
      : style === "chalkboard"
        ? "#162620"
        : style === "retro"
          ? "#1E1612"
          : style === "shotcraft"
            ? "#0B0C10"
            : "#09090D");
  const accent =
    scene.accent ||
    (style === "whiteboard"
      ? "#D97757"
      : style === "chalkboard"
        ? "#F4D06F"
        : style === "retro"
          ? "#F59E0B"
          : style === "shotcraft"
            ? "#60A5FA"
            : "#22C55E");

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Background ambient glow / texture
  if (style === "neon" || style === "shotcraft") {
    const grad = ctx.createRadialGradient(
      width * (0.5 + 0.15 * Math.sin(elapsed * 1.1)),
      height * (0.42 + 0.08 * Math.cos(elapsed * 0.9)),
      40,
      width * 0.5,
      height * 0.45,
      width * 0.85
    );
    grad.addColorStop(0, `${accent}40`);
    grad.addColorStop(0.55, `${accent}12`);
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Floating particles
    for (let i = 0; i < 24; i++) {
      const px = ((Math.sin(i * 73.1 + elapsed * 0.4) + 1) * 0.5) * width;
      const py = ((Math.cos(i * 41.7 + elapsed * 0.55) + 1) * 0.5) * height;
      const r = 2 + (i % 4) * 1.5;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? `${accent}66` : "rgba(255,255,255,0.22)";
      ctx.fill();
    }
  } else if (style === "whiteboard") {
    ctx.strokeStyle = "rgba(0,0,0,0.04)";
    ctx.lineWidth = 2;
    const step = 48;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (style === "chalkboard") {
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 6;
    ctx.strokeRect(36, 36, width - 72, height - 72);
  } else if (style === "retro") {
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let y = 0; y < height; y += 6) {
      ctx.fillRect(0, y, width, 2);
    }
  }

  // Shotcraft 2.5D card frame
  const cx = width / 2;
  const cy = height / 2;
  const scale =
    scene.motion === "zoom"
      ? 0.94 + 0.08 * ease
      : scene.motion === "pulse"
        ? 1 + 0.02 * Math.sin(elapsed * 4)
        : 0.96 + 0.04 * ease;
  const slideY = scene.motion === "slide" ? (1 - ease) * 70 : (1 - ease) * 35;

  ctx.translate(cx, cy + slideY);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, ease * 1.15);

  if (style === "shotcraft") {
    const cardW = width * 0.84;
    const cardH = height * 0.56;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 36);
    ctx.fill();
    ctx.stroke();
  }

  // Badge pill
  if (scene.badge) {
    ctx.font = `700 ${Math.round(width * 0.026)}px Inter, system-ui, sans-serif`;
    const badgeW = ctx.measureText(scene.badge.toUpperCase()).width + 48;
    const badgeH = Math.round(width * 0.056);
    const badgeY = -height * 0.16;
    ctx.fillStyle = `${accent}26`;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLight ? accent : "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(scene.badge.toUpperCase(), 0, badgeY);
  }

  // Headline
  const headSize = Math.round(width * 0.068);
  ctx.font = `800 ${headSize}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = isLight ? "#18181B" : "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const headLines = wrapLines(ctx, scene.headline || storyboard.title, width * 0.78);
  const lineH = headSize * 1.18;
  const startY = -((headLines.length - 1) * lineH) / 2 - (scene.subtext ? 32 : 0);
  headLines.forEach((line, idx) => {
    ctx.fillText(line, 0, startY + idx * lineH);
  });

  // Animated accent underline
  const barW = Math.min(width * 0.34, 280) * ease;
  const barY = startY + headLines.length * lineH * 0.7 + 12;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-barW / 2, barY, barW, 8, 4);
  ctx.fill();

  // Subtext
  if (scene.subtext) {
    const subSize = Math.round(width * 0.034);
    ctx.font = `500 ${subSize}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = isLight ? "#52525B" : "#D4D4D8";
    const subLines = wrapLines(ctx, scene.subtext, width * 0.76);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, 0, barY + 54 + idx * (subSize * 1.3));
    });
  }

  ctx.restore();

  // Scene progress dots at bottom
  const dotY = height - 56;
  const spacing = 22;
  const startDotX = width / 2 - ((scenes.length - 1) * spacing) / 2;
  scenes.forEach((_, idx) => {
    ctx.beginPath();
    ctx.arc(
      startDotX + idx * spacing,
      dotY,
      idx === sceneIndex ? 7 : 4.5,
      0,
      Math.PI * 2
    );
    ctx.fillStyle =
      idx === sceneIndex
        ? accent
        : isLight
          ? "rgba(0,0,0,0.2)"
          : "rgba(255,255,255,0.28)";
    ctx.fill();
  });
}

export function VideoStudioCard({ rawJson }: { rawJson: string }) {
  const storyboard = useMemo<VideoStoryboard>(() => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<VideoStoryboard>;
      return {
        title: parsed.title || "AI Promo Reel",
        aspect: parsed.aspect || "9:16",
        style: parsed.style || "shotcraft",
        scenes:
          Array.isArray(parsed.scenes) && parsed.scenes.length > 0
            ? parsed.scenes
            : [
                {
                  duration: 3.5,
                  headline: parsed.title || "Promo Video",
                  subtext: "Built with Claude Video Studio",
                  badge: "FEATURED",
                  motion: "zoom",
                },
              ],
      };
    } catch {
      return {
        title: "AI Promo Reel",
        aspect: "9:16",
        style: "shotcraft",
        scenes: [
          {
            duration: 3.5,
            headline: "Claude Video Studio",
            subtext: "Animated Reel & Explainer",
            badge: "READY",
            motion: "zoom",
          },
        ],
      };
    }
  }, [rawJson]);

  const [aspect, setAspect] = useState<NonNullable<VideoStoryboard["aspect"]>>(
    storyboard.aspect || "9:16"
  );
  const [style, setStyle] = useState<NonNullable<VideoStoryboard["style"]>>(
    storyboard.style || "shotcraft"
  );
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportErr, setExportErr] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const totalDuration = useMemo(
    () =>
      storyboard.scenes.reduce(
        (sum, s) => sum + Math.max(1.5, Number(s.duration) || 3.5),
        0
      ),
    [storyboard.scenes]
  );

  const dims = getCanvasSize(aspect);

  // Live animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      if (playing && !exporting) {
        setElapsed((prev) => {
          const next = prev + dt;
          return next >= totalDuration ? 0 : next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, exporting, totalDuration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawFrame(ctx, dims.width, dims.height, storyboard, style, elapsed);
  }, [dims.width, dims.height, storyboard, style, elapsed]);

  const handleExportVideo = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      setExportErr("Video export is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    setExportErr(null);
    setExporting(true);
    setExportProgress(0);
    setPlaying(false);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_000_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      const fps = 30;
      const totalFrames = Math.ceil(totalDuration * fps);
      for (let f = 0; f <= totalFrames; f++) {
        const t = (f / totalFrames) * totalDuration;
        drawFrame(ctx, dims.width, dims.height, storyboard, style, t);
        setExportProgress(Math.round((f / totalFrames) * 100));
        await new Promise((r) => setTimeout(r, 1000 / fps));
      }
      recorder.stop();
      await donePromise;

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(storyboard.title || "claude-reel").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (err) {
      setExportErr(err instanceof Error ? err.message : "Failed to render video.");
    } finally {
      setExporting(false);
      setExportProgress(0);
      setPlaying(true);
    }
  }, [dims.height, dims.width, exporting, storyboard, style, totalDuration]);

  return (
    <div className="my-2 rounded-2xl border border-[#343434] bg-[#202020] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-[#F5F5F5]">
              <span>{storyboard.title}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#D97757]/15 px-2 py-0.5 text-[10px] font-medium text-[#D97757]">
                <Sparkles className="h-2.5 w-2.5" />
                Shotcraft · Lemo
              </span>
            </div>
            <div className="text-[11px] text-[#A0A0A0]">
              {storyboard.scenes.length} scenes · {totalDuration.toFixed(1)}s · {dims.width}×{dims.height}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={aspect}
            onChange={(e) => setAspect(e.target.value as NonNullable<VideoStoryboard["aspect"]>)}
            disabled={exporting}
            className="rounded-lg border border-[#343434] bg-[#171717] px-2 py-1 text-[11px] text-[#F5F5F5] outline-none"
          >
            <option value="9:16">9:16 Reel (1080×1920)</option>
            <option value="1:1">1:1 Post (1080×1080)</option>
            <option value="16:9">16:9 Video (1280×720)</option>
          </select>

          <select
            value={style}
            onChange={(e) => setStyle(e.target.value as NonNullable<VideoStoryboard["style"]>)}
            disabled={exporting}
            className="rounded-lg border border-[#343434] bg-[#171717] px-2 py-1 text-[11px] text-[#F5F5F5] outline-none"
          >
            {Object.entries(STYLE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex justify-center rounded-xl border border-[#2E2E32] bg-[#111113] p-3">
        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          className={`rounded-lg shadow-lg ${
            aspect === "9:16"
              ? "max-h-[360px] w-auto"
              : aspect === "1:1"
                ? "max-h-[300px] w-auto"
                : "max-h-[260px] w-full object-contain"
          }`}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={exporting}
            className="flex items-center gap-1 rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] hover:bg-[#2A2A2A] disabled:opacity-50"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={() => {
              setElapsed(0);
              setPlaying(true);
            }}
            disabled={exporting}
            className="flex items-center gap-1 rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-1.5 text-xs text-[#D4D4D8] hover:bg-[#2A2A2A] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart
          </button>
        </div>

        <button
          type="button"
          onClick={handleExportVideo}
          disabled={exporting}
          className="flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3.5 py-1.5 font-medium text-white hover:bg-[#c56849] disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? `Rendering ${exportProgress}%...` : "Render & Download Video"}
        </button>
      </div>

      {exportErr && (
        <p className="mt-2 rounded-lg bg-red-500/10 px-3 py-1.5 text-[11px] text-red-400">
          {exportErr}
        </p>
      )}
    </div>
  );
}
