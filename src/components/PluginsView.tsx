"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  FileUp,
  MoreHorizontal,
  Plug,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

export type CustomUserSkill = {
  id: string;
  name: string;
  repoUrl: string;
  instructions: string;
  enabled: boolean;
};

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
  | "data"
  | "sql"
  | "seo"
  | "resume"
  | "tutor";
};

export const PLUGINS: PluginItem[] = [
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
    id: "url_reader",
    name: "Webpage Reader",
    description: "Fetch & summarize any public website link automatically",
    author: "Built-in",
    category: "Tool",
    icon: "url",
  },
  {
    id: "data_csv",
    name: "CSV & JSON Analyzer",
    description: "Analyze uploaded spreadsheets, CSV, and JSON files",
    author: "Built-in",
    category: "Tool",
    icon: "data",
  },
  {
    id: "github_repo",
    name: "GitHub Repo Reader",
    description: "Paste any GitHub repo or file URL to read & debug code (Free)",
    author: "Built-in",
    category: "Tool",
    icon: "sql",
  },
  {
    id: "discord_telegram",
    name: "Discord & Telegram Sender",
    description: "Send any Claude reply directly to Discord or Telegram (Free)",
    author: "Built-in",
    category: "Tool",
    icon: "web",
  },
  {
    id: "sheets_csv",
    name: "Google Sheets & CSV Analyzer",
    description: "Paste a public Google Sheet link or CSV to analyze data (Free)",
    author: "Built-in",
    category: "Tool",
    icon: "data",
  },
  {
    id: "wiki_arxiv",
    name: "Wikipedia & ArXiv Research",
    description: "Fetch verified Wikipedia facts & ArXiv research papers (Free)",
    author: "Built-in",
    category: "Tool",
    icon: "tutor",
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
    id: "sql_db",
    name: "SQL & MongoDB Architect",
    description: "Write & optimize PostgreSQL, Supabase & MongoDB queries",
    author: "Built-in",
    category: "Skill",
    icon: "sql",
  },
  {
    id: "seo_writer",
    name: "SEO & Content Strategist",
    description: "High-ranking blog posts, meta tags & keyword outlines",
    author: "Built-in",
    category: "Skill",
    icon: "seo",
  },
  {
    id: "resume_pro",
    name: "Resume & Proposal Pro",
    description: "ATS-friendly CVs, cover letters & Upwork/Fiverr proposals",
    author: "Built-in",
    category: "Skill",
    icon: "resume",
  },
  {
    id: "ui_21st",
    name: "21st.dev UI Skill",
    description: "Modern React, Tailwind, Shadcn & glassmorphism components",
    author: "Built-in",
    category: "Skill",
    icon: "artifacts",
  },
  {
    id: "graphify",
    name: "Graphify Diagrams",
    description: "Interactive flowcharts, architecture & knowledge graphs",
    author: "Built-in",
    category: "Skill",
    icon: "seo",
  },
  {
    id: "compound_eng",
    name: "Compound Engineering",
    description: "Clean architecture, deep debugging & production refactoring",
    author: "Built-in",
    category: "Skill",
    icon: "sql",
  },
  {
    id: "playwright_qa",
    name: "Playwright QA Skill",
    description: "Automated E2E browser testing scripts & bug checks",
    author: "Built-in",
    category: "Skill",
    icon: "web",
  },
  {
    id: "gamedev_3d",
    name: "GameDev 3D (Godot & Unity)",
    description: "Godot, Unity, Unreal, Terrain 3D, Jolt Physics & NavMesh code",
    author: "Built-in",
    category: "Skill",
    icon: "prompt",
  },
  {
    id: "color_director",
    name: "Visual & Color Director",
    description: "Cinematic color grading, pro thumbnails, lighting & composition",
    author: "Built-in",
    category: "Skill",
    icon: "vision",
  },
  {
    id: "flow_studio",
    name: "Google Flow & Veo Prompt Studio",
    description: "Camera-ready Veo AI video prompts for Google Flow (flow.google.com)",
    author: "Built-in",
    category: "Skill",
    icon: "youtube",
  },
  {
    id: "study_tutor",
    name: "Math & Study Tutor",
    description: "Step-by-step math, science & exam preparation tutor",
    author: "Built-in",
    category: "Skill",
    icon: "tutor",
  },
];

function Glossy3DIcon({ icon }: { icon: PluginItem["icon"] }) {
  switch (icon) {
    case "web":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-web" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-web)" />
          <circle cx="18" cy="18" r="9" fill="none" stroke="#ECFDF5" strokeWidth="2" />
          <ellipse cx="18" cy="18" rx="4.5" ry="9" fill="none" stroke="#ECFDF5" strokeWidth="1.6" />
          <line x1="9" y1="18" x2="27" y2="18" stroke="#ECFDF5" strokeWidth="1.6" />
        </svg>
      );
    case "artifacts":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-art" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-art)" />
          <polygon points="18,8 27,13 27,23 18,28 9,23 9,13" fill="#FFF7ED" opacity="0.25" />
          <path d="M14 14l-4 4 4 4M22 14l4 4-4 4M19.5 12l-3 12" stroke="#FFF7ED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-yt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-yt)" />
          <rect x="7" y="10" width="22" height="16" rx="4.5" fill="#FFFFFF" />
          <polygon points="16,14 23,18 16,22" fill="#DC2626" />
        </svg>
      );
    case "vision":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-vis" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-vis)" />
          <rect x="9" y="8" width="18" height="20" rx="3" fill="#EFF6FF" />
          <line x1="13" y1="14" x2="23" y2="14" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
          <line x1="13" y1="19" x2="23" y2="19" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
          <line x1="13" y1="24" x2="19" y2="24" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "url":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-url" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-url)" />
          <path d="M15 21a4 4 0 0 1 0-6l3-3a4 4 0 0 1 6 6l-1.5 1.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M21 15a4 4 0 0 1 0 6l-3 3a4 4 0 0 1-6-6l1.5-1.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case "data":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-csv" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-csv)" />
          <rect x="8" y="10" width="20" height="16" rx="2.5" fill="#FFFFFF" opacity="0.95" />
          <line x1="8" y1="15" x2="28" y2="15" stroke="#15803D" strokeWidth="1.5" />
          <line x1="15" y1="10" x2="15" y2="26" stroke="#15803D" strokeWidth="1.5" />
        </svg>
      );
    case "urdu":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-urdu" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-urdu)" />
          <text x="18" y="23" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#FFFFFF">
            Aa
          </text>
        </svg>
      );
    case "prompt":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-pro" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="100%" stopColor="#7E22CE" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-pro)" />
          <path d="M18 8l2.5 7.5L28 18l-7.5 2.5L18 28l-2.5-7.5L8 18l7.5-2.5Z" fill="#FAF5FF" />
        </svg>
      );
    case "sql":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-sql" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#4338CA" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-sql)" />
          <ellipse cx="18" cy="12" rx="8" ry="3.2" fill="#EEF2FF" />
          <path d="M10 12v12c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2V12" fill="none" stroke="#EEF2FF" strokeWidth="2" />
          <path d="M10 18c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2" fill="none" stroke="#EEF2FF" strokeWidth="1.6" />
        </svg>
      );
    case "seo":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-seo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#DB2777" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-seo)" />
          <path d="M9 24l6-6 4 4 8-9" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <polyline points="22,13 27,13 27,18" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case "resume":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-res" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-res)" />
          <circle cx="18" cy="14" r="4" fill="#FFFFFF" />
          <path d="M11 26c0-3.5 3.1-6 7-6s7 2.5 7 6" fill="#FFFFFF" />
        </svg>
      );
    case "tutor":
      return (
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <defs>
            <linearGradient id="g-tut" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#g-tut)" />
          <polygon points="18,9 29,15 18,21 7,15" fill="#FFFFFF" />
          <path d="M12 18v5c0 2 2.7 3.5 6 3.5s6-1.5 6-3.5v-5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
  }
}

type Props = {
  enabledPlugins: Record<string, boolean>;
  onTogglePlugin: (id: string) => void;
};

export function PluginsView({ enabledPlugins, onTogglePlugin }: Props) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"All" | "Tools" | "Skills">("All");
  const [customSkills, setCustomSkills] = useState<CustomUserSkill[]>([]);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"plugin" | "mcp">("plugin");
  const [connType, setConnType] = useState<"repo" | "mcp">("repo");
  const [skillName, setSkillName] = useState("");
  const [skillRepo, setSkillRepo] = useState("");
  const [skillPrompt, setSkillPrompt] = useState("");
  const [trusted, setTrusted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("claude_custom_skills");
      if (raw) setCustomSkills(JSON.parse(raw));
    } catch {
      // Ignore invalid JSON
    }
  }, []);

  const saveCustomSkills = (next: CustomUserSkill[]) => {
    setCustomSkills(next);
    try {
      localStorage.setItem("claude_custom_skills", JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleAddCustomSkill = () => {
    if (!skillName.trim() || !trusted) return;
    const item: CustomUserSkill = {
      id: `custom_${Date.now()}`,
      name: skillName.trim(),
      repoUrl: skillRepo.trim(),
      instructions: skillPrompt.trim(),
      enabled: true,
    };
    saveCustomSkills([item, ...customSkills]);
    setSkillName("");
    setSkillRepo("");
    setSkillPrompt("");
    setTrusted(false);
    setModalOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    const item: CustomUserSkill = {
      id: `custom_${Date.now()}`,
      name: file.name.replace(/\.(md|json|txt)$/i, ""),
      repoUrl: "",
      instructions: content.slice(0, 4000),
      enabled: true,
    };
    saveCustomSkills([item, ...customSkills]);
    e.target.value = "";
  };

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

  const activeNames = PLUGINS.filter(
    (p) => enabledPlugins[p.id] !== false
  ).map((p) => p.name.toLowerCase());

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-5xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif text-3xl font-normal text-[#F5F5F5]">
              Plugins
            </h1>
            <p className="mt-1 text-xs text-[#A0A0A0]">
              12 free built-in tools &amp; skills — all working, zero tokens needed.
            </p>
          </div>
          <button className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Filter Bar */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[#414141] bg-[#303030] px-3.5 py-2">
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
                className={`rounded-lg px-3 py-1.5 outline-none transition ${tab === t
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                  }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-full bg-[#F5F5F5] px-4 py-2 text-xs font-semibold text-[#171717] transition hover:bg-white"
            >
              Add
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {addMenuOpen && (
              <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-[#3A3A3A] bg-[#242424] p-1.5 text-xs text-[#F5F5F5] shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setModalMode("plugin");
                    setConnType("repo");
                    setModalOpen(true);
                    setAddMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#323232]"
                >
                  <Sparkles className="h-4 w-4 text-[#D97757]" />
                  <span>Create plugin / skill</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#323232]"
                >
                  <FileUp className="h-4 w-4 text-[#A0A0A0]" />
                  <span>Upload skill / plugin file</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalMode("mcp");
                    setConnType("mcp");
                    setModalOpen(true);
                    setAddMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#323232]"
                >
                  <Plug className="h-4 w-4 text-[#A0A0A0]" />
                  <span>Add custom MCP / Repo</span>
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.json,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        {/* Custom Added Plugins & Repos (compact list when added) */}
        {customSkills.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {customSkills.map((cs) => (
              <div
                key={cs.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#343434] bg-[#202020] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-[#F5F5F5]">
                    <Plug className="h-3.5 w-3.5 shrink-0 text-[#D97757]" />
                    <span className="truncate">{cs.name}</span>
                  </div>
                  {cs.repoUrl && (
                    <div className="truncate pl-5 text-[11px] text-[#A0A0A0]">
                      {cs.repoUrl}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      saveCustomSkills(
                        customSkills.map((x) =>
                          x.id === cs.id ? { ...x, enabled: !x.enabled } : x
                        )
                      )
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      cs.enabled
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-[#2A2A2A] text-[#A0A0A0]"
                    }`}
                  >
                    {cs.enabled ? "Active" : "Off"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      saveCustomSkills(customSkills.filter((x) => x.id !== cs.id))
                    }
                    className="text-red-400 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal for Add Custom Plugin / MCP Server / GitHub Repo */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-[#383838] bg-[#1E1E1E] p-5 text-xs text-[#F5F5F5] shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">
                  {modalMode === "mcp"
                    ? "Add custom MCP server / Repo"
                    : "Create custom plugin / skill"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1 text-[#A0A0A0] hover:bg-[#303030] hover:text-[#F5F5F5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block font-medium text-[#E5E5E5]">
                    Name
                  </label>
                  <input
                    type="text"
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    placeholder="Custom Tool"
                    className="w-full rounded-xl border border-[#3A3A3A] bg-[#141414] px-3 py-2.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-medium text-[#E5E5E5]">
                    Instructions / Description
                  </label>
                  <textarea
                    rows={3}
                    value={skillPrompt}
                    onChange={(e) => setSkillPrompt(e.target.value)}
                    placeholder="Explain what this skill or tool does and how Claude should use it..."
                    className="w-full resize-none rounded-xl border border-[#3A3A3A] bg-[#141414] px-3 py-2.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="font-medium text-[#E5E5E5]">
                      Connection
                    </label>
                    <div className="flex rounded-lg border border-[#383838] bg-[#141414] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setConnType("repo")}
                        className={`rounded-md px-2.5 py-1 ${
                          connType === "repo"
                            ? "bg-[#303030] text-[#F5F5F5]"
                            : "text-[#A0A0A0]"
                        }`}
                      >
                        GitHub Repo
                      </button>
                      <button
                        type="button"
                        onClick={() => setConnType("mcp")}
                        className={`rounded-md px-2.5 py-1 ${
                          connType === "mcp"
                            ? "bg-[#303030] text-[#F5F5F5]"
                            : "text-[#A0A0A0]"
                        }`}
                      >
                        Server URL
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={skillRepo}
                    onChange={(e) => setSkillRepo(e.target.value)}
                    placeholder={
                      connType === "repo"
                        ? "https://github.com/username/repo"
                        : "https://example.com/mcp"
                    }
                    className="w-full rounded-xl border border-[#3A3A3A] bg-[#141414] px-3 py-2.5 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                  />
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[#D97757]/40 bg-[#D97757]/10 px-3 py-2.5 text-[11px] text-[#F3A68C]">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97757]" />
                  <span>
                    Custom MCP servers and external repos introduce risk. Only connect sources you trust.
                  </span>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#343434] bg-[#141414] p-3 text-[11px] text-[#BDBDBD]">
                  <input
                    type="checkbox"
                    checked={trusted}
                    onChange={(e) => setTrusted(e.target.checked)}
                    className="mt-0.5 accent-[#D97757]"
                  />
                  <span>
                    <strong className="block text-[#F5F5F5]">
                      I understand and want to continue
                    </strong>
                    Only connect custom skills, repos, or MCP servers that you trust.
                  </span>
                </label>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-full border border-[#3A3A3A] px-4 py-2 text-xs font-medium text-[#E5E5E5] hover:bg-[#2A2A2A]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddCustomSkill}
                  disabled={!skillName.trim() || !trusted}
                  className="rounded-full bg-[#F5F5F5] px-4 py-2 text-xs font-semibold text-[#171717] transition hover:bg-white disabled:opacity-40"
                >
                  Create as a plugin
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active summary */}
        <div className="mt-7 border-b border-[#343434] pb-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#F5F5F5]">
              Active plugins ({activeNames.length})
            </h2>
            <button
              onClick={() => setTab("All")}
              className="flex items-center gap-1 text-xs text-[#A0A0A0] outline-none hover:text-[#F5F5F5]"
            >
              Show all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs text-[#A0A0A0]">
            Included: {activeNames.join(", ")}
          </p>
        </div>

        {/* Grid */}
        <div className="mt-6">
          <h2 className="mb-4 text-sm font-medium text-[#F5F5F5]">
            Free built-in plugins
          </h2>

          <div className="grid grid-cols-1 gap-x-8 gap-y-1 md:grid-cols-2">
            {filtered.map((plugin) => {
              const isEnabled = enabledPlugins[plugin.id] !== false;
              return (
                <div
                  key={plugin.id}
                  onClick={() => onTogglePlugin(plugin.id)}
                  className="flex cursor-pointer items-center justify-between rounded-xl border-b border-[#343434] px-2 py-4 transition hover:bg-[#202020]"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="mt-0.5 shrink-0">
                      <Glossy3DIcon icon={plugin.icon} />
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
                    className={`ml-2 shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${isEnabled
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
