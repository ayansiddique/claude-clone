"use client";

import { useEffect, useState } from "react";
import { ArtifactItem, Conversation } from "@/lib/types";
import {
  CornerDownLeft,
  FolderKanban,
  Layers,
  MessageCircle,
  MessageSquarePlus,
  MoreHorizontal,
  X,
} from "lucide-react";

export type ProjectItem = {
  id: string;
  name: string;
  instructions: string;
  createdAt: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  projects: ProjectItem[];
  artifacts: ArtifactItem[];
  onSelectConversation: (conv: Conversation) => void;
  onSelectProject: (proj: ProjectItem) => void;
  onSelectArtifact: (art: ArtifactItem) => void;
  onNewChat: () => void;
};

const TABS = [
  "All",
  "Artifacts",
  "Chats",
  "Projects",
  "Sessions",
  "Tasks",
  "Scheduled",
] as const;

export function SearchModal({
  open,
  onClose,
  conversations,
  projects,
  artifacts,
  onSelectConversation,
  onSelectProject,
  onSelectArtifact,
  onNewChat,
}: Props) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>("All");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedChats = conversations.filter((c) =>
    c.title.toLowerCase().includes(q)
  );
  const matchedProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(q)
  );
  const matchedArtifacts = artifacts.filter((a) =>
    a.title.toLowerCase().includes(q)
  );

  const showChats = activeTab === "All" || activeTab === "Chats" || activeTab === "Sessions";
  const showProjects = activeTab === "All" || activeTab === "Projects";
  const showArtifacts = activeTab === "All" || activeTab === "Artifacts";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-16 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#414141] bg-[#202020] text-[#F5F5F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            autoFocus
            className="w-full bg-transparent text-base text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0]"
          />
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 border-b border-[#343434] px-4 pb-3">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium outline-none transition ${
                activeTab === tab
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Results Body */}
        <div className="max-h-80 min-h-[260px] overflow-y-auto px-3 py-3">
          <div className="px-2 pb-1.5 text-xs font-medium text-[#A0A0A0]">
            Recents
          </div>

          <div className="space-y-0.5">
            {showChats &&
              matchedChats.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    onSelectConversation(c);
                    onClose();
                  }}
                  className="group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm text-[#F5F5F5] transition hover:bg-[#454545]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <MessageCircle className="h-4 w-4 shrink-0 text-[#A0A0A0]" />
                    <span className="truncate">{c.title}</span>
                  </span>
                  <span className="hidden items-center gap-2 text-[#A0A0A0] group-hover:flex">
                    <MoreHorizontal className="h-4 w-4" />
                    <CornerDownLeft className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}

            {showProjects &&
              matchedProjects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    onSelectProject(p);
                    onClose();
                  }}
                  className="group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm text-[#F5F5F5] transition hover:bg-[#454545]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <FolderKanban className="h-4 w-4 shrink-0 text-[#D97757]" />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="text-[11px] text-[#A0A0A0]">Project</span>
                </button>
              ))}

            {showArtifacts &&
              matchedArtifacts.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    onSelectArtifact(a);
                    onClose();
                  }}
                  className="group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm text-[#F5F5F5] transition hover:bg-[#454545]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Layers className="h-4 w-4 shrink-0 text-[#7DB2F0]" />
                    <span className="truncate">{a.title}</span>
                  </span>
                  <span className="text-[11px] text-[#A0A0A0]">Artifact</span>
                </button>
              ))}

            {matchedChats.length === 0 &&
              matchedProjects.length === 0 &&
              matchedArtifacts.length === 0 && (
                <p className="px-2.5 py-3 text-xs text-[#A0A0A0]">
                  No matching items found.
                </p>
              )}
          </div>

          <div className="mt-4 px-2 pb-1.5 text-xs font-medium text-[#A0A0A0]">
            Actions
          </div>
          <button
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[#F5F5F5] transition hover:bg-[#454545]"
          >
            <MessageSquarePlus className="h-4 w-4 text-[#A0A0A0]" />
            New chat
          </button>
        </div>

        {/* Footer Shortcut Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#343434] bg-[#171717] px-4 py-2 text-[11px] text-[#A0A0A0]">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              Close{" "}
              <kbd className="rounded border border-[#414141] bg-[#303030] px-1.5 py-0.5 text-[10px] text-[#F5F5F5]">
                Esc
              </kbd>
            </span>
            <span className="flex items-center gap-1.5">
              Change type{" "}
              <kbd className="rounded border border-[#414141] bg-[#303030] px-1.5 py-0.5 text-[10px] text-[#F5F5F5]">
                ←
              </kbd>
              <kbd className="rounded border border-[#414141] bg-[#303030] px-1.5 py-0.5 text-[10px] text-[#F5F5F5]">
                →
              </kbd>
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              Filters{" "}
              <kbd className="rounded border border-[#414141] bg-[#303030] px-1.5 py-0.5 text-[10px] text-[#F5F5F5]">
                /
              </kbd>
            </span>
          </div>
          <span className="flex items-center gap-1.5">
            Compose{" "}
            <kbd className="rounded border border-[#414141] bg-[#303030] px-1.5 py-0.5 text-[10px] text-[#F5F5F5]">
              Tab
            </kbd>
          </span>
        </div>
      </div>
    </div>
  );
}
