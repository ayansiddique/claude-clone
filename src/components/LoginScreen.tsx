"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { validateSignupEmail } from "@/lib/emailValidation";
import { ClaudeLogo } from "./ClaudeLogo";
import { ArrowRight } from "lucide-react";

type Props = {
  onGuestContinue: () => void;
  onAuthSuccess: () => void;
};

export function LoginScreen({ onGuestContinue, onAuthSuccess }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"email" | "password">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleOAuth = async (provider: "google" | "apple") => {
    setError(null);
    const supabase = createClient();
    if (!supabase) {
      setError(
        "Google sign-in is unavailable because Supabase environment variables are missing in this build."
      );
      return;
    }
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthErr) setError(oauthErr.message);
  };

  const handleEmailContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (step === "email") {
      if (!email.trim()) return;
      const check = validateSignupEmail(email);
      if (!check.ok) {
        setError(check.error || "Invalid email address.");
        return;
      }
      setStep("password");
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError(
        "Google sign-in is unavailable because Supabase environment variables are missing in this build."
      );
      return;
    }

    setLoading(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInErr) {
        const check = validateSignupEmail(email);
        if (!check.ok) {
          throw new Error(check.error || "Temporary emails are not allowed.");
        }
        // Try creating account if user doesn't exist yet
        const { error: signUpErr } = await supabase.auth.signUp({
          email,
          password,
        });
        if (signUpErr) throw signInErr;
        setInfo("Account created! Signed in.");
      }

      onAuthSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#191918] text-[#F2F0E9]">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-8 py-6">
        <div className="flex items-center gap-2.5">
          <ClaudeLogo className="h-7 w-7" />
          <span className="font-serif text-2xl tracking-tight text-[#F2F0E9]">
            Claude
          </span>
        </div>
        <button
          onClick={onGuestContinue}
          className="flex items-center gap-1.5 rounded-lg border border-[#2F2E2B] bg-[#22211F] px-3.5 py-1.5 text-xs font-medium text-[#D5D2C8] transition hover:border-[#D97757] hover:text-white"
        >
          Skip to Chat
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Main Two-Column Hero */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-12 px-6 pb-12 lg:flex-row lg:justify-between">
        {/* Left Auth Column */}
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <h1 className="font-serif text-4xl font-normal tracking-tight text-[#F5F4EF] sm:text-5xl">
            Question what&apos;s next
          </h1>
          <p className="mt-3 font-serif text-base text-[#C2BFB6]">
            Your thinking partner for big ambitions
          </p>

          <div className="mt-8 w-full rounded-2xl border border-[#2B2A27] bg-[#1E1D1B] p-6 shadow-2xl">
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleOAuth("google")}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#2E2D2A] px-4 py-2.5 text-sm font-medium text-[#F2F0E9] transition hover:bg-[#3A3834]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </button>

              <button
                type="button"
                onClick={() => handleOAuth("apple")}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#2E2D2A] px-4 py-2.5 text-sm font-medium text-[#F2F0E9] transition hover:bg-[#3A3834]"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                </svg>
                Continue with Apple
              </button>
            </div>

            <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-[#7D7A72]">
              <div className="h-px flex-1 bg-[#2E2D2A]" />
              OR
              <div className="h-px flex-1 bg-[#2E2D2A]" />
            </div>

            <form onSubmit={handleEmailContinue} className="space-y-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full rounded-xl border border-[#34322E] bg-[#262523] px-3.5 py-2.5 text-sm text-[#F2F0E9] outline-none placeholder:text-[#7D7A72] focus:border-[#D97757]"
              />

              {step === "password" && (
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password (min 6 chars)"
                  autoFocus
                  className="w-full rounded-xl border border-[#34322E] bg-[#262523] px-3.5 py-2.5 text-sm text-[#F2F0E9] outline-none placeholder:text-[#7D7A72] focus:border-[#D97757]"
                />
              )}

              {error && (
                <p className="rounded-lg bg-red-500/15 px-3 py-2 text-left text-xs text-red-400">
                  {error}
                </p>
              )}
              {info && (
                <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-left text-xs text-emerald-400">
                  {info}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#F2F0E9] py-2.5 text-sm font-medium text-[#191918] transition hover:bg-white disabled:opacity-50"
              >
                {loading
                  ? "Signing in..."
                  : step === "email"
                    ? "Continue with email"
                    : "Sign in / Create account"}
              </button>
            </form>

            <p className="mt-4 text-[11px] text-[#7D7A72]">
              By continuing, you agree to the{" "}
              <button
                type="button"
                onClick={onGuestContinue}
                className="text-[#8B8880] underline hover:text-white"
              >
                Terms &amp; Privacy Policy
              </button>
              .
            </p>
          </div>
        </div>

        {/* Right Visual Preview Card */}
        <div className="hidden w-full max-w-md lg:block">
          <div className="relative overflow-hidden rounded-3xl border border-[#2E2D2A] bg-gradient-to-br from-[#2A2824] via-[#1F1E1B] to-[#171614] p-8 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClaudeLogo className="h-6 w-6" />
                <span className="font-serif text-lg text-[#F2F0E9]">
                  Claude Workspace
                </span>
              </div>
              <span className="rounded-full bg-[#D97757]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#D97757]">
                Live API
              </span>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-[#34322E] bg-[#252421] p-4">
                <div className="text-xs font-medium text-[#D97757]">
                  Thinking Partner
                </div>
                <p className="mt-1 text-sm text-[#D5D2C8]">
                  Build interactive apps with live Artifacts, search the web
                  for free, and upload PDFs or images.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#34322E] bg-[#252421] p-3.5">
                  <div className="text-xs font-semibold text-[#F2F0E9]">
                    Artifacts
                  </div>
                  <div className="mt-1 text-[11px] text-[#8E8A81]">
                    Side-by-side HTML &amp; SVG preview
                  </div>
                </div>
                <div className="rounded-2xl border border-[#34322E] bg-[#252421] p-3.5">
                  <div className="text-xs font-semibold text-[#F2F0E9]">
                    Web Search
                  </div>
                  <div className="mt-1 text-[11px] text-[#8E8A81]">
                    Free live DuckDuckGo results
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
