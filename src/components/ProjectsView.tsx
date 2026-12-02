"use client";

import { useState } from "react";
import { ArrowUpDown, FolderKanban, Plus, Search, Trash2, X } from "lucide-react";
import { ProjectItem } from "./SearchModal";

type Props = {
  projects: ProjectItem[];
  onCreateProject: (name: string, instructions: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenProject: (proj: ProjectItem) => void;
};

export function ProjectsView({
  projects,
  onCreateProject,
  onDeleteProject,
  onOpenProject,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = query.trim()
    ? projects.filter((p) =>
        p.name.toLowerCase().includes(query.toLowerCase())
      )
    : projects;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateProject(name.trim(), instructions.trim());
    setName("");
    setInstructions("");
    setModalOpen(false);
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] px-8 py-6">
      {/* Header */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <h1 className="font-serif text-3xl font-normal text-[#F2F0E9]">
          Projects
        </h1>
        <div className="flex items-center gap-2.5">
          {searchOpen && (
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter projects..."
              autoFocus
              className="rounded-lg border border-[#34322E] bg-[#262523] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D97757]"
            />
          )}
          <button
            onClick={() => setSearchOpen((v) => !v)}
            className="rounded-lg p-2 text-[#A8A49B] hover:bg-[#262523] hover:text-white"
            title="Search projects"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            className="rounded-lg p-2 text-[#A8A49B] hover:bg-[#262523] hover:text-white"
            title="Sort projects"
          >
            <ArrowUpDown className="h-4 w-4" />
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="rounded-lg bg-[#F2F0E9] px-3.5 py-1.5 text-xs font-semibold text-[#191918] transition hover:bg-white"
          >
            New project
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col">
        {filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            {/* Minimalist grid/hand illustration */}
            <svg
              viewBox="0 0 80 80"
              fill="none"
              className="mb-4 h-16 w-16 text-[#D5D2C8]"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="16" y="14" width="18" height="18" rx="2" />
              <rect x="38" y="14" width="18" height="18" rx="2" />
              <rect x="16" y="36" width="18" height="18" rx="2" />
              <rect
                x="34"
                y="34"
                width="16"
                height="16"
                rx="2"
                fill="#5E5C56"
              />
              <path
                d="M44 48v14c0 3 2 5 6 5h4c4 0 7-3 7-7V46c0-2-2-3-3-3s-3 1-3 3v-3c0-2-2-3-3-3s-3 1-3 3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <h2 className="text-sm font-medium text-[#ECEAE4]">
              Looking to start a project?
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#8E8A81]">
              Upload materials, set custom instructions, and organize
              conversations in one space.
            </p>
            <button
              onClick={() => setModalOpen(true)}
              className="mt-5 rounded-lg border border-[#383632] bg-[#262523] px-4 py-2 text-xs font-medium text-[#ECEAE4] transition hover:border-[#D97757] hover:text-white"
            >
              New project
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((proj) => (
              <div
                key={proj.id}
                onClick={() => onOpenProject(proj)}
                className="group relative cursor-pointer rounded-2xl border border-[#2D2C29] bg-[#21201E] p-5 transition hover:border-[#D97757]"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <FolderKanban className="h-4 w-4 text-[#D97757]" />
                    <h3 className="text-sm font-semibold text-[#F2F0E9]">
                      {proj.name}
                    </h3>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProject(proj.id);
                    }}
                    className="hidden rounded p-1 text-[#8E8A81] hover:text-red-400 group-hover:block"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-[#8E8A81]">
                  {proj.instructions || "No custom instructions set."}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#383632] bg-[#21201E] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F2F0E9]">
                Create a new project
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#8E8A81] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B8B4AA]">
                  Project name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. YouTube Script Writer"
                  className="w-full rounded-xl border border-[#34322E] bg-[#262523] px-3.5 py-2 text-sm text-white outline-none focus:border-[#D97757]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B8B4AA]">
                  Custom instructions
                </label>
                <textarea
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Tell Claude how to behave in this project..."
                  className="w-full resize-none rounded-xl border border-[#34322E] bg-[#262523] px-3.5 py-2 text-sm text-white outline-none focus:border-[#D97757]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg px-3.5 py-2 text-xs text-[#A8A49B] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-lg bg-[#F2F0E9] px-4 py-2 text-xs font-semibold text-[#191918] hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
