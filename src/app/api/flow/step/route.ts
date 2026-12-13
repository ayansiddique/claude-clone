import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoDb } from "@/lib/mongodb";
import { createServerSupabase } from "@/lib/supabase/server";

async function getRequestUserId(req: NextRequest): Promise<string> {
  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data?.user?.id) return data.user.id;
    }
  } catch {
    // Guest fallback
  }
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
  return `guest:${ip}`;
}

async function uploadToHuggingFaceDataset(
  hfStorage: { token: string; datasetRepo: string },
  filename: string,
  buffer: Buffer
): Promise<string> {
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
    throw new Error(`HF upload failed (${res.status}): ${errText.slice(0, 140)}`);
  }
  return `https://huggingface.co/datasets/${hfStorage.datasetRepo}/resolve/main/clips/${encodeURIComponent(
    filename
  )}`;
}

async function resolveFlowBearerToken(cookieOrToken: string): Promise<string> {
  const clean = cookieOrToken.trim();
  if (clean.startsWith("ya29.")) return clean;
  if (clean.toLowerCase().startsWith("bearer ")) return clean.slice(7).trim();

  const sessionRes = await fetch("https://labs.google/fx/api/auth/session", {
    method: "GET",
    headers: {
      Cookie: clean,
      Accept: "application/json",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
  });

  if (!sessionRes.ok) {
    throw new Error(
      `Flow session exchange failed (${sessionRes.status}). Make sure you exported cookies from labs.google/fx/tools/flow.`
    );
  }
  const sessionData = (await sessionRes.json().catch(() => ({}))) as {
    access_token?: string;
  };
  if (!sessionData.access_token) {
    throw new Error(
      "Google Labs session did not return an OAuth access_token. Re-login on labs.google/fx/tools/flow and re-export cookies."
    );
  }
  return sessionData.access_token;
}

async function startSceneGeneration(
  cookieOrKey: string,
  prompt: string,
  aspect: string
): Promise<{ engine: "veo" | "flow"; opName: string; bearerToken?: string }> {
  const clean = cookieOrKey.trim();
  if (clean.startsWith("AIza")) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-001:predictLongRunning?key=${encodeURIComponent(
        clean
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
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Veo API error (${res.status}): ${t.slice(0, 140)}`);
    }
    const op = (await res.json()) as { name?: string };
    if (!op.name) throw new Error("Missing Veo operation name");
    return { engine: "veo", opName: op.name };
  }

  const bearerToken = await resolveFlowBearerToken(clean);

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
        Authorization: `Bearer ${bearerToken}`,
        Cookie: clean,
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
    throw new Error(`Flow start failed (${res.status}): ${t.slice(0, 140)}`);
  }
  const data = (await res.json()) as {
    operations?: Array<{ operation?: { name?: string } }>;
  };
  const opName = data?.operations?.[0]?.operation?.name;
  if (!opName) {
    throw new Error("Flow did not return an operation ID (cookie may be expired)");
  }
  return { engine: "flow", opName, bearerToken };
}

async function checkSceneGeneration(
  cookieOrKey: string,
  engine: "veo" | "flow",
  opName: string,
  savedBearer?: string
): Promise<{ status: "processing" | "completed" | "failed"; buffer?: Buffer; error?: string }> {
  const clean = cookieOrKey.trim();
  if (engine === "veo") {
    const pollRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${opName}?key=${encodeURIComponent(
        clean
      )}`
    );
    if (!pollRes.ok) return { status: "processing" };
    const pollData = (await pollRes.json()) as {
      done?: boolean;
      response?: {
        generateVideoResponse?: {
          generatedSamples?: Array<{ video?: { uri?: string } }>;
        };
      };
    };
    if (!pollData.done) return { status: "processing" };
    const videoUri =
      pollData?.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
    if (!videoUri) return { status: "failed", error: "Veo returned no video URI" };
    const dlRes = await fetch(`${videoUri}&key=${encodeURIComponent(clean)}`);
    if (!dlRes.ok) return { status: "failed", error: `Veo download failed (${dlRes.status})` };
    return { status: "completed", buffer: Buffer.from(await dlRes.arrayBuffer()) };
  }

  const bearerToken = savedBearer || (await resolveFlowBearerToken(clean));
  const checkRes = await fetch(
    "https://aisandbox-pa.googleapis.com/v1/video:batchCheckAsyncVideoGenerationStatus",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bearerToken}`,
        Cookie: clean,
        Origin: "https://labs.google",
        Referer: "https://labs.google/",
      },
      body: JSON.stringify({
        operations: [{ operation: { name: opName } }],
      }),
    }
  );
  if (!checkRes.ok) return { status: "processing" };
  const checkData = (await checkRes.json()) as {
    operations?: Array<{
      status?: string;
      operation?: { metadata?: { video?: { fifeUrl?: string } } };
    }>;
  };
  const op = checkData?.operations?.[0];
  if (op?.status === "MEDIA_GENERATION_STATUS_SUCCESSFUL") {
    const fifeUrl = op?.operation?.metadata?.video?.fifeUrl;
    if (!fifeUrl) return { status: "failed", error: "Flow returned no video URL" };
    const dlRes = await fetch(fifeUrl);
    if (!dlRes.ok) return { status: "failed", error: `Clip download failed (${dlRes.status})` };
    return { status: "completed", buffer: Buffer.from(await dlRes.arrayBuffer()) };
  }
  if (op?.status === "MEDIA_GENERATION_STATUS_FAILED") {
    return { status: "failed", error: "Google Flow generation failed" };
  }
  return { status: "processing" };
}

export async function POST(req: NextRequest) {
  const userId = await getRequestUserId(req);
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 500 });
  }

  try {
    const body = (await req.json()) as { jobId?: string; sceneIndex?: number };
    if (!body.jobId || typeof body.sceneIndex !== "number") {
      return NextResponse.json({ error: "jobId and sceneIndex required" }, { status: 400 });
    }

    const jobObjId = new ObjectId(body.jobId);
    const job = await db
      .collection("flow_jobs")
      .findOne({ _id: jobObjId, user_id: userId });
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const scenes = Array.isArray(job.scenes) ? [...job.scenes] : [];
    const scene = scenes[body.sceneIndex];
    if (!scene) {
      return NextResponse.json({ error: "Scene not found" }, { status: 404 });
    }
    if (scene.status === "completed" || scene.status === "processing") {
      return NextResponse.json({ scene });
    }

    const now = new Date().toISOString();
    const account = await db.collection("flow_accounts").findOneAndUpdate(
      { enabled: { $ne: false }, credits: { $gte: 10 } },
      { $set: { last_used_at: now } },
      { sort: { last_used_at: 1 }, returnDocument: "after" }
    );

    if (!account || !account.cookie) {
      return NextResponse.json(
        {
          error:
            "No active Flow accounts with credits in /ax-console pool. Please add Flow accounts first.",
          code: "NO_FLOW_ACCOUNTS",
        },
        { status: 503 }
      );
    }

    const started = await startSceneGeneration(
      String(account.cookie),
      String(scene.prompt),
      String(job.aspect || "9:16")
    );

    scenes[body.sceneIndex] = {
      ...scene,
      status: "processing",
      opName: started.opName,
      engine: started.engine,
      bearerToken: started.bearerToken || null,
      accountId: String(account._id),
    };

    await db.collection("flow_jobs").updateOne(
      { _id: jobObjId },
      { $set: { scenes, status: "processing", updated_at: now } }
    );

    return NextResponse.json({ scene: scenes[body.sceneIndex] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start scene" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const userId = await getRequestUserId(req);
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 500 });
  }

  const jobId = req.nextUrl.searchParams.get("jobId");
  const sceneIndex = Number(req.nextUrl.searchParams.get("sceneIndex"));
  if (!jobId || Number.isNaN(sceneIndex)) {
    return NextResponse.json({ error: "jobId and sceneIndex required" }, { status: 400 });
  }

  const jobObjId = new ObjectId(jobId);
  const job = await db
    .collection("flow_jobs")
    .findOne({ _id: jobObjId, user_id: userId });
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const scenes = Array.isArray(job.scenes) ? [...job.scenes] : [];
  const scene = scenes[sceneIndex];
  if (!scene) {
    return NextResponse.json({ error: "Scene not found" }, { status: 404 });
  }
  if (scene.status !== "processing" || !scene.opName || !scene.accountId) {
    return NextResponse.json({ scene, jobStatus: job.status });
  }

  const account = await db
    .collection("flow_accounts")
    .findOne({ _id: new ObjectId(String(scene.accountId)) });
  if (!account || !account.cookie) {
    return NextResponse.json({ error: "Assigned account missing" }, { status: 500 });
  }

  const result = await checkSceneGeneration(
    String(account.cookie),
    scene.engine === "veo" ? "veo" : "flow",
    String(scene.opName),
    scene.bearerToken ? String(scene.bearerToken) : undefined
  );

  const now = new Date().toISOString();
  if (result.status === "processing") {
    return NextResponse.json({ scene, jobStatus: job.status });
  }

  if (result.status === "failed" || !result.buffer) {
    scenes[sceneIndex] = {
      ...scene,
      status: "failed",
      error: result.error || "Generation failed",
    };
  } else {
    const hfDocs = await db
      .collection("flow_hf_storage")
      .find({ enabled: { $ne: false } })
      .sort({ last_used_at: 1 })
      .limit(1)
      .toArray();

    const hfStorage = hfDocs[0]
      ? {
          token: String(hfDocs[0].token),
          datasetRepo: String(hfDocs[0].dataset_repo),
        }
      : process.env.HF_TOKEN && process.env.HF_DATASET_REPO
        ? {
            token: process.env.HF_TOKEN.trim(),
            datasetRepo: process.env.HF_DATASET_REPO.trim(),
          }
        : null;

    if (!hfStorage) {
      return NextResponse.json(
        { error: "No Hugging Face Dataset storage configured" },
        { status: 500 }
      );
    }

    if (hfDocs[0]) {
      await db
        .collection("flow_hf_storage")
        .updateOne({ _id: hfDocs[0]._id }, { $set: { last_used_at: now } });
    }

    const clipUrl = await uploadToHuggingFaceDataset(
      hfStorage,
      `${jobId}-scene-${sceneIndex + 1}.mp4`,
      result.buffer
    );

    await db.collection("flow_accounts").updateOne(
      { _id: account._id },
      { $inc: { credits: -10, total_runs: 1 }, $set: { last_used_at: now } }
    );

    scenes[sceneIndex] = {
      ...scene,
      status: "completed",
      clipUrl,
    };
  }

  const allCompleted =
    scenes.length > 0 && scenes.every((s) => s.status === "completed" && s.clipUrl);
  const allSettled =
    scenes.length > 0 &&
    scenes.every((s) => s.status === "completed" || s.status === "failed");
  const anyFailed = scenes.some((s) => s.status === "failed");

  const nextJobStatus = allCompleted
    ? "completed"
    : allSettled && anyFailed
      ? "failed"
      : "processing";

  await db.collection("flow_jobs").updateOne(
    { _id: jobObjId },
    { $set: { scenes, status: nextJobStatus, updated_at: now } }
  );

  return NextResponse.json({ scene: scenes[sceneIndex], jobStatus: nextJobStatus });
}
