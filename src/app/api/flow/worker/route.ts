import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoDb } from "@/lib/mongodb";

function isAuthorizedWorker(req: NextRequest): boolean {
  const expected = (
    process.env.FLOW_WORKER_SECRET ||
    process.env.ADMIN_SECRET ||
    "claude-flow-secret"
  ).trim();
  const provided = (req.headers.get("x-flow-worker-secret") || "").trim();
  return Boolean(expected && provided && provided === expected);
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedWorker(req)) {
    return NextResponse.json({ error: "Unauthorized worker" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB unavailable" }, { status: 500 });
  }

  const workerId = (req.nextUrl.searchParams.get("workerId") || "render-worker").trim();
  const now = new Date().toISOString();

  // Atomically claim oldest queued job
  const job = await db.collection("flow_jobs").findOneAndUpdate(
    { status: "queued" },
    {
      $set: {
        status: "processing",
        worker_id: workerId,
        claimed_at: now,
        updated_at: now,
      },
    },
    { sort: { created_at: 1 }, returnDocument: "after" }
  );

  if (!job) {
    return NextResponse.json({ job: null });
  }

  // Pick least-recently-used active account with credits >= 10
  const account = await db.collection("flow_accounts").findOneAndUpdate(
    { enabled: { $ne: false }, credits: { $gte: 10 } },
    { $set: { last_used_at: now } },
    { sort: { last_used_at: 1 }, returnDocument: "after" }
  );

  // Pick least-recently-used HF Dataset target
  const hfDocs = await db
    .collection("flow_hf_storage")
    .find({ enabled: { $ne: false } })
    .sort({ last_used_at: 1 })
    .limit(1)
    .toArray();

  const hfStorage = hfDocs[0]
    ? {
        id: String(hfDocs[0]._id),
        token: String(hfDocs[0].token),
        datasetRepo: String(hfDocs[0].dataset_repo),
      }
    : process.env.HF_TOKEN && process.env.HF_DATASET_REPO
      ? {
          id: "env-default",
          token: process.env.HF_TOKEN.trim(),
          datasetRepo: process.env.HF_DATASET_REPO.trim(),
        }
      : null;

  if (hfDocs[0]) {
    await db
      .collection("flow_hf_storage")
      .updateOne({ _id: hfDocs[0]._id }, { $set: { last_used_at: now } });
  }

  return NextResponse.json({
    job: {
      id: String(job._id),
      prompt: job.prompt,
      duration: job.duration,
      aspect: job.aspect,
      mode: job.mode,
      scenes: job.scenes || [],
    },
    account: account
      ? {
          id: String(account._id),
          email: account.email,
          cookie: account.cookie,
          credits: account.credits,
        }
      : null,
    hfStorage,
  });
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedWorker(req)) {
    return NextResponse.json({ error: "Unauthorized worker" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB unavailable" }, { status: 500 });
  }

  const body = (await req.json()) as {
    action?: string;
    workerId?: string;
    workerUrl?: string;
    jobId?: string;
    sceneIndex?: number;
    clipUrl?: string;
    sceneStatus?: "completed" | "failed" | "processing";
    accountId?: string;
    creditsUsed?: number;
    error?: string;
  };

  const now = new Date().toISOString();

  if (body.action === "heartbeat" && body.workerUrl) {
    await db.collection("flow_workers").updateOne(
      { url: body.workerUrl.replace(/\/+$/, "") },
      {
        $set: {
          url: body.workerUrl.replace(/\/+$/, ""),
          worker_id: body.workerId || "worker",
          last_ping: now,
          status: "online",
          enabled: true,
        },
      },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (!body.jobId) {
    return NextResponse.json({ error: "jobId required" }, { status: 400 });
  }

  const jobObjId = new ObjectId(body.jobId);
  const job = await db.collection("flow_jobs").findOne({ _id: jobObjId });
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const scenes = Array.isArray(job.scenes) ? [...job.scenes] : [];
  if (typeof body.sceneIndex === "number" && scenes[body.sceneIndex]) {
    scenes[body.sceneIndex] = {
      ...scenes[body.sceneIndex],
      status: body.sceneStatus || (body.clipUrl ? "completed" : "failed"),
      clipUrl: body.clipUrl ?? scenes[body.sceneIndex].clipUrl ?? null,
      error: body.error || undefined,
    };
  }

  if (body.accountId && typeof body.creditsUsed === "number" && body.creditsUsed > 0) {
    try {
      await db.collection("flow_accounts").updateOne(
        { _id: new ObjectId(body.accountId) },
        {
          $inc: { credits: -Math.abs(body.creditsUsed), total_runs: 1 },
          $set: { last_used_at: now },
        }
      );
    } catch {
      // Ignore invalid accountId
    }
  }

  const allCompleted =
    scenes.length > 0 && scenes.every((s) => s.status === "completed" && s.clipUrl);
  const anyFailed = scenes.some((s) => s.status === "failed");
  const allSettled =
    scenes.length > 0 &&
    scenes.every((s) => s.status === "completed" || s.status === "failed");

  const nextStatus = allCompleted
    ? "completed"
    : allSettled && anyFailed
      ? "failed"
      : body.error && typeof body.sceneIndex !== "number"
        ? "failed"
        : "processing";

  await db.collection("flow_jobs").updateOne(
    { _id: jobObjId },
    {
      $set: {
        scenes,
        status: nextStatus,
        error: body.error || null,
        updated_at: now,
      },
    }
  );

  return NextResponse.json({ ok: true, status: nextStatus });
}
