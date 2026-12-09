"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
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
  { id: "ai", label: "AI Tools" },
  { id: "streaming", label: "Streaming" },
  { id: "vpn", label: "VPNs" },
  { id: "creative", label: "Creative & Edu" },
];

export function SubscriptionStoreCard({
  initialCategory = "all",
}: {
  initialCategory?: string;
}) {
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [category, setCategory] = useState<"all" | ShopCategory>(
    initialCategory === "ai" ||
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
  const [whatsapp, setWhatsapp] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderDoneId, setOrderDoneId] = useState<string | null>(null);
  const [orderErr, setOrderErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/shop/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.products) setSettings(d);
      })
      .catch(() => {});
  }, []);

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
          whatsapp,
          productName: orderTarget.product.name,
          variant: orderTarget.variantLabel,
          amount: orderTarget.price,
          currency: settings.currency,
          paymentNote,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        orderId?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Order failed");
      setOrderDoneId(data.orderId || "confirmed");
    } catch (err) {
      setOrderErr(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappClean = settings.whatsappNumber.replace(/[^0-9]/g, "");

  return (
    <div className="my-2 rounded-2xl border border-[#343434] bg-[#1A1A1D] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-[#F5F5F5]">
              <span>{settings.shopName}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                <Sparkles className="h-2.5 w-2.5" />
                Instant Order
              </span>
            </div>
            <div className="text-[11px] text-[#A0A0A0]">
              Choose subscription, select duration &amp; place your order
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-[#2E2E34] bg-[#141416] p-1">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                category === t.id
                  ? "bg-[#D97757] text-white"
                  : "text-[#A0A0A0] hover:text-[#F5F5F5]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {visibleProducts.map((prod) => {
          const vIdx = selectedVariantIdx[prod.id] ?? 0;
          const activeVar = prod.variants[vIdx] || prod.variants[0];
          return (
            <div
              key={prod.id}
              className="flex flex-col justify-between rounded-xl border border-[#2E2E34] bg-[#222227] p-3 transition hover:border-[#D97757]/60"
            >
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#F5F5F5]">
                    {prod.name}
                  </span>
                  {prod.badge && (
                    <span className="rounded-full bg-[#D97757]/15 px-2 py-0.5 text-[10px] font-medium text-[#D97757]">
                      {prod.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-[#A0A0A0]">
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
                        className={`rounded-md border px-2 py-0.5 text-[10px] transition ${
                          idx === vIdx
                            ? "border-[#D97757] bg-[#D97757]/20 font-medium text-[#F5F5F5]"
                            : "border-[#34343B] bg-[#18181B] text-[#A0A0A0] hover:text-[#F5F5F5]"
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#2E2E34] pt-2.5">
                <div>
                  <div className="text-sm font-bold text-[#F5F5F5]">
                    {settings.currency} {activeVar?.price.toLocaleString()}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-emerald-400">
                    <ShieldCheck className="h-3 w-3" />
                    {prod.warranty}
                  </div>
                </div>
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
                  className="rounded-lg bg-[#D97757] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#c56849]"
                >
                  Order Now
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline Order Modal */}
      {orderTarget && (
        <div className="mt-3 rounded-xl border border-[#D97757]/50 bg-[#141417] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="font-semibold text-[#F5F5F5]">
              Order: {orderTarget.product.name} ({orderTarget.variantLabel}) —{" "}
              {settings.currency} {orderTarget.price.toLocaleString()}
            </div>
            <button
              type="button"
              onClick={() => setOrderTarget(null)}
              className="rounded p-1 text-[#A0A0A0] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mb-2.5 rounded-lg bg-[#1F1F24] px-2.5 py-1.5 text-[11px] text-[#D4D4D8]">
            Payment Info: {settings.paymentDetails}
          </p>

          {orderDoneId ? (
            <div className="space-y-2 rounded-xl bg-emerald-500/10 p-3 text-emerald-300">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                Order received! ID: {orderDoneId}
              </div>
              <p className="text-[11px] text-[#D4D4D8]">
                Aapka order save ho gaya hai aur team aapke WhatsApp par delivery karegi.
              </p>
              {whatsappClean && (
                <a
                  href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
                    `Assalam o Alaikum! Maine order place kiya hai:\nOrder ID: ${orderDoneId}\nProduct: ${orderTarget.product.name} (${orderTarget.variantLabel})\nPrice: ${settings.currency} ${orderTarget.price}\nName: ${clientName}\nWhatsApp: ${whatsapp}\nNote: ${paymentNote || "N/A"}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Send Receipt on WhatsApp
                </a>
              )}
            </div>
          ) : (
            <form onSubmit={handleOrderSubmit} className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Your Name"
                  className="rounded-lg border border-[#34343B] bg-[#1D1D22] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
                <input
                  type="text"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Your WhatsApp Number (03xx...)"
                  className="rounded-lg border border-[#34343B] bg-[#1D1D22] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
                />
              </div>
              <input
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="Payment TRX ID / Note (optional)"
                className="w-full rounded-lg border border-[#34343B] bg-[#1D1D22] px-2.5 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D97757]"
              />
              {orderErr && (
                <p className="text-[11px] text-red-400">{orderErr}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#D97757] px-4 py-2 text-xs font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
                >
                  {submitting ? "Placing Order..." : "Confirm Order"}
                </button>
                {whatsappClean && (
                  <a
                    href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
                      `Hi! Mujhe ${orderTarget.product.name} (${orderTarget.variantLabel}) chahiye (${settings.currency} ${orderTarget.price}).`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#34343B] bg-[#1D1D22] px-3 py-2 text-xs text-[#D4D4D8] hover:border-emerald-500/60"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                    Direct WhatsApp
                  </a>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
