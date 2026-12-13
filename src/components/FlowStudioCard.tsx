"use client";

import { useEffect, useState } from "react";
import {
  Clapperboard,
  Download,
  Film,
  Loader2,
  Play,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";

type FlowScene = {
  index: number;
  duration: number;
  prompt: string;
  status: "pending" | "processing" | "completed" | "failed";
  clipUrl: string | null;
  error?: string;
};

type FlowJob = {
  id: string;
  prompt: string;
  duration: number;
  aspect: string;
  mode: string;
  status: "queued" | "processing" | "completed" | "failed";
  scenes: FlowScene[];
  created_at?: string;
  error?: string | null;
};

type FlowQuotaInfo = {
  plan: string;
  tier: string;
  usedSeconds: number;
  dailyLimitSeconds: number;
  maxVideoSeconds: number;
  poolCredits: number;
  activeAccounts: number;
  onlineWorkers: number;
  jobs?: FlowJob[];
};

const STYLE_PRESETS = [
  { id: "cinematic", label: "Cinematic 4K", suffix: "shot on ARRI Alexa, 35mm anamorphic lens, dramatic volumetric lighting, 4K film grain" },
  { id: "cyberpunk", label: "Neon / Cyber", suffix: "neon-lit wet streets, cyberpunk reflections, teal and magenta rim light, high contrast" },
  { id: "3d", label: "Pixar / 3D", suffix: "stylized 3D CGI animation, Octane render, subsurface scattering, vibrant studio lighting" },
  { id: "product", label: "Luxury Ad", suffix: "ultra-sleek commercial product shot, macro slow-motion, studio softbox reflections" },
  { id: "anime", label: "Anime", suffix: "high-budget Japanese anime cinematography, dynamic speed lines, rich painted sky" },
];

const SAMPLE_IDEAS = [
  "A futuristic cyberpunk biker riding through neon rain in Lahore at night",
  "Luxury matte-black perfume bottle emerging from golden liquid ripples in slow motion",
  "An astronaut walking across glowing crystal canyons on Mars at sunset",
];

export function FlowStudioCard({
  initialPrompt = "",
  initialDuration = 30,
  initialAspect = "9:16",
  fullStudio = false,
}: {
  initialPrompt?: string;
  initialDuration?: number;
  initialAspect?: string;
  fullStudio?: boolean;
}) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [duration, setDuration] = useState<number>(initialDuration || 10);
  const [aspect, setAspect] = useState(
    ["9:16", "16:9", "1:1"].includes(initialAspect) ? initialAspect : "9:16"
  );
  const [styleId, setStyleId] = useState("cinematic");
  const [quota, setQuota] = useState<FlowQuotaInfo | null>(null);
  const [history, setHistory] = useState<FlowJob[]>([]);
  const [job, setJob] = useState<FlowJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [stitching, setStitching] = useState(false);
  const [stitchedUrl, setStitchedUrl] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/flow")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: FlowQuotaInfo | null) => {
        if (data) {
          setQuota(data);
          const maxSec = Number(data.maxVideoSeconds || 30);
          setDuration((prev) => Math.min(maxSec, Math.max(10, prev)));
          if (Array.isArray(data.jobs) && data.jobs.length > 0) {
            setHistory(data.jobs);
            if (!job) setJob(data.jobs[0]);
          }
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!job || (job.status !== "queued" && job.status !== "processing")) return;
    const timer = setInterval(async () => {
      try {
        const processingScenes = job.scenes.filter((s) => s.status === "processing");
        if (processingScenes.length > 0) {
          await Promise.all(
            processingScenes.map((s) =>
              fetch(
                `/api/flow/step?jobId=${encodeURIComponent(job.id)}&sceneIndex=${s.index}`
              ).catch(() => null)
            )
          );
        }
        const res = await fetch(`/api/flow?jobId=${encodeURIComponent(job.id)}`);
        if (res.ok) {
          const data = (await res.json()) as { job?: FlowJob };
          if (data.job) {
            setJob(data.job);
            setHistory((prev) =>
              prev.map((h) => (h.id === data.job!.id ? data.job! : h))
            );
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [job]);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setErrMsg(null);
    setStitchedUrl(null);
    const preset = STYLE_PRESETS.find((s) => s.id === styleId);
    const finalPrompt = preset
      ? `${prompt.trim()} — Style: ${preset.suffix}`
      : prompt.trim();

    try {
      const res = await fetch("/api/flow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: finalPrompt,
          duration,
          aspect,
          mode: duration <= 10 ? "single_10s" : "stitched",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        job?: FlowJob;
        error?: string;
        remainingSeconds?: number;
      };
      if (!res.ok || !data.job) {
        throw new Error(data.error || "Failed to start Flow video generation.");
      }

      const createdJob = data.job;
      setJob(createdJob);
      setHistory((prev) => [createdJob, ...prev]);
      if (quota && typeof data.remainingSeconds === "number") {
        setQuota({
          ...quota,
          usedSeconds: quota.dailyLimitSeconds - data.remainingSeconds,
        });
      }

      const stepResults = await Promise.all(
        createdJob.scenes.map(async (s) => {
          const r = await fetch("/api/flow/step", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jobId: createdJob.id, sceneIndex: s.index }),
          });
          return r.json().catch(() => ({}));
        })
      );

      const firstErr = stepResults.find((r) => r?.error)?.error;
      if (firstErr) {
        setErrMsg(String(firstErr));
      }

      const refresh = await fetch(`/api/flow?jobId=${encodeURIComponent(createdJob.id)}`);
      if (refresh.ok) {
        const refreshed = (await refresh.json()) as { job?: FlowJob };
        if (refreshed.job) {
          setJob(refreshed.job);
          setHistory((prev) =>
            prev.map((h) => (h.id === refreshed.job!.id ? refreshed.job! : h))
          );
        }
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Flow generation error.");
    } finally {
      setLoading(false);
    }
  };

  const handleStitchAll = async () => {
    if (!job) return;
    const readyUrls = job.scenes
      .map((s) => s.clipUrl)
      .filter((u): u is string => Boolean(u));
    if (readyUrls.length === 0) return;

    setStitching(true);
    setErrMsg(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = aspect === "16:9" ? 1280 : aspect === "1:1" ? 1080 : 720;
      canvas.height = aspect === "16:9" ? 720 : aspect === "1:1" ? 1080 : 1280;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm",
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
      });

      recorder.start();
      for (const clipUrl of readyUrls) {
        await new Promise<void>((resolve, reject) => {
          const v = document.createElement("video");
          v.crossOrigin = "anonymous";
          v.src = clipUrl;
          v.muted = true;
          v.playsInline = true;
          v.onended = () => resolve();
          v.onerror = () => reject(new Error("Could not load clip for stitching"));
          v.onplay = () => {
            const draw = () => {
              if (v.paused || v.ended) return;
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              requestAnimationFrame(draw);
            };
            draw();
          };
          v.play().catch(reject);
        });
      }
      recorder.stop();
      const blob = await donePromise;
      setStitchedUrl(URL.createObjectURL(blob));
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? `${err.message} (You can still download individual 10s clips below.)`
          : "Stitching failed."
      );
    } finally {
      setStitching(false);
    }
  };

  const maxSec = quota?.maxVideoSeconds || 30;
  const durationOptions = [10, 20, 30, 60, 120];
  const remainingSec = quota
    ? Math.max(0, quota.dailyLimitSeconds - quota.usedSeconds)
    : 30;
  const completedCount = job
    ? job.scenes.filter((s) => s.status === "completed").length
    : 0;
  const firstReadyClip = job?.scenes.find((s) => s.clipUrl)?.clipUrl || null;

  return (
    <div
      className={
        fullStudio
          ? "grid grid-cols-1 gap-5 lg:grid-cols-12"
          : "my-2 rounded-2xl border border-[#343434] bg-[#1E1E1E] p-4 font-sans text-xs text-[#F5F5F5]"
      }
    >
      {/* Left Control Panel */}
      <div
        className={
          fullStudio
            ? "rounded-2xl border border-[#2E2E2E] bg-[#1A1A1A] p-5 text-xs text-[#F5F5F5] lg:col-span-5"
            : ""
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#D97757] to-[#b55537] text-white shadow-sm">
              <Clapperboard className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#F5F5F5]">
                Flow AI Director
              </div>
              <div className="text-[11px] text-[#9E9E9E]">
                Veo 3.1 · 10s Scene Splitter · Auto Stitch
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-[#323232] bg-[#121212] px-3 py-1 text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {quota ? (
              <span>
                <strong className="text-[#D97757]">{remainingSec}s</strong> left · {quota.plan}
              </span>
            ) : (
              "Ready"
            )}
          </div>
        </div>

        {/* Prompt Input */}
        <div className="mb-3">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-[11px] font-medium text-[#BDBDBD]">
              Video Prompt
            </label>
            <span className="text-[10px] text-[#808080]">
              AI enhances &amp; splits into 10s scenes
            </span>
          </div>
          <textarea
            rows={fullStudio ? 4 : 3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe your scene, subject, camera movement, and mood..."
            className="w-full resize-none rounded-xl border border-[#323232] bg-[#121212] p-3 text-xs leading-relaxed text-[#F5F5F5] placeholder-[#6B6B6B] outline-none transition focus:border-[#D97757]"
          />
          {fullStudio && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SAMPLE_IDEAS.map((idea, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2E2E2E] bg-[#141414] px-2 py-1 text-[10px] text-[#A0A0A0] transition hover:border-[#D97757]/50 hover:text-[#F5F5F5]"
                >
                  <Wand2 className="h-2.5 w-2.5 text-[#D97757]" />
                  Idea {i + 1}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Style Presets */}
        <div className="mb-3.5">
          <label className="mb-1.5 block text-[11px] font-medium text-[#BDBDBD]">
            Cinema Style
          </label>
          <div className="flex flex-wrap gap-1.5">
            {STYLE_PRESETS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStyleId(s.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  styleId === s.id
                    ? "border-[#D97757] bg-[#D97757]/15 text-[#F3A68C]"
                    : "border-[#2E2E2E] bg-[#141414] text-[#9E9E9E] hover:text-[#F5F5F5]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Aspect Ratio Pills */}
        <div className="mb-3.5">
          <label className="mb-1.5 block text-[11px] font-medium text-[#BDBDBD]">
            Aspect Ratio
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "9:16", label: "9:16 Reels" },
              { id: "16:9", label: "16:9 Cinema" },
              { id: "1:1", label: "1:1 Post" },
            ].map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAspect(a.id)}
                className={`rounded-xl border py-2 text-center text-[11px] font-medium transition ${
                  aspect === a.id
                    ? "border-[#D97757] bg-[#D97757]/15 text-[#F5F5F5]"
                    : "border-[#2E2E2E] bg-[#141414] text-[#9E9E9E] hover:text-[#F5F5F5]"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        {/* Duration Pills */}
        <div className="mb-4">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-[11px] font-medium text-[#BDBDBD]">
              Video Length (10s / scene)
            </label>
            <span className="text-[10px] text-[#808080]">
              Max {maxSec}s on {quota?.plan || "Free"}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {durationOptions.map((d) => {
              const locked = d > maxSec;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={locked}
                  onClick={() => setDuration(d)}
                  className={`rounded-xl border py-2 text-center text-[11px] font-medium transition ${
                    duration === d
                      ? "border-[#D97757] bg-[#D97757] text-white"
                      : locked
                        ? "cursor-not-allowed border-[#252525] bg-[#121212] text-[#555555]"
                        : "border-[#2E2E2E] bg-[#141414] text-[#BDBDBD] hover:border-[#444]"
                  }`}
                >
                  {d}s
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || !prompt.trim() || remainingSec < 10}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D97757] to-[#c45f3f] py-2.5 text-xs font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Zap className="h-4 w-4" />
          )}
          {loading
            ? "Starting Parallel Scenes..."
            : `Generate ${duration}s Video (${duration / 10} × 10s)`}
        </button>

        {errMsg && (
          <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
            {errMsg}
          </div>
        )}
      </div>

      {/* Right Stage & Scene Timeline */}
      <div
        className={
          fullStudio
            ? "flex flex-col gap-4 rounded-2xl border border-[#2E2E2E] bg-[#161616] p-5 text-xs text-[#F5F5F5] lg:col-span-7"
            : "mt-4"
        }
      >
        {fullStudio && (
          <div className="flex items-center justify-between border-b border-[#262626] pb-3">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-[#D97757]" />
              <span className="text-sm font-semibold">Live Cinema Stage</span>
            </div>
            {job && (
              <span className="rounded-full border border-[#303030] bg-[#202020] px-2.5 py-0.5 text-[11px] uppercase text-[#D97757]">
                {job.status} · {completedCount}/{job.scenes.length} clips
              </span>
            )}
          </div>
        )}

        {!job ? (
          fullStudio ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2E2E2E] bg-[#121212] p-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D97757]/10 text-[#D97757]">
                <Play className="h-6 w-6" />
              </div>
              <div className="text-sm font-medium text-[#E5E5E5]">
                Your AI Video Stage is Ready
              </div>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-[#888888]">
                Write a prompt on the left, pick 10s or 30s–120s, and our AI Director will split it into continuous 10-second Google Flow scenes and stitch them together.
              </p>
            </div>
          ) : null
        ) : (
          <div className="space-y-3">
            {/* Primary Preview Player */}
            {(stitchedUrl || firstReadyClip) && (
              <div className="rounded-xl border border-[#2E2E2E] bg-[#101010] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-medium text-emerald-400">
                    {stitchedUrl
                      ? `Stitched ${job.duration}s Master Video`
                      : `Preview Ready`}
                  </span>
                  <div className="flex items-center gap-2">
                    {job.status === "completed" && job.scenes.length > 1 && !stitchedUrl && (
                      <button
                        type="button"
                        onClick={handleStitchAll}
                        disabled={stitching}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#D97757] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#c56849]"
                      >
                        <Sparkles className="h-3 w-3" />
                        {stitching ? "Stitching..." : `Stitch All ${job.scenes.length} Clips`}
                      </button>
                    )}
                    <a
                      href={stitchedUrl || firstReadyClip || "#"}
                      download={`claude-flow-${job.duration}s.${stitchedUrl ? "webm" : "mp4"}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#343434] bg-[#1E1E1E] px-3 py-1.5 text-[11px] text-[#F5F5F5] hover:bg-[#2A2A2A]"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  </div>
                </div>
                <video
                  src={stitchedUrl || firstReadyClip || ""}
                  controls
                  className="mx-auto max-h-72 rounded-lg border border-[#282828]"
                />
              </div>
            )}

            {/* Scene Timeline Cards */}
            <div className="space-y-2">
              {job.scenes.map((scene) => (
                <div
                  key={scene.index}
                  className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-3"
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-semibold text-[#D97757]">
                      Scene {scene.index + 1} · {scene.duration}s
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] uppercase ${
                        scene.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : scene.status === "failed"
                            ? "bg-red-500/15 text-red-300"
                            : "bg-[#222222] text-[#A0A0A0]"
                      }`}
                    >
                      {scene.status}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#B5B5B5]">
                    {scene.prompt}
                  </p>
                  {scene.error && (
                    <p className="mt-1 text-[10px] text-red-400">{scene.error}</p>
                  )}
                  {scene.clipUrl && (
                    <div className="mt-2 flex items-center gap-2">
                      <video
                        src={scene.clipUrl}
                        controls
                        className="h-24 rounded-lg border border-[#2A2A2A]"
                      />
                      <a
                        href={scene.clipUrl}
                        download={`scene-${scene.index + 1}.mp4`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#343434] bg-[#1C1C1C] px-2.5 py-1.5 text-[11px] hover:bg-[#2A2A2A]"
                      >
                        <Download className="h-3 w-3" />
                        Clip {scene.index + 1}
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent History */}
        {fullStudio && history.length > 1 && (
          <div className="border-t border-[#262626] pt-3">
            <div className="mb-2 text-[11px] font-semibold text-[#A0A0A0]">
              Recent Videos ({history.length})
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {history.slice(0, 4).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setJob(h);
                    setStitchedUrl(null);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    job?.id === h.id
                      ? "border-[#D97757] bg-[#D97757]/10"
                      : "border-[#2A2A2A] bg-[#121212] hover:border-[#3A3A3A]"
                  }`}
                >
                  <div className="truncate text-[11px] font-medium text-[#F5F5F5]">
                    {h.prompt}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[#8E8E8E]">
                    <span>
                      {h.duration}s · {h.aspect}
                    </span>
                    <span className="uppercase text-[#D97757]">{h.status}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
