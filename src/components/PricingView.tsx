"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check, MessageCircle, Sparkles } from "lucide-react";

const WHATSAPP_NUMBER = "923275991628";

function PlanIcon({ tier }: { tier: "free" | "pro" | "ultra" }) {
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
      {tier === "ultra" && (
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

export function PricingView({
  onBack,
  onOpenSettingsKeys,
}: {
  onBack: () => void;
  onOpenSettingsKeys?: () => void;
}) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [selectedNotice, setSelectedNotice] = useState<string | null>(null);
  const [trialLoading, setTrialLoading] = useState(false);
  const [trialState, setTrialState] = useState<{
    signedIn: boolean;
    eligible: boolean;
    alreadyClaimed: boolean;
    plan: string;
    isTrial?: boolean;
    expiresAt?: string | null;
  } | null>(null);

  const proPrice = billing === "monthly" ? "$12" : "$10";
  const ultraPrice = billing === "monthly" ? "$29" : "$24";

  useEffect(() => {
    fetch("/api/trial")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setTrialState(data);
      })
      .catch(() => {});
  }, []);

  const handleStartTrial = async () => {
    if (trialState && !trialState.signedIn) {
      setSelectedNotice(
        "Please sign in with Google/Gmail first (click your profile at bottom-left) to activate your 7-Day Free Pro Trial — no credit card required!"
      );
      return;
    }
    setTrialLoading(true);
    setSelectedNotice(null);
    try {
      const res = await fetch("/api/trial", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        expiresAt?: string;
        message?: string;
      };
      if (!res.ok) {
        setSelectedNotice(data.error || "Could not start free trial.");
        return;
      }
      setSelectedNotice(
        data.message || "7-Day Free Pro Trial activated! Refreshing..."
      );
      setTrialState((prev) => ({
        signedIn: true,
        eligible: false,
        alreadyClaimed: true,
        plan: "pro",
        isTrial: true,
        expiresAt: data.expiresAt || prev?.expiresAt || null,
      }));
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch {
      setSelectedNotice("Failed to start 7-day Pro trial.");
    } finally {
      setTrialLoading(false);
    }
  };

  const openWhatsAppPlan = (planName: string, price: string) => {
    const text = encodeURIComponent(
      `Assalam-o-Alaikum! Mujhe Claude AI website ka ${planName} plan (${price}/month, ${billing}) buy karna hai. Kindly details share kar dein.`
    );
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${text}`, "_blank");
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#171717] text-[#F5F5F5]">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between border-b border-[#343434] px-5 py-3">
        <button
          onClick={onBack}
          className="rounded-lg p-1.5 text-[#A0A0A0] outline-none hover:bg-[#454545] hover:text-[#F5F5F5]"
          title="Back to chat"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        {/* Billing Toggle */}
        <div className="flex rounded-lg border border-[#343434] bg-[#202020] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              billing === "monthly"
                ? "bg-[#383838] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:text-[#F5F5F5]"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBilling("yearly")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              billing === "yearly"
                ? "bg-[#383838] text-[#F5F5F5]"
                : "text-[#A0A0A0] hover:text-[#F5F5F5]"
            }`}
          >
            Yearly (Save 20%)
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 className="text-center font-serif text-3xl font-normal text-[#F5F5F5] sm:text-4xl">
          Plans that grow with you
        </h1>
        <p className="mt-2 text-center text-xs text-[#A0A0A0]">
          Start free with 150 MB cloud storage, 17 messages/day &amp; 5 HD images/day.
        </p>

        {selectedNotice && (
          <div className="mx-auto mt-5 flex max-w-2xl flex-col items-center justify-between gap-2 rounded-xl border border-[#D97757]/50 bg-[#202020] px-4 py-3 text-center text-xs text-[#F5F5F5] sm:flex-row sm:text-left">
            <span>{selectedNotice}</span>
            {onOpenSettingsKeys && (
              <button
                type="button"
                onClick={onOpenSettingsKeys}
                className="shrink-0 rounded-lg bg-[#D97757] px-3 py-1.5 font-medium text-white hover:bg-[#c56849]"
              >
                Open API Keys
              </button>
            )}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Free Plan */}
          <div className="flex flex-col rounded-2xl border border-[#343434] bg-[#202020] p-6">
            <PlanIcon tier="free" />
            <h2 className="mt-5 font-serif text-xl text-[#F5F5F5]">Free</h2>
            <p className="mt-0.5 text-xs text-[#A0A0A0]">Try Claude</p>

            <div className="mt-6 flex items-baseline gap-1">
              <span className="text-3xl font-semibold text-[#F5F5F5]">$0</span>
              <span className="text-xs text-[#A0A0A0]">/ month</span>
            </div>

            <button
              onClick={onBack}
              className="mt-5 w-full rounded-xl bg-[#383838] py-2.5 text-xs font-medium text-[#F5F5F5] outline-none transition hover:bg-[#454545]"
            >
              Current Plan (Free)
            </button>

            <div className="my-6 h-px bg-[#343434]" />

            <ul className="space-y-3 text-xs text-[#A0A0A0]">
              {[
                "17 messages / day (3 for guests)",
                "4,096 output tokens per reply",
                "5 HD AI images / day (16:9, 9:16, 1:1)",
                "3 video downloads / day (TikTok, YT, IG, FB)",
                "2 AI voiceovers / day (~1 min script)",
                "150 MB cloud chat & artifact storage",
                "All 19+ built-in Skills & Plugins",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pro Plan */}
          <div className="flex flex-col rounded-2xl border border-[#D97757]/60 bg-[#202020] p-6">
            <div className="flex items-start justify-between">
              <PlanIcon tier="pro" />
              <span className="rounded-full bg-[#D97757]/15 px-2.5 py-0.5 text-[10px] font-medium text-[#D97757]">
                Popular
              </span>
            </div>
            <h2 className="mt-5 font-serif text-xl text-[#F5F5F5]">Pro</h2>
            <p className="mt-0.5 text-xs text-[#A0A0A0]">
              For creators &amp; developers
            </p>

            <div className="mt-6 flex items-baseline gap-1">
              <span className="text-3xl font-semibold text-[#F5F5F5]">
                {proPrice}
              </span>
              <span className="text-xs text-[#A0A0A0]">/ month</span>
            </div>

            <button
              type="button"
              onClick={handleStartTrial}
              disabled={
                trialLoading ||
                (trialState !== null && !trialState.eligible)
              }
              className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#D97757] py-2.5 text-xs font-medium text-white outline-none transition hover:bg-[#c56849] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {trialLoading
                ? "Activating 7-Day Trial..."
                : trialState?.isTrial && trialState.plan === "pro"
                  ? "7-Day Pro Trial Active"
                  : trialState?.plan === "pro" || trialState?.plan === "ultra"
                    ? `${trialState.plan.toUpperCase()} Plan Active`
                    : trialState?.alreadyClaimed
                      ? "7-Day Trial Used"
                      : "Start 7-Day Free Trial (No Card)"}
            </button>

            <button
              type="button"
              onClick={() => openWhatsAppPlan("Pro", proPrice)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2 text-xs font-medium text-emerald-300 outline-none transition hover:bg-emerald-500/20"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Buy Pro
            </button>

            <div className="my-6 h-px bg-[#343434]" />

            <ul className="space-y-3 text-xs text-[#A0A0A0]">
              {[
                "200 messages / day (priority speed)",
                "8,192 output tokens per reply",
                "50 HD AI images / day (studio quality)",
                "30 video downloads / day (MP4 & MP3)",
                "30 AI voiceovers / day (~5 min script)",
                "2 GB cloud storage & unlimited projects",
                "Full Claude Code + Antigravity IDE access",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97757]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Ultra Plan */}
          <div className="flex flex-col rounded-2xl border border-[#343434] bg-[#202020] p-6">
            <PlanIcon tier="ultra" />
            <h2 className="mt-5 font-serif text-xl text-[#F5F5F5]">Ultra</h2>
            <p className="mt-0.5 text-xs text-[#A0A0A0]">
              Maximum power &amp; game dev
            </p>

            <div className="mt-6 flex items-baseline gap-1">
              <span className="text-3xl font-semibold text-[#F5F5F5]">
                {ultraPrice}
              </span>
              <span className="text-xs text-[#A0A0A0]">/ month</span>
            </div>

            <button
              type="button"
              onClick={() => openWhatsAppPlan("Ultra", ultraPrice)}
              className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5F5F5] py-2.5 text-xs font-medium text-[#171717] outline-none transition hover:bg-white"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
              Buy Ultra
            </button>

            <div className="my-6 h-px bg-[#343434]" />

            <ul className="space-y-3 text-xs text-[#A0A0A0]">
              {[
                "Unlimited messages & zero cooldown",
                "13,000 output tokens per reply (Max power)",
                "Unlimited HD AI images (16:9 / 9:16 / 1:1)",
                "Unlimited video downloads (MP4 & MP3)",
                "Unlimited AI voiceovers (long scripts)",
                "10 GB cloud storage & team sharing",
                "Claude Code + Antigravity + Godot/Unity bridge",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5F5F5]" />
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
