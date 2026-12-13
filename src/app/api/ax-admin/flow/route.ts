import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { isAdminRequest } from "@/lib/adminAuth";
import { getMongoDb } from "@/lib/mongodb";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB unavailable" }, { status: 500 });
  }

  const [accounts, workers, hfStorages, jobs] = await Promise.all([
    db.collection("flow_accounts").find({}).sort({ created_at: -1 }).limit(200).toArray(),
    db.collection("flow_workers").find({}).sort({ created_at: -1 }).limit(50).toArray(),
    db.collection("flow_hf_storage").find({}).sort({ created_at: -1 }).limit(20).toArray(),
    db.collection("flow_jobs").find({}).sort({ created_at: -1 }).limit(25).toArray(),
  ]);

  return NextResponse.json({
    accounts: accounts.map((a) => ({
      id: String(a._id),
      email: String(a.email || ""),
      credits: Number(a.credits || 0),
      enabled: a.enabled !== false,
      total_runs: Number(a.total_runs || 0),
      cookie_preview:
        String(a.cookie || "").length > 14
          ? `${String(a.cookie).slice(0, 8)}...${String(a.cookie).slice(-6)}`
          : "***",
      last_used_at: a.last_used_at || null,
    })),
    workers: workers.map((w) => ({
      id: String(w._id),
      url: String(w.url || ""),
      name: String(w.name || w.worker_id || "Worker"),
      status: String(w.status || "unknown"),
      last_ping: w.last_ping || null,
    })),
    hfStorages: hfStorages.map((h) => ({
      id: String(h._id),
      dataset_repo: String(h.dataset_repo || ""),
      token_preview: `${String(h.token || "").slice(0, 7)}...${String(h.token || "").slice(-4)}`,
      last_used_at: h.last_used_at || null,
    })),
    jobs: jobs.map((j) => ({
      id: String(j._id),
      email: j.email || j.user_id,
      prompt: j.prompt,
      duration: j.duration,
      status: j.status,
      created_at: j.created_at,
    })),
  });
}

function normalizeCookieString(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("AIza")) return trimmed;

  // JSON array format from Cookie-Editor
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed) as Array<{ name?: string; value?: string }>;
      if (Array.isArray(arr)) {
        const pairs = arr
          .filter((c) => c && c.name && c.value !== undefined)
          .map((c) => `${c.name}=${c.value}`);
        if (pairs.length > 0) return pairs.join("; ");
      }
    } catch {
      // Fall through
    }
  }

  // Netscape HTTP Cookie File format
  if (trimmed.includes("# Netscape") || /\tTRUE\t|\tFALSE\t/i.test(trimmed)) {
    const pairs: string[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      const l = line.trim();
      if (!l || l.startsWith("#")) continue;
      const cols = line.split("\t");
      if (cols.length >= 7 && cols[5]) {
        pairs.push(`${cols[5].trim()}=${(cols[6] || "").trim()}`);
      }
    }
    if (pairs.length > 0) return pairs.join("; ");
  }

  // Header string (collapse accidental newlines)
  return trimmed.replace(/[\r\n]+/g, " ").trim();
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB unavailable" }, { status: 500 });
  }

  const body = (await req.json()) as {
    action?: string;
    email?: string;
    cookie?: string;
    bulkText?: string;
    workerUrl?: string;
    workerName?: string;
    hfToken?: string;
    datasetRepo?: string;
    id?: string;
    credits?: number;
  };

  const now = new Date().toISOString();

  if (body.action === "add_single_account") {
    const email = String(body.email || "").trim();
    const cookie = normalizeCookieString(String(body.cookie || ""));
    const credits = Number(body.credits) > 0 ? Number(body.credits) : 50;
    if (!email || !cookie) {
      return NextResponse.json(
        { error: "Email aur Cookie dono zaroori hain" },
        { status: 400 }
      );
    }
    await db.collection("flow_accounts").updateOne(
      { email },
      {
        $set: {
          email,
          cookie,
          credits,
          enabled: true,
          updated_at: now,
        },
        $setOnInsert: { created_at: now, total_runs: 0 },
      },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, email, credits });
  }

  if (body.action === "bulk_add_accounts") {
    const lines = String(body.bulkText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let added = 0;
    for (const line of lines) {
      const parts = line.split("|").map((p) => p.trim());
      if (parts.length < 2) continue;
      const email = parts[0];
      const cookie = normalizeCookieString(parts[1]);
      const credits = Number(parts[2]) > 0 ? Number(parts[2]) : 50;
      if (!email || !cookie) continue;

      await db.collection("flow_accounts").updateOne(
        { email },
        {
          $set: {
            email,
            cookie,
            credits,
            enabled: true,
            updated_at: now,
          },
          $setOnInsert: { created_at: now, total_runs: 0 },
        },
        { upsert: true }
      );
      added++;
    }
    return NextResponse.json({ ok: true, added });
  }

  if (body.action === "add_worker") {
    const url = String(body.workerUrl || "").trim().replace(/\/+$/, "");
    if (!url) {
      return NextResponse.json({ error: "Worker URL required" }, { status: 400 });
    }
    let status = "added";
    try {
      const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(4000) });
      status = res.ok ? "online" : `http-${res.status}`;
    } catch {
      status = "unreachable";
    }
    await db.collection("flow_workers").updateOne(
      { url },
      {
        $set: {
          url,
          name: String(body.workerName || "Render Worker").trim(),
          status,
          last_ping: now,
          enabled: true,
          updated_at: now,
        },
        $setOnInsert: { created_at: now },
      },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, status });
  }

  if (body.action === "ping_workers") {
    const workers = await db.collection("flow_workers").find({}).toArray();
    const results: Array<{ url: string; status: string }> = [];
    for (const w of workers) {
      const url = String(w.url || "").replace(/\/+$/, "");
      if (!url) continue;
      let status = "unreachable";
      try {
        const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(4000) });
        status = res.ok ? "online" : `http-${res.status}`;
      } catch {
        status = "unreachable";
      }
      await db
        .collection("flow_workers")
        .updateOne({ _id: w._id }, { $set: { status, last_ping: now } });
      results.push({ url, status });
    }
    return NextResponse.json({ ok: true, results });
  }

  if (body.action === "add_hf_storage") {
    const token = String(body.hfToken || "").trim();
    const datasetRepo = String(body.datasetRepo || "").trim();
    if (!token || !datasetRepo) {
      return NextResponse.json(
        { error: "HF token and dataset_repo required" },
        { status: 400 }
      );
    }
    await db.collection("flow_hf_storage").updateOne(
      { dataset_repo: datasetRepo },
      {
        $set: {
          token,
          dataset_repo: datasetRepo,
          enabled: true,
          updated_at: now,
        },
        $setOnInsert: { created_at: now },
      },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reset_credits" && body.id) {
    await db.collection("flow_accounts").updateOne(
      { _id: new ObjectId(body.id) },
      { $set: { credits: Number(body.credits) || 50, updated_at: now } }
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reset_all_credits") {
    const res = await db.collection("flow_accounts").updateMany(
      {},
      { $set: { credits: Number(body.credits) || 50, updated_at: now } }
    );
    return NextResponse.json({ ok: true, updated: res.modifiedCount });
  }

  if (body.action === "delete_account" && body.id) {
    await db.collection("flow_accounts").deleteOne({ _id: new ObjectId(body.id) });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete_worker" && body.id) {
    await db.collection("flow_workers").deleteOne({ _id: new ObjectId(body.id) });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete_hf" && body.id) {
    await db.collection("flow_hf_storage").deleteOne({ _id: new ObjectId(body.id) });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
