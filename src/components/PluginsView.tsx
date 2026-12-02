"use client";

import { useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  Globe,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

type PluginItem = {
  id: string;
  name: string;
  description: string;
  author: string;
  category: "Connector" | "Skill";
  icon:
    | "drive"
    | "gmail"
    | "calendar"
    | "ms365"
    | "sheets"
    | "canva"
    | "slack"
    | "notion"
    | "web";
};

const PLUGINS: PluginItem[] = [
  {
    id: "gdrive",
    name: "Google Drive",
    description: "Search, read, and upload files instantly",
    author: "Google",
    category: "Connector",
    icon: "drive",
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Draft replies, summarize threads, & search your inbox",
    author: "Google",
    category: "Connector",
    icon: "gmail",
  },
  {
    id: "gcalendar",
    name: "Google Calendar",
    description: "Manage your schedule and coordinate meetings effortlessly",
    author: "Google",
    category: "Connector",
    icon: "calendar",
  },
  {
    id: "ms365",
    name: "Microsoft 365",
    description: "Connect your Outlook mail, calendar, and files to Claude",
    author: "Anthropic",
    category: "Connector",
    icon: "ms365",
  },
  {
    id: "gsheets",
    name: "Google Sheets",
    description: "Read, analyze, and update your spreadsheets",
    author: "Google",
    category: "Connector",
    icon: "sheets",
  },
  {
    id: "canva",
    name: "Canva",
    description: "Search, create, autofill, and export Canva designs",
    author: "Canva",
    category: "Connector",
    icon: "canva",
  },
  {
    id: "slack",
    name: "Slack",
    description: "Send messages, create canvases, and fetch Slack data",
    author: "Slack",
    category: "Connector",
    icon: "slack",
  },
  {
    id: "notion",
    name: "Notion",
    description: "Connect your Notion workspace to search, update, and...",
    author: "Notion",
    category: "Connector",
    icon: "notion",
  },
  {
    id: "duckduckgo",
    name: "DuckDuckGo Web Search",
    description: "Free live web search with zero API keys required",
    author: "Built-in",
    category: "Skill",
    icon: "web",
  },
];

function BrandIcon({ icon }: { icon: PluginItem["icon"] }) {
  switch (icon) {
    case "drive":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <path fill="#0066DA" d="M4.5 19.5 8 13.5h12l-3.5 6H4.5Z" />
          <path fill="#00AC47" d="M8.5 3.5h7l-7 12-3.5-6 3.5-6Z" />
          <path fill="#FFBA00" d="M15.5 3.5H8.5l7 12h7l-7-12Z" />
        </svg>
      );
    case "gmail":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <path fill="#4285F4" d="M3 6.5v11h3.5V10L12 14l5.5-4v7.5H21v-11L12 13 3 6.5Z" />
          <path fill="#EA4335" d="M3 6.5 12 13l9-6.5V5.5A1.5 1.5 0 0 0 19.5 4L12 9.5 4.5 4A1.5 1.5 0 0 0 3 5.5v1Z" />
        </svg>
      );
    case "calendar":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="#FFFFFF" />
          <path fill="#4285F4" d="M3 6a3 3 0 0 1 3-3h12v4H3V6Z" />
          <path fill="#34A853" d="M18 3a3 3 0 0 1 3 3v12h-3V3Z" />
          <path fill="#FBBC04" d="M3 18h15v3H6a3 3 0 0 1-3-3Z" />
          <path fill="#EA4335" d="M18 18h3v0a3 3 0 0 1-3 3v-3Z" />
          <text
            x="12"
            y="16"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="bold"
            fill="#1967D2"
          >
            31
          </text>
        </svg>
      );
    case "ms365":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="3" y="3" width="8.5" height="8.5" fill="#F25022" />
          <rect x="12.5" y="3" width="8.5" height="8.5" fill="#7FBA00" />
          <rect x="3" y="12.5" width="8.5" height="8.5" fill="#00A4EF" />
          <rect x="12.5" y="12.5" width="8.5" height="8.5" fill="#FFB900" />
        </svg>
      );
    case "sheets":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="4" y="2.5" width="16" height="19" rx="2" fill="#0F9D58" />
          <rect x="7" y="10" width="10" height="7" fill="#FFFFFF" opacity="0.9" />
          <line x1="7" y1="13.5" x2="17" y2="13.5" stroke="#0F9D58" strokeWidth="1.2" />
          <line x1="12" y1="10" x2="12" y2="17" stroke="#0F9D58" strokeWidth="1.2" />
        </svg>
      );
    case "canva":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <circle cx="12" cy="12" r="10" fill="#00C4CC" />
          <text
            x="12"
            y="16"
            textAnchor="middle"
            fontSize="12"
            fontStyle="italic"
            fontWeight="bold"
            fill="#FFFFFF"
          >
            C
          </text>
        </svg>
      );
    case "slack":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="9.5" y="3" width="2.5" height="7" rx="1.25" fill="#36C5F0" />
          <rect x="14" y="9.5" width="7" height="2.5" rx="1.25" fill="#2EB67D" />
          <rect x="12" y="14" width="2.5" height="7" rx="1.25" fill="#ECB22E" />
          <rect x="3" y="12" width="7" height="2.5" rx="1.25" fill="#E01E5A" />
        </svg>
      );
    case "notion":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill="#FFFFFF" />
          <text
            x="12"
            y="16.5"
            textAnchor="middle"
            fontSize="13"
            fontWeight="bold"
            fontFamily="Georgia, serif"
            fill="#171717"
          >
            N
          </text>
        </svg>
      );
    default:
      return <Globe className="h-5 w-5 text-emerald-400" />;
  }
}

type Props = {
  enabledPlugins: Record<string, boolean>;
  onTogglePlugin: (id: string) => void;
};

export function PluginsView({ enabledPlugins, onTogglePlugin }: Props) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"All" | "Connectors" | "Skills">("All");
  const [selectedPlugin, setSelectedPlugin] = useState<PluginItem | null>(null);
  const [tokenInput, setTokenInput] = useState("");

  const filtered = PLUGINS.filter((p) => {
    const matchesTab =
      tab === "All" ||
      (tab === "Connectors" && p.category === "Connector") ||
      (tab === "Skills" && p.category === "Skill");
    const matchesQuery =
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.description.toLowerCase().includes(query.toLowerCase());
    return matchesTab && matchesQuery;
  });

  const activeNames = PLUGINS.filter((p) => enabledPlugins[p.id]).map((p) =>
    p.name.toLowerCase()
  );

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] px-8 py-6">
      <div className="mx-auto w-full max-w-5xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-3xl font-normal text-[#F5F5F5]">
            Plugins
          </h1>
          <button className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Filter Bar */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[#414141] bg-[#303030] px-3.5 py-2">
            <Search className="h-4 w-4 text-[#A0A0A0]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-sm text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0]"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#202020] p-1 text-xs font-medium">
            {(["All", "Connectors", "Skills"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-1.5 outline-none transition ${
                  tab === t
                    ? "bg-[#3B3B3B] text-[#F5F5F5]"
                    : "text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <button className="rounded-xl p-2 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]">
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            onClick={() => setSelectedPlugin(PLUGINS[5])}
            className="flex items-center gap-1 rounded-xl bg-[#F5F5F5] px-3.5 py-2 text-xs font-semibold text-[#171717] outline-none hover:bg-white"
          >
            Add
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Your plugins */}
        <div className="mt-7 border-b border-[#343434] pb-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#F5F5F5]">Your plugins</h2>
            <button
              onClick={() => setTab("All")}
              className="flex items-center gap-1 text-xs text-[#A0A0A0] outline-none hover:text-[#F5F5F5]"
            >
              Show all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-[#A0A0A0]">
            Included:{" "}
            {activeNames.length > 0
              ? activeNames.join(", ")
              : "duckduckgo web search, artifacts engine"}
          </p>
        </div>

        {/* Most used */}
        <div className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#F5F5F5]">Most used</h2>
            <button
              onClick={() => setTab("All")}
              className="flex items-center gap-1 text-xs text-[#A0A0A0] outline-none hover:text-[#F5F5F5]"
            >
              Show all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-x-8 gap-y-1 md:grid-cols-2">
            {filtered.map((plugin) => {
              const isEnabled = Boolean(enabledPlugins[plugin.id]);
              return (
                <div
                  key={plugin.id}
                  onClick={() => setSelectedPlugin(plugin)}
                  className="flex cursor-pointer items-center justify-between rounded-xl border-b border-[#343434] px-2 py-4 transition hover:bg-[#202020]"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center">
                      <BrandIcon icon={plugin.icon} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F5F5F5]">
                          {plugin.name}
                        </span>
                        <BadgeCheck className="h-3.5 w-3.5 text-[#A0A0A0]" />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#A0A0A0]">
                        {plugin.description}
                      </p>
                      <p className="mt-1 text-[11px] text-[#A0A0A0]">
                        {plugin.category} · By {plugin.author}
                      </p>
                    </div>
                  </div>

                  {isEnabled && (
                    <span className="ml-2 shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                      Active
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Plugin Setup Modal */}
      {selectedPlugin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setSelectedPlugin(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#414141] bg-[#202020] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandIcon icon={selectedPlugin.icon} />
                <h3 className="text-base font-semibold text-[#F5F5F5]">
                  {selectedPlugin.name}
                </h3>
              </div>
              <button
                onClick={() => setSelectedPlugin(null)}
                className="rounded-lg p-1 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[#A0A0A0]">
              {selectedPlugin.description}
            </p>

            {selectedPlugin.id !== "duckduckgo" && (
              <div className="mt-4">
                <label className="mb-1 block text-xs font-medium text-[#A0A0A0]">
                  Free OAuth / Personal Token
                </label>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={`Paste ${selectedPlugin.name} token...`}
                  className="w-full rounded-xl border border-[#414141] bg-[#303030] px-3.5 py-2 text-xs text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0] focus:border-[#D97757]"
                />
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setSelectedPlugin(null)}
                className="rounded-lg px-3.5 py-2 text-xs text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
              >
                Close
              </button>
              <button
                onClick={() => {
                  onTogglePlugin(selectedPlugin.id);
                  setTokenInput("");
                  setSelectedPlugin(null);
                }}
                className="rounded-lg bg-[#D97757] px-4 py-2 text-xs font-semibold text-white outline-none hover:bg-[#C66546]"
              >
                {enabledPlugins[selectedPlugin.id]
                  ? "Disable"
                  : "Connect & Enable"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
