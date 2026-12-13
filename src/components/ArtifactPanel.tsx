"use client";

import { useState } from "react";
import { ArtifactItem } from "@/lib/types";
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  X,
} from "lucide-react";

type Props = {
  artifact: ArtifactItem | null;
  isStreaming?: boolean;
  onClose: () => void;
};

export function ArtifactPanel({ artifact, isStreaming = false, onClose }: Props) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);

  if (!artifact) return null;

  const canPreview = artifact.type === "html" || artifact.type === "svg";

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const ext =
      artifact.type === "html"
        ? "html"
        : artifact.type === "svg"
          ? "svg"
          : artifact.language || "txt";
    const blob = new Blob([artifact.content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenNewTab = () => {
    const blob = new Blob([srcDoc], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const srcDoc =
    artifact.type === "svg"
      ? `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#171717;">${artifact.content}</body></html>`
      : artifact.content;

  return (
    <aside className="fixed inset-0 z-40 flex h-dvh w-full flex-col border-l border-[#343434] bg-[#202020] lg:static lg:h-full lg:w-[48%]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343434] px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            title="Back to chat"
            className="shrink-0 rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5] lg:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[#F5F5F5]">
              {artifact.title}
            </h3>
            <p className="flex items-center gap-2 text-xs text-[#A0A0A0]">
              <span>{artifact.type.toUpperCase()} Artifact</span>
              {isStreaming && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#D97757]/15 px-2 py-0.5 text-[10px] font-medium text-[#D97757]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D97757]" />
                  Building...
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {canPreview && (
            <div className="mr-1 flex rounded-lg border border-[#414141] bg-[#171717] p-0.5">
              <button
                onClick={() => setTab("preview")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium outline-none transition ${
                  tab === "preview"
                    ? "bg-[#D97757] text-white"
                    : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
              <button
                onClick={() => setTab("code")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium outline-none transition ${
                  tab === "code"
                    ? "bg-[#D97757] text-white"
                    : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </button>
            </div>
          )}

          {canPreview && (
            <button
              onClick={handleOpenNewTab}
              title="Open fullscreen in new tab"
              className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
          )}

          <button
            onClick={handleCopy}
            title="Copy code"
            className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>

          <button
            onClick={handleDownload}
            title="Download file"
            className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            onClick={onClose}
            title="Close artifact"
            className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {canPreview && tab === "preview" && !isStreaming ? (
          <iframe
            key={artifact.id}
            title={artifact.title}
            srcDoc={srcDoc}
            sandbox="allow-scripts allow-forms allow-popups"
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <pre className="h-full overflow-auto p-4 text-xs leading-relaxed text-[#F5F5F5]">
            <code>{artifact.content}</code>
          </pre>
        )}
      </div>
    </aside>
  );
}
