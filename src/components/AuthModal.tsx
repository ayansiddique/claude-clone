"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { validateSignupEmail } from "@/lib/emailValidation";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  onAuthSuccess: () => void;
};

export function AuthModal({ open, onClose, onAuthSuccess }: Props) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [needsOtp, setNeedsOtp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setMessage(null);
    const supabase = createClient();
    if (!supabase) {
      setError(
        "Supabase environment variables are missing in this build."
      );
      return;
    }
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthErr) setError(oauthErr.message);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const supabase = createClient();

    if (!supabase) {
      setError(
        "Supabase env vars are not configured yet (.env.local). You can still use Guest mode."
      );
      return;
    }

    const check = validateSignupEmail(email);
    if (!check.ok) {
      setError(check.error || "Only @gmail.com emails are allowed.");
      return;
    }

    setLoading(true);
    try {
      if (needsOtp) {
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: otpCode.trim(),
          type: "signup",
        });
        if (verifyErr) throw verifyErr;
        onAuthSuccess();
        onClose();
        return;
      }

      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          setMessage("Account created! Signed in.");
          onAuthSuccess();
          onClose();
        } else if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setError(
            "This Gmail already has an account. Please switch to Sign In."
          );
        } else {
          setNeedsOtp(true);
          setMessage("Verification code sent to your Gmail. Enter the 6-digit OTP below.");
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signInError) throw signInError;
        onAuthSuccess();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-[#FAF9F5] p-6 shadow-xl dark:border-[#34322C] dark:bg-[#1E1D1A]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#1A1915] dark:text-[#F5F4EF]">
            {mode === "signin" ? "Sign in to save chats" : "Create an account"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[#737068] hover:bg-[#EDEBE4] dark:hover:bg-[#2C2A25]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="mb-4 flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#DEDAD0] bg-white py-2.5 text-sm font-medium text-[#1A1915] transition hover:bg-[#F3F1EC] dark:border-[#35332D] dark:bg-[#262521] dark:text-white dark:hover:bg-[#302E29]"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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

        <div className="mb-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E5E2DC] dark:bg-[#34322C]" />
          <span className="text-[11px] uppercase tracking-wider text-[#737068] dark:text-[#9D9A90]">
            or
          </span>
          <div className="h-px flex-1 bg-[#E5E2DC] dark:bg-[#34322C]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5951] dark:text-[#B3AFA5]">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="yourname@gmail.com"
              className="w-full rounded-xl border border-[#DEDAD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D97757] dark:border-[#35332D] dark:bg-[#262521] dark:text-white"
            />
          </div>
          {needsOtp ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5951] dark:text-[#B3AFA5]">
                Gmail OTP Code
              </label>
              <input
                type="text"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="Enter 6-digit OTP"
                className="w-full rounded-xl border border-[#DEDAD0] bg-white px-3.5 py-2.5 text-center text-sm tracking-widest outline-none focus:border-[#D97757] dark:border-[#35332D] dark:bg-[#262521] dark:text-white"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5951] dark:text-[#B3AFA5]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#DEDAD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D97757] dark:border-[#35332D] dark:bg-[#262521] dark:text-white"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          {message && (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#D97757] py-2.5 text-sm font-medium text-white transition hover:bg-[#C66546] disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : needsOtp
                ? "Verify OTP"
                : mode === "signin"
                  ? "Sign In"
                  : "Sign Up"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-[#737068] dark:text-[#9D9A90]">
          {mode === "signin" ? (
            <>
              Don&apos;t have an account?{" "}
              <button
                onClick={() => setMode("signup")}
                className="font-medium text-[#D97757] hover:underline"
              >
                Sign Up
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                onClick={() => setMode("signin")}
                className="font-medium text-[#D97757] hover:underline"
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
