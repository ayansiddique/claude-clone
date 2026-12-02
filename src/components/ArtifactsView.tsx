"use client";

import { useState } from "react";
import { ArtifactItem } from "@/lib/types";
import {
  FileText,
  List,
  Palette,
  Plus,
  Presentation,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

type Props = {
  artifacts: ArtifactItem[];
  onSelectArtifact: (art: ArtifactItem) => void;
  onStartTemplate: (prompt: string) => void;
};

export function ArtifactsView({
  artifacts,
  onSelectArtifact,
  onStartTemplate,
}: Props) {
  const [tab, setTab] = useState<"all" | "yours" | "shared">("all");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const filtered =
    tab === "shared"
      ? []
      : artifacts.filter((a) =>
          a.title.toLowerCase().includes(query.toLowerCase())
        );

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] px-8 py-6">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col">
        {/* Header */}
        <h1 className="font-serif text-3xl font-normal text-[#F2F0E9]">
          Artifacts
        </h1>

        {/* Sub-bar: Tabs + Right Icons */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {(
              [
                { id: "all", label: "All" },
                { id: "yours", label: "Yours" },
                { id: "shared", label: "Shared with you" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  tab === t.id
                    ? "bg-[#2C2B28] text-white"
                    : "text-[#A8A49B] hover:bg-[#232220] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[#A8A49B]">
            {searchOpen && (
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search artifacts..."
                autoFocus
                className="rounded-lg border border-[#34322E] bg-[#262523] px-3 py-1 text-xs text-white outline-none focus:border-[#D97757]"
              />
            )}
            <button
              onClick={() => setSearchOpen((v) => !v)}
              className="rounded-lg p-1.5 hover:bg-[#262523] hover:text-white"
            >
              <Search className="h-4 w-4" />
            </button>
            <button className="rounded-lg p-1.5 hover:bg-[#262523] hover:text-white">
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button className="rounded-lg p-1.5 hover:bg-[#262523] hover:text-white">
              <List className="h-4 w-4" />
            </button>
            <button
              onClick={() =>
                onStartTemplate(
                  "Create an interactive HTML web app artifact for me."
                )
              }
              className="rounded-lg p-1.5 hover:bg-[#262523] hover:text-white"
              title="New artifact"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Make something new */}
        <div className="mt-6">
          <p className="mb-3 text-xs font-medium text-[#8E8A81]">
            Make something new
          </p>
          <div className="flex flex-wrap gap-3.5">
            <button
              onClick={() =>
                onStartTemplate(
                  "Create a beautifully formatted, interactive HTML document/report artifact with clean typography and sections."
                )
              }
              className="group text-left"
            >
              <div className="flex h-24 w-36 items-center justify-center rounded-xl bg-gradient-to-br from-[#194A8D] to-[#123568] transition group-hover:scale-[1.02]">
                <FileText className="h-8 w-8 text-[#7DB2F0]" />
              </div>
              <div className="mt-1.5 text-xs font-medium text-[#ECEAE4]">
                Docs
              </div>
            </button>

            <button
              onClick={() =>
                onStartTemplate(
                  "Create an interactive HTML presentation slide deck artifact with Next/Previous slide buttons and modern styling."
                )
              }
              className="group text-left"
            >
              <div className="flex h-24 w-36 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A3016] to-[#59210E] transition group-hover:scale-[1.02]">
                <Presentation className="h-8 w-8 text-[#F09A7E]" />
              </div>
              <div className="mt-1.5 text-xs font-medium text-[#ECEAE4]">
                Slides
              </div>
            </button>

            <button
              onClick={() =>
                onStartTemplate(
                  "Create a modern, eye-catching SVG/HTML visual UI design artifact with animations."
                )
              }
              className="group text-left"
            >
              <div className="flex h-24 w-36 items-center justify-center rounded-xl bg-gradient-to-br from-[#4D2E87] to-[#341E5E] transition group-hover:scale-[1.02]">
                <Palette className="h-8 w-8 text-[#C4A6FF]" />
              </div>
              <div className="mt-1.5 text-xs font-medium text-[#ECEAE4]">
                Design
              </div>
            </button>
          </div>
        </div>

        {/* Saved Artifacts or Empty State */}
        {filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
            <svg
              viewBox="0 0 80 80"
              fill="none"
              className="mb-4 h-16 w-16 text-[#D5D2C8]"
              stroke="currentColor"
              strokeWidth="2"
            >
              <polygon points="32,14 14,62 48,62" />
              <circle cx="52" cy="30" r="12" fill="#5E5C56" />
              <rect x="40" y="44" width="24" height="18" rx="1" />
            </svg>
            <h2 className="text-sm font-medium text-[#ECEAE4]">
              Your artifacts live here
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#8E8A81]">
              Start from a template above, or ask Claude to build something in
              any chat.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((art) => (
              <button
                key={art.id}
                onClick={() => onSelectArtifact(art)}
                className="flex flex-col justify-between rounded-2xl border border-[#2D2C29] bg-[#21201E] p-4 text-left transition hover:border-[#D97757]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D97757]/15 text-[#D97757]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#F2F0E9]">
                      {art.title}
                    </div>
                    <div className="text-[11px] uppercase text-[#8E8A81]">
                      {art.type}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
