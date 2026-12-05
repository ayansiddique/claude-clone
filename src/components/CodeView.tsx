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
  Plus,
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
};

type Props = {
  selectedModel: string;
  enabledPlugins: Record<string, boolean>;
};

const STARTER_FILES: CodeFile[] = [
  {
    name: "index.html",
    language: "html",
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Claude Code Workspace</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen bg-[#0f0f11] text-white flex items-center justify-center p-6">
  <div class="max-w-lg w-full rounded-2xl border border-white/10 bg-white/5 p-8 text-center backdrop-blur">
    <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#D97757]/20 text-[#D97757] text-xl font-bold">&lt;/&gt;</div>
    <h1 class="text-2xl font-semibold tracking-tight">Claude Code Workspace</h1>
    <p class="mt-2 text-sm text-zinc-400">
      Ask Claude on the left to build any website, landing page, UI component, or 3D Three.js game — edit files here and see live preview instantly.
    </p>
  </div>
</body>
</html>`,
  },
];

function parseFilesFromReply(text: string): CodeFile[] {
  const files: CodeFile[] = [];

  // 1. Check <artifact ...>...</artifact>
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

  // 2. Check ```lang ... ``` blocks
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

export function CodeView({ selectedModel, enabledPlugins }: Props) {
  const [files, setFiles] = useState<CodeFile[]>(STARTER_FILES);
  const [activeFileName, setActiveFileName] = useState<string>("index.html");
  const [mobilePane, setMobilePane] = useState<"chat" | "code" | "preview">(
    "chat"
  );
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<CodeMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [taskStep, setTaskStep] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const activeFile =
    files.find((f) => f.name === activeFileName) || files[0] || STARTER_FILES[0];

  const previewHtml = useMemo(() => {
    const htmlFile = files.find((f) => f.name.endsWith(".html"));
    const cssFile = files.find((f) => f.name.endsWith(".css"));
    const jsFile = files.find((f) => f.name.endsWith(".js"));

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

    return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#171717;color:#a0a0a0;font-family:sans-serif;font-size:14px;">Preview is available for HTML &amp; SVG files. View your ${activeFile.name} code in the Editor tab.</body></html>`;
  }, [files, activeFile.name]);

  const handleSend = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? prompt).trim();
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

    // Headroom-style compressed context: only send current active file + short summary
    const compressedContext = `Current Workspace File (${activeFile.name}):\n\`\`\`${activeFile.language}\n${activeFile.content.slice(0, 3500)}\n\`\`\``;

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
          systemPrompt:
            "You are Claude Code inside a live web coding workspace. When the user asks to build, edit, or fix code/UI/games, ALWAYS output complete, clean, production-ready standalone code inside an <artifact title=\"Workspace\" type=\"html\" language=\"html\">...</artifact> tag (or fenced code blocks for GDScript/C#/Python/TS). Keep explanations brief.",
          messages: [
            ...messages.slice(-4).map((m) => ({
              role: m.role,
              content: m.content.slice(0, 1200),
            })),
            {
              role: "user",
              content: `${compressedContext}\n\nTask: ${text}`,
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
    const name = window.prompt("New file name (e.g. styles.css, script.js, player.gd):");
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
    <div className="flex min-h-0 flex-1 flex-col bg-[#171717] text-[#F5F5F5]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343434] bg-[#1B1B1B] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D97757]/15 text-[#D97757]">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold">Claude Code</h1>
            <p className="text-[11px] text-[#A0A0A0]">
              AI Workspace · Live Editor &amp; Preview
            </p>
          </div>
        </div>

        {/* Mobile Pane Switcher */}
        <div className="flex rounded-lg border border-[#343434] bg-[#141414] p-0.5 text-xs lg:hidden">
          {(["chat", "code", "preview"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setMobilePane(p)}
              className={`rounded-md px-2.5 py-1 capitalize ${
                mobilePane === p
                  ? "bg-[#D97757] text-white"
                  : "text-[#A0A0A0]"
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(activeFile.content);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-2.5 py-1.5 text-xs text-[#F5F5F5] hover:bg-[#303030]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            Copy
          </button>
          <button
            type="button"
            onClick={handleDownloadActive}
            className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-2.5 py-1.5 text-xs text-[#F5F5F5] hover:bg-[#303030]"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
          <button
            type="button"
            onClick={handleOpenPreviewTab}
            className="flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open App
          </button>
        </div>
      </div>

      {/* 3-Pane Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* 1. AI Assistant & Task Observer Pane */}
        <div
          className={`${
            mobilePane === "chat" ? "flex" : "hidden"
          } w-full shrink-0 flex-col border-r border-[#343434] bg-[#171717] lg:flex lg:w-[320px]`}
        >
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {messages.length === 0 && (
              <div className="space-y-2 rounded-xl border border-[#343434] bg-[#202020] p-3.5">
                <div className="flex items-center gap-1.5 font-medium text-[#F5F5F5]">
                  <Sparkles className="h-3.5 w-3.5 text-[#D97757]" />
                  Quick Prompts
                </div>
                {[
                  "Build a dark glassmorphism SaaS landing page with pricing cards",
                  "Create a playable 3D neon cube runner game with Three.js",
                  "Write a Godot 4 3D player movement & jump script",
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="block w-full rounded-lg border border-[#343434] bg-[#171717] px-2.5 py-2 text-left text-[11px] text-[#D4D4D4] hover:border-[#D97757]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2.5 leading-relaxed ${
                  m.role === "user"
                    ? "bg-[#303030] text-[#F5F5F5]"
                    : "border border-[#343434] bg-[#202020] text-[#D4D4D4]"
                }`}
              >
                {m.role === "assistant" && m.content.includes("<artifact")
                  ? "Updated workspace code & live preview."
                  : m.content || (isStreaming ? "Writing code..." : "")}
              </div>
            ))}

            {/* Task Observer */}
            {isStreaming && (
              <div className="space-y-1.5 rounded-xl border border-[#343434] bg-[#202020] p-3 text-[11px]">
                <div className="font-medium text-[#F5F5F5]">Task Observer</div>
                {[
                  "Compressing workspace context",
                  "Generating production code",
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
            className="border-t border-[#343434] p-3"
          >
            <div className="flex items-end gap-2 rounded-xl border border-[#414141] bg-[#202020] p-2">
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
                placeholder="Ask Claude Code to build or edit..."
                className="min-w-0 flex-1 resize-none bg-transparent text-xs text-[#F5F5F5] placeholder-[#A0A0A0] outline-none"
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
          } min-w-0 flex-1 flex-col border-r border-[#343434] bg-[#141414] lg:flex`}
        >
          <div className="flex items-center justify-between border-b border-[#343434] bg-[#1B1B1B] px-3 py-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <FolderOpen className="mr-1 h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />
              {files.map((f) => (
                <div
                  key={f.name}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${
                    activeFile.name === f.name
                      ? "bg-[#303030] text-[#F5F5F5]"
                      : "text-[#A0A0A0] hover:bg-[#262626]"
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
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFiles((prev) =>
                          prev.filter((x) => x.name !== f.name)
                        );
                        if (activeFile.name === f.name) {
                          setActiveFileName(
                            files.find((x) => x.name !== f.name)?.name || ""
                          );
                        }
                      }}
                      className="text-[#707070] hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleAddFile}
              title="New file"
              className="ml-2 shrink-0 rounded-md p-1 text-[#A0A0A0] hover:bg-[#303030] hover:text-[#F5F5F5]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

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
            className="flex-1 resize-none bg-[#141414] p-4 font-mono text-xs leading-relaxed text-[#E5E5E5] outline-none"
          />
        </div>

        {/* 3. Live Preview Pane */}
        <div
          className={`${
            mobilePane === "preview" ? "flex" : "hidden"
          } min-w-0 flex-1 flex-col bg-[#171717] lg:flex`}
        >
          <div className="flex items-center justify-between border-b border-[#343434] bg-[#1B1B1B] px-3 py-2 text-xs text-[#A0A0A0]">
            <span className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-[#D97757]" />
              Live Preview
            </span>
            <button
              type="button"
              onClick={handleOpenPreviewTab}
              className="text-[11px] text-[#D97757] hover:underline lg:hidden"
            >
              Open Fullscreen
            </button>
          </div>
          <iframe
            title="Claude Code Preview"
            srcDoc={previewHtml}
            sandbox="allow-scripts allow-forms allow-popups"
            className="flex-1 border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
