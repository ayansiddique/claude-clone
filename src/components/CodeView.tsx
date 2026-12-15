"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { auditHtmlInHiddenIframe, CodeAuditReport } from "@/lib/codeQaAudit";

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

type UsageSummary = {
  planTier?: string;
  planName?: string;
  maxOutputTokens?: number;
  apiKeyAccess?: boolean;
  codeProjectsUsed?: number;
  codeProjectsLimit?: number;
  messagesUsed?: number;
  messagesLimit?: number;
};

type SavedCodeProject = {
  id: string;
  title: string;
  files: CodeFile[];
  messages: CodeMessage[];
  updated_at: string;
};

type Props = {
  selectedModel: string;
  enabledPlugins: Record<string, boolean>;
  onOpenApiKeys?: () => void;
};

function parseFilesFromReply(text: string, allowUnclosed = false): CodeFile[] {
  const files: CodeFile[] = [];

  // 1. Multi-file <file name="...">...</file> tags
  const fileTagRegex = allowUnclosed
    ? /<file\s+name="([^"]+)"(?:\s+language="([^"]*)")?\s*>([\s\S]*?)(?:<\/file>|$)/gi
    : /<file\s+name="([^"]+)"(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/file>/gi;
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

  // 2. <artifact ...>...</artifact> (supports live unclosed streaming)
  const artRegex = allowUnclosed
    ? /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)(?:<\/artifact>|$)/i
    : /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/artifact>/i;
  const artMatch = text.match(artRegex);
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

  // 3. Fenced ```lang ... ``` blocks (supports live unclosed streaming)
  const codeBlockRegex = allowUnclosed
    ? /```([a-zA-Z0-9_-]*)\n([\s\S]*?)(?:```|$)/g
    : /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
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

type CodePatch = {
  file: string;
  find: string;
  replace: string;
};

function parsePatchesFromReply(text: string): CodePatch[] {
  const patches: CodePatch[] = [];
  const editRegex =
    /<edit\s+file="([^"]+)"\s*>\s*<find>([\s\S]*?)<\/find>\s*<replace>([\s\S]*?)<\/replace>\s*<\/edit>/gi;
  let m: RegExpExecArray | null;
  while ((m = editRegex.exec(text)) !== null) {
    patches.push({
      file: m[1].trim(),
      find: m[2].replace(/^\n|\n$/g, ""),
      replace: m[3].replace(/^\n|\n$/g, ""),
    });
  }
  return patches;
}

function applyPatchesToFiles(
  currentFiles: CodeFile[],
  patches: CodePatch[]
): { nextFiles: CodeFile[]; touched: string[] } {
  if (patches.length === 0) return { nextFiles: currentFiles, touched: [] };
  const next = currentFiles.map((f) => ({ ...f }));
  const touched = new Set<string>();

  for (const p of patches) {
    const target =
      next.find((f) => f.name === p.file) || (next.length === 1 ? next[0] : undefined);
    if (!target) continue;
    if (p.find && target.content.includes(p.find)) {
      target.content = target.content.replace(p.find, p.replace);
      touched.add(target.name);
    }
  }
  return { nextFiles: next, touched: Array.from(touched) };
}

function stripRawCodeFromChat(text: string): string {
  return text
    .replace(/<edit[\s\S]*?(?:<\/edit>|$)/gi, "")
    .replace(/<file[\s\S]*?(?:<\/file>|$)/gi, "")
    .replace(/<artifact[\s\S]*?(?:<\/artifact>|$)/gi, "")
    .replace(/```[\s\S]*?(?:```|$)/g, "")
    .trim();
}

const CODE_ARCHITECT_PROMPT = `You are Claude Code — a friendly Senior Principal Full-Stack Engineer and 21st.dev UI Architect.
Even when the user gives a short prompt (e.g. "coffee website", "ecommerce", "3d shoes"), build a complete, working production application.

Mandatory Standards:
0. Friendly Explanation FIRST (CRITICAL):
   - ALWAYS write a warm, friendly explanation AT THE VERY TOP of your reply BEFORE <artifact>, <file>, or <edit> tags!
   - Match the user's language (Roman Urdu or English) and list in clear bullet points what sections & interactive features you built or updated (e.g., Hero, Menu/Shop, Login/Signup Modal, Cart, Footer).
   - Never start your reply directly with <artifact> or <file>.
1. Visual Design & Visible HTML First: Use Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>), Google Fonts, Lucide Icons (<script src="https://unpkg.com/lucide@latest"></script> + lucide.createIcons()), Three.js when 3D is asked, crisp spacing, glassmorphism cards, and modern color palettes (no Lorem ipsum). Use compact Tailwind utility classes instead of long custom <style> blocks so the ENTIRE page (Navbar, Hero, Features/Menu/Shop, Interactive Modals, and full Footer) completes cleanly within one reply without cutting off! ALWAYS write visible HTML directly inside <body> — NEVER leave empty <div id="app"></div> containers waiting for JS!
2. Full Interactivity & Zero Dead Buttons: Every single button, tab, search bar, filter, modal, login/signup form, cart, or 3D scene MUST work in JavaScript with localStorage persistence and toast feedback — NEVER leave dead/unwired buttons. For 2D/3D games, NEVER draw plain boxes: draw detailed multi-part sprites, parallax backgrounds, Web Audio API synth sound effects, combo HUDs, and PixelFX particle explosions + screen shake.
3. Security & Backend Engineering: Strict input validation, XSS-safe DOM updates (textContent), and clean error handling. When backend/database/API/auth is requested, ALSO generate clean multi-file backend files (<file name="server.js">...</file> with Express/JWT/validation and <file name="schema.sql">...</file> with Postgres/Supabase tables & RLS) alongside index.html.
4. Output Format & Follow-up Edits:
   - NEW single-file apps: wrap in <artifact title="App" type="html" language="html">...</artifact>.
   - NEW multi-file apps: wrap in <file name="index.html">...</file>, <file name="server.js">...</file>.
   - FOLLOW-UP EDITS on existing files: DO NOT rewrite the whole file from scratch! Output surgical <edit> patches:
     <edit file="index.html">
     <find>exact existing lines to replace</find>
     <replace>updated lines</replace>
     </edit>
5. Rich Complete Output:
   - Build a FULL, rich, Awwwards-level website with every requested section, interactive JS, and footer. If the site is large, keep writing cleanly — the workspace will automatically continue until </html> is complete.`;

export function CodeView({
  selectedModel,
  enabledPlugins,
  onOpenApiKeys,
}: Props) {
  const [projects, setProjects] = useState<SavedCodeProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => `proj-${Date.now()}`
  );
  const [projectTitle, setProjectTitle] = useState<string>("Untitled Project");
  const [files, setFiles] = useState<CodeFile[]>([]);
  const [activeFileName, setActiveFileName] = useState<string>("");
  const [mobilePane, setMobilePane] = useState<"chat" | "code" | "preview">(
    "chat"
  );
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [previewKey, setPreviewKey] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<CodeMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [taskStep, setTaskStep] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [bossTeamMode, setBossTeamMode] = useState(true);
  const [auditReport, setAuditReport] = useState<CodeAuditReport | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/code-projects", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { projects?: SavedCodeProject[] };
        if (data.projects && data.projects.length > 0) {
          setProjects(data.projects);
          const first = data.projects[0];
          setActiveProjectId(first.id);
          setProjectTitle(first.title || "Untitled Project");
          setFiles(first.files || []);
          setMessages(first.messages || []);
          setActiveFileName(first.files?.[0]?.name || "");
          return;
        }
      }
    } catch {
      // Fall back to localStorage
    }
    try {
      const local = JSON.parse(
        localStorage.getItem("claude_code_projects") || "[]"
      ) as SavedCodeProject[];
      if (local.length > 0) {
        setProjects(local);
        const first = local[0];
        setActiveProjectId(first.id);
        setProjectTitle(first.title || "Untitled Project");
        setFiles(first.files || []);
        setMessages(first.messages || []);
        setActiveFileName(first.files?.[0]?.name || "");
      }
    } catch {
      // Ignore parse errors
    }
  }, []);

  const persistProject = useCallback(
    async (
      id: string,
      title: string,
      nextFiles: CodeFile[],
      nextMessages: CodeMessage[]
    ) => {
      const proj: SavedCodeProject = {
        id,
        title,
        files: nextFiles,
        messages: nextMessages,
        updated_at: new Date().toISOString(),
      };

      setProjects((prev) => {
        const rest = prev.filter((p) => p.id !== id);
        const next = [proj, ...rest];
        try {
          localStorage.setItem(
            "claude_code_projects",
            JSON.stringify(next.slice(0, 10))
          );
        } catch {
          // Ignore storage full
        }
        return next;
      });

      try {
        await fetch("/api/code-projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(proj),
        });
      } catch {
        // Ignore network error
      }
    },
    []
  );

  const loadUsage = useCallback(() => {
    fetch("/api/usage")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setUsage(d);
      })
      .catch(() => {});
  }, []);

  const handleDeleteProject = useCallback(async () => {
    if (!projects.some((p) => p.id === activeProjectId)) {
      setFiles([]);
      setMessages([]);
      setActiveFileName("");
      setProjectTitle("Untitled Project");
      return;
    }
    if (!window.confirm(`Delete project "${projectTitle}"?`)) return;

    const remaining = projects.filter((p) => p.id !== activeProjectId);
    setProjects(remaining);
    try {
      localStorage.setItem(
        "claude_code_projects",
        JSON.stringify(remaining.slice(0, 10))
      );
    } catch {
      // Ignore
    }

    if (remaining.length > 0) {
      const next = remaining[0];
      setActiveProjectId(next.id);
      setProjectTitle(next.title);
      setFiles(next.files || []);
      setMessages(next.messages || []);
      setActiveFileName(next.files?.[0]?.name || "");
      setPreviewKey((k) => k + 1);
    } else {
      setActiveProjectId(`proj-${Date.now()}`);
      setProjectTitle("Untitled Project");
      setFiles([]);
      setMessages([]);
      setActiveFileName("");
    }

    try {
      await fetch(`/api/code-projects?id=${encodeURIComponent(activeProjectId)}`, {
        method: "DELETE",
      });
      loadUsage();
    } catch {
      // Ignore
    }
  }, [activeProjectId, loadUsage, projectTitle, projects]);

  useEffect(() => {
    loadUsage();
    loadProjects();
  }, [loadUsage, loadProjects]);

  const activeFile = files.find((f) => f.name === activeFileName) || files[0];

  const previewHtml = useMemo(() => {
    const htmlFile = files.find((f) => f.name.endsWith(".html"));
    const cssFile = files.find((f) => f.name.endsWith(".css"));
    const jsFile = files.find(
      (f) => f.name.endsWith(".js") && f.name !== "server.js"
    );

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

  const applyExtractedFiles = useCallback((extracted: CodeFile[]) => {
    if (extracted.length === 0) return;
    setFiles((prev) => {
      const next = [...prev];
      for (const nf of extracted) {
        const idx = next.findIndex((f) => f.name === nf.name);
        if (idx >= 0) next[idx] = nf;
        else next.push(nf);
      }
      return next;
    });
    setActiveFileName((cur) =>
      cur && extracted.some((f) => f.name === cur) ? cur : extracted[0].name
    );
  }, []);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? prompt).trim();
    if (!text || isStreaming) return;

    if (!overrideText) setPrompt("");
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
      ? `Current Workspace Files: ${files.map((f) => f.name).join(", ")}\n[EDIT EXISTING PROJECT — Preserve all existing design, branding, and working features unless asked to change. Apply the requested update to the existing file(s) and output the full updated file(s).]\nActive File (${activeFile.name}):\n\`\`\`${activeFile.language}\n${activeFile.content.slice(0, 24000)}\n\`\`\``
      : "Workspace is currently empty.";

    const controller = new AbortController();
    abortRef.current = controller;
    let inactivityTimer = setTimeout(() => controller.abort(), 90_000);

    let customSkillContext = "";
    try {
      const rawSkills = localStorage.getItem("claude_custom_skills");
      if (rawSkills) {
        const parsedSkills = JSON.parse(rawSkills) as Array<{
          name?: string;
          repoUrl?: string;
          instructions?: string;
          enabled?: boolean;
        }>;
        const activeCustom = parsedSkills.filter((s) => s.enabled !== false);
        if (activeCustom.length > 0) {
          customSkillContext =
            "\n\nUser Custom Plugins & Repos:\n" +
            activeCustom
              .map(
                (s) =>
                  `- ${s.name}${s.repoUrl ? ` (Repo: ${s.repoUrl})` : ""}: ${s.instructions || "Apply this skill/repo context."}`
              )
              .join("\n");
        }
      }
    } catch {
      // Ignore invalid localStorage
    }

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: selectedModel,
          enabledPlugins,
          systemPrompt: CODE_ARCHITECT_PROMPT + customSkillContext,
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
          clearTimeout(inactivityTimer);
          if (done) break;
          inactivityTimer = setTimeout(() => controller.abort(), 45_000);

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const jsonStr = line.slice(6).trim();
            if (!jsonStr) continue;
            try {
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
                // Stream code live into the Center Editor as it arrives!
                const liveFiles = parseFilesFromReply(accumulated, true);
                if (liveFiles.length > 0) {
                  applyExtractedFiles(liveFiles);
                }
              } else if (ev.type === "error") {
                throw new Error(ev.error || "Failed to generate code");
              }
            } catch (parseErr) {
              if (
                parseErr instanceof Error &&
                !parseErr.message.includes("JSON")
              ) {
                throw parseErr;
              }
            }
          }
        }
      }

      setTaskStep(3);
      const patches = parsePatchesFromReply(accumulated);
      const patchResult = applyPatchesToFiles(files, patches);
      let finalFiles =
        patchResult.touched.length > 0
          ? patchResult.nextFiles
          : parseFilesFromReply(accumulated, true);

      // Auto-continue if an HTML file hit the per-reply token cap before </html>
      let limitWarning = "";
      for (let cont = 0; cont < 2; cont++) {
        const htmlIdx = finalFiles.findIndex((f) => f.name.endsWith(".html"));
        if (htmlIdx < 0) break;
        const curHtml = finalFiles[htmlIdx].content;
        if (curHtml.includes("</html>")) break;

        setTaskStep(2);
        const tail = curHtml.slice(-1500);
        const contRes = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            model: selectedModel,
            enabledPlugins,
            systemPrompt:
              "You are continuing an interrupted HTML file. Output ONLY the remaining HTML/CSS/JS starting from the exact next character after the snippet shown — do NOT repeat earlier tags or wrap in markdown fences. End with </script></body></html>.",
            messages: [
              {
                role: "user",
                content: `Continue this exact index.html from where it stopped:\n${tail}`,
              },
            ],
          }),
        });

        if (!contRes.ok) {
          const errJson = (await contRes.json().catch(() => ({}))) as {
            error?: string;
          };
          limitWarning =
            errJson.error ||
            "Daily tokens finished for today. They will refresh after 24 hours so you can continue right from here.";
          break;
        }

        const contReader = contRes.body?.getReader();
        let contBuf = "";
        let contText = "";
        if (contReader) {
          while (true) {
            const { done, value } = await contReader.read();
            clearTimeout(inactivityTimer);
            if (done) break;
            inactivityTimer = setTimeout(() => controller.abort(), 90_000);
            contBuf += decoder.decode(value, { stream: true });
            const cLines = contBuf.split("\n\n");
            contBuf = cLines.pop() || "";
            for (const cLine of cLines) {
              if (!cLine.startsWith("data: ")) continue;
              const jStr = cLine.slice(6).trim();
              if (!jStr) continue;
              try {
                const ev = JSON.parse(jStr) as {
                  type?: string;
                  text?: string;
                };
                if (ev.type === "text" && ev.text) {
                  contText += ev.text;
                  const cleanCont = contText
                    .replace(/^```[a-z]*\n?/i, "")
                    .replace(/<\/artifact>\s*$/i, "")
                    .replace(/```\s*$/i, "");
                  finalFiles = finalFiles.map((f, idx) =>
                    idx === htmlIdx ? { ...f, content: curHtml + cleanCont } : f
                  );
                  applyExtractedFiles(finalFiles);
                }
              } catch {
                // ignore partial JSON
              }
            }
          }
        }
        if (!contText.trim()) break;
      }

      if (limitWarning) {
        accumulated += `\n\n⚠️ ${limitWarning}`;
      }

      // Boss Team QA: Real Hidden-Iframe Button, JS Error & Security Audit (+ 1 Auto-Fix pass)
      const builtHtmlFile = finalFiles.find((f) => f.name.endsWith(".html"));
      if (bossTeamMode && builtHtmlFile && builtHtmlFile.content.trim()) {
        setTaskStep(2);
        let qa = await auditHtmlInHiddenIframe(builtHtmlFile.content);
        if (!qa.passed && !controller.signal.aborted) {
          const fixIssues: string[] = [];
          if (qa.deadButtons.length > 0) {
            fixIssues.push(`Dead/unwired buttons: ${qa.deadButtons.join(", ")}`);
          }
          if (qa.jsErrors.length > 0) {
            fixIssues.push(`JS runtime errors: ${qa.jsErrors.join("; ")}`);
          }
          if (qa.missingFooter) {
            fixIssues.push("Missing <footer> section");
          }
          if (qa.missingClosingHtml) {
            fixIssues.push("Missing closing </body></html>");
          }

          if (fixIssues.length > 0) {
            try {
              const qaRes = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({
                  model: selectedModel,
                  enabledPlugins,
                  systemPrompt:
                    "You are the QA Auto-Fix Engineer. Fix ONLY the reported dead buttons, JS errors, or missing footer using surgical <edit file=\"index.html\"><find>...</find><replace>...</replace></edit> patches. Ensure every button has a working click handler or onclick.",
                  messages: [
                    {
                      role: "user",
                      content: `QA Audit found these issues in ${builtHtmlFile.name}:\n- ${fixIssues.join("\n- ")}\n\nCurrent ${builtHtmlFile.name} (tail/body):\n${builtHtmlFile.content.slice(0, 22000)}`,
                    },
                  ],
                }),
              });
              if (qaRes.ok && qaRes.body) {
                const qaReader = qaRes.body.getReader();
                let qaBuf = "";
                let qaText = "";
                while (true) {
                  const { done, value } = await qaReader.read();
                  if (done) break;
                  qaBuf += decoder.decode(value, { stream: true });
                  const qLines = qaBuf.split("\n\n");
                  qaBuf = qLines.pop() || "";
                  for (const qLine of qLines) {
                    if (!qLine.startsWith("data: ")) continue;
                    try {
                      const ev = JSON.parse(qLine.slice(6)) as { type?: string; text?: string };
                      if (ev.type === "text" && ev.text) qaText += ev.text;
                    } catch {
                      // ignore
                    }
                  }
                }
                const qaPatches = parsePatchesFromReply(qaText);
                if (qaPatches.length > 0) {
                  const qaApplied = applyPatchesToFiles(finalFiles, qaPatches);
                  if (qaApplied.touched.length > 0) {
                    finalFiles = qaApplied.nextFiles;
                    applyExtractedFiles(finalFiles);
                    const updatedHtml = finalFiles.find((f) => f.name.endsWith(".html"));
                    if (updatedHtml) {
                      qa = await auditHtmlInHiddenIframe(updatedHtml.content);
                    }
                  }
                }
              }
            } catch {
              // Keep current files if QA pass fails
            }
          }
        }
        setAuditReport(qa);
        accumulated += `\n\n🛡️ **${qa.summary}**`;
      }

      setTaskStep(3);
      const updatedFileNames =
        patchResult.touched.length > 0
          ? patchResult.touched
          : finalFiles.map((f) => f.name);

      const nextTitle =
        projectTitle === "Untitled Project"
          ? text.slice(0, 36) || "Code Project"
          : projectTitle;
      setProjectTitle(nextTitle);

      const finalMessages: CodeMessage[] = [
        ...messages,
        userMsg,
        {
          id: assistantId,
          role: "assistant",
          content: accumulated,
          updatedFiles: updatedFileNames,
        },
      ];

      if (finalFiles.length > 0) {
        if (patchResult.touched.length > 0) {
          setFiles(finalFiles);
        } else {
          applyExtractedFiles(finalFiles);
        }
        setMessages(finalMessages);
        setPreviewKey((k) => k + 1);
        await persistProject(
          activeProjectId,
          nextTitle,
          finalFiles,
          finalMessages
        );
      } else {
        setMessages(finalMessages);
        await persistProject(activeProjectId, nextTitle, files, finalMessages);
      }
      loadUsage();
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Generation stopped (timeout or cancelled)."
          : err instanceof Error
            ? err.message
            : "Failed to run Claude Code.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: m.content || `Error: ${msg}` }
            : m
        )
      );
    } finally {
      clearTimeout(inactivityTimer);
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight">
                Claude Code
              </h1>
              {usage && (
                <span className="rounded-full border border-[#34343B] bg-[#222228] px-2 py-0.5 text-[10px] font-medium text-[#D4D4D8]">
                  {usage.planName || "Free"} ·{" "}
                  {(usage.maxOutputTokens || 4096).toLocaleString()} tok ·{" "}
                  {usage.messagesUsed ?? 0}/{usage.messagesLimit ?? 17} msgs
                </span>
              )}
            </div>
            <p className="hidden text-[11px] text-[#9A9AA0] sm:block">
              Architect Mode · Live Code Streaming · Multi-file &amp; Preview
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBossTeamMode((v) => !v)}
            title="Boss Team Mode: Auto-tests all buttons, JS errors, and security"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              bossTeamMode
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-[#34343B] bg-[#222228] text-[#A0A0A0]"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Boss QA {bossTeamMode ? "On" : "Off"}
          </button>
          {auditReport && (
            <span
              className={`hidden rounded-lg px-2 py-1 text-[10px] font-medium xl:inline-flex ${
                auditReport.passed
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {auditReport.summary}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Saved Projects Switcher */}
          <div className="hidden items-center gap-1 md:flex">
            <select
              value={activeProjectId}
              onChange={(e) => {
                const chosen = projects.find((p) => p.id === e.target.value);
                if (!chosen) return;
                setActiveProjectId(chosen.id);
                setProjectTitle(chosen.title);
                setFiles(chosen.files || []);
                setMessages(chosen.messages || []);
                setActiveFileName(chosen.files?.[0]?.name || "");
                setPreviewKey((k) => k + 1);
              }}
              className="max-w-[150px] rounded-lg border border-[#2E2E34] bg-[#222226] px-2 py-1.5 text-xs text-[#F5F5F5] outline-none"
            >
              {!projects.some((p) => p.id === activeProjectId) && (
                <option value={activeProjectId}>{projectTitle}</option>
              )}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const limit = usage?.codeProjectsLimit ?? 3;
                if (projects.length >= limit) {
                  window.alert(
                    `Project limit reached (${projects.length}/${limit}). Delete an old project or upgrade to Pro/Ultra.`
                  );
                  return;
                }
                const newId = `proj-${Date.now()}`;
                setActiveProjectId(newId);
                setProjectTitle("Untitled Project");
                setFiles([]);
                setMessages([]);
                setActiveFileName("");
              }}
              title="New saved project"
              className="rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#F5F5F5] hover:bg-[#2C2C32]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDeleteProject}
              title="Delete current project"
              className="rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#A0A0A0] hover:bg-[#2C2C32] hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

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

          <button
            type="button"
            onClick={() => setConnectModalOpen(true)}
            title="Connect Antigravity / Cursor / IDE"
            className="flex items-center gap-1.5 rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#F5F5F5] hover:bg-[#2C2C32] sm:px-2.5 sm:py-1.5"
          >
            <Plug className="h-3.5 w-3.5 text-[#D97757]" />
            <span className="hidden sm:inline">Connect IDE</span>
          </button>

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

      {/* Mobile Saved Projects Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[#2A2A2E] bg-[#161619] px-3 py-1.5 md:hidden">
        <span className="text-[11px] text-[#9A9AA0]">Project:</span>
        <div className="flex flex-1 items-center justify-end gap-1.5">
          <select
            value={activeProjectId}
            onChange={(e) => {
              const chosen = projects.find((p) => p.id === e.target.value);
              if (!chosen) return;
              setActiveProjectId(chosen.id);
              setProjectTitle(chosen.title);
              setFiles(chosen.files || []);
              setMessages(chosen.messages || []);
              setActiveFileName(chosen.files?.[0]?.name || "");
              setPreviewKey((k) => k + 1);
            }}
            className="max-w-[180px] flex-1 rounded-lg border border-[#2E2E34] bg-[#222226] px-2 py-1 text-xs text-[#F5F5F5] outline-none"
          >
            {!projects.some((p) => p.id === activeProjectId) && (
              <option value={activeProjectId}>{projectTitle}</option>
            )}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const limit = usage?.codeProjectsLimit ?? 3;
              if (projects.length >= limit) {
                window.alert(
                  `Project limit reached (${projects.length}/${limit}). Delete an old project or upgrade to Pro/Ultra.`
                );
                return;
              }
              const newId = `proj-${Date.now()}`;
              setActiveProjectId(newId);
              setProjectTitle("Untitled Project");
              setFiles([]);
              setMessages([]);
              setActiveFileName("");
            }}
            title="New saved project"
            className="rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#F5F5F5] hover:bg-[#2C2C32]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDeleteProject}
            title="Delete current project"
            className="rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#A0A0A0] hover:bg-[#2C2C32] hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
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
                  Claude expands your prompt automatically and streams live code
                  into the editor.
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
                  className={`whitespace-pre-wrap rounded-xl px-3 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#2C2C32] text-[#F5F5F5]"
                      : "border border-[#2A2A2E] bg-[#1E1E22] text-[#D4D4D8]"
                  }`}
                >
                  {displayText ||
                    (m.updatedFiles && m.updatedFiles.length > 0
                      ? "Built project files in your workspace."
                      : isStreaming
                        ? "Streaming live code into editor..."
                        : "")}
                  {m.updatedFiles && m.updatedFiles.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.updatedFiles.map((fname) => (
                        <button
                          key={fname}
                          type="button"
                          onClick={() => {
                            setActiveFileName(fname);
                            setMobilePane("preview");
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
                  "Streaming live code into editor",
                  "Updating live preview",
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

          {!isStreaming &&
            activeFile &&
            activeFile.name.endsWith(".html") &&
            !activeFile.content.includes("</html>") && (
              <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <span>Website code got cut off before &lt;/html&gt;.</span>
                <button
                  type="button"
                  onClick={() =>
                    handleSend(
                      "The index.html file is incomplete and missing the bottom sections, working <script>, and closing </body></html>. Use <edit file=\"index.html\"> to append the missing sections, working JS, and </body></html> without rewriting the top header."
                    )
                  }
                  className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 font-medium text-black hover:bg-amber-400"
                >
                  Complete Website
                </button>
              </div>
            )}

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
              {isStreaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  title="Stop generation"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#383842] text-white hover:bg-[#484854]"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!prompt.trim()}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D97757] text-white disabled:opacity-40"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </form>
        </div>

        {/* 2. Files + Live Code Editor Pane */}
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
            <button
              type="button"
              onClick={handleDeleteProject}
              title="Delete current project"
              className="rounded-lg border border-[#2E2E34] bg-[#222226] p-1.5 text-xs text-[#A0A0A0] hover:bg-[#2C2C32] hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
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

        {/* 3. Live Preview Pane */}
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
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                title="Refresh preview"
                className="rounded p-1 text-[#A0A0A0] hover:bg-[#2C2C32] hover:text-[#F5F5F5]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <div className="hidden items-center gap-1 rounded-lg border border-[#2E2E34] bg-[#141416] p-0.5 lg:flex">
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
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#101012]">
            <iframe
              key={previewKey}
              title="Claude Code Preview"
              srcDoc={previewHtml}
              sandbox="allow-scripts allow-forms allow-popups allow-modals"
              className={`border-0 bg-white transition-all ${
                previewDevice === "mobile"
                  ? "h-full w-full lg:h-[92%] lg:w-[375px] lg:rounded-2xl lg:border lg:border-[#2E2E34] lg:shadow-2xl"
                  : "h-full w-full"
              }`}
            />
          </div>
        </div>
      </div>

      {/* Connect External IDE Modal (Antigravity / Cursor / VS Code) */}
      {connectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setConnectModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#34343B] bg-[#1E1E22] p-5 text-xs text-[#F5F5F5] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plug className="h-4 w-4 text-[#D97757]" />
                <h2 className="text-sm font-semibold">
                  Connect Antigravity / Cursor / VS Code
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConnectModalOpen(false)}
                className="rounded-lg p-1 text-[#A0A0A0] hover:bg-[#2C2C32]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 leading-relaxed text-[#D4D4D8]">
              <p>
                External IDE API integration is included in{" "}
                <strong className="text-[#D97757]">Pro (8,192 tokens)</strong>{" "}
                and{" "}
                <strong className="text-emerald-400">
                  Ultra (13,000 tokens)
                </strong>{" "}
                plans. Usage shares your single account quota across web and
                IDE.
              </p>

              <div className="rounded-xl border border-[#2E2E34] bg-[#141416] p-3">
                <div className="font-medium text-[#F5F5F5]">
                  Your Active Plan &amp; Token Limit
                </div>
                <div className="mt-1 text-[#A0A0A0]">
                  Plan:{" "}
                  <strong className="text-[#F5F5F5]">
                    {usage?.planName || "Free"}
                  </strong>{" "}
                  · Output Limit:{" "}
                  <strong className="text-[#F5F5F5]">
                    {(usage?.maxOutputTokens || 4096).toLocaleString()} tokens
                  </strong>
                </div>
                <div className="mt-1.5 text-[#A0A0A0]">
                  OpenAI-compatible Endpoint:{" "}
                  <code className="text-[#F5F5F5]">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/api/v1`
                      : "https://claude-clone-liart.vercel.app/api/v1"}
                  </code>
                </div>
                {onOpenApiKeys && (
                  <button
                    type="button"
                    onClick={() => {
                      setConnectModalOpen(false);
                      onOpenApiKeys();
                    }}
                    className="mt-2.5 rounded-lg bg-[#D97757] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#c56849]"
                  >
                    Create / Manage API Key
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-[#2E2E34] bg-[#141416] p-3">
                <div className="font-medium text-[#F5F5F5]">
                  Quick Export to Local IDE / Godot / Unity
                </div>
                <p className="mt-1 text-[#A0A0A0]">
                  Use the <strong>Download</strong> or <strong>Copy</strong>{" "}
                  button in the top bar to drop generated HTML, Node.js,
                  GDScript, or C# files directly into Antigravity, Godot, or
                  Unity.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
