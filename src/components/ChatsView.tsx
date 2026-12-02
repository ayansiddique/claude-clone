"use client";

import { useState } from "react";
import { Conversation } from "@/lib/types";
import { Check, ListFilter, Search, Trash2 } from "lucide-react";

type Props = {
  conversations: Conversation[];
  onSelectConversation: (conv: Conversation) => void;
  onDeleteConversations: (ids: string[]) => void;
  onNewChat: () => void;
};

export function ChatsView({
  conversations,
  onSelectConversation,
  onDeleteConversations,
  onNewChat,
}: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = query.trim()
    ? conversations.filter((c) =>
        c.title.toLowerCase().includes(query.toLowerCase())
      )
    : conversations;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    } catch {
      return "";
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] px-8 py-6">
      <div className="mx-auto w-full max-w-4xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-3xl font-normal text-[#F5F5F5]">
            Chats and tasks
          </h1>
          <div className="flex items-center gap-2">
            {searchOpen && (
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats..."
                autoFocus
                className="rounded-lg border border-[#414141] bg-[#303030] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0]"
              />
            )}
            <button
              onClick={() => setSearchOpen((v) => !v)}
              className="rounded-lg p-2 text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
              title="Search"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              className="rounded-lg p-2 text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
              title="Filter"
            >
              <ListFilter className="h-4 w-4" />
            </button>
            {selectMode && selectedIds.length > 0 && (
              <button
                onClick={() => {
                  onDeleteConversations(selectedIds);
                  setSelectedIds([]);
                  setSelectMode(false);
                }}
                className="flex items-center gap-1 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete ({selectedIds.length})
              </button>
            )}
            <button
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedIds([]);
              }}
              className={`rounded-lg border border-[#414141] px-3 py-1.5 text-xs font-medium transition ${
                selectMode
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "bg-[#383838] text-[#F5F5F5] hover:bg-[#454545]"
              }`}
            >
              {selectMode ? "Done" : "Select"}
            </button>
            <button
              onClick={onNewChat}
              className="rounded-lg bg-[#F5F5F5] px-3 py-1.5 text-xs font-semibold text-[#171717] hover:bg-white"
            >
              New
            </button>
          </div>
        </div>

        {/* List */}
        <div className="mt-8 divide-y divide-[#343434]">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#A0A0A0]">
              No chats found.
            </p>
          ) : (
            filtered.map((c) => {
              const checked = selectedIds.includes(c.id);
              return (
                <div
                  key={c.id}
                  onClick={() =>
                    selectMode ? toggleSelect(c.id) : onSelectConversation(c)
                  }
                  className="flex cursor-pointer items-center justify-between px-2 py-3.5 transition hover:bg-[#202020]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {selectMode && (
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? "border-[#D97757] bg-[#D97757] text-white"
                            : "border-[#414141] bg-[#303030]"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    )}
                    <span className="truncate text-sm font-medium text-[#F5F5F5]">
                      {c.title}
                    </span>
                  </div>
                  <span className="ml-4 shrink-0 text-xs text-[#A0A0A0]">
                    {formatDate(c.updated_at)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
