"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  ShieldCheck,
  ShoppingBag,
  X,
} from "lucide-react";
import {
  DEFAULT_SHOP_SETTINGS,
  ShopCategory,
  ShopProduct,
  ShopSettings,
} from "@/lib/shopCatalog";

const CATEGORY_TABS: Array<{ id: "all" | ShopCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "muse", label: "Muse AI" },
  { id: "ai", label: "AI Tools" },
  { id: "streaming", label: "Streaming" },
  { id: "vpn", label: "VPNs" },
  { id: "creative", label: "Creative & Edu" },
];

async function compressScreenshot(file: File): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    img.src = url;
  });
}

export function SubscriptionStoreCard({
  initialCategory = "all",
}: {
  initialCategory?: string;
}) {
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [stockCounts, setStockCounts] = useState<Record<string, number>>({});
  const [userAccountEmail, setUserAccountEmail] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [category, setCategory] = useState<"all" | ShopCategory>(
    initialCategory === "ai" ||
      initialCategory === "muse" ||
      initialCategory === "streaming" ||
      initialCategory === "vpn" ||
      initialCategory === "creative"
      ? initialCategory
      : "all"
  );
  const [selectedVariantIdx, setSelectedVariantIdx] = useState<
    Record<string, number>
  >({});
  const [orderTarget, setOrderTarget] = useState<{
    product: ShopProduct;
    variantLabel: string;
    price: number;
  } | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientEmailInput, setClientEmailInput] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [screenshotData, setScreenshotData] = useState("");
  const [screenshotName, setScreenshotName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderDoneId, setOrderDoneId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(35 * 60);
  const [deliveredCreds, setDeliveredCreds] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [fetchedOtp, setFetchedOtp] = useState<string | null>(null);
  const [otpErr, setOtpErr] = useState<string | null>(null);
  const [orderErr, setOrderErr] = useState<string | null>(null);

  const handleFetchOtp = async () => {
    if (!orderDoneId || otpLoading) return;
    setOtpLoading(true);
    setOtpErr(null);
    try {
      const res = await fetch("/api/shop/read-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: orderDoneId }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        otp?: string;
        error?: string;
      };
      if (!res.ok || !d.otp) {
        throw new Error(d.error || "Could not fetch OTP yet.");
      }
      setFetchedOtp(d.otp);
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : "OTP fetch failed.");
    } finally {
      setOtpLoading(false);
    }
  };

  useEffect(() => {
    if (!orderDoneId || deliveredCreds) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    const poll = setInterval(() => {
      fetch(`/api/shop/orders?orderId=${encodeURIComponent(orderDoneId)}`, {
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.deliveryStatus === "delivered" && d?.deliveredCredentials) {
            setDeliveredCreds(d.deliveredCredentials);
          }
        })
        .catch(() => {});
    }, 8000);
    return () => {
      clearInterval(timer);
      clearInterval(poll);
    };
  }, [orderDoneId, deliveredCreds]);

  useEffect(() => {
    fetch("/api/shop/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.products) setSettings(d);
        if (d?.stockCounts) setStockCounts(d.stockCounts);
      })
      .catch(() => {});

    fetch("/api/usage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        const em = String(u?.email || "").trim().toLowerCase();
        if (em === "ayansiddique729@gmail.com") {
          setAuthorized(true);
          setUserAccountEmail(u.email);
          setClientEmailInput(u.email);
        }
      })
      .catch(() => {});
  }, []);

  if (!authorized) return null;

  const visibleProducts = settings.products.filter(
    (p) => (category === "all" || p.category === category) && p.inStock !== false
  );

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderTarget || submitting) return;
    setSubmitting(true);
    setOrderErr(null);

    try {
      const res = await fetch("/api/shop/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName,
          clientEmail: clientEmailInput || userAccountEmail,
          whatsapp,
          productName: orderTarget.product.name,
          variant: orderTarget.variantLabel,
          amount: orderTarget.price,
          currency: settings.currency,
          paymentNote,
          paymentScreenshot: screenshotData,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        orderId?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Order failed");
      setSecondsLeft(35 * 60);
      setDeliveredCreds("");
      setOrderDoneId(data.orderId || "confirmed");
    } catch (err) {
      setOrderErr(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappClean = (settings.whatsappNumber || "923034581115").replace(
    /[^0-9]/g,
    ""
  );

  return (
    <div className="my-2 font-sans text-xs text-[#F5F5F5]">
      {orderTarget ? (
        <div className="rounded-xl border border-[#2B2B30] bg-[#1A1A1D]/90 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setOrderTarget(null)}
              className="rounded-lg bg-[#26262B] px-2.5 py-1 text-[11px] text-[#D4D4D8] hover:text-white"
            >
              ← Back to Plans
            </button>
            <div className="text-right">
              <div className="text-xs font-semibold text-[#F5F5F5]">
                {orderTarget.product.name} ({orderTarget.variantLabel})
              </div>
              <div className="text-xs font-bold text-[#D97757]">
                {settings.currency} {orderTarget.price.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
            <div className="font-semibold text-emerald-300">
              Payment Details:
            </div>
            <div className="mt-0.5">{settings.paymentDetails}</div>
          </div>

          {orderDoneId ? (
            <div className="space-y-3 rounded-xl bg-emerald-500/10 p-4 text-emerald-300">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Order Placed! ({orderDoneId})
                </div>
                {!deliveredCreds && (
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
                    {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:
                    {String(secondsLeft % 60).padStart(2, "0")}
                  </span>
                )}
              </div>

              {deliveredCreds ? (
                <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-[#141417] p-3 text-xs text-[#F5F5F5]">
                  <div className="font-semibold text-emerald-400">
                    Account Delivered!
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-[11px] text-[#E5E5E5]">
                    {deliveredCreds}
                  </pre>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleFetchOtp}
                      disabled={otpLoading}
                      className="rounded-lg bg-[#D97757] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
                    >
                      {otpLoading ? "Checking Inbox..." : "Get Login OTP"}
                    </button>
                    {settings.chatgptLoginVideoUrl && (
                      <a
                        href={settings.chatgptLoginVideoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#D97757] underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Watch Login Guide Video
                      </a>
                    )}
                  </div>
                  {fetchedOtp && (
                    <div className="rounded-lg bg-emerald-500/20 px-3 py-2 font-mono text-sm font-bold tracking-widest text-emerald-300">
                      OTP Code: {fetchedOtp}
                    </div>
                  )}
                  {otpErr && (
                    <p className="text-[11px] text-amber-300">{otpErr}</p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-[#D4D4D8]">
                  35-minute delivery timer shuru ho gaya hai! Payment verify hote hi aapka Email, Password, 2FA Key / Profile yahin aur aapke WhatsApp par mil jayega.
                </p>
              )}

              <a
                href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
                  `Assalam o Alaikum! New Order:\nOrder ID: ${orderDoneId}\nProduct: ${orderTarget.product.name} (${orderTarget.variantLabel})\nAmount: ${settings.currency} ${orderTarget.price}\nName: ${clientName}\nAccount Email: ${clientEmailInput || userAccountEmail || "N/A"}\nWhatsApp: ${whatsapp}\nPayment TRX / Note: ${paymentNote || "Screenshot attached"}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-medium text-white hover:bg-emerald-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Send Payment Slip on WhatsApp
              </a>
            </div>
          ) : (
            <form onSubmit={handleOrderSubmit} className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Your Full Name"
                  className="w-full rounded-xl border border-[#34343B] bg-[#141417] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
                <input
                  type="email"
                  required
                  value={clientEmailInput}
                  onChange={(e) => setClientEmailInput(e.target.value)}
                  placeholder="Your Claude-Clone Gmail (delivery email)"
                  className="w-full rounded-xl border border-[#34343B] bg-[#141417] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
                <input
                  type="text"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Your WhatsApp Number (03xx...)"
                  className="w-full rounded-xl border border-[#34343B] bg-[#141417] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
                <input
                  type="text"
                  required
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Payment TRX ID / JazzCash Ref"
                  className="w-full rounded-xl border border-[#34343B] bg-[#141417] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#3A3A44] bg-[#141417] px-3 py-2.5 text-xs text-[#D4D4D8] hover:border-[#D97757]">
                <ImagePlus className="h-4 w-4 text-[#D97757]" />
                <span>
                  {screenshotName
                    ? `Attached: ${screenshotName.slice(0, 24)}`
                    : "Upload Payment Screenshot (SS)"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setScreenshotName(f.name);
                    const compressed = await compressScreenshot(f);
                    setScreenshotData(compressed);
                  }}
                />
              </label>

              {orderErr && (
                <p className="text-[11px] text-red-400">{orderErr}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#D97757] py-2.5 text-xs font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
              >
                {submitting ? "Submitting Order..." : "Confirm Order"}
              </button>
            </form>
          )}
        </div>
      ) : (
      <>
      {/* Clean Header + Category Pills */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[#D97757]" />
          <span className="text-sm font-semibold text-[#F5F5F5]">
            {settings.shopName}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                category === t.id
                  ? "bg-[#D97757] text-white"
                  : "bg-[#26262A] text-[#A0A0A0] hover:text-[#F5F5F5]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Borderless List / Rows */}
      <div className="divide-y divide-[#2B2B30] rounded-xl border border-[#2B2B30] bg-[#1A1A1D]/70">
        {visibleProducts.map((prod) => {
          const vIdx = selectedVariantIdx[prod.id] ?? 0;
          const activeVar = prod.variants[vIdx] || prod.variants[0];
          return (
            <div
              key={prod.id}
              className="flex flex-col justify-between gap-2.5 p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#F5F5F5]">
                    {prod.name}
                  </span>
                  {prod.badge && (
                    <span className="rounded-full bg-[#D97757]/15 px-2 py-0.5 text-[10px] font-medium text-[#D97757]">
                      {prod.badge}
                    </span>
                  )}
                  {(stockCounts[prod.name.toLowerCase()] || 0) > 0 && (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {stockCounts[prod.name.toLowerCase()]} in stock
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                    <ShieldCheck className="h-3 w-3" />
                    {prod.warranty}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#A0A0A0]">
                  {prod.description}
                </p>

                {prod.variants.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {prod.variants.map((v, idx) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() =>
                          setSelectedVariantIdx((prev) => ({
                            ...prev,
                            [prod.id]: idx,
                          }))
                        }
                        className={`rounded-md px-2 py-0.5 text-[10px] transition ${
                          idx === vIdx
                            ? "bg-[#D97757]/25 font-semibold text-[#F5F5F5] ring-1 ring-[#D97757]"
                            : "bg-[#26262B] text-[#A0A0A0] hover:text-[#F5F5F5]"
                        }`}
                      >
                        {v.label} · {settings.currency} {v.price}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                <span className="text-sm font-bold text-[#F5F5F5]">
                  {settings.currency} {activeVar?.price.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOrderTarget({
                      product: prod,
                      variantLabel: activeVar?.label || "Standard",
                      price: activeVar?.price || 0,
                    });
                    setOrderDoneId(null);
                    setOrderErr(null);
                  }}
                  className="rounded-lg bg-[#D97757] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#c56849]"
                >
                  Order
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}
    </div>
  );
}
