"use client";

import { useEffect, useState } from "react";
import { PLUGINS } from "@/components/PluginsView";
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Check,
  Code2,
  Copy,
  CreditCard,
  KeyRound,
  Plug,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";

type UsageStats = {
  signedIn: boolean;
  email: string | null;
  planTier?: "free" | "pro" | "ultra";
  planName?: string;
  maxOutputTokens?: number;
  apiKeyAccess?: boolean;
  codeProjectsUsed?: number;
  codeProjectsLimit?: number;
  messagesUsed: number;
  messagesLimit: number;
  imagesUsed: number;
  imagesLimit: number;
  videosUsed?: number;
  videosLimit?: number;
  voicesUsed?: number;
  voicesLimit?: number;
  storageUsedBytes: number;
  storageLimitBytes: number;
};

type SettingsTab =
  | "account"
  | "billing"
  | "your_claude"
  | "capabilities"
  | "usage"
  | "plugins"
  | "api_keys";

type Props = {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  userEmail: string | null;
  customName: string;
  onChangeName: (name: string) => void;
  systemPrompt: string;
  onChangeSystemPrompt: (prompt: string) => void;
  guestMsgCount: number;
  enabledPlugins: Record<string, boolean>;
  onTogglePlugin: (id: string) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onOpenPricing: () => void;
};

const WORK_ROLES = [
  "Software engineer",
  "Designer & Creator",
  "Student / Researcher",
  "Game Developer",
  "Founder / Business",
  "Other",
];

export function SettingsModal({
  open,
  initialTab = "account",
  onClose,
  userEmail,
  customName,
  onChangeName,
  systemPrompt,
  onChangeSystemPrompt,
  guestMsgCount,
  enabledPlugins,
  onTogglePlugin,
  onOpenAuth,
  onSignOut,
  onOpenPricing,
}: Props) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [nameDraft, setNameDraft] = useState(customName);
  const [workRole, setWorkRole] = useState("Software engineer");
  const [promptDraft, setPromptDraft] = useState(systemPrompt);
  const [byokKey, setByokKey] = useState("");
  const [voiceLang, setVoiceLang] = useState("English");
  const [voiceSpeed, setVoiceSpeed] = useState("Normal");
  const [autoSwitchModel, setAutoSwitchModel] = useState(true);
  const [discordWebhook, setDiscordWebhook] = useState("");
  const [tgToken, setTgToken] = useState("");
  const [tgChatId, setTgChatId] = useState("");
  const [copiedOrg, setCopiedOrg] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [keyPreview, setKeyPreview] = useState<string | null>(null);
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [keyLoading, setKeyLoading] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setNameDraft(customName);
    setPromptDraft(systemPrompt);
    setWorkRole(
      localStorage.getItem("claude_work_role") || "Software engineer"
    );
    setByokKey(localStorage.getItem("claude_byok_key") || "");
    setDiscordWebhook(localStorage.getItem("claude_discord_webhook") || "");
    setTgToken(localStorage.getItem("claude_tg_token") || "");
    setTgChatId(localStorage.getItem("claude_tg_chat_id") || "");
    setSavedNotice(null);

    fetch("/api/usage")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStats(data);
      })
      .catch(() => {});

    setNewApiKey(null);
    setKeyError(null);
    if (userEmail) {
      fetch("/api/keys")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.keyPreview) setKeyPreview(d.keyPreview);
          else setKeyPreview(null);
        })
        .catch(() => {});
    }
  }, [open, initialTab, customName, systemPrompt]);

  if (!open) return null;

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleSaveAccount = () => {
    const cleanName = nameDraft.trim();
    onChangeName(cleanName);
    if (cleanName) {
      localStorage.setItem("claude_user_name", cleanName);
    } else {
      localStorage.removeItem("claude_user_name");
    }
    localStorage.setItem("claude_work_role", workRole);
    flashNotice("Profile updated.");
  };

  const handleSaveInstructions = () => {
    onChangeSystemPrompt(promptDraft);
    flashNotice("Custom instructions saved.");
  };

  const handleSaveKey = () => {
    const clean = byokKey.trim();
    if (clean) {
      localStorage.setItem("claude_byok_key", clean);
    } else {
      localStorage.removeItem("claude_byok_key");
    }
    flashNotice("API key preference saved.");
  };

  const orgId = userEmail
    ? `org-${userEmail.split("@")[0].replace(/[^a-z0-9]/gi, "").slice(0, 8)}-free`
    : "guest-session-local";

  const msgUsed = userEmail ? stats?.messagesUsed ?? 0 : guestMsgCount;
  const msgLimit = userEmail ? stats?.messagesLimit ?? 17 : 3;
  const imgUsed = stats?.imagesUsed ?? 0;
  const imgLimit = userEmail ? stats?.imagesLimit ?? 5 : 1;
  const vidUsed = stats?.videosUsed ?? 0;
  const vidLimit = userEmail ? stats?.videosLimit ?? 3 : 1;
  const voiceUsed = stats?.voicesUsed ?? 0;
  const voiceLimit = userEmail ? stats?.voicesLimit ?? 2 : 1;
  const storageBytes = stats?.storageUsedBytes ?? 0;
  const storageMb = (storageBytes / (1024 * 1024)).toFixed(2);
  const storageLimitMb = Math.round(
    (stats?.storageLimitBytes ?? 150 * 1024 * 1024) / (1024 * 1024)
  );

  const navItems: Array<{ id: SettingsTab; label: string; icon: typeof User }> =
    [
      { id: "account", label: "Account", icon: User },
      { id: "billing", label: "Billing", icon: CreditCard },
      { id: "your_claude", label: "Your Claude", icon: Sparkles },
      { id: "capabilities", label: "Capabilities", icon: Briefcase },
      { id: "usage", label: "Usage & Storage", icon: BarChart3 },
    ];

  const filteredNav = navItems.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const displayInitial = (nameDraft || userEmail || "G")[0].toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[560px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#343434] bg-[#202020] text-[#F5F5F5] shadow-2xl md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Sidebar (matching Claude Settings) */}
        <div className="flex shrink-0 flex-col border-b border-[#343434] bg-[#171717] p-3 md:w-56 md:border-b-0 md:border-r">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="text-sm font-semibold text-[#F5F5F5]">
              Settings
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[#A0A0A0] hover:bg-[#303030] hover:text-[#F5F5F5] md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mb-3 hidden md:block">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#A0A0A0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="w-full rounded-lg border border-[#343434] bg-[#202020] py-1.5 pr-2.5 pl-8 text-xs text-[#F5F5F5] placeholder-[#A0A0A0] outline-none focus:border-[#454545]"
            />
          </div>

          <div className="flex flex-row gap-1.5 overflow-x-auto pb-1 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-hidden md:pb-0">
            {filteredNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium outline-none transition ${
                    tab === item.id
                      ? "bg-[#303030] text-[#F5F5F5]"
                      : "text-[#A0A0A0] hover:bg-[#262626] hover:text-[#F5F5F5]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="my-1.5 hidden h-px shrink-0 bg-[#343434] md:block" />

            <button
              type="button"
              onClick={() => setTab("plugins")}
              className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium outline-none transition ${
                tab === "plugins"
                  ? "bg-[#303030] text-[#F5F5F5]"
                  : "text-[#A0A0A0] hover:bg-[#262626] hover:text-[#F5F5F5]"
              }`}
            >
              <Plug className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>Plugins</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPricing();
              }}
              className="hidden shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-[#A0A0A0] outline-none transition hover:bg-[#262626] hover:text-[#F5F5F5] md:flex"
            >
              <Code2 className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>Code &amp; Plans</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTab("api_keys")}
            className={`mt-2 hidden items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium outline-none transition md:flex ${
              tab === "api_keys"
                ? "bg-[#303030] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:bg-[#262626] hover:text-[#F5F5F5]"
            }`}
          >
            <span className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5" />
              API keys
            </span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right Content Area */}
        <div className="flex min-w-0 flex-1 flex-col bg-[#202020]">
          <div className="flex items-center justify-between border-b border-[#343434] px-6 py-3.5">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              {tab === "account"
                ? "Profile"
                : tab === "billing"
                  ? "Billing & Plan"
                  : tab === "your_claude"
                    ? "Your Claude"
                    : tab === "capabilities"
                      ? "Capabilities"
                      : tab === "usage"
                        ? "Usage & Storage"
                        : tab === "plugins"
                          ? "Plugins & Skills"
                          : "API Keys (BYOK)"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="hidden rounded-lg p-1 text-[#A0A0A0] outline-none hover:bg-[#383838] hover:text-[#F5F5F5] md:block"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 text-sm">
            {tab === "account" && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#F5F5F5]">
                      Profile photo
                    </div>
                    <div className="text-[11px] text-[#A0A0A0]">
                      Synced from your active account
                    </div>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#6D5DF6] text-sm font-semibold text-white">
                    {displayInitial}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <label className="text-xs text-[#F5F5F5]">
                    What should Claude call you?
                  </label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757] sm:w-64"
                  />
                </div>

                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <label className="text-xs text-[#F5F5F5]">
                    What best describes your work?
                  </label>
                  <select
                    value={workRole}
                    onChange={(e) => setWorkRole(e.target.value)}
                    className="w-full rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757] sm:w-64"
                  >
                    {WORK_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-[#F5F5F5]">
                    Organization ID
                  </span>
                  <div className="flex items-center gap-2 text-xs text-[#A0A0A0]">
                    <span className="font-mono">{orgId}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(orgId);
                        setCopiedOrg(true);
                        setTimeout(() => setCopiedOrg(false), 1500);
                      }}
                      className="rounded p-1 hover:bg-[#303030] hover:text-[#F5F5F5]"
                    >
                      {copiedOrg ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#343434] pt-4">
                  <div>
                    <div className="text-xs font-medium text-[#F5F5F5]">
                      Session
                    </div>
                    <div className="text-[11px] text-[#A0A0A0]">
                      {userEmail || "Guest mode (not signed in)"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveAccount}
                      className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
                    >
                      Save
                    </button>
                    {userEmail ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSignOut();
                          onClose();
                        }}
                        className="rounded-lg border border-[#414141] bg-[#171717] px-3.5 py-1.5 text-xs font-medium text-[#F5F5F5] hover:bg-[#303030]"
                      >
                        Log out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuth();
                        }}
                        className="rounded-lg border border-[#414141] bg-[#171717] px-3.5 py-1.5 text-xs font-medium text-[#F5F5F5] hover:bg-[#303030]"
                      >
                        Log in
                      </button>
                    )}
                  </div>
                </div>
                {savedNotice && (
                  <p className="text-xs text-emerald-400">{savedNotice}</p>
                )}
              </div>
            )}

            {tab === "billing" && (
              <div className="space-y-5">
                <div className="flex items-center justify-between rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div>
                    <div className="text-sm font-semibold text-[#F5F5F5]">
                      {stats?.planName || "Free"} plan
                    </div>
                    <div className="text-xs text-[#A0A0A0]">
                      {stats?.planTier === "ultra"
                        ? "Unlimited messages · Unlimited HD images · 10 GB storage"
                        : `${msgLimit} messages/day · ${imgLimit} HD images/day · ${storageLimitMb >= 1024 ? `${Math.round(storageLimitMb / 1024)} GB` : `${storageLimitMb} MB`} storage`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPricing();
                    }}
                    className="rounded-lg bg-[#F5F5F5] px-3.5 py-1.5 text-xs font-medium text-[#171717] hover:bg-white"
                  >
                    Upgrade plan
                  </button>
                </div>

                <ul className="space-y-2.5 text-xs text-[#A0A0A0]">
                  {[
                    "Chat on web & mobile responsive interface",
                    "Generate studio-grade 16:9 & 1:1 images with FLUX & Lucid Origin",
                    "Write, edit, and preview live HTML & SVG Artifacts",
                    "Built-in Web Search & YouTube video analysis",
                    "18+ built-in Skills (21st.dev, Graphify, Playwright, GameDev 3D)",
                    "150 MB free cloud chat & artifact storage",
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#D97757]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-[#343434] pt-4">
                  <div className="text-xs font-medium text-[#F5F5F5]">
                    Invoices
                  </div>
                  <div className="mt-1 text-xs text-[#A0A0A0]">
                    No invoices to show.
                  </div>
                </div>
              </div>
            )}

            {tab === "your_claude" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#A0A0A0]">
                    Custom Instructions (System Prompt)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPromptDraft(
                        "Always respond in clear Roman Urdu / English mix."
                      )
                    }
                    className="text-[11px] text-[#D97757] hover:underline"
                  >
                    Roman Urdu preset
                  </button>
                </div>
                <textarea
                  rows={7}
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  placeholder="Tell Claude how you prefer responses (language, tone, coding stack, etc.)..."
                  className="w-full resize-none rounded-xl border border-[#343434] bg-[#171717] px-3.5 py-2.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-emerald-400">
                    {savedNotice || ""}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveInstructions}
                    className="rounded-lg bg-[#D97757] px-4 py-2 text-xs font-medium text-white hover:bg-[#c56849]"
                  >
                    Save Instructions
                  </button>
                </div>
              </div>
            )}

            {tab === "capabilities" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#F5F5F5]">
                    Spoken language
                  </span>
                  <select
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value)}
                    className="rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none"
                  >
                    <option>English</option>
                    <option>Urdu / Roman Urdu</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#F5F5F5]">Voice speed</span>
                  <select
                    value={voiceSpeed}
                    onChange={(e) => setVoiceSpeed(e.target.value)}
                    className="rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none"
                  >
                    <option>Normal</option>
                    <option>Fast</option>
                    <option>Calm</option>
                  </select>
                </div>

                <div className="flex items-center justify-between border-t border-[#343434] pt-4">
                  <div>
                    <div className="text-xs font-medium text-[#F5F5F5]">
                      Automatic model failover
                    </div>
                    <div className="text-[11px] text-[#A0A0A0]">
                      Automatically switch to backup models when traffic spikes
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoSwitchModel((v) => !v)}
                    className={`h-5 w-9 rounded-full p-0.5 transition ${
                      autoSwitchModel ? "bg-[#D97757]" : "bg-[#383838]"
                    }`}
                  >
                    <div
                      className={`h-4 w-4 rounded-full bg-white transition-transform ${
                        autoSwitchModel ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-3 border-t border-[#343434] pt-4">
                  <div className="text-xs font-medium text-[#F5F5F5]">
                    Discord &amp; Telegram Webhook (Optional, 100% Free)
                  </div>
                  <input
                    type="url"
                    value={discordWebhook}
                    onChange={(e) => setDiscordWebhook(e.target.value)}
                    placeholder="Discord Webhook URL (https://discord.com/api/webhooks/...)"
                    className="w-full rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="password"
                      value={tgToken}
                      onChange={(e) => setTgToken(e.target.value)}
                      placeholder="Telegram Bot Token"
                      className="w-full rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                    />
                    <input
                      type="text"
                      value={tgChatId}
                      onChange={(e) => setTgChatId(e.target.value)}
                      placeholder="Telegram Chat ID"
                      className="w-full rounded-lg border border-[#343434] bg-[#171717] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-emerald-400">
                      {savedNotice || ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.setItem(
                          "claude_discord_webhook",
                          discordWebhook.trim()
                        );
                        localStorage.setItem("claude_tg_token", tgToken.trim());
                        localStorage.setItem(
                          "claude_tg_chat_id",
                          tgChatId.trim()
                        );
                        flashNotice("Webhooks saved.");
                      }}
                      className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
                    >
                      Save Webhooks
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === "usage" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Daily Messages
                    </span>
                    <span className="text-[#A0A0A0]">
                      {msgUsed} / {msgLimit}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-[#D97757]"
                      style={{
                        width: `${Math.min(100, (msgUsed / msgLimit) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Daily HD Images
                    </span>
                    <span className="text-[#A0A0A0]">
                      {imgUsed} / {imgLimit}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-[#D97757]"
                      style={{
                        width: `${Math.min(100, (imgUsed / imgLimit) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Daily Video Downloads
                    </span>
                    <span className="text-[#A0A0A0]">
                      {vidUsed} / {vidLimit}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{
                        width: `${Math.min(100, (vidUsed / vidLimit) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Daily AI Voiceovers
                    </span>
                    <span className="text-[#A0A0A0]">
                      {voiceUsed} / {voiceLimit}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-purple-500"
                      style={{
                        width: `${Math.min(100, (voiceUsed / voiceLimit) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Claude Code Tokens &amp; Projects
                    </span>
                    <span className="text-[#A0A0A0]">
                      {(stats?.maxOutputTokens ?? 4096).toLocaleString()} tok/reply ·{" "}
                      {stats?.codeProjectsUsed ?? 0} /{" "}
                      {(stats?.codeProjectsLimit ?? 3) >= 9999
                        ? "Unlimited"
                        : stats?.codeProjectsLimit ?? 3}{" "}
                      projects
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${Math.min(
                          100,
                          ((stats?.codeProjectsUsed ?? 0) /
                            (stats?.codeProjectsLimit ?? 3)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Cloud Storage ({stats?.planName || "Free"} Plan)
                    </span>
                    <span className="text-[#A0A0A0]">
                      {userEmail
                        ? `${storageMb} MB / ${storageLimitMb} MB`
                        : "Sign in to save chats (150 MB free)"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.min(
                          100,
                          (Number(storageMb) / storageLimitMb) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === "plugins" && (
              <div className="space-y-2.5">
                <p className="mb-3 text-xs text-[#A0A0A0]">
                  Toggle built-in Tools &amp; Skills right here without leaving your chat.
                </p>
                {PLUGINS.map((plugin) => {
                  const isOn = enabledPlugins[plugin.id] !== false;
                  return (
                    <div
                      key={plugin.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#343434] bg-[#171717] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#F5F5F5]">
                          <span className="truncate">{plugin.name}</span>
                          <span className="rounded bg-[#262626] px-1.5 py-0.5 text-[10px] text-[#A0A0A0]">
                            {plugin.category}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#A0A0A0]">
                          {plugin.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTogglePlugin(plugin.id)}
                        className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition ${
                          isOn ? "bg-[#D97757]" : "bg-[#383838]"
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            isOn ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === "api_keys" && (
              <div className="space-y-5">
                {/* External IDE API Key Generator (Pro / Ultra) */}
                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#F5F5F5]">
                        Claude Clone API Key (Antigravity / Cursor / CLI)
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#A0A0A0]">
                        Requires Pro (8,192 tok) or Ultra (13,000 tok) plan.
                        Shares your daily account quota.
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#262626] px-2 py-0.5 text-[10px] font-medium text-[#D97757]">
                      {stats?.planName || "Free"}
                    </span>
                  </div>

                  {!userEmail ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuth();
                      }}
                      className="mt-3 rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
                    >
                      Sign in first
                    </button>
                  ) : !stats?.apiKeyAccess ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#343434] bg-[#202020] px-3 py-2.5">
                      <span className="text-[11px] text-[#A0A0A0]">
                        Upgrade to Pro or Ultra to create your personal IDE API
                        key.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPricing();
                        }}
                        className="rounded-lg bg-[#D97757] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#c56849]"
                      >
                        Upgrade Plan
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      <div className="rounded-lg border border-[#343434] bg-[#202020] px-3 py-2 text-[11px] text-[#A0A0A0]">
                        Endpoint:{" "}
                        <code className="text-[#F5F5F5]">
                          {typeof window !== "undefined"
                            ? `${window.location.origin}/api/v1`
                            : "https://claude-clone-liart.vercel.app/api/v1"}
                        </code>
                      </div>

                      {newApiKey && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs">
                          <code className="truncate text-emerald-300">
                            {newApiKey}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(newApiKey);
                              setCopiedKey(true);
                              setTimeout(() => setCopiedKey(false), 1500);
                            }}
                            className="shrink-0 rounded bg-[#262626] px-2 py-1 text-[11px] text-white"
                          >
                            {copiedKey ? "Copied" : "Copy"}
                          </button>
                        </div>
                      )}

                      {keyPreview && !newApiKey && (
                        <div className="text-[11px] text-[#A0A0A0]">
                          Active key:{" "}
                          <code className="text-[#F5F5F5]">{keyPreview}</code>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={keyLoading}
                          onClick={async () => {
                            setKeyLoading(true);
                            setKeyError(null);
                            try {
                              const r = await fetch("/api/keys", {
                                method: "POST",
                              });
                              const d = (await r.json()) as {
                                apiKey?: string;
                                keyPreview?: string;
                                error?: string;
                              };
                              if (!r.ok) throw new Error(d.error || "Failed");
                              if (d.apiKey) setNewApiKey(d.apiKey);
                              if (d.keyPreview) setKeyPreview(d.keyPreview);
                            } catch (e) {
                              setKeyError(
                                e instanceof Error ? e.message : "Failed"
                              );
                            } finally {
                              setKeyLoading(false);
                            }
                          }}
                          className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
                        >
                          {keyPreview ? "Regenerate Key" : "Create API Key"}
                        </button>
                        {keyPreview && (
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch("/api/keys", { method: "DELETE" });
                              setKeyPreview(null);
                              setNewApiKey(null);
                            }}
                            className="rounded-lg border border-[#343434] bg-[#202020] px-3 py-1.5 text-xs text-red-400 hover:bg-[#2A2A2A]"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                      {keyError && (
                        <p className="text-[11px] text-red-400">{keyError}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Personal BYOK */}
                <div className="space-y-2 border-t border-[#343434] pt-4">
                  <div className="text-xs font-medium text-[#F5F5F5]">
                    Personal Provider Key (Optional BYOK)
                  </div>
                  <p className="text-[11px] text-[#A0A0A0]">
                    Optional: store your own Anthropic, Gemini, or Groq key
                    locally.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={byokKey}
                      onChange={(e) => setByokKey(e.target.value)}
                      placeholder="sk-ant-... or AIza... or gsk_..."
                      className="min-w-0 flex-1 rounded-lg border border-[#343434] bg-[#171717] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveKey}
                      className="rounded-lg bg-[#383838] px-4 py-2 text-xs font-medium text-white hover:bg-[#454545]"
                    >
                      Save
                    </button>
                  </div>
                  {savedNotice && (
                    <p className="text-xs text-emerald-400">{savedNotice}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
