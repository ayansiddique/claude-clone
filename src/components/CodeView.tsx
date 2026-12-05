"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FolderOpen,
  Loader2,
  Monitor,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";

export type CodeFile = {
  name: string;
  language: string;
  content: string;
};

type CodeMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  updatedFiles?: string[];
};

type Props = {
  selectedModel: string;
  enabledPlugins: Record<string, boolean>;
};

function parseFilesFromReply(text: string): CodeFile[] {
  const files: CodeFile[] = [];

  // 1. Multi-file <file name="...">...</file> tags
  const fileTagRegex = /<file\s+name="([^"]+)"(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/file>/gi;
  let fMatch: RegExpExecArray | null;
  while ((fMatch = fileTagRegex.exec(text)) !== null) {
    const name = fMatch[1].trim();
    const ext = name.split(".").pop()?.toLowerCase() || "txt";
    const lang = (fMatch[2] || ext).toLowerCase();
    const content = fMatch[3].trim();
    if (name && content) {
      files.push({ name, language: lang, content });
    }
  }
  if (files.length > 0) return files;

  // 2. <artifact ...>...</artifact>
  const artMatch = text.match(
    /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/artifact>/i
  );
  if (artMatch) {
    const lang = (artMatch[3] || artMatch[2] || "html").toLowerCase();
    const ext = lang === "svg" ? "svg" : lang === "html" ? "html" : lang;
    files.push({
      name: lang === "html" ? "index.html" : `app.${ext}`,
      language: lang,
      content: artMatch[4].trim(),
    });
    return files;
  }

  // 3. Fenced ```lang ... ``` blocks
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = codeBlockRegex.exec(text)) !== null) {
    const lang = (match[1] || "txt").toLowerCase();
    const content = match[2].trim();
    if (!content) continue;
    const name =
      lang === "html"
        ? "index.html"
        : lang === "css"
          ? "styles.css"
          : lang === "js" || lang === "javascript"
            ? "script.js"
            : lang === "gdscript" || lang === "gd"
              ? `player_${idx++}.gd`
              : lang === "csharp" || lang === "cs"
                ? `Script_${idx++}.cs`
                : `file_${idx++}.${lang}`;
    files.push({ name, language: lang, content });
  }

  return files;
}

function stripRawCodeFromChat(text: string): string {
  return text
    .replace(/<file[\s\S]*?(?:<\/file>|$)/gi, "")
    .replace(/<artifact[\s\S]*?(?:<\/artifact>|$)/gi, "")
    .replace(/```[\s\S]*?(?:```|$)/g, "")
    .trim();
}

const CODE_ARCHITECT_PROMPT = `You are Claude Code — a Senior Principal Full-Stack Engineer and 21st.dev UI Architect.
Even when the user gives a very short or vague prompt (e.g. "ecommerce website", "portfolio", "SaaS dashboard"), FIRST silently expand it into a complete, Awwwards-level production application before writing code.

Mandatory Standards for Websites / Web Apps:
1. Visual Design: Use Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>), Google Fonts (Plus Jakarta Sans / Inter), Lucide Icons (<script src="https://unpkg.com/lucide@latest"></script> + lucide.createIcons()), crisp spacing, subtle borders, glassmorphism/bento cards, and cohesive modern color palettes (no generic plain white/grey boxes, no Lorem ipsum).
2. Full Interactivity & State: Every button, tab, search bar, filter, modal, cart, or form MUST actually work in JavaScript with localStorage persistence and instant visual feedback (toasts, validation messages, mobile drawer menu).
3. Security & Engineering Best Practices: Include strict input validation, XSS-safe DOM updates (textContent / escaping instead of raw innerHTML with user input), and clean error handling. If the user asks for backend/Node.js/API/database, ALSO output secure Node.js files (e.g. server.js with helmet, express-rate-limit, parameterized queries, env validation, and package.json) using <file name="...">...</file> tags alongside index.html so both live preview and backend code are ready!
4. Output Format:
   - For single-file websites/UIs/games: wrap complete code in <artifact title="App" type="html" language="html">...</artifact>.
   - For multi-file or full-stack apps (HTML + Node.js/CSS/JS): wrap each file in <file name="index.html">...</file>, <file name="server.js">...</file>, etc.
   - Keep your chat explanation concise (2-3 bullet points of what you built and security/features included).`;

export function CodeView({ selectedModel, enabledPlugins }: Props) {
  const [files, setFiles] = useState<CodeFile[]>([]);
  const [activeFileName, setActiveFileName] = useState<string>("");
  const [mobilePane, setMobilePane] = useState<"chat" | "code" | "preview">(
    "chat"
  );
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<CodeMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [taskStep, setTaskStep] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const activeFile = files.find((f) => f.name === activeFileName) || files[0];

  const previewHtml = useMemo(() => {
    const htmlFile = files.find((f) => f.name.endsWith(".html"));
    const cssFile = files.find((f) => f.name.endsWith(".css"));
    const jsFile = files.find((f) => f.name.endsWith(".js") && f.name !== "server.js");

    if (htmlFile) {
      let doc = htmlFile.content;
      if (cssFile && !doc.includes(cssFile.content)) {
        doc = doc.replace(
          "</head>",
          `<style>${cssFile.content}</style></head>`
        );
      }
      if (jsFile && !doc.includes(jsFile.content)) {
        doc = doc.replace(
          "</body>",
          `<script>${jsFile.content}</script></body>`
        );
      }
      return doc;
    }

    const svgFile = files.find((f) => f.name.endsWith(".svg"));
    if (svgFile) {
      return `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#171717;">${svgFile.content}</body></html>`;
    }

    if (!activeFile) {
      return `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#141416;color:#737373;font-family:system-ui,sans-serif;font-size:13px;">Live preview will appear here once code is generated.</body></html>`;
    }

    return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#141416;color:#a0a0a0;font-family:system-ui,sans-serif;font-size:13px;">Preview is available for HTML &amp; SVG files. View ${activeFile.name} in the Editor.</body></html>`;
  }, [files, activeFile]);

  const handleSend = async () => {
    const text = prompt.trim();
    if (!text || isStreaming) return;

    setPrompt("");
    const userMsg: CodeMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "" },
    ]);
    setIsStreaming(true);
    setTaskStep(1);

    const compressedContext = activeFile
      ? `Current Workspace Files: ${files.map((f) => f.name).join(", ")}\nActive File (${activeFile.name}):\n\`\`\`${activeFile.language}\n${activeFile.content.slice(0, 3500)}\n\`\`\``
      : "Workspace is currently empty.";

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: selectedModel,
          enabledPlugins,
          systemPrompt: CODE_ARCHITECT_PROMPT,
          messages: [
            ...messages.slice(-4).map((m) => ({
              role: m.role,
              content: m.content.slice(0, 1200),
            })),
            {
              role: "user",
              content: `${compressedContext}\n\nUser Request: ${text}`,
            },
          ],
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `Request failed (${res.status})`);
      }

      setTaskStep(2);
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const jsonStr = line.slice(6).trim();
            if (!jsonStr) continue;
            const ev = JSON.parse(jsonStr) as {
              type?: string;
              text?: string;
              error?: string;
            };
            if (ev.type === "text" && ev.text) {
              accumulated += ev.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: accumulated } : m
                )
              );
            } else if (ev.type === "error") {
              throw new Error(ev.error || "Failed to generate code");
            }
          }
        }
      }

      setTaskStep(3);
      const extracted = parseFilesFromReply(accumulated);
      if (extracted.length > 0) {
        setFiles((prev) => {
          const next = [...prev];
          for (const nf of extracted) {
            const idx = next.findIndex((f) => f.name === nf.name);
            if (idx >= 0) next[idx] = nf;
            else next.push(nf);
          }
          return next;
        });
        setActiveFileName(extracted[0].name);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, updatedFiles: extracted.map((f) => f.name) }
              : m
          )
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to run Claude Code.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, content: `Error: ${msg}` } : m
        )
      );
    } finally {
      setIsStreaming(false);
      setTaskStep(0);
    }
  };

  const handleAddFile = () => {
    const name = window.prompt(
      "New file name (e.g. index.html, server.js, player.gd):"
    );
    if (!name || !name.trim()) return;
    const clean = name.trim();
    if (files.some((f) => f.name === clean)) {
      setActiveFileName(clean);
      return;
    }
    const ext = clean.split(".").pop()?.toLowerCase() || "txt";
    setFiles((prev) => [...prev, { name: clean, language: ext, content: "" }]);
    setActiveFileName(clean);
  };

  const handleDownloadActive = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenPreviewTab = () => {
    const blob = new Blob([previewHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#141416] text-[#F5F5F5]">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A2E] bg-[#1A1A1D] px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#D97757] to-[#b55538] text-white shadow-sm">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight">
                Claude Code
              </h1>
              <span className="rounded-full bg-[#D97757]/15 px-2 py-0.5 text-[10px] font-medium text-[#D97757]">
                Architect Mode
              </span>
            </div>
            <p className="hidden text-[11px] text-[#9A9AA0] sm:block">
              Auto-expands prompts · Security &amp; 21st.dev UI · Live Preview
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mobile Pane Switcher */}
          <div className="flex rounded-lg border border-[#2E2E34] bg-[#141416] p-0.5 text-[11px] lg:hidden">
            {(["chat", "code", "preview"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setMobilePane(p)}
                className={`rounded-md px-2 py-1 capitalize ${
                  mobilePane === p
                    ? "bg-[#D97757] text-white"
                    : "text-[#A0A0A0]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {activeFile && (
            <>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(activeFile.content);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                title="Copy code"
                className="flex items-center gap-1.5 rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#F5F5F5] hover:bg-[#2C2C32] sm:px-2.5 sm:py-1.5"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Copy</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadActive}
                title="Download file"
                className="flex items-center gap-1.5 rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#F5F5F5] hover:bg-[#2C2C32] sm:px-2.5 sm:py-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download</span>
              </button>
              <button
                type="button"
                onClick={handleOpenPreviewTab}
                title="Open app in new tab"
                className="flex items-center gap-1.5 rounded-lg bg-[#D97757] p-1.5 text-xs font-medium text-white hover:bg-[#c56849] sm:px-3 sm:py-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Open App</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3-Pane Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* 1. AI Architect & Task Observer Pane */}
        <div
          className={`${
            mobilePane === "chat" ? "flex" : "hidden"
          } min-h-0 w-full shrink-0 flex-col border-r border-[#2A2A2E] bg-[#17171A] lg:flex lg:w-[330px]`}
        >
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {messages.length === 0 && (
              <div className="mt-4 rounded-2xl border border-[#2A2A2E] bg-[#1E1E22] p-4 text-center">
                <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <p className="font-medium text-[#F5F5F5]">
                  Claude Code Architect
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#9A9AA0]">
                  Describe any website, dashboard, Node.js API, or 3D game.
                  Claude automatically expands your idea with modern UI,
                  interactivity &amp; security.
                </p>
              </div>
            )}

            {messages.map((m) => {
              const displayText =
                m.role === "assistant"
                  ? stripRawCodeFromChat(m.content)
                  : m.content;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl px-3 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#2C2C32] text-[#F5F5F5]"
                      : "border border-[#2A2A2E] bg-[#1E1E22] text-[#D4D4D8]"
                  }`}
                >
                  {displayText ||
                    (m.updatedFiles && m.updatedFiles.length > 0
                      ? "Built project files in your workspace."
                      : isStreaming
                        ? "Architecting & writing code..."
                        : "")}
                  {m.updatedFiles && m.updatedFiles.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.updatedFiles.map((fname) => (
                        <button
                          key={fname}
                          type="button"
                          onClick={() => {
                            setActiveFileName(fname);
                            setMobilePane("code");
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-[#2A2A30] px-2 py-1 text-[11px] font-medium text-[#D97757] hover:bg-[#34343C]"
                        >
                          <FileCode2 className="h-3 w-3" />
                          {fname}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {isStreaming && (
              <div className="space-y-1.5 rounded-xl border border-[#2A2A2E] bg-[#1E1E22] p-3 text-[11px]">
                <div className="font-medium text-[#F5F5F5]">Task Observer</div>
                {[
                  "Expanding prompt & architecture",
                  "Writing secure production code",
                  "Updating files & live preview",
                ].map((label, idx) => {
                  const stepNum = idx + 1;
                  const done = taskStep > stepNum;
                  const active = taskStep === stepNum;
                  return (
                    <div
                      key={label}
                      className="flex items-center gap-2 text-[#A0A0A0]"
                    >
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : active ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97757]" />
                      ) : (
                        <span className="h-3.5 w-3.5 rounded-full border border-[#454545]" />
                      )}
                      <span className={active ? "text-[#F5F5F5]" : ""}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="border-t border-[#2A2A2E] p-3"
          >
            <div className="flex items-end gap-2 rounded-xl border border-[#34343B] bg-[#202025] p-2.5 focus-within:border-[#D97757]">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Describe what you want to build..."
                className="min-w-0 flex-1 resize-none bg-transparent text-xs text-[#F5F5F5] placeholder-[#8E8E96] outline-none"
              />
              <button
                type="submit"
                disabled={!prompt.trim() || isStreaming}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D97757] text-white disabled:opacity-40"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>

        {/* 2. Files + Code Editor Pane */}
        <div
          className={`${
            mobilePane === "code" ? "flex" : "hidden"
          } min-h-0 min-w-0 flex-1 flex-col border-r border-[#2A2A2E] bg-[#141416] lg:flex`}
        >
          <div className="flex items-center justify-between border-b border-[#2A2A2E] bg-[#1A1A1D] px-3 py-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <FolderOpen className="mr-1 h-3.5 w-3.5 shrink-0 text-[#9A9AA0]" />
              {files.length === 0 ? (
                <span className="text-xs text-[#707078]">No files yet</span>
              ) : (
                files.map((f) => (
                  <div
                    key={f.name}
                    className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${
                      activeFile?.name === f.name
                        ? "bg-[#2C2C32] text-[#F5F5F5]"
                        : "text-[#A0A0A0] hover:bg-[#222226]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFileName(f.name)}
                      className="flex items-center gap-1.5"
                    >
                      <FileCode2 className="h-3 w-3 text-[#D97757]" />
                      {f.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const remaining = files.filter((x) => x.name !== f.name);
                        setFiles(remaining);
                        if (activeFile?.name === f.name) {
                          setActiveFileName(remaining[0]?.name || "");
                        }
                      }}
                      className="text-[#707070] hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={handleAddFile}
              title="New file"
              className="ml-2 shrink-0 rounded-md p-1 text-[#A0A0A0] hover:bg-[#2C2C32] hover:text-[#F5F5F5]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeFile ? (
            <textarea
              value={activeFile.content}
              onChange={(e) => {
                const val = e.target.value;
                setFiles((prev) =>
                  prev.map((f) =>
                    f.name === activeFile.name ? { ...f, content: val } : f
                  )
                );
              }}
              spellCheck={false}
              className="flex-1 resize-none bg-[#141416] p-4 font-mono text-xs leading-relaxed text-[#E5E5E5] outline-none"
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#707078]">
              <FileCode2 className="h-8 w-8 text-[#38383E]" />
              <p>
                Ask Claude Code to create files, or click{" "}
                <strong className="text-[#A0A0A0]">+</strong> to add a file.
              </p>
            </div>
          )}
        </div>

        {/* 3. Live Preview Pane with Desktop / Mobile Toggle */}
        <div
          className={`${
            mobilePane === "preview" ? "flex" : "hidden"
          } min-h-0 min-w-0 flex-1 flex-col bg-[#141416] lg:flex`}
        >
          <div className="flex items-center justify-between border-b border-[#2A2A2E] bg-[#1A1A1D] px-3 py-1.5 text-xs text-[#A0A0A0]">
            <span className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-[#D97757]" />
              Live Preview
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-[#2E2E34] bg-[#141416] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                title="Desktop view"
                className={`rounded p-1 ${
                  previewDevice === "desktop"
                    ? "bg-[#2C2C32] text-[#F5F5F5]"
                    : "text-[#707078] hover:text-[#F5F5F5]"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                title="Mobile view"
                className={`rounded p-1 ${
                  previewDevice === "mobile"
                    ? "bg-[#2C2C32] text-[#F5F5F5]"
                    : "text-[#707078] hover:text-[#F5F5F5]"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center overflow-auto bg-[#101012]">
            <iframe
              title="Claude Code Preview"
              srcDoc={previewHtml}
              sandbox="allow-scripts allow-forms allow-popups"
              className={`border-0 bg-white transition-all ${
                previewDevice === "mobile"
                  ? "h-[92%] w-[375px] rounded-2xl border border-[#2E2E34] shadow-2xl"
                  : "h-full w-full"
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
