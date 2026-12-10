export type ShopCategory = "ai" | "muse" | "streaming" | "vpn" | "creative";

export type ShopVariant = {
  label: string;
  price: number;
};

export type ShopProduct = {
  id: string;
  name: string;
  category: ShopCategory;
  badge?: string;
  description: string;
  warranty: string;
  inStock: boolean;
  variants: ShopVariant[];
};

export type ShopSettings = {
  shopName: string;
  whatsappNumber: string;
  currency: string;
  paymentDetails: string;
  chatgptLoginVideoUrl?: string;
  otpImapEmail?: string;
  otpImapAppPassword?: string;
  otpEnabled?: boolean;
  products: ShopProduct[];
};

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: "Advertyx Digital Store",
  whatsappNumber: "923275991628",
  currency: "Rs.",
  paymentDetails: "JazzCash — Name: Ali Ahmed · Number: 03034581115",
  chatgptLoginVideoUrl: "",
  products: [
    // AI Tools
    {
      id: "chatgpt",
      name: "ChatGPT Plus",
      category: "ai",
      badge: "2 Plans",
      description:
        "GPT-4o, DALL-E, voice & file analysis. Choose 1 Month Non-Warranty or 20 Days Warranty.",
      warranty: "Non-Warranty (1500) / 20D Warranty (3200)",
      inStock: true,
      variants: [
        { label: "1 Month Non-Warranty", price: 1500 },
        { label: "1 Month (20 Days Warranty)", price: 3200 },
      ],
    },
    {
      id: "claude-ai",
      name: "Claude AI",
      category: "ai",
      badge: "Best for Code",
      description: "Claude Pro / Ultra workspace with Claude Code & Artifacts.",
      warranty: "Full duration support",
      inStock: true,
      variants: [
        { label: "Pro (1 Month)", price: 1800 },
        { label: "Ultra (1 Month)", price: 3500 },
        { label: "Pro (1 Year)", price: 15000 },
      ],
    },
    {
      id: "gemini",
      name: "Gemini Advanced",
      category: "ai",
      description: "Google Gemini Pro + 2TB Google One storage.",
      warranty: "Full duration warranty",
      inStock: true,
      variants: [
        { label: "1 Month", price: 1200 },
        { label: "1 Year", price: 9500 },
      ],
    },
    {
      id: "grok-ai",
      name: "Grok AI",
      category: "ai",
      badge: "Ready-Made",
      description:
        "1 Month Non-Warranty ready-made account. Rules: Password change allowed ONLY; email & username change NOT allowed; do NOT modify linked login methods.",
      warranty: "1 Month Non-Warranty (Pass change allowed)",
      inStock: true,
      variants: [{ label: "1 Month Non-Warranty", price: 2200 }],
    },
    {
      id: "muse-1b-video",
      name: "Muse 1B Video Gen",
      category: "muse",
      badge: "Video Gen · 1B",
      description:
        "1B Muse AI account with Video Generation enabled. Token warranty included (token mein jo issue aayega wo solve hoga).",
      warranty: "Token Warranty Included",
      inStock: true,
      variants: [{ label: "1B Video Gen Account", price: 450 }],
    },
    {
      id: "muse-1b-simple",
      name: "Muse 1B Simple",
      category: "muse",
      badge: "1B · No Video",
      description:
        "1B Muse AI simple account (without video generation).",
      warranty: "Login guarantee",
      inStock: true,
      variants: [{ label: "1B Simple Account", price: 280 }],
    },
    {
      id: "muse-basic",
      name: "Muse Basic Account",
      category: "muse",
      badge: "No Tokens",
      description:
        "Muse AI starter account (without tokens & without video generation).",
      warranty: "Login guarantee",
      inStock: true,
      variants: [{ label: "Basic Account", price: 100 }],
    },
    {
      id: "muse-2b",
      name: "Muse 2B Account",
      category: "muse",
      badge: "Ultra Quota",
      description: "Muse 2B ultra-capacity account for heavy creators.",
      warranty: "Full replacement warranty",
      inStock: true,
      variants: [{ label: "2B Account", price: 4500 }],
    },

    // Streaming
    {
      id: "prime-video",
      name: "Prime Video",
      category: "streaming",
      badge: "1M - 6M",
      description:
        "Amazon Prime Video 4K UHD private profile. Purchase ke baad Email, Password, Profile Name & PIN milega.",
      warranty: "Full duration replacement warranty",
      inStock: true,
      variants: [
        { label: "1 Month", price: 150 },
        { label: "2 Months", price: 280 },
        { label: "3 Months", price: 400 },
        { label: "4 Months", price: 580 },
        { label: "5 Months", price: 750 },
        { label: "6 Months", price: 900 },
      ],
    },
    {
      id: "spotify-3m",
      name: "Spotify Premium",
      category: "streaming",
      badge: "3 Months",
      description:
        "Ready-made Spotify Premium 3 Months account format (Email & Password). Ad-free music & offline downloads.",
      warranty: "3 Months full warranty",
      inStock: true,
      variants: [{ label: "3 Months", price: 550 }],
    },
    {
      id: "netflix",
      name: "Netflix 4K",
      category: "streaming",
      badge: "4K UHD",
      description: "Ultra HD Netflix private profile or full account.",
      warranty: "Full month warranty",
      inStock: true,
      variants: [
        { label: "1 Month (1 Screen)", price: 650 },
        { label: "1 Month (Full Account)", price: 2400 },
      ],
    },

    // VPNs
    {
      id: "nord-vpn",
      name: "NordVPN",
      category: "vpn",
      badge: "Fast",
      description: "60+ countries high-speed encrypted VPN.",
      warranty: "Full duration warranty",
      inStock: true,
      variants: [
        { label: "1 Month", price: 500 },
        { label: "1 Year", price: 2800 },
      ],
    },
    {
      id: "proton-vpn",
      name: "ProtonVPN Plus",
      category: "vpn",
      description: "Swiss privacy VPN with Secure Core servers.",
      warranty: "Full duration warranty",
      inStock: true,
      variants: [
        { label: "1 Month", price: 600 },
        { label: "1 Year", price: 3200 },
      ],
    },
    {
      id: "surfshark-vpn",
      name: "Surfshark VPN",
      category: "vpn",
      description: "Unlimited devices, CleanWeb ad-blocker & fast streaming.",
      warranty: "Full duration warranty",
      inStock: true,
      variants: [
        { label: "1 Month", price: 500 },
        { label: "1 Year", price: 2600 },
      ],
    },

    // Creative & Learning
    {
      id: "canva-1y",
      name: "Canva Pro",
      category: "creative",
      badge: "1 Year",
      description: "Canva Pro team/edu invite on your own email for 12 months.",
      warranty: "1 Year full replacement warranty",
      inStock: true,
      variants: [{ label: "1 Year", price: 800 }],
    },
    {
      id: "capcut-1y",
      name: "CapCut Pro",
      category: "creative",
      badge: "1 Year",
      description: "All Pro effects, auto-captions, AI cutout & 4K export.",
      warranty: "1 Year full warranty",
      inStock: true,
      variants: [{ label: "1 Year", price: 2500 }],
    },
    {
      id: "coursera-12m",
      name: "Coursera Plus",
      category: "creative",
      badge: "12M New",
      description: "Coursera Premium 12 Months New account with certificates.",
      warranty: "12 Months full warranty",
      inStock: true,
      variants: [{ label: "12 Months (New)", price: 3500 }],
    },
  ],
};
