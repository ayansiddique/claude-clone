"use client";

import { useEffect, useState } from "react";
import { Clapperboard, Download, Film, Loader2, Sparkles } from "lucide-react";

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
};

export function FlowStudioCard({
  initialPrompt = "",
  initialDuration = 30,
  initialAspect = "9:16",
}: {
  initialPrompt?: string;
  initialDuration?: number;
  initialAspect?: string;
}) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [duration, setDuration] = useState<number>(initialDuration || 10);
  const [aspect, setAspect] = useState(
    ["9:16", "16:9", "1:1"].includes(initialAspect) ? initialAspect : "9:16"
  );
  const [quota, setQuota] = useState<FlowQuotaInfo | null>(null);
  const [job, setJob] = useState<FlowJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [stitching, setStitching] = useState(false);
  const [stitchedUrl, setStitchedUrl] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/flow")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setQuota(data);
          const maxSec = Number(data.maxVideoSeconds || 30);
          setDuration((prev) => Math.min(maxSec, Math.max(10, prev)));
        }
      })
      .catch(() => {});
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
          if (data.job) setJob(data.job);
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
    try {
      const res = await fetch("/api/flow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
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

      // Kick off all scenes in parallel via serverless /api/flow/step (1-2s each)
      const createdJob = data.job;
      setJob(createdJob);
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
        if (refreshed.job) setJob(refreshed.job);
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
  const durationOptions = [10, 20, 30, 60, 90, 120].filter((d) => d <= maxSec);
  const remainingSec = quota
    ? Math.max(0, quota.dailyLimitSeconds - quota.usedSeconds)
    : 30;

  return (
    <div className="my-2 rounded-2xl border border-[#343434] bg-[#202020] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Clapperboard className="h-4 w-4" />
          </div>
          <div>
            <div className="font-semibold text-[#F5F5F5]">
              Google Flow AI Video Studio
            </div>
            <div className="text-[11px] text-[#A0A0A0]">
              10s Scene Splitter · Auto Stitcher · Central Credit Pool
            </div>
          </div>
        </div>
        <div className="rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-1 text-[11px] text-[#D4D4D8]">
          {quota ? (
            <>
              <span className="text-[#D97757] font-medium">{remainingSec}s</span> left today ·{" "}
              {quota.plan} · {quota.onlineWorkers} workers
            </>
          ) : (
            "Loading quota..."
          )}
        </div>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] text-[#A0A0A0]">
            Duration Mode (10s per scene)
          </label>
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-full rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
          >
            {durationOptions.map((d) => (
              <option key={d} value={d}>
                {d === 10
                  ? "10s Single Clip (1 scene)"
                  : `${d}s Stitched Video (${d / 10} × 10s scenes)`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-[#A0A0A0]">
            Aspect Ratio
          </label>
          <select
            value={aspect}
            onChange={(e) => setAspect(e.target.value)}
            className="w-full rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
          >
            <option value="9:16">9:16 Reels / TikTok / Shorts</option>
            <option value="16:9">16:9 YouTube / Cinematic</option>
            <option value="1:1">1:1 Instagram Post</option>
          </select>
        </div>
      </div>

      <textarea
        rows={3}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Describe your video idea (e.g. A futuristic cyberpunk biker riding through neon rain in Lahore)..."
        className="mb-3 w-full resize-none rounded-xl border border-[#343434] bg-[#171717] px-3 py-2 text-xs leading-relaxed text-[#F5F5F5] outline-none focus:border-[#D97757]"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || !prompt.trim() || remainingSec < 10}
          className="flex items-center gap-1.5 rounded-lg bg-[#D97757] px-4 py-2 font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {loading
            ? "Splitting into 10s Scenes..."
            : `Generate ${duration}s Video (${duration / 10} Scenes)`}
        </button>

        {job && job.status === "completed" && job.scenes.length > 1 && (
          <button
            type="button"
            onClick={handleStitchAll}
            disabled={stitching}
            className="flex items-center gap-1.5 rounded-lg border border-[#D97757]/40 bg-[#D97757]/15 px-3 py-2 font-medium text-[#F3A68C] hover:bg-[#D97757]/25"
          >
            <Film className="h-3.5 w-3.5" />
            {stitching ? "Stitching..." : `Stitch ${job.scenes.length} Clips into 1 Video`}
          </button>
        )}
      </div>

      {errMsg && (
        <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
          {errMsg}
        </div>
      )}

      {job && (
        <div className="mt-4 space-y-2 border-t border-[#303030] pt-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#E5E5E5]">
              Job Status:{" "}
              <span className="uppercase text-[#D97757]">{job.status}</span>
            </span>
            <span className="text-[#A0A0A0]">
              {job.scenes.filter((s) => s.status === "completed").length}/{job.scenes.length} scenes ready
            </span>
          </div>

          <div className="space-y-1.5">
            {job.scenes.map((scene) => (
              <div
                key={scene.index}
                className="flex flex-col gap-1.5 rounded-xl border border-[#2E2E2E] bg-[#171717] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#D97757]">
                    Scene {scene.index + 1} · {scene.duration}s
                  </span>
                  <span className="rounded bg-[#252525] px-2 py-0.5 text-[10px] uppercase text-[#A0A0A0]">
                    {scene.status}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#BDBDBD]">
                  {scene.prompt}
                </p>
                {scene.clipUrl && (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <video
                      src={scene.clipUrl}
                      controls
                      className="max-h-40 rounded-lg border border-[#303030]"
                    />
                    <a
                      href={scene.clipUrl}
                      download={`flow-scene-${scene.index + 1}.mp4`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#343434] bg-[#202020] px-2.5 py-1.5 text-[11px] text-[#F5F5F5] hover:bg-[#2A2A2A]"
                    >
                      <Download className="h-3 w-3" />
                      Download 10s Clip
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>

          {stitchedUrl && (
            <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-medium text-emerald-300">
                  Final Stitched {job.duration}s Video Ready
                </span>
                <a
                  href={stitchedUrl}
                  download={`claude-flow-${job.duration}s.webm`}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500"
                >
                  <Download className="h-3 w-3" />
                  Download Full Video
                </a>
              </div>
              <video
                src={stitchedUrl}
                controls
                className="max-h-64 w-full rounded-lg border border-[#303030]"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
