"use client";

import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";

function PlanIcon({ tier }: { tier: "free" | "pro" | "max" }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className="h-10 w-10 text-[#F5F5F5]"
    >
      <line x1="24" y1="42" x2="24" y2="16" />
      <circle cx="24" cy="12" r="5" />
      {tier !== "free" && (
        <>
          <path d="M24 30 L14 24" />
          <path d="M24 30 L34 24" />
          <rect x="9" y="20" width="5" height="5" />
          <rect x="34" y="20" width="5" height="5" />
        </>
      )}
      {tier === "free" && (
        <>
          <path d="M24 30 L16 25" />
          <path d="M24 26 L32 22" />
          <circle cx="14" cy="24" r="2.5" />
          <circle cx="34" cy="21" r="2.5" />
        </>
      )}
      {tier === "max" && (
        <>
          <path d="M24 22 L15 16" />
          <path d="M24 22 L33 16" />
          <circle cx="13" cy="15" r="2.2" />
          <circle cx="35" cy="15" r="2.2" />
        </>
      )}
    </svg>
  );
}

export function PricingView({ onBack }: { onBack: () => void }) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] text-[#F5F5F5]">
      {/* Top Back Bar */}
      <div className="border-b border-[#343434] px-5 py-3">
        <button
          onClick={onBack}
          className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
          title="Back to chat"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 className="text-center font-serif text-3xl font-normal text-[#F5F5F5] sm:text-4xl">
          Plans that grow with you
        </h1>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Free Plan */}
          <div className="flex flex-col rounded-2xl border border-[#343434] bg-[#202020] p-6">
            <PlanIcon tier="free" />
            <h2 className="mt-5 font-serif text-xl text-[#F5F5F5]">Free</h2>
            <p className="mt-0.5 text-xs text-[#A0A0A0]">Meet Claude</p>

            <div className="mt-6 text-3xl font-semibold text-[#F5F5F5]">$0</div>

            <button
              onClick={onBack}
              className="mt-5 w-full rounded-xl bg-[#383838] py-2.5 text-xs font-medium text-[#F5F5F5] outline-none transition hover:bg-[#454545]"
            >
              Use Claude for free
            </button>

            <div className="my-6 h-px bg-[#343434]" />

            <ul className="space-y-3 text-xs text-[#A0A0A0]">
              {[
                "Chat on web, iOS, Android, and desktop",
                "Generate code and visualize data",
                "Connect Slack and Google Workspace",
                "Extended thinking for complex work",
                "Built-in web search",
                "Claude Design, Slides, and Docs",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pro Plan */}
          <div className="flex flex-col rounded-2xl border border-[#343434] bg-[#202020] p-6">
            <div className="flex items-start justify-between">
              <PlanIcon tier="pro" />
              <div className="flex items-center rounded-full border border-[#343434] bg-[#171717] p-0.5 text-[11px]">
                <button
                  onClick={() => setBilling("monthly")}
                  className={`rounded-full px-2.5 py-1 outline-none transition ${
                    billing === "monthly"
                      ? "bg-[#3B3B3B] font-medium text-[#F5F5F5]"
                      : "text-[#A0A0A0]"
                  }`}
                >
                  Monthly
                </button>
                <button
                  onClick={() => setBilling("yearly")}
                  className={`rounded-full px-2.5 py-1 outline-none transition ${
                    billing === "yearly"
                      ? "bg-[#3B3B3B] font-medium text-[#F5F5F5]"
                      : "text-[#A0A0A0]"
                  }`}
                >
                  Yearly · <span className="text-[#6CA3E8]">Save 17%</span>
                </button>
              </div>
            </div>

            <h2 className="mt-5 font-serif text-xl text-[#F5F5F5]">Pro</h2>
            <p className="mt-0.5 text-xs text-[#A0A0A0]">
              Research, code, and organize
            </p>

            <div className="mt-6 flex items-center gap-2">
              <span className="text-3xl font-semibold text-[#F5F5F5]">
                {billing === "monthly" ? "$20" : "$17"}
              </span>
              <span className="text-[11px] leading-tight text-[#A0A0A0]">
                USD / month
                <br />
                billed {billing}
              </span>
            </div>

            <button
              onClick={onBack}
              className="mt-5 w-full rounded-xl bg-[#F5F5F5] py-2.5 text-xs font-semibold text-[#171717] outline-none transition hover:bg-white"
            >
              Get Pro plan
            </button>
            <p className="mt-2 text-center text-[11px] text-[#A0A0A0]">
              No commitment · Cancel anytime
            </p>

            <div className="my-5 h-px bg-[#343434]" />

            <p className="mb-3 text-xs text-[#A0A0A0]">
              Everything in Free and:
            </p>
            <ul className="space-y-3 text-xs text-[#A0A0A0]">
              {[
                "Claude Code directly in your codebase",
                "Power through tasks with Claude",
                "Claude Data",
                "Higher usage limits",
                "Access to more Claude models",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Max and Ultra Plan */}
          <div className="flex flex-col rounded-2xl border border-[#343434] bg-[#202020] p-6">
            <PlanIcon tier="max" />
            <h2 className="mt-5 font-serif text-xl text-[#F5F5F5]">
              Max and Ultra
            </h2>
            <p className="mt-0.5 text-xs text-[#A0A0A0]">
              Higher limits, priority access
            </p>

            <div className="mt-6 flex items-center gap-2">
              <span className="text-3xl font-semibold text-[#F5F5F5]">
                From $100
              </span>
              <span className="text-[11px] leading-tight text-[#A0A0A0]">
                USD / month
                <br />
                billed monthly
              </span>
            </div>

            <button
              onClick={onBack}
              className="mt-5 w-full rounded-xl bg-[#F5F5F5] py-2.5 text-xs font-semibold text-[#171717] outline-none transition hover:bg-white"
            >
              Get Max or Ultra plan
            </button>
            <p className="mt-2 text-center text-[11px] text-[#A0A0A0]">
              No commitment · Cancel anytime
            </p>

            <div className="my-5 h-px bg-[#343434]" />

            <p className="mb-3 text-xs text-[#A0A0A0]">
              Everything in Pro, plus:
            </p>
            <ul className="space-y-3 text-xs text-[#A0A0A0]">
              {[
                "Up to 10x Pro usage every week*",
                "Recommended for Claude Code and long-running tasks",
                "Early access to advanced Claude features",
                "Priority access at high traffic times",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
