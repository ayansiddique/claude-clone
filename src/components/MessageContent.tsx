"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArtifactItem } from "@/lib/types";
import { Check, ChevronDown, ChevronRight, Copy, Download, Eye, Sparkles } from "lucide-react";

type Props = {
  content: string;
  onOpenArtifact: (artifact: ArtifactItem) => void;
};

type Segment =
  | { kind: "markdown"; text: string }
  | { kind: "thinking"; text: string }
  | { kind: "image"; prompt: string; aspect?: string }
  | { kind: "artifact"; artifact: ArtifactItem };

function ThinkingBlock({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 font-sans text-xs text-[#A0A0A0] outline-none hover:text-[#F5F5F5]"
      >
        <span>Thought process</span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
      </button>
      {open && (
        <div className="mt-1.5 rounded-xl border border-[#343434] bg-[#202020] px-3 py-2.5 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#A0A0A0]">
          {text}
        </div>
      )}
    </div>
  );
}

function splitArtifacts(raw: string): Segment[] {
  const segments: Segment[] = [];
  const regex =
    /<thinking>([\s\S]*?)<\/thinking>|<image_gen\s+prompt="([^"]*)"(?:\s+aspect="([^"]*)")?\s*\/?>|<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/artifact>/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: "markdown",
        text: raw.slice(lastIndex, match.index),
      });
    }

    if (match[1] !== undefined) {
      segments.push({
        kind: "thinking",
        text: match[1].trim(),
      });
    } else if (match[2] !== undefined) {
      segments.push({
        kind: "image",
        prompt: match[2].trim(),
        aspect: match[3]?.trim() || "1:1",
      });
    } else {
      const title = match[4] || "Interactive Artifact";
      const rawType = (match[5] || "html").toLowerCase();
      const type: ArtifactItem["type"] =
        rawType === "svg" ? "svg" : rawType === "html" ? "html" : "code";
      const language = match[6] || type;
      const body = match[7].trim();

      segments.push({
        kind: "artifact",
        artifact: {
          id: `art-${idx++}-${title}`,
          title,
          type,
          language,
          content: body,
        },
      });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    const remaining = raw.slice(lastIndex);
    const unclosedArt = remaining.match(
      /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*)$/i
    );
    if (unclosedArt && unclosedArt.index !== undefined) {
      const before = remaining.slice(0, unclosedArt.index);
      if (before.trim()) {
        segments.push({ kind: "markdown", text: before });
      }
      const title = unclosedArt[1] || "Interactive Artifact";
      const rawType = (unclosedArt[2] || "html").toLowerCase();
      const type: ArtifactItem["type"] =
        rawType === "svg" ? "svg" : rawType === "html" ? "html" : "code";
      segments.push({
        kind: "artifact",
        artifact: {
          id: `art-streaming-${idx++}`,
          title,
          type,
          language: unclosedArt[3] || type,
          content: unclosedArt[4],
        },
      });
    } else {
      segments.push({ kind: "markdown", text: remaining });
    }
  }

  return segments;
}

function CodeBlock({
  language,
  code,
  onOpenArtifact,
}: {
  language: string;
  code: string;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const canPreview = language === "html" || language === "svg";

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#E5E2DC] bg-[#F3F1EC] dark:border-[#34322C] dark:bg-[#171613]">
      <div className="flex items-center justify-between border-b border-[#E5E2DC] px-3 py-1.5 text-xs text-[#6E6B63] dark:border-[#34322C] dark:text-[#9D9A90]">
        <span className="font-mono">{language || "code"}</span>
        <div className="flex items-center gap-2">
          {canPreview && (
            <button
              onClick={() =>
                onOpenArtifact({
                  id: `code-${Date.now()}`,
                  title: `${language.toUpperCase()} Preview`,
                  type: language === "svg" ? "svg" : "html",
                  language,
                  content: code,
                })
              }
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[#D97757] hover:bg-[#E7E4DC] dark:hover:bg-[#282621]"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
          )}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[#E7E4DC] dark:hover:bg-[#282621]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 text-[13px] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function GeneratedImage({
  prompt,
  aspect = "1:1",
}: {
  prompt: string;
  aspect?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errMsg, setErrMsg] = useState(
    "Image server is busy right now. Please try again."
  );
  const imgUrl = `/api/image?prompt=${encodeURIComponent(
    prompt
  )}&aspect=${encodeURIComponent(aspect)}&v=${attempt}`;

  const handleImgError = async () => {
    setStatus("error");
    try {
      const res = await fetch(imgUrl);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (data.error) setErrMsg(data.error);
      }
    } catch {
      // Keep default message
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-[#343434] bg-[#202020]">
      {status === "loading" && (
        <div className="flex h-64 w-full flex-col items-center justify-center gap-2 bg-[#1B1B1B] font-sans text-xs text-[#A0A0A0]">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#414141] border-t-[#D97757]" />
          <span>Creating studio-grade image...</span>
        </div>
      )}
      {status === "error" && (
        <div className="flex h-52 w-full flex-col items-center justify-center gap-3 bg-[#1B1B1B] px-4 text-center font-sans text-xs text-[#A0A0A0]">
          <span>{errMsg}</span>
          {!errMsg.toLowerCase().includes("limit reached") && (
            <button
              type="button"
              onClick={() => {
                setStatus("loading");
                setAttempt((a) => a + 1);
              }}
              className="rounded-lg bg-[#D97757] px-3.5 py-1.5 font-medium text-white hover:bg-[#c56849]"
            >
              Retry Image
            </button>
          )}
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imgUrl}
        alt={prompt}
        onLoad={() => setStatus("ready")}
        onError={handleImgError}
        className={`max-h-[460px] w-full object-contain bg-[#141414] ${
          status === "ready" ? "block" : "hidden"
        }`}
      />
      <div className="flex items-center justify-between px-3 py-2 font-sans text-xs text-[#A0A0A0]">
        <span className="truncate pr-3">{prompt}</span>
        {status === "ready" && (
          <a
            href={imgUrl}
            target="_blank"
            rel="noreferrer"
            download="claude-image.png"
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#383838] px-2.5 py-1 text-[#F5F5F5] hover:bg-[#454545]"
          >
            <Download className="h-3.5 w-3.5" />
            Open / Save
          </a>
        )}
      </div>
    </div>
  );
}

export function MessageContent({ content, onOpenArtifact }: Props) {
  const segments = splitArtifacts(content);

  return (
    <div className="space-y-3 font-serif text-[16px] leading-[1.7] text-[#F5F5F5]">
      {segments.map((seg, i) => {
        if (seg.kind === "thinking") {
          return <ThinkingBlock key={i} text={seg.text} />;
        }
        if (seg.kind === "image") {
          return <GeneratedImage key={i} prompt={seg.prompt} aspect={seg.aspect} />;
        }
        if (seg.kind === "artifact") {
          return (
            <button
              key={i}
              onClick={() => onOpenArtifact(seg.artifact)}
              className="flex w-full items-center justify-between rounded-xl border border-[#DEDAD0] bg-white px-4 py-3 text-left shadow-xs transition hover:border-[#D97757] dark:border-[#35332D] dark:bg-[#252420]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D97757]/15 text-[#D97757]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">{seg.artifact.title}</div>
                  <div className="text-xs text-[#737068] dark:text-[#9D9A90]">
                    Click to open {seg.artifact.type.toUpperCase()} preview
                  </div>
                </div>
              </div>
              <span className="rounded-lg bg-[#F3F1EC] px-2.5 py-1 text-xs font-medium text-[#525049] dark:bg-[#32302B] dark:text-[#D5D2C8]">
                Open
              </span>
            </button>
          );
        }

        return (
          <ReactMarkdown
            key={i}
            remarkPlugins={[remarkGfm]}
            components={{
              code({ className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || "");
                const codeStr = String(children).replace(/\n$/, "");
                const isBlock = Boolean(match) || codeStr.includes("\n");
                if (isBlock) {
                  return (
                    <CodeBlock
                      language={match ? match[1] : "text"}
                      code={codeStr}
                      onOpenArtifact={onOpenArtifact}
                    />
                  );
                }
                return (
                  <code
                    className="rounded bg-[#EDEBE4] px-1.5 py-0.5 font-mono text-[13px] dark:bg-[#2E2C27]"
                    {...props}
                  >
                    {children}
                  </code>
                );
              },
              p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
              ul: ({ children }) => (
                <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>
              ),
              ol: ({ children }) => (
                <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>
              ),
              a: ({ href, children }) => (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#D97757] underline underline-offset-2"
                >
                  {children}
                </a>
              ),
            }}
          >
            {seg.text}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}
