const http = require("http");

const PORT = Number(process.env.PORT || 8080);
const WEBSITE_URL = (
  process.env.WEBSITE_URL || "https://claude-clone-liart.vercel.app"
).replace(/\/+$/, "");
const FLOW_WORKER_SECRET = (
  process.env.FLOW_WORKER_SECRET || "claude-flow-secret"
).trim();
const WORKER_ID =
  process.env.WORKER_ID || `render-${Math.random().toString(36).slice(2, 7)}`;
const WORKER_PUBLIC_URL = (
  process.env.RENDER_EXTERNAL_URL ||
  process.env.WORKER_PUBLIC_URL ||
  ""
).replace(/\/+$/, "");
const POLL_MS = Number(process.env.POLL_INTERVAL_MS || 6000);

let isBusy = false;
let processedCount = 0;

async function uploadToHuggingFaceDataset(hfStorage, filename, buffer) {
  if (!hfStorage || !hfStorage.token || !hfStorage.datasetRepo) {
    throw new Error("No Hugging Face Dataset storage configured");
  }
  const b64 = buffer.toString("base64");
  const ndjson =
    JSON.stringify({
      key: "header",
      value: { summary: `Upload Flow clip ${filename}` },
    }) +
    "\n" +
    JSON.stringify({
      key: "file",
      value: {
        content: b64,
        path: `clips/${filename}`,
        encoding: "base64",
      },
    }) +
    "\n";

  const res = await fetch(
    `https://huggingface.co/api/datasets/${hfStorage.datasetRepo}/commit/main`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${hfStorage.token}`,
        "Content-Type": "application/x-ndjson",
      },
      body: ndjson,
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HF upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }
  return `https://huggingface.co/datasets/${hfStorage.datasetRepo}/resolve/main/clips/${encodeURIComponent(
    filename
  )}`;
}

async function generateSceneWithGeminiVeo(apiKey, prompt, aspect) {
  const startRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-001:predictLongRunning?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          aspectRatio: aspect || "9:16",
          personGeneration: "allow_adult",
        },
      }),
    }
  );
  if (!startRes.ok) {
    const t = await startRes.text();
    throw new Error(`Veo API error (${startRes.status}): ${t.slice(0, 160)}`);
  }
  const op = await startRes.json();
  const opName = op.name;
  if (!opName) throw new Error("Missing Veo operation name");

  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const pollRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${opName}?key=${encodeURIComponent(
        apiKey
      )}`
    );
    if (!pollRes.ok) continue;
    const pollData = await pollRes.json();
    if (pollData.done) {
      const videoUri =
        pollData?.response?.generateVideoResponse?.generatedSamples?.[0]?.video
          ?.uri;
      if (!videoUri) throw new Error("Veo finished without video URI");
      const dlRes = await fetch(`${videoUri}&key=${encodeURIComponent(apiKey)}`);
      if (!dlRes.ok) throw new Error(`Veo download error (${dlRes.status})`);
      return Buffer.from(await dlRes.arrayBuffer());
    }
  }
  throw new Error("Veo generation timed out");
}

async function generateSceneWithFlowCookie(cookie, prompt, aspect) {
  const aspectEnum =
    aspect === "16:9"
      ? "VIDEO_ASPECT_RATIO_LANDSCAPE"
      : aspect === "1:1"
        ? "VIDEO_ASPECT_RATIO_SQUARE"
        : "VIDEO_ASPECT_RATIO_PORTRAIT";

  const res = await fetch(
    "https://aisandbox-pa.googleapis.com/v1/video:batchAsyncGenerateVideoText",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        Origin: "https://labs.google",
        Referer: "https://labs.google/",
      },
      body: JSON.stringify({
        clientContext: { tool: "PINHOLE" },
        requests: [
          {
            aspectRatio: aspectEnum,
            textInput: { prompt },
            videoModelKey: "veo_3_1_t2v_fast_ultra",
          },
        ],
      }),
    }
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(
      `Flow cookie request failed (${res.status}): ${t.slice(0, 180)}`
    );
  }
  const data = await res.json();
  const opName = data?.operations?.[0]?.operation?.name;
  if (!opName) {
    throw new Error("Flow did not return an operation ID (check cookie)");
  }

  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const checkRes = await fetch(
      "https://aisandbox-pa.googleapis.com/v1/video:batchCheckAsyncVideoGenerationStatus",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          Origin: "https://labs.google",
          Referer: "https://labs.google/",
        },
        body: JSON.stringify({
          operations: [{ operation: { name: opName } }],
        }),
      }
    );
    if (!checkRes.ok) continue;
    const checkData = await checkRes.json();
    const op = checkData?.operations?.[0];
    if (op?.status === "MEDIA_GENERATION_STATUS_SUCCESSFUL") {
      const fifeUrl = op?.operation?.metadata?.video?.fifeUrl;
      if (!fifeUrl) throw new Error("Flow succeeded without video URL");
      const dlRes = await fetch(fifeUrl);
      if (!dlRes.ok) throw new Error(`Clip download failed (${dlRes.status})`);
      return Buffer.from(await dlRes.arrayBuffer());
    }
    if (op?.status === "MEDIA_GENERATION_STATUS_FAILED") {
      throw new Error("Flow generation failed on Google Labs");
    }
  }
  throw new Error("Flow generation timed out");
}

async function reportScene(payload) {
  await fetch(`${WEBSITE_URL}/api/flow/worker`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-flow-worker-secret": FLOW_WORKER_SECRET,
    },
    body: JSON.stringify(payload),
  });
}

async function pollAndProcess() {
  if (isBusy) return;
  isBusy = true;
  try {
    const res = await fetch(
      `${WEBSITE_URL}/api/flow/worker?workerId=${encodeURIComponent(WORKER_ID)}`,
      {
        headers: { "x-flow-worker-secret": FLOW_WORKER_SECRET },
      }
    );
    if (!res.ok) return;
    const { job, account, hfStorage } = await res.json();
    if (!job) return;

    if (!account || !account.cookie) {
      await reportScene({
        jobId: job.id,
        error: "No active Flow accounts with credits in /ax-console pool.",
      });
      return;
    }

    console.log(`[${WORKER_ID}] Processing job ${job.id} (${job.scenes.length} scenes)`);

    for (const scene of job.scenes) {
      try {
        const isGeminiKey = String(account.cookie).trim().startsWith("AIza");
        const videoBuf = isGeminiKey
          ? await generateSceneWithGeminiVeo(account.cookie, scene.prompt, job.aspect)
          : await generateSceneWithFlowCookie(account.cookie, scene.prompt, job.aspect);

        const clipUrl = await uploadToHuggingFaceDataset(
          hfStorage,
          `${job.id}-scene-${scene.index + 1}.mp4`,
          videoBuf
        );

        await reportScene({
          jobId: job.id,
          sceneIndex: scene.index,
          sceneStatus: "completed",
          clipUrl,
          accountId: account.id,
          creditsUsed: 10,
        });
      } catch (err) {
        await reportScene({
          jobId: job.id,
          sceneIndex: scene.index,
          sceneStatus: "failed",
          error: err instanceof Error ? err.message : "Scene generation failed",
        });
      }
    }
    processedCount++;
  } catch (err) {
    console.error(`[${WORKER_ID}] Poll error:`, err.message);
  } finally {
    isBusy = false;
  }
}

async function sendHeartbeat() {
  if (!WORKER_PUBLIC_URL) return;
  try {
    await reportScene({
      action: "heartbeat",
      workerId: WORKER_ID,
      workerUrl: WORKER_PUBLIC_URL,
    });
  } catch {
    // Ignore heartbeat errors
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        workerId: WORKER_ID,
        busy: isBusy,
        processed: processedCount,
      })
    );
    return;
  }
  if (req.url === "/trigger" && req.method === "POST") {
    void pollAndProcess();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ triggered: true }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end(`Claude Flow Worker (${WORKER_ID}) running`);
});

server.listen(PORT, () => {
  console.log(`[${WORKER_ID}] Listening on port ${PORT}`);
  void sendHeartbeat();
  setInterval(sendHeartbeat, 5 * 60 * 1000);
  setInterval(pollAndProcess, POLL_MS);
});
