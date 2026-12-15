"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArtifactItem,
  Attachment,
  CLAUDE_MODELS,
  ChatMessage,
  Conversation,
  WebSource,
} from "@/lib/types";
import { createClient } from "@/lib/supabase/client";
import { ArtifactPanel } from "@/components/ArtifactPanel";
import { ArtifactsView } from "@/components/ArtifactsView";
import { AuthModal } from "@/components/AuthModal";
import { ChatsView } from "@/components/ChatsView";
import { ClaudeLogo } from "@/components/ClaudeLogo";
import { CodeView } from "@/components/CodeView";
import { CoworkVideoView } from "@/components/CoworkVideoView";
import { LoginScreen } from "@/components/LoginScreen";
import { MessageContent } from "@/components/MessageContent";
import { PluginsView } from "@/components/PluginsView";
import { PricingView } from "@/components/PricingView";
import { ProjectsView } from "@/components/ProjectsView";
import { ProjectItem, SearchModal } from "@/components/SearchModal";
import { SettingsModal } from "@/components/SettingsModal";
import {
  Archive,
  ArrowUp,
  ArrowUpCircle,
  Clapperboard,
  AudioLines,
  Brain,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Ghost,
  Globe,
  GraduationCap,
  HelpCircle,
  Info,
  Lightbulb,
  ListFilter,
  LogOut,
  Mic,
  Monitor,
  Palette,
  PanelLeft,
  Paperclip,
  Pencil,
  Plug,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
} from "lucide-react";

const CATEGORY_CHIPS = [
  {
    label: "Write",
    icon: Pencil,
    prompt:
      "Help me write a compelling, clear, and well-structured article or email.",
  },
  {
    label: "Learn",
    icon: GraduationCap,
    prompt:
      "Explain a complex topic to me step-by-step using simple real-world examples.",
  },
  {
    label: "Code",
    icon: Code2,
    prompt:
      "Build a clean, interactive Pomodoro timer web app in a single HTML file.",
  },
  {
    label: "Life stuff",
    icon: Coffee,
    prompt:
      "Help me organize my daily routine and plan a productive schedule.",
  },
  {
    label: "Claude's choice",
    icon: Lightbulb,
    prompt:
      "Search the web for today's top AI & tech breakthroughs and summarize them.",
  },
];

type ActiveView =
  | "chat"
  | "projects"
  | "artifacts"
  | "plugins"
  | "chats"
  | "pricing"
  | "code"
  | "cowork"
  | "flow";

export default function Home() {
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>("chat");
  const [coworkPrompt, setCoworkPrompt] = useState<string>("");
  const [coworkFile, setCoworkFile] = useState<File | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null
  );
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [savedArtifacts, setSavedArtifacts] = useState<ArtifactItem[]>([]);
  const [enabledPlugins, setEnabledPlugins] = useState<Record<string, boolean>>({
    duckduckgo: true,
  });

  const [input, setInput] = useState("");
  const [chatMode, setChatMode] = useState<"chat" | "cowork">("chat");
  const [selectedModel, setSelectedModel] = useState(CLAUDE_MODELS[0].id);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [plusSubmenu, setPlusSubmenu] = useState<
    "project" | "design" | "plugins" | null
  >(null);
  const [likedMsgs, setLikedMsgs] = useState<Record<string, "up" | "down">>({});
  const [effortMenuOpen, setEffortMenuOpen] = useState(false);
  const [effort, setEffort] = useState<"Low" | "Medium" | "High">("Medium");
  const [chatFilterOpen, setChatFilterOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [learnMoreOpen, setLearnMoreOpen] = useState(false);
  const [filterSubmenu, setFilterSubmenu] = useState<"group" | "sort" | null>(
    null
  );
  const [groupBy, setGroupBy] = useState<
    "None" | "Date" | "Unread" | "State" | "Custom groups"
  >("None");
  const [sortBy, setSortBy] = useState<"Last activity" | "Name" | "Date created">(
    "Last activity"
  );
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [extendedThinking, setExtendedThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [sentWebhookMsgId, setSentWebhookMsgId] = useState<string | null>(null);
  const [timeGreeting, setTimeGreeting] = useState("Good evening");
  const [incognito, setIncognito] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [showSystemPrompt, setShowSystemPrompt] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    "account" | "billing" | "your_claude" | "capabilities" | "usage" | "api_keys"
  >("account");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamSeconds, setStreamSeconds] = useState(0);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(
    null
  );

  // Auth modal & cloud storage
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [planTier, setPlanTier] = useState<"free" | "pro" | "ultra">("free");
  const [planName, setPlanName] = useState<string>("Free");
  const [customName, setCustomName] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingInput, setOnboardingInput] = useState("");
  const [cloudStorageEnabled, setCloudStorageEnabled] = useState(false);
  const [guestMsgCount, setGuestMsgCount] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const loadConversations = async () => {
    fetch("/api/usage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        if (u?.planTier) setPlanTier(u.planTier);
        if (u?.planName) setPlanName(u.planName);
      })
      .catch(() => {});

    try {
      const res = await fetch("/api/chats");
      if (!res.ok) return;
      const data = await res.json();
      if (data.user?.email) {
        setUserEmail(data.user.email);
      }
      if (data.storage === "mongodb" || data.user?.email) {
        setCloudStorageEnabled(true);
        setConversations(data.conversations || []);
        return;
      }
    } catch {
      // fallback to localStorage
    }
    const localConvs = localStorage.getItem("claude_local_convs");
    if (localConvs) setConversations(JSON.parse(localConvs));
  };

  useEffect(() => {
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    const h = new Date().getHours();
    setTimeGreeting(
      h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
    );
    const savedName = localStorage.getItem("claude_display_name");
    if (savedName) setCustomName(savedName);
    const savedGuestCount = Number(
      localStorage.getItem("claude_guest_count") || "0"
    );
    if (savedGuestCount > 0) setGuestMsgCount(savedGuestCount);

    const supabase = createClient();
    if (supabase) {
      supabase.auth.getUser().then(({ data }) => {
        if (data.user?.email) {
          setUserEmail(data.user.email);
          const fullName =
            (data.user.user_metadata?.full_name as string | undefined) ||
            (data.user.user_metadata?.name as string | undefined);
          if (fullName && !localStorage.getItem("claude_display_name")) {
            setCustomName(fullName.split(" ")[0]);
          }
          if (!localStorage.getItem("claude_onboarded")) {
            setOnboardingOpen(true);
          }
        }
      });
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (session?.user?.email) {
          setUserEmail(session.user.email);
          if (event === "SIGNED_IN") {
            setActiveConversationId(null);
            setChatMode("chat");
            setActiveView("chat");
          }
          if (!localStorage.getItem("claude_onboarded")) {
            setOnboardingOpen(true);
          }
          loadConversations();
        } else {
          setUserEmail(null);
          setActiveConversationId(null);
        }
      });
      loadConversations();
      return () => subscription.unsubscribe();
    }

    loadConversations();
    const savedProjs = localStorage.getItem("claude_projects");
    if (savedProjs) setProjects(JSON.parse(savedProjs));
    const savedArts = localStorage.getItem("claude_artifacts");
    if (savedArts) setSavedArtifacts(JSON.parse(savedArts));
    const savedPlugs = localStorage.getItem("claude_plugins");
    if (savedPlugs) {
      const parsed = JSON.parse(savedPlugs);
      setEnabledPlugins(parsed);
      if (typeof parsed.duckduckgo === "boolean") {
        setWebSearchEnabled(parsed.duckduckgo);
      }
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchModalOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setChatFilterOpen(false);
        setFilterSubmenu(null);
        setModelMenuOpen(false);
        setEffortMenuOpen(false);
        setPlusMenuOpen(false);
        setUserMenuOpen(false);
        setLearnMoreOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        chatFilterOpen &&
        filterMenuRef.current &&
        !filterMenuRef.current.contains(target)
      ) {
        setChatFilterOpen(false);
        setFilterSubmenu(null);
      }
      if (
        modelMenuOpen &&
        modelMenuRef.current &&
        !modelMenuRef.current.contains(target)
      ) {
        setModelMenuOpen(false);
        setEffortMenuOpen(false);
      }
      if (
        plusMenuOpen &&
        plusMenuRef.current &&
        !plusMenuRef.current.contains(target)
      ) {
        setPlusMenuOpen(false);
      }
      if (
        userMenuOpen &&
        userMenuRef.current &&
        !userMenuRef.current.contains(target)
      ) {
        setUserMenuOpen(false);
        setLearnMoreOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [chatFilterOpen, modelMenuOpen, plusMenuOpen, userMenuOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, statusText]);

  useEffect(() => {
    if (!isStreaming) {
      setStreamSeconds(0);
      return;
    }
    const timer = setInterval(() => setStreamSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isStreaming]);

  // Lightweight presence & session time tracking for Admin Analytics
  useEffect(() => {
    let sid = localStorage.getItem("claude_session_id");
    if (!sid) {
      sid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem("claude_session_id", sid);
    }

    const ping = (event: "login" | "heartbeat") => {
      if (event === "heartbeat" && document.visibilityState !== "visible") return;
      fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event, sessionId: sid }),
      }).catch(() => {});
    };

    ping("login");
    const timer = setInterval(() => ping("heartbeat"), 30_000);
    return () => clearInterval(timer);
  }, [userEmail]);

  const handleNewChat = () => {
    if (isStreaming) abortRef.current?.abort();
    setActiveView("chat");
    setActiveConversationId(null);
    setMessages([]);
    setAttachments([]);
    setActiveArtifact(null);
    setStatusText(null);
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const navigateView = (view: ActiveView) => {
    setActiveView(view);
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleSelectConversation = async (conv: Conversation) => {
    if (isStreaming) abortRef.current?.abort();
    setActiveView("chat");
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    setActiveConversationId(conv.id);
    setSelectedModel(conv.model || CLAUDE_MODELS[0].id);
    setSystemPrompt(conv.system_prompt || "");
    setActiveArtifact(null);

    if (cloudStorageEnabled) {
      try {
        const res = await fetch(`/api/chats?conversationId=${conv.id}`);
        if (res.ok) {
          const data = await res.json();
          setMessages(data.messages || []);
          return;
        }
      } catch {
        // fallback below
      }
    }
    const localMsgs = localStorage.getItem(`claude_msgs_${conv.id}`);
    setMessages(localMsgs ? JSON.parse(localMsgs) : []);
  };

  const handleDeleteConversation = async (
    e: React.MouseEvent,
    id: string
  ) => {
    e.stopPropagation();
    if (cloudStorageEnabled) {
      await fetch(`/api/chats?id=${id}`, { method: "DELETE" });
    } else {
      localStorage.removeItem(`claude_msgs_${id}`);
    }
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (!cloudStorageEnabled) {
        localStorage.setItem("claude_local_convs", JSON.stringify(next));
      }
      return next;
    });
    if (activeConversationId === id) {
      handleNewChat();
    }
  };

  const handleDeleteMultipleConversations = async (ids: string[]) => {
    for (const id of ids) {
      if (userEmail) {
        await fetch(`/api/chats?id=${id}`, { method: "DELETE" });
      } else {
        localStorage.removeItem(`claude_msgs_${id}`);
      }
    }
    setConversations((prev) => {
      const next = prev.filter((c) => !ids.includes(c.id));
      if (!userEmail) {
        localStorage.setItem("claude_local_convs", JSON.stringify(next));
      }
      return next;
    });
    if (activeConversationId && ids.includes(activeConversationId)) {
      handleNewChat();
    }
  };

  const handleTakeScreenshot = async () => {
    setPlusMenuOpen(false);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });
      const video = document.createElement("video");
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")?.drawImage(video, 0, 0);
      stream.getTracks().forEach((t) => t.stop());
      const dataUrl = canvas.toDataURL("image/png");
      const base64 = dataUrl.split(",")[1] || "";
      setAttachments((prev) => [
        ...prev,
        {
          name: `screenshot-${Date.now()}.png`,
          type: "image/png",
          size: base64.length,
          data: base64,
          isText: false,
        },
      ]);
    } catch {
      // user cancelled screen share
    }
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUserEmail(null);
    setConversations([]);
    handleNewChat();
  };

  const handleCreateProject = (name: string, instructions: string) => {
    const newProj: ProjectItem = {
      id: `proj-${Date.now()}`,
      name,
      instructions,
      createdAt: new Date().toISOString(),
    };
    const next = [newProj, ...projects];
    setProjects(next);
    localStorage.setItem("claude_projects", JSON.stringify(next));
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    setProjects(next);
    localStorage.setItem("claude_projects", JSON.stringify(next));
  };

  const handleOpenProject = (proj: ProjectItem) => {
    handleNewChat();
    setSystemPrompt(proj.instructions || `Project: ${proj.name}`);
    setShowSystemPrompt(Boolean(proj.instructions));
  };

  const handleTogglePlugin = (id: string) => {
    setEnabledPlugins((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem("claude_plugins", JSON.stringify(next));
      if (id === "duckduckgo") {
        setWebSearchEnabled(Boolean(next[id]));
      }
      return next;
    });
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      alert("Voice input is supported in Chrome / Edge browsers.");
      return;
    }

    const recognition = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onstart: () => void;
      onend: () => void;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      start: () => void;
    };
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.start();
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItems = items.filter((item) => item.type.startsWith("image/"));
    if (imageItems.length === 0) return;

    e.preventDefault();
    for (const item of imageItems) {
      const file = item.getAsFile();
      if (!file) continue;
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve(res.split(",")[1] || "");
        };
        reader.readAsDataURL(file);
      });
      setAttachments((prev) => [
        ...prev,
        {
          name: file.name || `pasted-image-${Date.now()}.png`,
          type: file.type,
          size: file.size,
          data: base64,
          isText: false,
        },
      ]);
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 1500);
  };

  const handleExportChat = () => {
    if (messages.length === 0) return;
    const md = messages
      .map((m) => `### ${m.role === "user" ? "User" : "Claude"}\n\n${m.content}`)
      .join("\n\n---\n\n");
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `claude-chat-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const parsed: Attachment[] = [];
    for (const file of files) {
      if (
        file.type.startsWith("video/") ||
        /\.(mp4|mov|webm|m4v|avi)$/i.test(file.name)
      ) {
        setCoworkFile(file);
        setActiveView("cowork");
        if (fileInputRef.current) fileInputRef.current.value = "";
        setPlusMenuOpen(false);
        return;
      }

      if (file.size > 3.2 * 1024 * 1024) {
        alert(
          `${file.name} is larger than 3.2MB (chat attachment limit). For videos, use Cowork Video Studio.`
        );
        continue;
      }

      const isImageOrPdf =
        file.type.startsWith("image/") || file.type === "application/pdf";

      if (isImageOrPdf) {
        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || "");
            resolve(res.split(",")[1] || "");
          };
          reader.readAsDataURL(file);
        });
        parsed.push({
          name: file.name,
          type: file.type,
          size: file.size,
          data: base64,
          isText: false,
        });
      } else {
        const text = await file.text();
        parsed.push({
          name: file.name,
          type: file.type || "text/plain",
          size: file.size,
          data: text,
          isText: true,
        });
      }
    }

    setAttachments((prev) => [...prev, ...parsed]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setPlusMenuOpen(false);
  };

  const persistMessage = async (
    convId: string,
    role: "user" | "assistant",
    content: string,
    msgAttachments: Attachment[] = [],
    sources: WebSource[] = []
  ) => {
    if (incognito) return;
    if (cloudStorageEnabled) {
      await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_message",
          conversationId: convId,
          role,
          content,
          attachments: msgAttachments.map((a) => ({
            name: a.name,
            type: a.type,
            size: a.size,
          })),
          sources,
        }),
      });
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText && attachments.length === 0) return;
    if (isStreaming) return;

    if (
      /\b(edit\s*(my|this|the|a)?\s*v[ei]deo|v[ei]deo\s*edit|mute\s*v[ei]deo|remove\s*(v[ei]deo\s*)?voice|motion\s*graphics.*v[ei]deo|v[ei]deo.*edit\s*karo)\b/i.test(
        promptText
      )
    ) {
      setCoworkPrompt(promptText);
      setInput("");
      setActiveView("cowork");
      return;
    }

    // Guest limit: max 3 messages, no saving, show inline login prompt in chat on 4th
    if (!userEmail) {
      if (guestMsgCount >= 3) {
        setActiveView("chat");
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        return;
      }
      const nextCount = guestMsgCount + 1;
      setGuestMsgCount(nextCount);
      localStorage.setItem("claude_guest_count", String(nextCount));
    }

    setActiveView("chat");

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: promptText,
      attachments: [...attachments],
    };

    const assistantId = `assistant-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      sources: [],
    };

    const nextMessages = [...messages, userMsg];
    setMessages([...nextMessages, assistantMsg]);
    setInput("");
    setAttachments([]);
    setIsStreaming(true);
    setStatusText(null);
    setPlusMenuOpen(false);

    let convId = activeConversationId;

    if (!convId && !incognito && userEmail) {
      if (cloudStorageEnabled) {
        try {
          const res = await fetch("/api/chats", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "create_conversation",
              title: promptText.slice(0, 42) || "New Chat",
              model: selectedModel,
              systemPrompt: systemPrompt || null,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.conversation) {
              convId = data.conversation.id;
              setActiveConversationId(convId);
              setConversations((prev) => [data.conversation, ...prev]);
            }
          }
        } catch {
          // continue in session
        }
      }
    }

    if (convId && userEmail) {
      persistMessage(convId, "user", promptText, userMsg.attachments || []);
    }

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulatedText = "";
    let accumulatedSources: WebSource[] = [];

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

    const effectiveSystemPrompt =
      (chatMode === "cowork"
        ? `${systemPrompt}\nAct as a proactive Cowork partner: break tasks into clear steps, propose improvements, and deliver complete actionable output.`.trim()
        : systemPrompt) + customSkillContext;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: selectedModel,
          systemPrompt: effectiveSystemPrompt,
          webSearch: webSearchEnabled,
          extendedThinking,
          enabledPlugins,
          messages: nextMessages.map((m, idx) => {
            const isLastUser = idx === nextMessages.length - 1 && m.role === "user";
            const artifactContext =
              isLastUser && activeArtifact && nextMessages.length > 1
                ? `\n\n[CURRENT ACTIVE ARTIFACT (${activeArtifact.title})]:\n${activeArtifact.content.slice(0, 22000)}`
                : "";
            return {
              role: m.role,
              content: `${m.content}${artifactContext}`,
              attachments: m.attachments,
            };
          }),
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        if (errData.code === "GUEST_LIMIT_REACHED") {
          setGuestMsgCount(3);
          localStorage.setItem("claude_guest_count", "3");
        }
        throw new Error(errData.error || `Request failed (${response.status})`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (reader) {
        while (true) {
          const warnTimer = setTimeout(() => {
            setStatusText("Reconnecting...");
          }, 10000);
          const abortTimer = setTimeout(() => {
            controller.abort();
          }, 60000);

          let readResult: ReadableStreamReadResult<Uint8Array>;
          try {
            readResult = await reader.read();
          } finally {
            clearTimeout(warnTimer);
            clearTimeout(abortTimer);
          }

          const { value, done } = readResult;
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const jsonStr = line.slice(6).trim();
            if (!jsonStr) continue;

            let event: {
              type?: string;
              text?: string;
              status?: string;
              sources?: WebSource[];
              error?: string;
            };
            try {
              event = JSON.parse(jsonStr);
            } catch {
              continue;
            }
            if (event.type === "text" && event.text) {
              accumulatedText += event.text;
              setStatusText(null);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: accumulatedText } : m
                )
              );

              const liveArtMatch = accumulatedText.match(
                /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)(?:<\/artifact>|$)/i
              );
              if (liveArtMatch && typeof window !== "undefined" && window.innerWidth >= 1024) {
                const liveType =
                  liveArtMatch[2] === "svg"
                    ? "svg"
                    : liveArtMatch[2] === "html"
                      ? "html"
                      : "code";
                setActiveArtifact({
                  id: `art-live-${assistantId}`,
                  title: liveArtMatch[1] || "Building Artifact...",
                  type: liveType,
                  language: liveArtMatch[3] || liveType,
                  content: liveArtMatch[4],
                });
              }
            } else if (event.type === "status") {
              setStatusText(event.status ?? null);
            } else if (event.type === "sources") {
              accumulatedSources = event.sources || [];
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, sources: accumulatedSources }
                    : m
                )
              );
            } else if (event.type === "error") {
              throw new Error(event.error);
            }
          }
        }
      }

      // Auto-continue in Main Chat if an <artifact> was cut off mid-HTML (even mid-tag like <artifact title="A)
      for (let cont = 0; cont < 2; cont++) {
        const hasOpenArt = /<artifact(?:\s+[^>]*>|\s+title="[^"]*$)/i.test(accumulatedText);
        const hasCloseArt = /<\/artifact>/i.test(accumulatedText);
        const isHtmlOpen = /<artifact\s+[^>]*type="html"[^>]*>/i.test(accumulatedText);
        const needsMore =
          hasOpenArt && (!hasCloseArt || (isHtmlOpen && !/<\/html>/i.test(accumulatedText)));
        if (!needsMore || controller.signal.aborted) break;

        const tail = accumulatedText.slice(-1400);
        const contRes = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            model: selectedModel,
            systemPrompt:
              "You are continuing an interrupted <artifact> HTML file. Output ONLY the remaining code starting from the exact next character after the snippet shown, and end with </script></body></html></artifact>. Do NOT repeat earlier tags or wrap in markdown fences.",
            webSearch: false,
            extendedThinking: false,
            enabledPlugins,
            messages: [
              {
                role: "user",
                content: `Continue this exact HTML artifact from where it stopped:\n${tail}`,
              },
            ],
          }),
        });
        if (!contRes.ok || !contRes.body) break;
        const contReader = contRes.body.getReader();
        let contBuf = "";
        let contAdded = "";
        while (true) {
          const { value, done } = await contReader.read();
          if (done) break;
          contBuf += decoder.decode(value, { stream: true });
          const cLines = contBuf.split("\n\n");
          contBuf = cLines.pop() || "";
          for (const cLine of cLines) {
            if (!cLine.startsWith("data: ")) continue;
            const cJson = cLine.slice(6).trim();
            if (!cJson) continue;
            try {
              const ev = JSON.parse(cJson) as { type?: string; text?: string };
              if (ev.type === "text" && ev.text) {
                contAdded += ev.text;
                accumulatedText += ev.text;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, content: accumulatedText } : m
                  )
                );
                const liveArtMatch = accumulatedText.match(
                  /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)(?:<\/artifact>|$)/i
                );
                if (liveArtMatch && typeof window !== "undefined" && window.innerWidth >= 1024) {
                  const liveType =
                    liveArtMatch[2] === "svg"
                      ? "svg"
                      : liveArtMatch[2] === "html"
                        ? "html"
                        : "code";
                  setActiveArtifact({
                    id: `art-live-${assistantId}`,
                    title: liveArtMatch[1] || "Building Artifact...",
                    type: liveType,
                    language: liveArtMatch[3] || liveType,
                    content: liveArtMatch[4],
                  });
                }
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
        if (!contAdded.trim()) break;
      }

      const artMatch = accumulatedText.match(
        /<artifact\s+title="([^"]*)"(?:\s+type="([^"]*)")?(?:\s+language="([^"]*)")?\s*>([\s\S]*?)<\/artifact>/i
      );
      if (artMatch) {
        const type =
          artMatch[2] === "svg"
            ? "svg"
            : artMatch[2] === "html"
              ? "html"
              : "code";
        const newArt: ArtifactItem = {
          id: `art-${Date.now()}`,
          title: artMatch[1] || "Artifact",
          type,
          language: artMatch[3] || type,
          content: artMatch[4].trim(),
        };
        if (typeof window !== "undefined" && window.innerWidth >= 1024) {
          setActiveArtifact(newArt);
        }
        setSavedArtifacts((prev) => {
          const next = [newArt, ...prev];
          localStorage.setItem("claude_artifacts", JSON.stringify(next));
          return next;
        });
      }

      if (!artMatch && activeArtifact && /<artifact_edit>/i.test(accumulatedText)) {
        const editRegex =
          /<artifact_edit>\s*<find>([\s\S]*?)<\/find>\s*<replace>([\s\S]*?)<\/replace>\s*<\/artifact_edit>/gi;
        let patched = activeArtifact.content;
        let appliedCount = 0;
        let em: RegExpExecArray | null;
        while ((em = editRegex.exec(accumulatedText)) !== null) {
          const findStr = em[1].trim();
          const replaceStr = em[2].trim();
          if (!findStr) continue;
          if (patched.includes(findStr)) {
            patched = patched.replace(findStr, replaceStr);
            appliedCount++;
          } else {
            // Whitespace-tolerant line match fallback
            const findLines = findStr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            if (findLines.length > 0) {
              const srcLines = patched.split(/\r?\n/);
              for (let sIdx = 0; sIdx <= srcLines.length - findLines.length; sIdx++) {
                let allMatch = true;
                for (let k = 0; k < findLines.length; k++) {
                  if (srcLines[sIdx + k].trim() !== findLines[k]) {
                    allMatch = false;
                    break;
                  }
                }
                if (allMatch) {
                  srcLines.splice(sIdx, findLines.length, replaceStr);
                  patched = srcLines.join("\n");
                  appliedCount++;
                  break;
                }
              }
            }
          }
        }
        if (appliedCount > 0) {
          const updatedArt: ArtifactItem = {
            ...activeArtifact,
            id: `art-${Date.now()}`,
            content: patched,
          };
          setActiveArtifact(updatedArt);
          setSavedArtifacts((prev) => {
            const next = [updatedArt, ...prev.filter((a) => a.id !== activeArtifact.id)];
            localStorage.setItem("claude_artifacts", JSON.stringify(next));
            return next;
          });
          accumulatedText = `${accumulatedText}\n\n<artifact title="${updatedArt.title}" type="${updatedArt.type}" language="${updatedArt.language}">\n${patched}\n</artifact>`;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: accumulatedText } : m
            )
          );
        }
      }

      if (convId && accumulatedText && userEmail) {
        if (cloudStorageEnabled) {
          persistMessage(
            convId,
            "assistant",
            accumulatedText,
            [],
            accumulatedSources
          );
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const errMsg =
          err instanceof Error ? err.message : "Something went wrong.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: `**Error:** ${errMsg}`,
                }
              : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      setStatusText(null);
      abortRef.current = null;
    }
  };

  if (showLoginScreen) {
    return (
      <LoginScreen
        onGuestContinue={() => setShowLoginScreen(false)}
        onAuthSuccess={() => {
          setShowLoginScreen(false);
          loadConversations();
        }}
      />
    );
  }

  const currentModelObj =
    CLAUDE_MODELS.find((m) => m.id === selectedModel) || CLAUDE_MODELS[0];

  const displayName =
    customName || (userEmail ? userEmail.split("@")[0] : "Guest");
  const avatarInitial = displayName.charAt(0).toUpperCase();

  return (
    <div
      className={`flex h-dvh w-full overflow-hidden ${
        incognito
          ? "flex-col bg-[#F5F5F5] text-[#171717]"
          : "bg-[#171717] text-[#F5F5F5]"
      }`}
    >
      {/* Incognito Top Bar */}
      {incognito && (
        <div className="flex items-center justify-between bg-[#F5F5F5] px-4 py-2 text-xs font-medium text-[#171717]">
          <div className="flex items-center gap-2">
            <Ghost className="h-4 w-4" />
            <span>Incognito chat</span>
          </div>
          <button
            onClick={() => {
              setIncognito(false);
              setActiveConversationId(null);
              setMessages([]);
            }}
            title="Exit incognito"
            className="rounded-md p-1 text-[#171717] hover:bg-black/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && !incognito && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
        />
      )}

      {/* Left Sidebar (hidden in Incognito) */}
      {sidebarOpen && !incognito && (
        <aside className="fixed inset-y-0 left-0 z-40 flex h-full w-full shrink-0 flex-col border-r border-[#343434] bg-[#171717] md:static md:w-60 md:bg-[#202020]">
          <div className="flex items-center justify-between px-3 py-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1 text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                title="Collapse sidebar"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
              <span className="font-serif text-[20px] tracking-tight text-[#F5F5F5]">
                Claude
              </span>
            </div>
          </div>

          <div className="px-2.5 pb-1.5">
            <button
              onClick={handleNewChat}
              className="flex w-full items-center gap-2.5 rounded-lg bg-[#383838] px-2.5 py-1.5 text-[13px] font-medium text-[#F5F5F5] transition hover:bg-[#454545]"
            >
              <Plus className="h-4 w-4 text-[#A0A0A0]" />
              New
            </button>
          </div>

          <nav className="space-y-0.5 px-2 pb-3 text-[13px] text-[#F5F5F5]">
            <button
              onClick={() => {
                setSearchModalOpen(true);
                if (typeof window !== "undefined" && window.innerWidth < 768) {
                  setSidebarOpen(false);
                }
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 outline-none transition hover:bg-[#454545] hover:text-[#F5F5F5]"
            >
              <Search className="h-4 w-4 text-[#D4D4D4]" strokeWidth={1.8} />
              Search
            </button>

            <button
              onClick={() => navigateView("projects")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 outline-none transition ${
                activeView === "projects"
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "hover:bg-[#454545] hover:text-[#F5F5F5]"
              }`}
            >
              <Archive className="h-4 w-4 text-[#D4D4D4]" strokeWidth={1.8} />
              Projects
            </button>

            <button
              onClick={() => navigateView("artifacts")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 outline-none transition ${
                activeView === "artifacts"
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "hover:bg-[#454545] hover:text-[#F5F5F5]"
              }`}
            >
              <Copy className="h-4 w-4 text-[#D4D4D4]" strokeWidth={1.8} />
              Artifacts
            </button>

            <button
              onClick={() => navigateView("code")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 outline-none transition ${
                activeView === "code"
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "hover:bg-[#454545] hover:text-[#F5F5F5]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Code2 className="h-4 w-4 text-[#D4D4D4]" strokeWidth={1.8} />
                Code
              </span>
              <span className="rounded bg-[#D97757]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#D97757]">
                Beta
              </span>
            </button>

            <button
              onClick={() => navigateView("cowork")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 outline-none transition ${
                activeView === "cowork"
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "hover:bg-[#454545] hover:text-[#F5F5F5]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#D97757]" strokeWidth={1.8} />
                Cowork Video
              </span>
            </button>

            <button
              onClick={() => navigateView("plugins")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 outline-none transition ${
                activeView === "plugins"
                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                  : "hover:bg-[#454545] hover:text-[#F5F5F5]"
              }`}
            >
              <Plug className="h-4 w-4 text-[#D4D4D4]" strokeWidth={1.8} />
              Plugins
            </button>
          </nav>

          {/* Chats and tasks */}
          <div className="relative flex-1 overflow-y-auto px-2 py-2">
            <div ref={filterMenuRef}>
              <div className="flex items-center justify-between px-2.5 pb-1.5 text-xs font-medium text-[#A0A0A0]">
                <button
                  onClick={() => {
                    setChatFilterOpen(false);
                    setActiveView("chats");
                  }}
                  className="flex items-center gap-1 outline-none hover:text-[#F5F5F5]"
                >
                  Chats and tasks
                  <ChevronDown className="h-3 w-3" />
                </button>
                <button
                  onClick={() => {
                    setChatFilterOpen((v) => !v);
                    setFilterSubmenu(null);
                    setModelMenuOpen(false);
                    setPlusMenuOpen(false);
                    setUserMenuOpen(false);
                  }}
                  className="rounded p-1 outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
                  title="Filter & Sort"
                >
                  <ListFilter className="h-3.5 w-3.5 text-[#A0A0A0]" />
                </button>
              </div>

            {chatFilterOpen && (
              <div className="fixed left-[228px] top-[292px] z-40 flex items-start gap-1.5">
                <div className="w-52 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs">
                  <button
                    onMouseEnter={() => setFilterSubmenu("group")}
                    onClick={() =>
                      setFilterSubmenu((v) => (v === "group" ? null : "group"))
                    }
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 outline-none ${
                      filterSubmenu === "group"
                        ? "bg-[#3B3B3B] text-[#F5F5F5]"
                        : "text-[#F5F5F5] hover:bg-[#454545]"
                    }`}
                  >
                    <span>Group by</span>
                    <span className="flex items-center gap-1 text-[#A0A0A0]">
                      {groupBy} <ChevronRight className="h-3 w-3" />
                    </span>
                  </button>
                  <button
                    onMouseEnter={() => setFilterSubmenu("sort")}
                    onClick={() =>
                      setFilterSubmenu((v) => (v === "sort" ? null : "sort"))
                    }
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 outline-none ${
                      filterSubmenu === "sort"
                        ? "bg-[#3B3B3B] text-[#F5F5F5]"
                        : "text-[#F5F5F5] hover:bg-[#454545]"
                    }`}
                  >
                    <span>Sort by</span>
                    <span className="flex items-center gap-1 text-[#A0A0A0]">
                      {sortBy} <ChevronRight className="h-3 w-3" />
                    </span>
                  </button>
                </div>

                {filterSubmenu === "group" && (
                  <div className="w-44 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs">
                    {(
                      ["Date", "Unread", "State", "Custom groups"] as const
                    ).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => {
                          setGroupBy(opt);
                          setChatFilterOpen(false);
                          setFilterSubmenu(null);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[#F5F5F5] outline-none hover:bg-[#454545]"
                      >
                        <span>{opt}</span>
                        {groupBy === opt && (
                          <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                        )}
                      </button>
                    ))}
                    <div className="my-1 h-px bg-[#343434]" />
                    <button
                      onClick={() => {
                        setGroupBy("None");
                        setChatFilterOpen(false);
                        setFilterSubmenu(null);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[#F5F5F5] outline-none hover:bg-[#454545]"
                    >
                      <span>None</span>
                      {groupBy === "None" && (
                        <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                      )}
                    </button>
                  </div>
                )}

                {filterSubmenu === "sort" && (
                  <div className="w-44 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs">
                    {(
                      ["Name", "Date created", "Last activity"] as const
                    ).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => {
                          setSortBy(opt);
                          setChatFilterOpen(false);
                          setFilterSubmenu(null);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[#F5F5F5] outline-none hover:bg-[#454545]"
                      >
                        <span>{opt}</span>
                        {sortBy === opt && (
                          <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            </div>

            {conversations.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-[#A0A0A0]">
                No chats yet. Start a conversation!
              </p>
            ) : (
              <div className="space-y-0.5">
                {[...conversations]
                  .sort((a, b) =>
                    sortBy === "Name"
                      ? a.title.localeCompare(b.title)
                      : 0
                  )
                  .slice(0, 6)
                  .map((c) => (
                  <div
                    key={c.id}
                    onClick={() => handleSelectConversation(c)}
                    className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                      activeView === "chat" && activeConversationId === c.id
                        ? "bg-[#3B3B3B] text-[#F5F5F5]"
                        : "text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full border border-[#A0A0A0]" />
                      <span className="truncate">{c.title}</span>
                    </span>
                    <button
                      onClick={(e) => handleDeleteConversation(e, c.id)}
                      title="Delete chat"
                      className="block rounded p-1 text-[#A0A0A0] hover:text-red-400 md:hidden md:group-hover:block"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => navigateView("chats")}
                  className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                >
                  View all
                </button>
              </div>
            )}
          </div>

          {/* Bottom User Bar */}
          <div ref={userMenuRef} className="relative border-t border-[#343434] p-3 md:p-2.5">
            {userMenuOpen && (
              <div className="fixed bottom-14 left-2.5 z-50 flex items-end gap-1.5">
                <div className="w-64 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs text-[#F5F5F5]">
                  <div className="px-3 py-2 text-[11px] text-[#A0A0A0]">
                    {userEmail || "Guest mode (not signed in)"}
                  </div>
                  <button
                    onClick={() => {
                      setSettingsOpen(true);
                      setUserMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Settings className="h-4 w-4 text-[#D4D4D4]" />
                      Settings
                    </span>
                    <span className="text-[11px] text-[#A0A0A0]">
                      Ctrl+Shift+,
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      setSystemPrompt(
                        "Always respond in clear Roman Urdu / English mix."
                      );
                      setUserMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                  >
                    <Globe className="h-4 w-4 text-[#D4D4D4]" />
                    Language
                  </button>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setSearchModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                  >
                    <HelpCircle className="h-4 w-4 text-[#D4D4D4]" />
                    Get help
                  </button>
                  <button
                    onMouseEnter={() => setLearnMoreOpen(true)}
                    onClick={() => setLearnMoreOpen((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 outline-none ${
                      learnMoreOpen ? "bg-[#3B3B3B]" : "hover:bg-[#454545]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Info className="h-4 w-4 text-[#D4D4D4]" />
                      Learn more
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#A0A0A0]" />
                  </button>

                  <div className="my-1.5 h-px bg-[#343434]" />

                  <button
                    onClick={() => {
                      setActiveView("pricing");
                      setUserMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                  >
                    <ArrowUpCircle className="h-4 w-4 text-[#D4D4D4]" />
                    {planTier === "ultra"
                      ? "Ultra plan active"
                      : planTier === "pro"
                        ? "Pro plan · Upgrade to Ultra"
                        : "Upgrade plan"}
                  </button>
                  <button
                    onClick={() => {
                      setActiveView("plugins");
                      setUserMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                  >
                    <Monitor className="h-4 w-4 text-[#D4D4D4]" />
                    Get apps and extensions
                  </button>

                  <div className="my-1.5 h-px bg-[#343434]" />

                  {userEmail ? (
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        handleSignOut();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                    >
                      <LogOut className="h-4 w-4 text-[#D4D4D4]" />
                      Log out
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        setShowLoginScreen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 outline-none hover:bg-[#454545]"
                    >
                      <LogOut className="h-4 w-4 text-[#D4D4D4]" />
                      Sign in / Create account
                    </button>
                  )}
                </div>

                {learnMoreOpen && (
                  <div className="w-56 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs text-[#F5F5F5]">
                    <a
                      href="https://www.anthropic.com"
                      target="_blank"
                      rel="noreferrer"
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 hover:bg-[#454545]"
                    >
                      <span>About Anthropic</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#A0A0A0]" />
                    </a>
                    <button
                      onClick={() => setUserMenuOpen(false)}
                      className="flex w-full items-center rounded-lg px-3 py-2 text-left hover:bg-[#454545]"
                    >
                      Claude Academy
                    </button>
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        setSearchModalOpen(true);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#454545]"
                    >
                      <span>Keyboard shortcuts</span>
                      <span className="text-[11px] text-[#A0A0A0]">Ctrl+/</span>
                    </button>
                    <div className="my-1.5 h-px bg-[#343434]" />
                    <button
                      onClick={() => setUserMenuOpen(false)}
                      className="flex w-full items-center rounded-lg px-3 py-2 text-left hover:bg-[#454545]"
                    >
                      Your privacy choices
                    </button>
                    <button
                      onClick={() => setUserMenuOpen(false)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#454545]"
                    >
                      <span>Legal</span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#A0A0A0]" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg px-1.5 py-1 hover:bg-[#454545]">
              <button
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setLearnMoreOpen(false);
                  setChatFilterOpen(false);
                  setModelMenuOpen(false);
                  setPlusMenuOpen(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left outline-none"
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C66546] text-[11px] font-semibold text-white">
                  {avatarInitial}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 truncate text-xs font-medium text-[#F5F5F5]">
                    <span>{displayName}</span>
                    <span className="text-[#A0A0A0]">· Free</span>
                    <ChevronDown className="h-3 w-3 text-[#A0A0A0]" />
                  </div>
                </div>
              </button>

              <button
                onClick={() => setActiveView("plugins")}
                title="Get apps and extensions"
                className="hidden rounded p-1 text-[#A0A0A0] outline-none hover:text-[#F5F5F5] md:block"
              >
                <Monitor className="h-4 w-4" />
              </button>

              <button
                onClick={handleNewChat}
                className="flex items-center gap-1.5 rounded-full bg-[#F5F5F5] px-4 py-2 text-xs font-semibold text-[#171717] md:hidden"
              >
                <Plus className="h-3.5 w-3.5" />
                New chat
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Switcher */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Top Bar for non-chat views */}
        {activeView !== "chat" && (
          <div className="flex items-center justify-between border-b border-[#343434] bg-[#171717] px-4 py-3 md:hidden">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-[#F5F5F5] outline-none hover:bg-[#303030]"
            >
              <PanelLeft className="h-5 w-5" />
            </button>
            <span className="font-serif text-lg text-[#F5F5F5]">Claude</span>
            <div className="w-8" />
          </div>
        )}
      {activeView === "projects" ? (
        <ProjectsView
          projects={projects}
          onCreateProject={handleCreateProject}
          onDeleteProject={handleDeleteProject}
          onOpenProject={handleOpenProject}
        />
      ) : activeView === "artifacts" ? (
        <ArtifactsView
          artifacts={savedArtifacts}
          onSelectArtifact={(art) => setActiveArtifact(art)}
          onStartTemplate={(prompt) => handleSend(prompt)}
        />
      ) : activeView === "plugins" ? (
        <PluginsView
          enabledPlugins={enabledPlugins}
          onTogglePlugin={handleTogglePlugin}
        />
      ) : activeView === "chats" ? (
        <ChatsView
          conversations={conversations}
          onSelectConversation={handleSelectConversation}
          onDeleteConversations={handleDeleteMultipleConversations}
          onNewChat={handleNewChat}
        />
      ) : activeView === "code" ? (
        <CodeView
          selectedModel={selectedModel}
          enabledPlugins={enabledPlugins}
          onOpenApiKeys={() => {
            setSettingsTab("api_keys");
            setSettingsOpen(true);
          }}
        />
      ) : activeView === "cowork" ? (
        <CoworkVideoView
          selectedModel={selectedModel}
          initialPrompt={coworkPrompt}
          initialFile={coworkFile}
          onClearInitialPrompt={() => setCoworkPrompt("")}
          onClearInitialFile={() => setCoworkFile(null)}
          onUpgradeClick={() => setActiveView("pricing")}
        />
      ) : activeView === "flow" ? (
        <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-10 sm:px-8">
          <div className="w-full max-w-lg rounded-2xl border border-[#2E2E2E] bg-[#1A1A1A] p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D97757]/15 text-[#D97757]">
              <Clapperboard className="h-7 w-7" />
            </div>
            <span className="inline-block rounded-full border border-[#D97757]/40 bg-[#D97757]/10 px-3 py-0.5 text-[11px] font-medium text-[#F3A68C]">
              Coming Soon
            </span>
            <h1 className="mt-3 text-xl font-semibold text-[#F5F5F5]">
              Google Flow AI Video Studio
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#A0A0A0]">
              We are upgrading our dedicated cloud GPU &amp; Veo 3.1 video pipeline for 10s–120s cinematic AI videos with automatic scene splitting and stitching. Launching very soon!
            </p>
            <button
              type="button"
              onClick={() => setActiveView("chat")}
              className="mt-6 rounded-xl bg-[#D97757] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#c56849]"
            >
              Back to Chat
            </button>
          </div>
        </div>
      ) : activeView === "pricing" ? (
        <PricingView
          onBack={() => setActiveView("chat")}
          onOpenSettingsKeys={() => {
            setSettingsTab("api_keys");
            setSettingsOpen(true);
          }}
        />
      ) : (
        <main
          className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#171717] text-[#F5F5F5] ${
            incognito ? "mx-1.5 mb-1.5 rounded-2xl" : ""
          }`}
        >
          {/* Top Floating Header */}
          {!incognito && (
          <header className="flex shrink-0 items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              {!sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="rounded-lg p-1.5 text-[#F5F5F5] md:text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                >
                  <PanelLeft className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="hidden items-center gap-1.5 rounded-lg border border-[#343434] bg-[#202020] px-3 py-1 text-xs text-[#A0A0A0] md:flex">
              <span
                className={
                  planTier === "ultra"
                    ? "font-medium text-emerald-400"
                    : planTier === "pro"
                      ? "font-medium text-[#D97757]"
                      : ""
                }
              >
                {planName} plan
              </span>
              {planTier !== "ultra" && (
                <>
                  <span>·</span>
                  <button
                    onClick={() => setActiveView("pricing")}
                    className="text-[#6CA3E8] underline underline-offset-2 hover:text-[#8AB8F2]"
                  >
                    Upgrade
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  onClick={handleExportChat}
                  title="Export chat as Markdown"
                  className="rounded-lg p-1.5 text-[#A0A0A0] transition hover:bg-[#454545] hover:text-[#F5F5F5]"
                >
                  <Download className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={() => {
                  const next = !incognito;
                  setIncognito(next);
                  setActiveConversationId(null);
                  setMessages([]);
                  setActiveView("chat");
                  setChatMode("chat");
                }}
                title={
                  incognito
                    ? "Incognito On (chats not saved)"
                    : "Enable temporary incognito chat"
                }
                className={`rounded-lg p-1.5 transition ${
                  incognito
                    ? "bg-[#D97757]/20 text-[#D97757]"
                    : "text-[#A0A0A0] hover:bg-[#454545] hover:text-[#F5F5F5]"
                }`}
              >
                <Ghost className="h-4 w-4" />
              </button>
            </div>
          </header>
          )}

          {showSystemPrompt && (
            <div className="border-b border-[#343434] bg-[#202020] px-4 py-2.5">
              <div className="mx-auto flex max-w-3xl items-center gap-2">
                <input
                  type="text"
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Project / Custom instructions (e.g., Reply in Roman Urdu, or act as a senior Next.js engineer)..."
                  className="w-full rounded-lg border border-[#414141] bg-[#303030] px-3 py-1.5 text-xs text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0] focus:border-[#D97757]"
                />
                {systemPrompt && (
                  <button
                    onClick={() => setSystemPrompt("")}
                    className="text-xs text-[#A0A0A0] hover:text-red-400"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-between px-4 pb-4 pt-10 md:justify-center md:pb-16 md:pt-0">
              <div className="my-auto flex flex-col items-center text-center md:my-0 md:mb-7">
                {incognito ? (
                  <div className="flex flex-col items-center gap-3 md:flex-row">
                    <Ghost className="h-10 w-10 text-[#F5F5F5] md:hidden" />
                    <ClaudeLogo className="hidden h-9 w-9 md:block" />
                    <h1 className="hidden font-serif text-[36px] font-normal tracking-tight text-[#F5F5F5] md:block">
                      You&apos;re incognito
                    </h1>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col items-center gap-3 md:flex-row">
                      <ClaudeLogo className="h-10 w-10 md:h-9 md:w-9" />
                      <h1 className="font-serif text-[28px] font-normal tracking-tight text-[#F5F5F5] md:text-[36px]">
                        <span className="md:hidden">
                          {timeGreeting.replace("Good ", "")} thoughts
                        </span>
                        <span className="hidden md:inline">
                          {timeGreeting}, {displayName}
                        </span>
                      </h1>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 rounded-full border border-[#343434] bg-[#202020] px-3.5 py-1 text-xs text-[#A0A0A0] md:hidden">
                      <span
                        className={
                          planTier === "ultra"
                            ? "font-medium text-emerald-400"
                            : planTier === "pro"
                              ? "font-medium text-[#D97757]"
                              : ""
                        }
                      >
                        {planName} plan
                      </span>
                      {planTier !== "ultra" && (
                        <>
                          <span>·</span>
                          <button
                            onClick={() => setActiveView("pricing")}
                            className="font-medium text-[#F5F5F5]"
                          >
                            Upgrade
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="w-full max-w-[660px]">
                <div className="rounded-2xl border border-[#414141] bg-[#303030] px-4 py-3">
                  {attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {attachments.map((att, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#33322E] px-2.5 py-1 text-xs text-[#ECEAE4]"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#D97757]" />
                          <span className="max-w-[160px] truncate">
                            {att.name}
                          </span>
                          <button
                            onClick={() =>
                              setAttachments((prev) =>
                                prev.filter((_, idx) => idx !== i)
                              )
                            }
                            className="text-[#9D9A90] hover:text-red-400"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onPaste={handlePaste}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="How can I help you today?"
                    className="w-full resize-none bg-transparent text-[15px] text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0]"
                  />

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div ref={plusMenuRef} className="relative flex flex-wrap items-center gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*,video/*,.pdf,.txt,.md,.js,.ts,.tsx,.py,.json,.csv,.html,.css"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen((v) => !v);
                          setModelMenuOpen(false);
                          setEffortMenuOpen(false);
                          setChatFilterOpen(false);
                          setUserMenuOpen(false);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#383838] text-[#F5F5F5] outline-none transition hover:bg-[#454545] md:h-7 md:w-7 md:rounded-lg md:bg-transparent md:text-[#A0A0A0]"
                        title="Attach files or toggle Web Search"
                      >
                        <Plus className="h-4 w-4" />
                      </button>

                      {plusMenuOpen && (
                        <div className="absolute left-0 top-9 z-30 flex items-start gap-1.5">
                          <div className="w-60 rounded-xl border border-[#414141] bg-[#202020] p-1.5">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-[#F5F5F5] outline-none hover:bg-[#454545]"
                            >
                              <span className="flex items-center gap-2.5">
                                <Paperclip className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Upload or add files
                              </span>
                              <span className="text-[11px] text-[#A0A0A0]">
                                Ctrl+U
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={handleTakeScreenshot}
                              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-[#F5F5F5] outline-none hover:bg-[#454545]"
                            >
                              <span className="flex items-center gap-2.5">
                                <Camera className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Take a screenshot
                              </span>
                            </button>
                            <button
                              type="button"
                              onMouseEnter={() => setPlusSubmenu("project")}
                              onClick={() =>
                                setPlusSubmenu((v) =>
                                  v === "project" ? null : "project"
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs outline-none ${
                                plusSubmenu === "project"
                                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                                  : "text-[#F5F5F5] hover:bg-[#454545]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <Archive className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Add to project
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-[#A0A0A0]" />
                            </button>
                            <div className="my-1 h-px bg-[#343434]" />
                            <button
                              type="button"
                              onMouseEnter={() => setPlusSubmenu("design")}
                              onClick={() =>
                                setPlusSubmenu((v) =>
                                  v === "design" ? null : "design"
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs outline-none ${
                                plusSubmenu === "design"
                                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                                  : "text-[#F5F5F5] hover:bg-[#454545]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <Palette className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Design system
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-[#A0A0A0]" />
                            </button>
                            <button
                              type="button"
                              onMouseEnter={() => setPlusSubmenu("plugins")}
                              onClick={() =>
                                setPlusSubmenu((v) =>
                                  v === "plugins" ? null : "plugins"
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs outline-none ${
                                plusSubmenu === "plugins"
                                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                                  : "text-[#F5F5F5] hover:bg-[#454545]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <Plug className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Plugins
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-[#A0A0A0]" />
                            </button>
                            <div className="my-1 h-px bg-[#343434]" />
                            <button
                              type="button"
                              onClick={() => {
                                setWebSearchEnabled((v) => !v);
                                setPlusMenuOpen(false);
                                setPlusSubmenu(null);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-[#F5F5F5] outline-none hover:bg-[#454545]"
                            >
                              <span className="flex items-center gap-2.5">
                                <Globe className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Web search
                              </span>
                              {webSearchEnabled && (
                                <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExtendedThinking((v) => !v);
                                setPlusMenuOpen(false);
                                setPlusSubmenu(null);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-[#F5F5F5] outline-none hover:bg-[#454545]"
                            >
                              <span className="flex items-center gap-2.5">
                                <Brain className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                Extended thinking
                              </span>
                              {extendedThinking && (
                                <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                              )}
                            </button>
                          </div>

                          {plusSubmenu === "project" && (
                            <div className="w-60 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs">
                              <div className="px-2.5 py-1.5 text-[11px] text-[#A0A0A0]">
                                Search or create a project
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveView("projects");
                                  setPlusMenuOpen(false);
                                  setPlusSubmenu(null);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[#F5F5F5] outline-none hover:bg-[#454545]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                New project
                              </button>
                              <div className="my-1 h-px bg-[#343434]" />
                              {projects.length === 0 ? (
                                <div className="px-2.5 py-2 text-[11px] text-[#A0A0A0]">
                                  No projects yet
                                </div>
                              ) : (
                                projects.map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                      handleOpenProject(p);
                                      setPlusMenuOpen(false);
                                      setPlusSubmenu(null);
                                    }}
                                    className="flex w-full items-center truncate rounded-lg px-2.5 py-1.5 text-left text-[#F5F5F5] hover:bg-[#454545]"
                                  >
                                    {p.name}
                                  </button>
                                ))
                              )}
                            </div>
                          )}

                          {plusSubmenu === "design" && (
                            <div className="w-64 rounded-xl border border-[#414141] bg-[#202020] p-2 text-xs">
                              <div className="px-2 py-1.5 text-[11px] text-[#A0A0A0]">
                                {planTier === "free"
                                  ? "Design systems aren't available on your plan."
                                  : `${planName} plan active — custom design prompts enabled.`}
                              </div>
                              <div className="my-1 h-px bg-[#343434]" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveView("pricing");
                                  setPlusMenuOpen(false);
                                  setPlusSubmenu(null);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                New design system
                              </button>
                            </div>
                          )}

                          {plusSubmenu === "plugins" && (
                            <div className="w-60 rounded-xl border border-[#414141] bg-[#202020] p-1.5 text-xs">
                              {Object.entries(enabledPlugins)
                                .filter(([, on]) => on)
                                .map(([id]) => (
                                  <div
                                    key={id}
                                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#F5F5F5]"
                                  >
                                    <FileText className="h-3.5 w-3.5 text-[#A0A0A0]" />
                                    {id}
                                  </div>
                                ))}
                              <div className="my-1 h-px bg-[#343434]" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveView("plugins");
                                  setPlusMenuOpen(false);
                                  setPlusSubmenu(null);
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[#F5F5F5] outline-none hover:bg-[#454545]"
                              >
                                <span className="flex items-center gap-2">
                                  <Plug className="h-3.5 w-3.5 text-[#D4D4D4]" />
                                  Manage plugins
                                </span>
                                <ExternalLink className="h-3 w-3 text-[#A0A0A0]" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {!incognito && (
                      <div className="flex shrink-0 rounded-lg bg-[#202020] p-0.5 text-[11px] sm:text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setChatMode("chat");
                            setActiveView("chat");
                          }}
                          className={`rounded-md px-2 py-1 font-medium transition sm:px-2.5 ${
                            chatMode === "chat" && activeView === "chat"
                              ? "bg-[#3B3B3B] text-[#F5F5F5]"
                              : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                          }`}
                        >
                          Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setChatMode("cowork");
                            setActiveView("cowork");
                          }}
                          className={`rounded-md px-2 py-1 font-medium transition sm:px-2.5 ${
                            chatMode === "cowork"
                              ? "bg-[#D97757] text-white"
                              : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                          }`}
                        >
                          Cowork
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveView("flow")}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition sm:px-2.5 ${
                            (activeView as string) === "flow"
                              ? "bg-[#D97757] text-white"
                              : "text-[#A0A0A0] hover:text-[#F5F5F5]"
                          }`}
                        >
                          AI Video
                          <span className="rounded bg-[#383838] px-1 py-0.5 text-[9px] text-[#BDBDBD]">
                            Soon
                          </span>
                        </button>
                      </div>
                      )}
                    </div>

                    <div ref={modelMenuRef} className="relative flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setModelMenuOpen((v) => !v);
                          setPlusMenuOpen(false);
                          setEffortMenuOpen(false);
                          setChatFilterOpen(false);
                          setUserMenuOpen(false);
                        }}
                        className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#383838] px-2.5 py-1.5 text-[11px] text-[#F5F5F5] outline-none hover:bg-[#454545] sm:text-xs md:rounded-lg md:bg-transparent md:px-2 md:py-1"
                      >
                        <span className="font-medium">
                          {currentModelObj.label.replace("Claude ", "")}
                        </span>
                        <span className="hidden text-[#A0A0A0] sm:inline">{effort}</span>
                      </button>

                      {modelMenuOpen && (
                        <div className="absolute bottom-9 right-0 z-30 flex items-end gap-1.5">
                          <div className="w-64 rounded-xl border border-[#414141] bg-[#202020] p-1.5">
                            {CLAUDE_MODELS.map((m) => (
                              <button
                                key={m.id}
                                onClick={() => {
                                  setSelectedModel(m.id);
                                  setModelMenuOpen(false);
                                  setEffortMenuOpen(false);
                                }}
                                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left outline-none transition ${
                                  selectedModel === m.id
                                    ? "bg-[#3B3B3B] text-[#F5F5F5]"
                                    : "text-[#F5F5F5] hover:bg-[#454545]"
                                }`}
                              >
                                <div>
                                  <div className="text-xs font-semibold">
                                    {m.label}
                                  </div>
                                  <div className="text-[11px] text-[#A0A0A0]">
                                    {m.description}
                                  </div>
                                </div>
                                {selectedModel === m.id && (
                                  <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                                )}
                              </button>
                            ))}
                            <div className="my-1 h-px bg-[#343434]" />
                            <button
                              type="button"
                              onMouseEnter={() => setEffortMenuOpen(true)}
                              onClick={() => setEffortMenuOpen((v) => !v)}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs outline-none ${
                                effortMenuOpen
                                  ? "bg-[#3B3B3B] text-[#F5F5F5]"
                                  : "text-[#F5F5F5] hover:bg-[#454545]"
                              }`}
                            >
                              <span>Effort</span>
                              <span className="flex items-center gap-1 text-[#A0A0A0]">
                                {effort} <ChevronRight className="h-3.5 w-3.5" />
                              </span>
                            </button>
                          </div>

                          {effortMenuOpen && (
                            <div className="w-40 rounded-xl border border-[#414141] bg-[#202020] p-1.5">
                              {(["Low", "Medium", "High"] as const).map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => {
                                    setEffort(lvl);
                                    setExtendedThinking(lvl === "High");
                                    setEffortMenuOpen(false);
                                    setModelMenuOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs outline-none transition ${
                                    effort === lvl
                                      ? "bg-[#3B3B3B] text-[#F5F5F5]"
                                      : "text-[#F5F5F5] hover:bg-[#454545]"
                                  }`}
                                >
                                  <span>{lvl}</span>
                                  {effort === lvl && (
                                    <Check className="h-3.5 w-3.5 text-[#5D9CEC]" />
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {input.trim() || attachments.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => handleSend()}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D97757] text-white transition hover:bg-[#C66546]"
                          title="Send"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={handleVoiceInput}
                            title={isListening ? "Listening..." : "Voice input (Mic)"}
                            className={`flex h-7 items-center gap-0.5 rounded-lg px-1.5 outline-none transition ${
                              isListening
                                ? "animate-pulse bg-red-500/20 text-red-400"
                                : "text-[#D4D4D4] hover:bg-[#454545] hover:text-[#F5F5F5]"
                            }`}
                          >
                            <Mic className="h-4 w-4" strokeWidth={1.8} />
                            <ChevronDown className="h-3 w-3 text-[#A0A0A0]" />
                          </button>
                          <button
                            type="button"
                            onClick={handleVoiceInput}
                            title="Voice mode"
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F5] text-[#171717] md:h-7 md:w-7 md:rounded-lg md:bg-transparent md:text-[#D4D4D4] md:hover:bg-[#454545] md:hover:text-[#F5F5F5]"
                          >
                            <AudioLines className="h-4 w-4" strokeWidth={1.8} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {!userEmail && guestMsgCount >= 3 && (
                  <div className="mt-4 rounded-2xl border border-[#414141] bg-[#202020] p-4 text-sm text-[#F5F5F5]">
                    <p className="font-medium text-[#F5F5F5]">
                      You&apos;ve reached the 3-message guest limit
                    </p>
                    <p className="mt-1 text-xs text-[#A0A0A0]">
                      Sign in to continue chatting and save your conversation history.
                    </p>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
                      >
                        Log in / Sign up
                      </button>
                    </div>
                  </div>
                )}

                {incognito ? (
                  <p className="mt-4 text-center text-xs text-[#A0A0A0]">
                    Incognito chats stay out of your history and search, and
                    aren&apos;t used to train Claude.
                  </p>
                ) : (
                  <div className="mt-4 hidden flex-wrap items-center justify-center gap-2 md:flex">
                    {CATEGORY_CHIPS.map((chip) => {
                      const Icon = chip.icon;
                      return (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => handleSend(chip.prompt)}
                          className="flex items-center gap-1.5 rounded-lg border border-[#414141] bg-[#383838] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] transition hover:bg-[#454545]"
                        >
                          <Icon className="h-3.5 w-3.5 text-[#D4D4D4]" strokeWidth={1.8} />
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="mx-auto max-w-3xl space-y-6">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex gap-3.5 ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      {msg.role === "assistant" && (
                        <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#262523]">
                          <ClaudeLogo className="h-5 w-5" />
                        </div>
                      )}

                      <div
                        className={`min-w-0 max-w-[88%] ${
                          msg.role === "user"
                            ? "rounded-2xl bg-[#303030] px-4 py-2.5 text-[#F5F5F5]"
                            : "flex-1"
                        }`}
                      >
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-1.5">
                            {msg.attachments.map((att, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1E1D1B] px-2 py-1 text-xs text-[#C8C5BC]"
                              >
                                <FileText className="h-3 w-3 text-[#D97757]" />
                                {att.name}
                              </span>
                            ))}
                          </div>
                        )}

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mb-3 flex flex-wrap gap-1.5">
                            {msg.sources.map((src, idx) => (
                              <a
                                key={idx}
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex max-w-[220px] items-center gap-1 truncate rounded-full border border-[#34322E] bg-[#21201E] px-2.5 py-1 text-[11px] text-[#C8C5BC] hover:border-[#D97757]"
                              >
                                <Globe className="h-3 w-3 shrink-0 text-emerald-400" />
                                <span className="truncate">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        )}

                        {msg.content ? (
                          <>
                            <MessageContent
                              content={msg.content}
                              onOpenArtifact={(art) => setActiveArtifact(art)}
                            />
                            {msg.role === "assistant" && !isStreaming && (
                              <div className="mt-2.5 flex items-center gap-1.5 text-[#A0A0A0]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyMessage(msg.id, msg.content)
                                  }
                                  title="Copy"
                                  className="rounded p-1 hover:bg-[#303030] hover:text-[#F5F5F5]"
                                >
                                  {copiedMsgId === msg.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if ("speechSynthesis" in window) {
                                      window.speechSynthesis.cancel();
                                      window.speechSynthesis.speak(
                                        new SpeechSynthesisUtterance(
                                          msg.content
                                        )
                                      );
                                    }
                                  }}
                                  title="Read aloud"
                                  className="rounded p-1 hover:bg-[#303030] hover:text-[#F5F5F5]"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLikedMsgs((p) => ({
                                      ...p,
                                      [msg.id]: "up",
                                    }))
                                  }
                                  title="Good response"
                                  className={`rounded p-1 hover:bg-[#303030] ${
                                    likedMsgs[msg.id] === "up"
                                      ? "text-[#D97757]"
                                      : "hover:text-[#F5F5F5]"
                                  }`}
                                >
                                  <ThumbsUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLikedMsgs((p) => ({
                                      ...p,
                                      [msg.id]: "down",
                                    }))
                                  }
                                  title="Bad response"
                                  className={`rounded p-1 hover:bg-[#303030] ${
                                    likedMsgs[msg.id] === "down"
                                      ? "text-red-400"
                                      : "hover:text-[#F5F5F5]"
                                  }`}
                                >
                                  <ThumbsDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const lastUser = [...messages]
                                      .reverse()
                                      .find((m) => m.role === "user");
                                    if (lastUser) handleSend(lastUser.content);
                                  }}
                                  title="Retry"
                                  className="rounded p-1 hover:bg-[#303030] hover:text-[#F5F5F5]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const discordUrl =
                                      localStorage.getItem(
                                        "claude_discord_webhook"
                                      ) || "";
                                    const tgToken =
                                      localStorage.getItem("claude_tg_token") ||
                                      "";
                                    const tgChatId =
                                      localStorage.getItem(
                                        "claude_tg_chat_id"
                                      ) || "";
                                    if (
                                      !discordUrl &&
                                      (!tgToken || !tgChatId)
                                    ) {
                                      setSettingsTab("capabilities");
                                      setSettingsOpen(true);
                                      return;
                                    }
                                    const res = await fetch("/api/webhook", {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify(
                                        discordUrl
                                          ? {
                                              target: "discord",
                                              webhookUrl: discordUrl,
                                              message: msg.content,
                                            }
                                          : {
                                              target: "telegram",
                                              botToken: tgToken,
                                              chatId: tgChatId,
                                              message: msg.content,
                                            }
                                      ),
                                    });
                                    if (res.ok) {
                                      setSentWebhookMsgId(msg.id);
                                      setTimeout(
                                        () => setSentWebhookMsgId(null),
                                        2000
                                      );
                                    }
                                  }}
                                  title="Send to Discord / Telegram"
                                  className="rounded p-1 hover:bg-[#303030] hover:text-[#F5F5F5]"
                                >
                                  {sentWebhookMsgId === msg.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Send className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          isStreaming && (
                            <div className="flex items-center gap-2.5 py-1 text-xs text-[#A0A0A0]">
                              <span className="flex items-center gap-1">
                                <span className="h-1 w-1 animate-pulse rounded-full bg-[#D97757]" />
                                <span className="h-1 w-1 animate-pulse rounded-full bg-[#D97757]" />
                                <span className="h-1 w-1 animate-pulse rounded-full bg-[#D97757]" />
                              </span>
                              <span>
                                Thinking{" "}
                                {streamSeconds > 0 ? `${streamSeconds}s` : ""} ›
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  ))}

                  {statusText && (
                    <div className="flex items-center gap-2.5 pl-10 text-xs text-[#A0A0A0]">
                      <span className="flex items-center gap-1">
                        <span className="h-1 w-1 animate-pulse rounded-full bg-[#D97757]" />
                        <span className="h-1 w-1 animate-pulse rounded-full bg-[#D97757]" />
                        <span className="h-1 w-1 animate-pulse rounded-full bg-[#D97757]" />
                      </span>
                      <span>
                        {statusText}{" "}
                        {streamSeconds > 0 ? `${streamSeconds}s` : ""} ›
                      </span>
                    </div>
                  )}

                  {!userEmail && guestMsgCount >= 3 && !isStreaming && (
                    <div className="rounded-2xl border border-[#414141] bg-[#202020] p-4 text-sm text-[#F5F5F5]">
                      <p className="font-medium text-[#F5F5F5]">
                        You&apos;ve reached the 3-message guest limit
                      </p>
                      <p className="mt-1 text-xs text-[#A0A0A0]">
                        Sign in to continue chatting and save your conversation history.
                      </p>
                      <div className="mt-3">
                        <button
                          onClick={() => setAuthModalOpen(true)}
                          className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#c56849]"
                        >
                          Log in / Sign up
                        </button>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Bottom Composer */}
              <div className="px-4 pb-4 pt-2">
                {statusText && (
                  <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 rounded-lg border border-[#343434] bg-[#202020] px-3 py-1.5 text-xs text-[#A0A0A0]">
                    <Globe className="h-3.5 w-3.5 animate-spin text-[#D97757]" />
                    <span>{statusText}</span>
                  </div>
                )}
                <div className="mx-auto max-w-3xl rounded-2xl border border-[#414141] bg-[#303030] px-4 py-3">
                  {attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {attachments.map((att, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#33322E] px-2.5 py-1 text-xs"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#D97757]" />
                          <span className="max-w-[160px] truncate">
                            {att.name}
                          </span>
                          <button
                            onClick={() =>
                              setAttachments((prev) =>
                                prev.filter((_, idx) => idx !== i)
                              )
                            }
                            className="text-[#9D9A90] hover:text-red-400"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onPaste={handlePaste}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="Reply to Claude..."
                    className="w-full resize-none bg-transparent text-sm text-[#F2F0E9] outline-none placeholder:text-[#8E8A81]"
                  />

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*,video/*,.pdf,.txt,.md,.js,.ts,.tsx,.py,.json,.csv,.html,.css"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#B8B4AA] hover:bg-[#353430] hover:text-white"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        Attach
                      </button>

                      <button
                        type="button"
                        onClick={() => setWebSearchEnabled((v) => !v)}
                        className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${
                          webSearchEnabled
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "text-[#8E8A81] hover:bg-[#353430]"
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        Web {webSearchEnabled ? "On" : "Off"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setExtendedThinking((v) => !v)}
                        className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${
                          extendedThinking
                            ? "bg-[#D97757]/20 text-[#F09A7E]"
                            : "text-[#8E8A81] hover:bg-[#353430]"
                        }`}
                      >
                        <Brain className="h-3.5 w-3.5" />
                        Think {extendedThinking ? "On" : "Off"}
                      </button>
                    </div>

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={() => abortRef.current?.abort()}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F2F0E9] text-[#191918]"
                        title="Stop"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSend()}
                        disabled={!input.trim() && attachments.length === 0}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D97757] text-white transition hover:bg-[#C66546] disabled:opacity-40"
                        title="Send"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      )}

      {/* Search Command Palette */}
      <SearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        conversations={conversations}
        projects={projects}
        artifacts={savedArtifacts}
        onSelectConversation={handleSelectConversation}
        onSelectProject={handleOpenProject}
        onSelectArtifact={(art) => setActiveArtifact(art)}
        onNewChat={handleNewChat}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={loadConversations}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsTab("account");
        }}
        userEmail={userEmail}
        customName={customName || ""}
        onChangeName={(name) => setCustomName(name || null)}
        systemPrompt={systemPrompt}
        onChangeSystemPrompt={setSystemPrompt}
        guestMsgCount={guestMsgCount}
        enabledPlugins={enabledPlugins}
        onTogglePlugin={handleTogglePlugin}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
        onOpenPricing={() => setActiveView("pricing")}
      />
      </div>

      {/* Right Artifacts Panel */}
      <ArtifactPanel
        artifact={activeArtifact}
        isStreaming={isStreaming}
        onClose={() => setActiveArtifact(null)}
      />

      {onboardingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#414141] bg-[#202020] p-6 text-[#F5F5F5]">
            <div className="mb-3 flex items-center gap-2.5">
              <ClaudeLogo className="h-7 w-7" />
              <h2 className="font-serif text-2xl font-normal">
                Welcome to Claude
              </h2>
            </div>
            <p className="text-xs text-[#A0A0A0]">
              What should Claude call you? (You can change this anytime.)
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = onboardingInput.trim();
                if (trimmed) {
                  setCustomName(trimmed);
                  localStorage.setItem("claude_display_name", trimmed);
                }
                localStorage.setItem("claude_onboarded", "1");
                setOnboardingOpen(false);
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="text"
                value={onboardingInput}
                onChange={(e) => setOnboardingInput(e.target.value)}
                placeholder="Enter your name (e.g. Arman)"
                autoFocus
                className="w-full rounded-xl border border-[#414141] bg-[#303030] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none placeholder:text-[#A0A0A0] focus:border-[#D97757]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    localStorage.setItem("claude_onboarded", "1");
                    setOnboardingOpen(false);
                  }}
                  className="rounded-lg px-3 py-2 text-xs text-[#A0A0A0] hover:text-[#F5F5F5]"
                >
                  Skip
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#D97757] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C66546]"
                >
                  Continue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
