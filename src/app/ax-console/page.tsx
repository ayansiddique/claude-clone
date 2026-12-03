"use client";

import { useCallback, useEffect, useState } from "react";
import { Crown, LogOut, ShieldCheck, Sparkles, UserCheck } from "lucide-react";

type PlanUser = {
  email: string;
  plan: "free" | "pro" | "ultra";
  updated_at?: string;
};

export default function AdminConsolePage() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const [targetEmail, setTargetEmail] = useState("");
  const [targetPlan, setTargetPlan] = useState<"free" | "pro" | "ultra">("pro");
  const [users, setUsers] = useState<PlanUser[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadPlans = useCallback(async () => {
    const res = await fetch("/api/ax-admin/plans");
    if (res.ok) {
      const data = (await res.json()) as { users?: PlanUser[] };
      setUsers(data.users || []);
    }
  }, []);

  useEffect(() => {
    fetch("/api/ax-admin/login")
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        if (d.authenticated) {
          setAuthenticated(true);
          loadPlans();
        }
      })
      .finally(() => setChecking(false));
  }, [loadPlans]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr(null);
    const res = await fetch("/api/ax-admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setLoginErr(data.error || "Invalid credentials");
      return;
    }
    setAuthenticated(true);
    setPassword("");
    loadPlans();
  };

  const handleLogout = async () => {
    await fetch("/api/ax-admin/login", { method: "DELETE" });
    setAuthenticated(false);
    setUsers([]);
  };

  const handleAssignPlan = async (
    userEmail: string,
    plan: "free" | "pro" | "ultra"
  ) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ax-admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: userEmail, plan }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatusMsg(data.error || "Failed to update plan");
        return;
      }
      setStatusMsg(`Updated ${userEmail} → ${plan.toUpperCase()}`);
      setTargetEmail("");
      await loadPlans();
    } finally {
      setSaving(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#171717] text-sm text-[#A0A0A0]">
        Verifying session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#171717] p-4 text-[#F5F5F5]">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-2xl border border-[#343434] bg-[#202020] p-6 shadow-2xl"
        >
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold">Admin Console</h1>
              <p className="text-xs text-[#A0A0A0]">Restricted access</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-[#A0A0A0]">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@domain.com"
                className="w-full rounded-xl border border-[#343434] bg-[#171717] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A0A0A0]">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#343434] bg-[#171717] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
            </div>

            {loginErr && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {loginErr}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#D97757] py-2.5 text-sm font-medium text-white hover:bg-[#c56849]"
            >
              Sign in to Admin
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#171717] p-4 text-[#F5F5F5] sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex items-center justify-between rounded-2xl border border-[#343434] bg-[#202020] px-5 py-4">
          <div className="flex items-center gap-3">
            <Crown className="h-5 w-5 text-[#D97757]" />
            <div>
              <h1 className="text-base font-semibold">
                Claude Clone — Plan Admin
              </h1>
              <p className="text-xs text-[#A0A0A0]">
                Grant or revoke Free, Pro, and Ultra access by user email
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#A0A0A0] hover:bg-[#303030] hover:text-[#F5F5F5]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </header>

        {/* Plan Tiers Reference */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#343434] bg-[#202020] p-4 text-xs">
            <div className="font-semibold text-[#F5F5F5]">Free</div>
            <div className="mt-1 text-[#A0A0A0]">
              17 msgs/day · 5 images/day · 150 MB
            </div>
          </div>
          <div className="rounded-xl border border-[#D97757]/50 bg-[#202020] p-4 text-xs">
            <div className="font-semibold text-[#D97757]">Pro</div>
            <div className="mt-1 text-[#A0A0A0]">
              200 msgs/day · 50 images/day · 2 GB
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/40 bg-[#202020] p-4 text-xs">
            <div className="font-semibold text-emerald-400">Ultra</div>
            <div className="mt-1 text-[#A0A0A0]">
              Unlimited msgs · Unlimited images · 10 GB
            </div>
          </div>
        </div>

        {/* Assign Plan Form */}
        <div className="rounded-2xl border border-[#343434] bg-[#202020] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <UserCheck className="h-4 w-4 text-[#D97757]" />
            Assign User Plan
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAssignPlan(targetEmail, targetPlan);
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="email"
              required
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              placeholder="user@gmail.com"
              className="min-w-0 flex-1 rounded-xl border border-[#343434] bg-[#171717] px-3.5 py-2 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
            />
            <select
              value={targetPlan}
              onChange={(e) =>
                setTargetPlan(e.target.value as "free" | "pro" | "ultra")
              }
              className="rounded-xl border border-[#343434] bg-[#171717] px-3.5 py-2 text-sm text-[#F5F5F5] outline-none"
            >
              <option value="pro">Pro</option>
              <option value="ultra">Ultra</option>
              <option value="free">Free (Reset)</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#D97757] px-5 py-2 text-sm font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Update Plan"}
            </button>
          </form>
          {statusMsg && (
            <p className="mt-3 text-xs text-emerald-400">{statusMsg}</p>
          )}
        </div>

        {/* Active Upgraded Users */}
        <div className="rounded-2xl border border-[#343434] bg-[#202020] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-[#D97757]" />
            Upgraded Users ({users.length})
          </h2>
          {users.length === 0 ? (
            <p className="text-xs text-[#A0A0A0]">
              No Pro or Ultra users yet. Enter any user email above to upgrade them.
            </p>
          ) : (
            <div className="divide-y divide-[#343434]">
              {users.map((u) => (
                <div
                  key={u.email}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="text-sm font-medium">{u.email}</div>
                    <div className="text-[11px] text-[#A0A0A0]">
                      Plan: {u.plan.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAssignPlan(u.email, "pro")}
                      className={`rounded-lg px-2.5 py-1 text-xs ${
                        u.plan === "pro"
                          ? "bg-[#D97757] text-white"
                          : "bg-[#303030] text-[#A0A0A0] hover:text-white"
                      }`}
                    >
                      Pro
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAssignPlan(u.email, "ultra")}
                      className={`rounded-lg px-2.5 py-1 text-xs ${
                        u.plan === "ultra"
                          ? "bg-emerald-600 text-white"
                          : "bg-[#303030] text-[#A0A0A0] hover:text-white"
                      }`}
                    >
                      Ultra
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAssignPlan(u.email, "free")}
                      className="rounded-lg bg-[#303030] px-2.5 py-1 text-xs text-red-400 hover:bg-[#383838]"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
