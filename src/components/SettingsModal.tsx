"use client";

import { useEffect, useState } from "react";
import { BarChart3, KeyRound, Sliders, User, X } from "lucide-react";

type UsageStats = {
  signedIn: boolean;
  email: string | null;
  messagesUsed: number;
  messagesLimit: number;
  imagesUsed: number;
  imagesLimit: number;
  storageUsedBytes: number;
  storageLimitBytes: number;
};

type Props = {
  open: boolean;
  onClose: () => void;
  userEmail: string | null;
  customName: string;
  onChangeName: (name: string) => void;
  systemPrompt: string;
  onChangeSystemPrompt: (prompt: string) => void;
  guestMsgCount: number;
  onOpenAuth: () => void;
  onSignOut: () => void;
};

export function SettingsModal({
  open,
  onClose,
  userEmail,
  customName,
  onChangeName,
  systemPrompt,
  onChangeSystemPrompt,
  guestMsgCount,
  onOpenAuth,
  onSignOut,
}: Props) {
  const [tab, setTab] = useState<"general" | "usage" | "account">("general");
  const [nameDraft, setNameDraft] = useState(customName);
  const [promptDraft, setPromptDraft] = useState(systemPrompt);
  const [byokKey, setByokKey] = useState("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<UsageStats | null>(null);

  useEffect(() => {
    if (!open) return;
    setNameDraft(customName);
    setPromptDraft(systemPrompt);
    setByokKey(localStorage.getItem("claude_byok_key") || "");
    setSavedNotice(null);

    fetch("/api/usage")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStats(data);
      })
      .catch(() => {});
  }, [open, customName, systemPrompt]);

  if (!open) return null;

  const handleSaveGeneral = () => {
    const cleanName = nameDraft.trim();
    onChangeName(cleanName);
    if (cleanName) {
      localStorage.setItem("claude_user_name", cleanName);
    } else {
      localStorage.removeItem("claude_user_name");
    }
    onChangeSystemPrompt(promptDraft);
    setSavedNotice("Settings saved.");
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleSaveKey = () => {
    const clean = byokKey.trim();
    if (clean) {
      localStorage.setItem("claude_byok_key", clean);
    } else {
      localStorage.removeItem("claude_byok_key");
    }
    setSavedNotice("API key preference updated.");
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const msgUsed = userEmail ? stats?.messagesUsed ?? 0 : guestMsgCount;
  const msgLimit = userEmail ? stats?.messagesLimit ?? 17 : 3;
  const imgUsed = stats?.imagesUsed ?? 0;
  const imgLimit = userEmail ? stats?.imagesLimit ?? 5 : 1;
  const storageBytes = stats?.storageUsedBytes ?? 0;
  const storageMb = (storageBytes / (1024 * 1024)).toFixed(2);
  const storageLimitMb = Math.round(
    (stats?.storageLimitBytes ?? 150 * 1024 * 1024) / (1024 * 1024)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#414141] bg-[#202020] text-[#F5F5F5] shadow-2xl md:h-[480px] md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Nav */}
        <div className="flex shrink-0 flex-row gap-1 border-b border-[#343434] bg-[#171717] p-3 md:w-48 md:flex-col md:border-b-0 md:border-r">
          <div className="hidden px-2.5 pb-2 text-xs font-semibold tracking-wide text-[#A0A0A0] uppercase md:block">
            Settings
          </div>
          <button
            type="button"
            onClick={() => setTab("general")}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium outline-none transition ${
              tab === "general"
                ? "bg-[#303030] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:bg-[#262626] hover:text-[#F5F5F5]"
            }`}
          >
            <Sliders className="h-4 w-4" />
            General
          </button>
          <button
            type="button"
            onClick={() => setTab("usage")}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium outline-none transition ${
              tab === "usage"
                ? "bg-[#303030] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:bg-[#262626] hover:text-[#F5F5F5]"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Usage & Storage
          </button>
          <button
            type="button"
            onClick={() => setTab("account")}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium outline-none transition ${
              tab === "account"
                ? "bg-[#303030] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:bg-[#262626] hover:text-[#F5F5F5]"
            }`}
          >
            <User className="h-4 w-4" />
            Account & Keys
          </button>
        </div>

        {/* Right Panel */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[#343434] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              {tab === "general"
                ? "General & Custom Instructions"
                : tab === "usage"
                  ? "Daily Usage & Cloud Storage"
                  : "Account & API Keys"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[#A0A0A0] outline-none hover:bg-[#383838] hover:text-[#F5F5F5]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 text-sm">
            {tab === "general" && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#A0A0A0]">
                    What should Claude call you?
                  </label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-[#414141] bg-[#171717] px-3.5 py-2 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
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
                    rows={5}
                    value={promptDraft}
                    onChange={(e) => setPromptDraft(e.target.value)}
                    placeholder="e.g. Keep answers concise, write clean TypeScript, or reply in Roman Urdu..."
                    className="w-full resize-none rounded-xl border border-[#414141] bg-[#171717] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D97757]"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-emerald-400">
                    {savedNotice || ""}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveGeneral}
                    className="rounded-xl bg-[#D97757] px-4 py-2 text-xs font-medium text-white hover:bg-[#c56849]"
                  >
                    Save Changes
                  </button>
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
                      className="h-full rounded-full bg-[#D97757] transition-all"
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
                      className="h-full rounded-full bg-[#D97757] transition-all"
                      style={{
                        width: `${Math.min(100, (imgUsed / imgLimit) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F5F5]">
                      Cloud Chat Storage
                    </span>
                    <span className="text-[#A0A0A0]">
                      {userEmail
                        ? `${storageMb} MB / ${storageLimitMb} MB`
                        : "Sign in to save chats (150 MB free)"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#303030]">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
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

            {tab === "account" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="text-xs text-[#A0A0A0]">Signed in as</div>
                  <div className="mt-1 text-sm font-medium text-[#F5F5F5]">
                    {userEmail || "Guest mode (3 free messages, chats not saved)"}
                  </div>
                  <div className="mt-3">
                    {userEmail ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSignOut();
                          onClose();
                        }}
                        className="rounded-lg border border-[#414141] bg-[#262626] px-3.5 py-1.5 text-xs font-medium text-[#F5F5F5] hover:bg-[#383838]"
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
                        className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
                      >
                        Log in / Sign up
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#343434] bg-[#171717] p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-[#F5F5F5]">
                    <KeyRound className="h-3.5 w-3.5 text-[#D97757]" />
                    Personal API Key (Optional)
                  </div>
                  <p className="mb-2.5 text-[11px] text-[#A0A0A0]">
                    Free shared keys are already active. Save your own key here
                    for future BYOK unlimited mode.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={byokKey}
                      onChange={(e) => setByokKey(e.target.value)}
                      placeholder="sk-ant-... or AIza... or gsk_..."
                      className="min-w-0 flex-1 rounded-lg border border-[#414141] bg-[#202020] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveKey}
                      className="rounded-lg bg-[#383838] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:bg-[#454545]"
                    >
                      Save
                    </button>
                  </div>
                  {savedNotice && (
                    <p className="mt-2 text-xs text-emerald-400">{savedNotice}</p>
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
