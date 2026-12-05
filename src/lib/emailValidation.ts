/**
 * Validates that an email address is a valid @gmail.com address.
 * Blocks all disposable/temp-mail domains and non-Gmail providers.
 */
export function validateSignupEmail(email: string): {
  ok: boolean;
  error?: string;
} {
  const clean = email.trim().toLowerCase();
  const atIdx = clean.lastIndexOf("@");
  if (!clean || atIdx < 1) {
    return { ok: false, error: "Please enter a valid @gmail.com address." };
  }

  const localPart = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);

  if (domain !== "gmail.com") {
    return {
      ok: false,
      error:
        "Only @gmail.com addresses are allowed (temporary & non-Gmail emails are blocked).",
    };
  }

  if (!/^[a-z0-9._+-]+$/.test(localPart) || localPart.length < 2) {
    return { ok: false, error: "Please enter a valid Gmail username." };
  }

  return { ok: true };
}
