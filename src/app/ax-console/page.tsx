"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShopPanel } from "@/components/AdminShopPanel";
import { AdminFlowPoolPanel } from "@/components/AdminFlowPoolPanel";
import {
  Activity,
  Clock,
  Crown,
  ImageIcon,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";

type PlanTier = "free" | "pro" | "ultra";

type PlanDuration = "1m" | "1y" | "lifetime";

type UserActivityRow = {
  key: string;
  email: string;
  isGuest: boolean;
  online: boolean;
  plan: PlanTier;
  planDuration?: string;
  planExpiresAt?: string | null;
  loginCount: number;
  totalSeconds: number;
  lastSeen: string | null;
};

type AnalyticsStats = {
  registeredUsers: number;
  onlineNow: number;
  paidUsers: number;
  totalMessagesToday: number;
  totalImagesToday: number;
};

function formatDuration(seconds: number): string {
  if (!seconds || seconds < 60) return `${seconds || 0}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

function formatLastSeen(iso: string | null): string {
  if (!iso) return "Never";
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function AdminConsolePage() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const [stats, setStats] = useState<AnalyticsStats>({
    registeredUsers: 0,
    onlineNow: 0,
    paidUsers: 0,
    totalMessagesToday: 0,
    totalImagesToday: 0,
  });
  const [users, setUsers] = useState<UserActivityRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<
    "all" | "online" | "signed_in" | "paid"
  >("all");
  const [targetEmail, setTargetEmail] = useState("");
  const [targetPlan, setTargetPlan] = useState<PlanTier>("pro");
  const [targetDuration, setTargetDuration] = useState<PlanDuration>("1m");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/ax-admin/analytics", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          stats?: AnalyticsStats;
          users?: UserActivityRow[];
        };
        if (data.stats) setStats(data.stats);
        if (data.users) setUsers(data.users);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/ax-admin/login")
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        if (d.authenticated) {
          setAuthenticated(true);
          loadAnalytics();
        }
      })
      .finally(() => setChecking(false));
  }, [loadAnalytics]);

  useEffect(() => {
    if (!authenticated) return;
    const timer = setInterval(loadAnalytics, 15_000);
    return () => clearInterval(timer);
  }, [authenticated, loadAnalytics]);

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
    loadAnalytics();
  };

  const handleLogout = async () => {
    await fetch("/api/ax-admin/login", { method: "DELETE" });
    setAuthenticated(false);
    setUsers([]);
  };

  const handleAssignPlan = async (
    userEmail: string,
    plan: PlanTier,
    duration: PlanDuration = targetDuration
  ) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ax-admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: userEmail, plan, duration }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatusMsg(data.error || "Failed to update plan");
        return;
      }
      const durLabel =
        plan === "free"
          ? ""
          : duration === "1m"
            ? " (1 Month)"
            : duration === "1y"
              ? " (1 Year)"
              : " (Lifetime)";
      setStatusMsg(`Updated ${userEmail} → ${plan.toUpperCase()}${durLabel}`);
      setTargetEmail("");
      await loadAnalytics();
    } finally {
      setSaving(false);
    }
  };

  const handleRefillTokens = async (userEmail: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ax-admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: userEmail, action: "reset_usage" }),
      });
      if (res.ok) {
        setStatusMsg(`Refilled today's daily tokens/messages for ${userEmail}`);
        await loadAnalytics();
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (filterMode === "online" && !u.online) return false;
      if (filterMode === "signed_in" && u.isGuest) return false;
      if (filterMode === "paid" && u.plan === "free") return false;
      if (
        searchQuery.trim() &&
        !u.email.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [users, filterMode, searchQuery]);

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#121212] text-sm text-[#A0A0A0]">
        Verifying admin session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#121212] p-4 text-[#F5F5F5]">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-2xl border border-[#2E2E2E] bg-[#1B1B1B] p-6 shadow-2xl"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold">Admin Console</h1>
              <p className="text-xs text-[#A0A0A0]">
                Private control &amp; analytics
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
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
                className="w-full rounded-xl border border-[#343434] bg-[#121212] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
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
                className="w-full rounded-xl border border-[#343434] bg-[#121212] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
            </div>

            {loginErr && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {loginErr}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#D97757] py-2.5 text-sm font-medium text-white transition hover:bg-[#c56849]"
            >
              Sign in to Admin
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#121212] text-[#F5F5F5]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-[#262626] bg-[#171717]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold sm:text-base">
                Claude Clone — Admin &amp; Analytics
              </h1>
              <p className="text-[11px] text-[#A0A0A0]">
                Live user status, session time &amp; plan control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAnalytics}
              disabled={refreshing}
              className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-3 py-1.5 text-xs text-[#F5F5F5] hover:bg-[#2A2A2A]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-3 py-1.5 text-xs text-[#A0A0A0] hover:bg-[#2A2A2A] hover:text-[#F5F5F5]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-4">
            <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
              <span>Online Now</span>
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-emerald-400">
              {stats.onlineNow}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-4">
            <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
              <span>Signed-In Users</span>
              <Users className="h-4 w-4 text-[#D97757]" />
            </div>
            <div className="mt-2 text-2xl font-semibold">
              {stats.registeredUsers}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-4">
            <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
              <span>Pro &amp; Ultra</span>
              <Crown className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-amber-300">
              {stats.paidUsers}
            </div>
          </div>

          <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-4">
            <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
              <span>Messages Today</span>
              <MessageSquare className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold">
              {stats.totalMessagesToday}
            </div>
          </div>

          <div className="col-span-2 rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-4 sm:col-span-1">
            <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
              <span>Images Today</span>
              <ImageIcon className="h-4 w-4 text-purple-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold">
              {stats.totalImagesToday}
            </div>
          </div>
        </div>

        {/* Assign Plan Bar */}
        <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <UserCheck className="h-4 w-4 text-[#D97757]" />
              Grant or Revoke Plan by Email
            </h2>
            <span className="text-[11px] text-[#A0A0A0]">
              Free: 17 msg · Pro: 200 msg · Ultra: Unlimited
            </span>
          </div>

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
              placeholder="Enter user email (e.g. user@gmail.com)"
              className="min-w-0 flex-1 rounded-xl border border-[#343434] bg-[#121212] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
            />
            <select
              value={targetPlan}
              onChange={(e) => setTargetPlan(e.target.value as PlanTier)}
              className="rounded-xl border border-[#343434] bg-[#121212] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none"
            >
              <option value="pro">Pro (200/day · 2 GB)</option>
              <option value="ultra">Ultra (Unlimited · 10 GB)</option>
              <option value="free">Free (Reset)</option>
            </select>
            {targetPlan !== "free" && (
              <select
                value={targetDuration}
                onChange={(e) =>
                  setTargetDuration(e.target.value as PlanDuration)
                }
                className="rounded-xl border border-[#343434] bg-[#121212] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none"
              >
                <option value="1m">1 Month (30 days)</option>
                <option value="1y">1 Year (365 days)</option>
                <option value="lifetime">Lifetime</option>
              </select>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#D97757] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Update Plan"}
            </button>
          </form>
          {statusMsg && (
            <p className="mt-3 text-xs text-emerald-400">{statusMsg}</p>
          )}
        </div>

        {/* Live Users & Activity Table */}
        <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-5">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-emerald-400" />
              User Activity &amp; Live Status ({filteredUsers.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#A0A0A0]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search email..."
                  className="w-44 rounded-lg border border-[#343434] bg-[#121212] py-1.5 pr-3 pl-8 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
              </div>

              <div className="flex rounded-lg border border-[#343434] bg-[#121212] p-0.5 text-[11px]">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "online", label: "Online" },
                    { id: "signed_in", label: "Signed In" },
                    { id: "paid", label: "Pro/Ultra" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      filterMode === f.id
                        ? "bg-[#303030] text-[#F5F5F5]"
                        : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#A0A0A0]">
              No matching users found yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#2A2A2A] text-[#A0A0A0]">
                    <th className="pb-2.5 pr-4 font-medium">Status</th>
                    <th className="pb-2.5 pr-4 font-medium">User</th>
                    <th className="pb-2.5 pr-4 font-medium">Plan</th>
                    <th className="pb-2.5 pr-4 font-medium">Time Spent</th>
                    <th className="pb-2.5 pr-4 font-medium">Logins</th>
                    <th className="pb-2.5 pr-4 font-medium">Last Active</th>
                    <th className="pb-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {filteredUsers.map((u) => (
                    <tr key={u.key} className="hover:bg-[#222222]">
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            u.online
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-red-500/15 text-red-400"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              u.online
                                ? "bg-emerald-400 shadow-[0_0_6px_#34d399]"
                                : "bg-red-500"
                            }`}
                          />
                          {u.online ? "Online" : "Offline"}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#F5F5F5]">
                        {u.email}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              u.plan === "ultra"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : u.plan === "pro"
                                  ? "bg-[#D97757]/20 text-[#D97757]"
                                  : "bg-[#303030] text-[#A0A0A0]"
                            }`}
                          >
                            {u.plan}
                          </span>
                          {u.plan !== "free" && (
                            <span className="text-[10px] text-[#A0A0A0]">
                              {u.planExpiresAt
                                ? `${Math.max(
                                    0,
                                    Math.ceil(
                                      (new Date(u.planExpiresAt).getTime() -
                                        Date.now()) /
                                        (1000 * 60 * 60 * 24)
                                    )
                                  )}d left`
                                : "Lifetime"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap text-[#D4D4D4]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-[#A0A0A0]" />
                          {formatDuration(u.totalSeconds)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[#D4D4D4]">
                        {u.loginCount}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap text-[#A0A0A0]">
                        {formatLastSeen(u.lastSeen)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {!u.isGuest ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAssignPlan(u.email, "pro")}
                              className={`rounded-md px-2 py-1 text-[11px] ${
                                u.plan === "pro"
                                  ? "bg-[#D97757] text-white"
                                  : "bg-[#2A2A2A] text-[#A0A0A0] hover:text-white"
                              }`}
                            >
                              Pro
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAssignPlan(u.email, "ultra")}
                              className={`rounded-md px-2 py-1 text-[11px] ${
                                u.plan === "ultra"
                                  ? "bg-emerald-600 text-white"
                                  : "bg-[#2A2A2A] text-[#A0A0A0] hover:text-white"
                              }`}
                            >
                              Ultra
                            </button>
                            {u.plan !== "free" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAssignPlan(u.email, "free")
                                }
                                className="rounded-md bg-[#2A2A2A] px-2 py-1 text-[11px] text-red-400 hover:bg-[#343434]"
                              >
                                Free
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRefillTokens(u.email)}
                              title="Refill today's daily tokens/messages"
                              className="rounded-md bg-[#2A2A2A] px-2 py-1 text-[11px] text-sky-400 hover:bg-[#343434]"
                            >
                              Refill
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#707070]">
                            Guest
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Subscription Shop, Prices & Sales Sheet */}
        <AdminShopPanel />

        {/* Flow AI Video Pool (100 Accounts, Render Workers, HF Storage) */}
        <AdminFlowPoolPanel />
      </main>
    </div>
  );
}
