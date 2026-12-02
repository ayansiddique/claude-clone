"use client";

import { useState } from "react";
import { Globe, Plug, X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
};

const CONNECTORS = [
  {
    id: "duckduckgo",
    name: "Web Search (DuckDuckGo)",
    description: "Free live web search with zero API keys required.",
    status: "Active",
    connected: true,
  },
  {
    id: "canva",
    name: "Canva",
    description:
      "Connect Canva via OAuth + MCP/REST API to create & edit designs from chat.",
    status: "Add OAuth Key",
    connected: false,
  },
  {
    id: "gdrive",
    name: "Google Drive",
    description:
      "Connect Google Drive OAuth to search & read Docs, Sheets, and PDFs.",
    status: "Add OAuth Key",
    connected: false,
  },
  {
    id: "github",
    name: "GitHub",
    description: "Connect GitHub token/OAuth to read repos, issues, and PRs.",
    status: "Add OAuth Key",
    connected: false,
  },
];

export function ConnectorsModal({ open, onClose }: Props) {
  const [selectedInfo, setSelectedInfo] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E2DC] bg-[#FAF9F5] p-6 shadow-xl dark:border-[#34322C] dark:bg-[#1E1D1A]">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Plug className="h-5 w-5 text-[#D97757]" />
            <h2 className="text-lg font-semibold text-[#1A1915] dark:text-[#F5F4EF]">
              Connectors & Tools
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[#737068] hover:bg-[#EDEBE4] dark:hover:bg-[#2C2A25]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs text-[#737068] dark:text-[#9D9A90]">
          Connectors run in the cloud via OAuth &amp; Claude Tools API (zero
          local RAM used).
        </p>

        <div className="space-y-2.5">
          {CONNECTORS.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-xl border border-[#E5E2DC] bg-white p-3.5 dark:border-[#34322C] dark:bg-[#252420]"
            >
              <div className="min-w-0 pr-3">
                <div className="flex items-center gap-2">
                  {item.id === "duckduckgo" && (
                    <Globe className="h-4 w-4 text-emerald-600" />
                  )}
                  <span className="text-sm font-medium text-[#1A1915] dark:text-[#F5F4EF]">
                    {item.name}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#737068] dark:text-[#9D9A90]">
                  {item.description}
                </p>
              </div>
              {item.connected ? (
                <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {item.status}
                </span>
              ) : (
                <button
                  onClick={() =>
                    setSelectedInfo(
                      `${item.name} connect karne ke liye ${item.name} Developer Portal se OAuth Client ID/Secret lekar backend route (/api/connectors/${item.id}) mein add karna hoga.`
                    )
                  }
                  className="shrink-0 rounded-lg border border-[#DEDAD0] px-2.5 py-1 text-xs font-medium text-[#525049] hover:border-[#D97757] hover:text-[#D97757] dark:border-[#3B3932] dark:text-[#D5D2C8]"
                >
                  Setup
                </button>
              )}
            </div>
          ))}
        </div>

        {selectedInfo && (
          <div className="mt-4 rounded-xl bg-[#D97757]/10 p-3 text-xs text-[#A95236] dark:text-[#F09A7E]">
            {selectedInfo}
          </div>
        )}
      </div>
    </div>
  );
}
