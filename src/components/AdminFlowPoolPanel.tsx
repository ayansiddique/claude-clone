"use client";

import { useCallback, useEffect, useState } from "react";
import { Clapperboard, Database, RefreshCw, Server, Trash2, Upload } from "lucide-react";

type FlowAccountRow = {
  id: string;
  email: string;
  credits: number;
  enabled: boolean;
  total_runs: number;
  cookie_preview: string;
  last_used_at: string | null;
};

type FlowWorkerRow = {
  id: string;
  url: string;
  name: string;
  status: string;
  last_ping: string | null;
};

type HfStorageRow = {
  id: string;
  dataset_repo: string;
  token_preview: string;
  last_used_at: string | null;
};

type FlowJobRow = {
  id: string;
  email: string;
  prompt: string;
  duration: number;
  status: string;
  created_at: string;
};

export function AdminFlowPoolPanel() {
  const [accounts, setAccounts] = useState<FlowAccountRow[]>([]);
  const [workers, setWorkers] = useState<FlowWorkerRow[]>([]);
  const [hfStorages, setHfStorages] = useState<HfStorageRow[]>([]);
  const [jobs, setJobs] = useState<FlowJobRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [accountMode, setAccountMode] = useState<"single" | "bulk">("single");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleCookie, setSingleCookie] = useState("");
  const [singleCredits, setSingleCredits] = useState(50);
  const [bulkText, setBulkText] = useState("");
  const [workerUrl, setWorkerUrl] = useState("");
  const [workerName, setWorkerName] = useState("Render Worker");
  const [hfToken, setHfToken] = useState("");
  const [datasetRepo, setDatasetRepo] = useState("");

  const loadPool = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ax-admin/flow");
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
        setWorkers(data.workers || []);
        setHfStorages(data.hfStorages || []);
        setJobs(data.jobs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPool();
  }, [loadPool]);

  const postAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setMsg(null);
    const res = await fetch("/api/ax-admin/flow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(data.error || "Action failed");
      return;
    }
    setMsg(successMsg);
    await loadPool();
  };

  const totalCredits = accounts.reduce((s, a) => s + Math.max(0, a.credits), 0);
  const activeCount = accounts.filter((a) => a.credits >= 10 && a.enabled).length;

  return (
    <section className="mt-8 rounded-2xl border border-[#2C2C2C] bg-[#171717] p-5 text-[#F5F5F5]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Clapperboard className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold">
              Flow AI Video Pool (100 Accounts · Render Workers · HF Storage)
            </h2>
            <p className="text-xs text-[#A0A0A0]">
              {activeCount} active accounts ({totalCredits} total credits) · {workers.length} workers · {hfStorages.length} HF datasets
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              postAction(
                { action: "reset_all_credits", credits: 50 },
                "All accounts refreshed to 50 credits!"
              )
            }
            className="flex items-center gap-1.5 rounded-lg border border-[#D97757]/40 bg-[#D97757]/15 px-3 py-1.5 text-xs text-[#F3A68C] hover:bg-[#D97757]/25"
          >
            Reset All +50
          </button>
          <button
            type="button"
            onClick={() => postAction({ action: "ping_workers" }, "Pinged all workers!")}
            className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-3 py-1.5 text-xs hover:bg-[#2A2A2A]"
          >
            <Server className="h-3.5 w-3.5 text-emerald-400" />
            Ping All Workers
          </button>
          <button
            type="button"
            onClick={loadPool}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-3 py-1.5 text-xs hover:bg-[#2A2A2A]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {msg && (
        <div className="mb-4 rounded-lg border border-[#D97757]/30 bg-[#D97757]/10 px-3 py-2 text-xs text-[#F3A68C]">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Add Flow Accounts (Single or Bulk 100+) */}
        <div className="rounded-xl border border-[#2C2C2C] bg-[#121212] p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Upload className="h-3.5 w-3.5 text-[#D97757]" />
              Add Flow Accounts
            </div>
            <div className="flex rounded-lg border border-[#343434] bg-[#1B1B1B] p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setAccountMode("single")}
                className={`rounded px-2 py-0.5 ${accountMode === "single" ? "bg-[#D97757] text-white" : "text-[#A0A0A0]"}`}
              >
                1 Account
              </button>
              <button
                type="button"
                onClick={() => setAccountMode("bulk")}
                className={`rounded px-2 py-0.5 ${accountMode === "bulk" ? "bg-[#D97757] text-white" : "text-[#A0A0A0]"}`}
              >
                Bulk 100+
              </button>
            </div>
          </div>

          {accountMode === "single" ? (
            <>
              <input
                type="email"
                value={singleEmail}
                onChange={(e) => setSingleEmail(e.target.value)}
                placeholder="Email (e.g. ahsan098777z@gmail.com)"
                className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
              <textarea
                rows={3}
                value={singleCookie}
                onChange={(e) => setSingleCookie(e.target.value)}
                placeholder="Paste Cookie (Header String, JSON, or Netscape format)..."
                className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] p-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
              <div className="mb-2 flex items-center gap-2">
                <label className="text-[11px] text-[#A0A0A0]">Credits:</label>
                <input
                  type="number"
                  value={singleCredits}
                  onChange={(e) => setSingleCredits(Number(e.target.value) || 50)}
                  className="w-20 rounded-lg border border-[#343434] bg-[#1B1B1B] px-2 py-1 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  void postAction(
                    {
                      action: "add_single_account",
                      email: singleEmail,
                      cookie: singleCookie,
                      credits: singleCredits,
                    },
                    `Account ${singleEmail} added!`
                  );
                  setSingleEmail("");
                  setSingleCookie("");
                }}
                className="w-full rounded-lg bg-[#D97757] py-2 text-xs font-medium text-white hover:bg-[#c56849]"
              >
                Add Account
              </button>
            </>
          ) : (
            <>
              <p className="mb-2 text-[11px] text-[#A0A0A0]">
                Format per line: <code>email | cookie_or_token | 50</code>
              </p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={"acc1@gmail.com | __Secure-next-auth... | 50\nacc2@gmail.com | __Secure-next-auth... | 50"}
                className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] p-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
              <button
                type="button"
                onClick={() => {
                  void postAction({ action: "bulk_add_accounts", bulkText }, "Accounts imported!");
                  setBulkText("");
                }}
                className="w-full rounded-lg bg-[#D97757] py-2 text-xs font-medium text-white hover:bg-[#c56849]"
              >
                Import Accounts
              </button>
            </>
          )}
        </div>

        {/* Add Render / Koyeb / PC Workers */}
        <div className="rounded-xl border border-[#2C2C2C] bg-[#121212] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
            <Server className="h-3.5 w-3.5 text-emerald-400" />
            Add Render / Koyeb / PC Worker
          </div>
          <input
            type="text"
            value={workerName}
            onChange={(e) => setWorkerName(e.target.value)}
            placeholder="Worker Name (e.g. Render-1)"
            className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] px-2.5 py-2 text-xs outline-none focus:border-[#D97757]"
          />
          <input
            type="text"
            value={workerUrl}
            onChange={(e) => setWorkerUrl(e.target.value)}
            placeholder="https://flow-worker-1.onrender.com"
            className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] px-2.5 py-2 text-xs outline-none focus:border-[#D97757]"
          />
          <button
            type="button"
            onClick={() => {
              void postAction(
                { action: "add_worker", workerUrl, workerName },
                "Worker added & pinged!"
              );
              setWorkerUrl("");
            }}
            className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-medium text-white hover:bg-emerald-500"
          >
            Add &amp; Ping Worker
          </button>

          <div className="mt-3 max-h-28 space-y-1 overflow-y-auto">
            {workers.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded bg-[#1B1B1B] px-2 py-1 text-[11px]"
              >
                <span className="truncate">
                  {w.name} ({w.status})
                </span>
                <button
                  type="button"
                  onClick={() => postAction({ action: "delete_worker", id: w.id }, "Worker removed")}
                  className="text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Add HF Dataset Storage Pool (6 Accounts = 300 GB+) */}
        <div className="rounded-xl border border-[#2C2C2C] bg-[#121212] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
            <Database className="h-3.5 w-3.5 text-sky-400" />
            Add HF Video Storage Dataset (6 Accounts)
          </div>
          <input
            type="text"
            value={datasetRepo}
            onChange={(e) => setDatasetRepo(e.target.value)}
            placeholder="username/claude-flow-videos"
            className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] px-2.5 py-2 text-xs outline-none focus:border-[#D97757]"
          />
          <input
            type="password"
            value={hfToken}
            onChange={(e) => setHfToken(e.target.value)}
            placeholder="hf_..."
            className="mb-2 w-full rounded-lg border border-[#343434] bg-[#1B1B1B] px-2.5 py-2 text-xs outline-none focus:border-[#D97757]"
          />
          <button
            type="button"
            onClick={() => {
              void postAction(
                { action: "add_hf_storage", hfToken, datasetRepo },
                "HF Dataset added to pool!"
              );
              setHfToken("");
              setDatasetRepo("");
            }}
            className="w-full rounded-lg bg-sky-600 py-2 text-xs font-medium text-white hover:bg-sky-500"
          >
            Add HF Dataset
          </button>

          <div className="mt-3 max-h-28 space-y-1 overflow-y-auto">
            {hfStorages.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded bg-[#1B1B1B] px-2 py-1 text-[11px]"
              >
                <span className="truncate">{h.dataset_repo}</span>
                <button
                  type="button"
                  onClick={() => postAction({ action: "delete_hf", id: h.id }, "Dataset removed")}
                  className="text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Accounts & Recent Jobs */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#2C2C2C] bg-[#121212] p-3">
          <div className="mb-2 text-xs font-semibold">
            Flow Accounts ({accounts.length})
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto text-[11px]">
            {accounts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded bg-[#1B1B1B] px-2.5 py-1.5"
              >
                <span className="truncate font-medium">{a.email}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[#D97757]">{a.credits} cr</span>
                  <button
                    type="button"
                    onClick={() =>
                      postAction({ action: "reset_credits", id: a.id, credits: 50 }, "Reset to 50 credits")
                    }
                    className="rounded border border-[#343434] px-1.5 py-0.5 text-[10px] hover:bg-[#2A2A2A]"
                  >
                    +50
                  </button>
                  <button
                    type="button"
                    onClick={() => postAction({ action: "delete_account", id: a.id }, "Account deleted")}
                    className="text-red-400 hover:text-red-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
            {accounts.length === 0 && (
              <div className="text-[#808080]">No Flow accounts added yet.</div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#2C2C2C] bg-[#121212] p-3">
          <div className="mb-2 text-xs font-semibold">
            Recent Flow Video Jobs ({jobs.length})
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto text-[11px]">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between gap-2 rounded bg-[#1B1B1B] px-2.5 py-1.5"
              >
                <span className="truncate">{j.prompt}</span>
                <span className="shrink-0 uppercase text-[#D97757]">
                  {j.duration}s · {j.status}
                </span>
              </div>
            ))}
            {jobs.length === 0 && (
              <div className="text-[#808080]">No Flow jobs yet.</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
