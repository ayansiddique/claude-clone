"use client";

import { useState } from "react";
import { Bot, CheckCircle2, Loader2, Play, Users } from "lucide-react";

type AgentStep = {
  role: string;
  goal: string;
  status: "pending" | "running" | "done";
  output: string;
};

const INITIAL_AGENTS: AgentStep[] = [
  {
    role: "1. Architect Agent",
    goal: "Plan system structure, edge cases, and user flow",
    status: "pending",
    output: "",
  },
  {
    role: "2. UI/Motion Designer",
    goal: "Design visual hierarchy, colors, and animations",
    status: "pending",
    output: "",
  },
  {
    role: "3. Lead Engineer",
    goal: "Produce implementation steps & clean code strategy",
    status: "pending",
    output: "",
  },
  {
    role: "4. QA Reviewer",
    goal: "Verify security, mobile layout, and edge cases",
    status: "pending",
    output: "",
  },
];

export function AgentTeamCard({ initialTask = "" }: { initialTask?: string }) {
  const [task, setTask] = useState(initialTask);
  const [agents, setAgents] = useState<AgentStep[]>(INITIAL_AGENTS);
  const [running, setRunning] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const runAgent = async (role: string, goal: string, prevContext: string) => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-5",
        webSearch: false,
        extendedThinking: false,
        systemPrompt: `You are ${role} in a Paperclip AI Agent Team. Your goal: ${goal}. Give a concise, high-signal 3-4 bullet response.`,
        messages: [
          {
            role: "user",
            content: `Team Task: ${task}\n\nPrevious Team Context:\n${prevContext || "None yet."}`,
          },
        ],
      }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || `${role} failed`);
    }
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let out = "";
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n\n");
        buf = lines.pop() || "";
        for (const l of lines) {
          if (!l.startsWith("data: ")) continue;
          try {
            const ev = JSON.parse(l.slice(6)) as { type?: string; text?: string };
            if (ev.type === "text" && ev.text) out += ev.text;
          } catch {
            // ignore
          }
        }
      }
    }
    return out.trim();
  };

  const handleRunTeam = async () => {
    if (!task.trim() || running) return;
    setRunning(true);
    setErrMsg(null);
    const fresh = INITIAL_AGENTS.map((a) => ({ ...a, status: "pending" as const, output: "" }));
    setAgents(fresh);

    let context = "";
    try {
      for (let i = 0; i < fresh.length; i++) {
        setAgents((prev) =>
          prev.map((a, idx) => (idx === i ? { ...a, status: "running" } : a))
        );
        const result = await runAgent(fresh[i].role, fresh[i].goal, context);
        context += `\n\n[${fresh[i].role}]:\n${result}`;
        setAgents((prev) =>
          prev.map((a, idx) =>
            idx === i ? { ...a, status: "done", output: result } : a
          )
        );
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Agent team run failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="my-2 rounded-2xl border border-[#343434] bg-[#1C1C1F] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <div className="font-semibold">Paperclip Multi-Agent Team</div>
            <div className="text-[11px] text-[#A0A0A0]">
              4 Autonomous Agents (Architect · Designer · Engineer · QA)
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRunTeam}
          disabled={running || !task.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3 py-1.5 font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          {running ? "Team Working..." : "Run Agent Team"}
        </button>
      </div>

      <input
        type="text"
        value={task}
        onChange={(e) => setTask(e.target.value)}
        placeholder="Describe your project goal for the 4-agent team..."
        className="mb-3 w-full rounded-xl border border-[#343434] bg-[#141416] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
      />

      {errMsg && (
        <div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-[11px] text-red-300">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {agents.map((a) => (
          <div
            key={a.role}
            className="rounded-xl border border-[#2C2C30] bg-[#141416] p-3"
          >
            <div className="mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-[#F5F5F5]">
                <Bot className="h-3.5 w-3.5 text-[#D97757]" />
                {a.role}
              </span>
              {a.status === "done" ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : a.status === "running" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97757]" />
              ) : (
                <span className="text-[10px] text-[#777]">Pending</span>
              )}
            </div>
            <div className="text-[10px] text-[#8E8E96]">{a.goal}</div>
            {a.output && (
              <div className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap border-t border-[#242428] pt-2 text-[11px] leading-relaxed text-[#D4D4D8]">
                {a.output}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
