"use client";

import { useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Code2,
  FileSpreadsheet,
  FileText,
  Globe,
  Languages,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
} from "lucide-react";

type PluginItem = {
  id: string;
  name: string;
  description: string;
  author: string;
  category: "Tool" | "Skill";
  icon:
    | "web"
    | "artifacts"
    | "youtube"
    | "vision"
    | "urdu"
    | "prompt"
    | "url"
    | "data";
};

const PLUGINS: PluginItem[] = [
  {
    id: "duckduckgo",
    name: "DuckDuckGo Web Search",
    description: "Live web search for latest news & facts (100% Free)",
    author: "Built-in",
    category: "Tool",
    icon: "web",
  },
  {
    id: "artifacts",
    name: "Artifacts & 3D Studio",
    description: "Build interactive HTML, Tailwind & Three.js 3D websites",
    author: "Built-in",
    category: "Tool",
    icon: "artifacts",
  },
  {
    id: "youtube",
    name: "YouTube Video Analyzer",
    description: "Analyze any YouTube link & generate scene/video prompts",
    author: "Built-in",
    category: "Tool",
    icon: "youtube",
  },
  {
    id: "vision",
    name: "Image & PDF Reader",
    description: "Extract text, code, and insights from images & PDFs",
    author: "Built-in",
    category: "Tool",
    icon: "vision",
  },
  {
    id: "roman_urdu",
    name: "Roman Urdu & Multilingual",
    description: "Natural Roman Urdu, Urdu & English responses",
    author: "Built-in",
    category: "Skill",
    icon: "urdu",
  },
  {
    id: "prompt_pro",
    name: "Prompt & Script Engineer",
    description: "Craft pro AI image/video prompts & YouTube scripts",
    author: "Built-in",
    category: "Skill",
    icon: "prompt",
  },
  {
    id: "url_reader",
    name: "Webpage Reader",
    description: "Read & summarize any public website link",
    author: "Built-in",
    category: "Tool",
    icon: "url",
  },
  {
    id: "data_csv",
    name: "CSV & JSON Analyzer",
    description: "Analyze uploaded spreadsheets, CSV, and JSON files",
    author: "Built-in",
    category: "Skill",
    icon: "data",
  },
];

function PluginBadgeIcon({ icon }: { icon: PluginItem["icon"] }) {
  switch (icon) {
    case "web":
      return <Globe className="h-5 w-5 text-emerald-400" />;
    case "artifacts":
      return <Code2 className="h-5 w-5 text-[#D97757]" />;
    case "youtube":
      return <Video className="h-5 w-5 text-red-400" />;
    case "vision":
      return <FileText className="h-5 w-5 text-sky-400" />;
    case "urdu":
      return <Languages className="h-5 w-5 text-amber-400" />;
    case "prompt":
      return <Sparkles className="h-5 w-5 text-purple-400" />;
    case "url":
      return <Globe className="h-5 w-5 text-cyan-400" />;
    case "data":
      return <FileSpreadsheet className="h-5 w-5 text-lime-400" />;
  }
}

type Props = {
  enabledPlugins: Record<string, boolean>;
  onTogglePlugin: (id: string) => void;
};

export function PluginsView({ enabledPlugins, onTogglePlugin }: Props) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"All" | "Tools" | "Skills">("All");

  const filtered = PLUGINS.filter((p) => {
    const matchesTab =
      tab === "All" ||
      (tab === "Tools" && p.category === "Tool") ||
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
          <div>
            <h1 className="font-serif text-3xl font-normal text-[#F5F5F5]">
              Plugins
            </h1>
            <p className="mt-1 text-xs text-[#A0A0A0]">
              100% free built-in tools &amp; skills — no extra tokens needed.
            </p>
          </div>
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
              placeholder="Search free plugins"
              className="w-full bg-transparent text-sm text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0]"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#202020] p-1 text-xs font-medium">
            {(["All", "Tools", "Skills"] as const).map((t) => (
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
        </div>

        {/* Your plugins */}
        <div className="mt-7 border-b border-[#343434] pb-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#F5F5F5]">
              Active plugins
            </h2>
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
              : "duckduckgo web search, artifacts & 3d studio"}
          </p>
        </div>

        {/* Built-in Free Plugins */}
        <div className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#F5F5F5]">
              Free built-in plugins
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-x-8 gap-y-1 md:grid-cols-2">
            {filtered.map((plugin) => {
              const isEnabled =
                enabledPlugins[plugin.id] !== undefined
                  ? Boolean(enabledPlugins[plugin.id])
                  : true;
              return (
                <div
                  key={plugin.id}
                  onClick={() => onTogglePlugin(plugin.id)}
                  className="flex cursor-pointer items-center justify-between rounded-xl border-b border-[#343434] px-2 py-4 transition hover:bg-[#202020]"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2A2A28]">
                      <PluginBadgeIcon icon={plugin.icon} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F5F5F5]">
                          {plugin.name}
                        </span>
                        <BadgeCheck className="h-3.5 w-3.5 text-[#5D9CEC]" />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#A0A0A0]">
                        {plugin.description}
                      </p>
                      <p className="mt-1 text-[11px] text-[#A0A0A0]">
                        {plugin.category} · Free · {plugin.author}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`ml-2 shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                      isEnabled
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-[#303030] text-[#A0A0A0]"
                    }`}
                  >
                    {isEnabled ? "Active" : "Off"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
