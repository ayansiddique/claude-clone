const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "10minmail.com",
  "20minutemail.com",
  "anonbox.net",
  "burnermail.io",
  "crazymailing.com",
  "dispostable.com",
  "dropmail.me",
  "emailondeck.com",
  "fakeinbox.com",
  "fakemail.net",
  "getairmail.com",
  "getnada.com",
  "grr.la",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.info",
  "guerrillamail.net",
  "guerrillamail.org",
  "harakirimail.com",
  "inboxbear.com",
  "inboxkitten.com",
  "incognitomail.org",
  "internxt.com",
  "jetable.org",
  "mailcatch.com",
  "maildrop.cc",
  "mailinator.com",
  "mailinator.net",
  "mailinator2.com",
  "mailnesia.com",
  "mailsac.com",
  "mailtemp.info",
  "mintemail.com",
  "moakt.cc",
  "moakt.com",
  "mohmal.com",
  "mytemp.email",
  "nada.email",
  "nada.ltd",
  "sharklasers.com",
  "spam4.me",
  "spamgourmet.com",
  "temp-mail.io",
  "temp-mail.org",
  "temp-mail.ru",
  "tempail.com",
  "tempmail.com",
  "tempmail.de",
  "tempmail.dev",
  "tempmail.net",
  "tempmail.org",
  "tempmailo.com",
  "tempr.email",
  "throwawaymail.com",
  "tmpmail.net",
  "tmpmail.org",
  "trash-mail.com",
  "trashmail.com",
  "trashmail.de",
  "trashmail.me",
  "trashmail.net",
  "wegwerfemail.de",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
]);

const DISPOSABLE_KEYWORDS = [
  "tempmail",
  "temp-mail",
  "tmpmail",
  "10min",
  "guerrilla",
  "mailinator",
  "yopmail",
  "trashmail",
  "throwaway",
  "fakeinbox",
  "burnermail",
  "disposable",
  "getnada",
  "maildrop",
  "mohmal",
  "sharklasers",
  "tempail",
  "mailnesia",
  "mailsac",
  "inboxkitten",
  "dropmail",
];

/**
 * Validates that an email address is properly formatted and not from a disposable/temp-mail provider.
 */
export function validateSignupEmail(email: string): {
  ok: boolean;
  error?: string;
} {
  const clean = email.trim().toLowerCase();
  const atIdx = clean.lastIndexOf("@");
  if (!clean || atIdx < 1) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const domain = clean.slice(atIdx + 1);
  if (!domain || !domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) {
    return { ok: false, error: "Please enter a valid email domain." };
  }

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      ok: false,
      error:
        "Temporary / disposable emails are not allowed. Please use Gmail, Outlook, Yahoo, or your real email.",
    };
  }

  for (const kw of DISPOSABLE_KEYWORDS) {
    if (domain.includes(kw)) {
      return {
        ok: false,
        error:
          "Temporary / disposable emails are not allowed. Please use a permanent email or Continue with Google.",
      };
    }
  }

  return { ok: true };
}
