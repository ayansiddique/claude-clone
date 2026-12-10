"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  RefreshCw,
  Save,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { DEFAULT_SHOP_SETTINGS, ShopSettings } from "@/lib/shopCatalog";

type OrderRow = {
  id: string;
  clientName: string;
  clientEmail?: string;
  whatsapp: string;
  productName: string;
  variant: string;
  amount: number;
  currency: string;
  paymentNote: string;
  paymentScreenshot?: string;
  paymentStatus: "unpaid" | "paid";
  deliveryStatus: "pending" | "delivered";
  deliveredCredentials?: string;
  createdAt: string;
};

type StockRow = {
  id: string;
  productName: string;
  credentials: string;
  status: "available" | "used";
  assignedOrderId?: string;
};

type OrderStats = {
  totalOrders: number;
  totalRevenue: number;
  todaySales: number;
  pendingCount: number;
  deliveredCount: number;
};

export function AdminShopPanel() {
  const [tab, setTab] = useState<"orders" | "stock" | "prices">("orders");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [newStockProduct, setNewStockProduct] = useState("Prime Video");
  const [newStockCreds, setNewStockCreds] = useState("");
  const [deliverDraft, setDeliverDraft] = useState<Record<string, string>>({});
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadShopData = useCallback(async () => {
    try {
      const [ordRes, prodRes, stockRes] = await Promise.all([
        fetch("/api/shop/orders", { cache: "no-store" }),
        fetch("/api/shop/products", { cache: "no-store" }),
        fetch("/api/shop/stock", { cache: "no-store" }),
      ]);
      if (ordRes.ok) {
        const od = await ordRes.json();
        setOrders(od.orders || []);
        setStats(od.stats || null);
      }
      if (prodRes.ok) {
        const pd = await prodRes.json();
        if (pd?.products) setSettings(pd);
      }
      if (stockRes.ok) {
        const sd = await stockRes.json();
        setStock(sd.items || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadShopData();
  }, [loadShopData]);

  const handleToggleOrder = async (
    id: string,
    patch: {
      deliveryStatus?: "pending" | "delivered";
      paymentStatus?: "unpaid" | "paid";
      deliveredCredentials?: string;
    }
  ) => {
    await fetch("/api/shop/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    await loadShopData();
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStockCreds.trim()) return;
    const lines = newStockCreds
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      await fetch("/api/shop/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: newStockProduct,
          credentials: line,
        }),
      });
    }
    setNewStockCreds("");
    await loadShopData();
  };

  const handleAutoAssignStock = async (order: OrderRow) => {
    const match = stock.find(
      (s) =>
        s.status === "available" &&
        s.productName.toLowerCase().includes(order.productName.toLowerCase().split(" ")[0])
    );
    if (!match) {
      window.alert(`No available stock found for ${order.productName}.`);
      return;
    }
    await fetch("/api/shop/stock", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: match.id,
        status: "used",
        assignedOrderId: order.id,
      }),
    });
    await handleToggleOrder(order.id, {
      paymentStatus: "paid",
      deliveryStatus: "delivered",
      deliveredCredentials: match.credentials,
    });
  };

  const handlePrint7DayPdf = () => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recent = orders.filter(
      (o) => new Date(o.createdAt).getTime() >= sevenDaysAgo
    );
    const total7d = recent.reduce((sum, o) => sum + (o.amount || 0), 0);
    const rowsHtml = recent
      .map(
        (o) => `<tr>
          <td>${new Date(o.createdAt).toLocaleString()}</td>
          <td>${o.clientName} (${o.clientEmail || "N/A"})</td>
          <td>${o.whatsapp}</td>
          <td>${o.productName} (${o.variant})</td>
          <td>${o.currency} ${o.amount}</td>
          <td>${o.paymentStatus.toUpperCase()} / ${o.deliveryStatus.toUpperCase()}</td>
        </tr>`
      )
      .join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><title>7-Day Sales Report</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ddd;padding:8px;font-size:12px;text-align:left}th{background:#f4f4f5}</style>
      </head><body>
      <h2>${settings.shopName} — 7-Day Sales & Client Report</h2>
      <p>Generated: ${new Date().toLocaleString()} | Orders: ${recent.length} | Total: ${settings.currency} ${total7d.toLocaleString()}</p>
      <table><thead><tr><th>Date</th><th>Client & Email</th><th>WhatsApp</th><th>Product</th><th>Amount</th><th>Status</th></tr></thead>
      <tbody>${rowsHtml || '<tr><td colspan="6">No orders in the last 7 days.</td></tr>'}</tbody></table>
      <script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };

  const handleDeleteStock = async (id: string) => {
    await fetch(`/api/shop/stock?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadShopData();
  };

  const handleSaveShopSettings = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/shop/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setMsg("Shop prices & WhatsApp settings saved!");
      } else {
        setMsg("Failed to save shop settings.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      "Order ID",
      "Date",
      "Client Name",
      "WhatsApp",
      "Product",
      "Duration",
      "Amount",
      "Payment",
      "Delivery",
      "Note",
    ];
    const rows = orders.map((o) => [
      o.id,
      o.createdAt,
      o.clientName,
      o.whatsapp,
      o.productName,
      o.variant,
      `${o.currency} ${o.amount}`,
      o.paymentStatus,
      o.deliveryStatus,
      o.paymentNote,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `subscription-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="rounded-2xl border border-[#2A2A2A] bg-[#1B1B1B] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ShoppingBag className="h-4 w-4 text-[#D97757]" />
            Subscription Shop, Sales Sheet &amp; Prices
          </h2>
          <p className="text-[11px] text-[#A0A0A0]">
            Track client orders, mark deliveries, and edit your subscription rates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[#343434] bg-[#121212] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("orders")}
              className={`rounded-md px-3 py-1 font-medium ${
                tab === "orders"
                  ? "bg-[#D97757] text-white"
                  : "text-[#A0A0A0] hover:text-white"
              }`}
            >
              Orders &amp; Sales ({stats?.totalOrders ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("stock")}
              className={`rounded-md px-3 py-1 font-medium ${
                tab === "stock"
                  ? "bg-[#D97757] text-white"
                  : "text-[#A0A0A0] hover:text-white"
              }`}
            >
              Account Stock ({stock.filter((s) => s.status === "available").length})
            </button>
            <button
              type="button"
              onClick={() => setTab("prices")}
              className={`rounded-md px-3 py-1 font-medium ${
                tab === "prices"
                  ? "bg-[#D97757] text-white"
                  : "text-[#A0A0A0] hover:text-white"
              }`}
            >
              Edit Prices &amp; WhatsApp
            </button>
          </div>
          <button
            type="button"
            onClick={loadShopData}
            className="rounded-lg border border-[#343434] bg-[#121212] p-1.5 text-[#A0A0A0] hover:text-white"
            title="Refresh shop data"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {tab === "orders" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#141414] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#A0A0A0]">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" /> Total Revenue
              </div>
              <div className="mt-1 text-lg font-bold text-emerald-400">
                {settings.currency} {(stats?.totalRevenue ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#141414] p-3">
              <div className="text-[11px] text-[#A0A0A0]">Today&apos;s Sale</div>
              <div className="mt-1 text-lg font-bold text-[#F5F5F5]">
                {settings.currency} {(stats?.todaySales ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#141414] p-3">
              <div className="text-[11px] text-[#A0A0A0]">Pending Delivery</div>
              <div className="mt-1 text-lg font-bold text-amber-400">
                {stats?.pendingCount ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#141414] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#A0A0A0]">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Delivered
              </div>
              <div className="mt-1 text-lg font-bold text-[#F5F5F5]">
                {stats?.deliveredCount ?? 0}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={handlePrint7DayPdf}
              className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#121212] px-3 py-1.5 text-xs text-[#F5F5F5] hover:border-[#D97757]"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              7-Day Sales Report (PDF)
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 rounded-lg border border-[#343434] bg-[#121212] px-3 py-1.5 text-xs text-[#F5F5F5] hover:border-[#D97757]"
            >
              <Download className="h-3.5 w-3.5 text-[#D97757]" />
              Export Sales Sheet (CSV / Excel)
            </button>
          </div>

          {orders.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#A0A0A0]">
              No subscription orders yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#2A2A2A] text-[#A0A0A0]">
                    <th className="pb-2 pr-3 font-medium">Client</th>
                    <th className="pb-2 pr-3 font-medium">WhatsApp</th>
                    <th className="pb-2 pr-3 font-medium">Subscription</th>
                    <th className="pb-2 pr-3 font-medium">Amount</th>
                    <th className="pb-2 pr-3 font-medium">Payment</th>
                    <th className="pb-2 pr-3 font-medium">Delivery</th>
                    <th className="pb-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#222222]">
                      <td className="py-2.5 pr-3 font-medium text-[#F5F5F5]">
                        <div>{o.clientName}</div>
                        {o.clientEmail && (
                          <div className="text-[10px] text-sky-400">
                            {o.clientEmail}
                          </div>
                        )}
                        {o.paymentNote && (
                          <div className="text-[10px] text-[#A0A0A0]">
                            TRX: {o.paymentNote}
                          </div>
                        )}
                        {o.paymentScreenshot && (
                          <a
                            href={o.paymentScreenshot}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-block text-[10px] text-[#D97757] underline"
                          >
                            View Screenshot
                          </a>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-[#D4D4D8]">{o.whatsapp}</td>
                      <td className="py-2.5 pr-3">
                        <span className="font-medium text-[#F5F5F5]">
                          {o.productName}
                        </span>{" "}
                        <span className="text-[#A0A0A0]">({o.variant})</span>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#F5F5F5]">
                        {o.currency} {o.amount.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            o.paymentStatus === "paid"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {o.paymentStatus}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            o.deliveryStatus === "delivered"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          {o.deliveryStatus}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleOrder(o.id, {
                                  paymentStatus:
                                    o.paymentStatus === "paid" ? "unpaid" : "paid",
                                })
                              }
                              className="rounded bg-[#2A2A2A] px-2 py-1 text-[11px] text-[#D4D4D8] hover:text-white"
                            >
                              {o.paymentStatus === "paid" ? "Unpaid" : "Mark Paid"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAutoAssignStock(o)}
                              title="Pick next available account from Stock Vault & deliver"
                              className="rounded bg-emerald-600/80 px-2 py-1 text-[11px] text-white hover:bg-emerald-500"
                            >
                              Auto-Stock
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleOrder(o.id, {
                                  deliveryStatus:
                                    o.deliveryStatus === "delivered"
                                      ? "pending"
                                      : "delivered",
                                  deliveredCredentials:
                                    deliverDraft[o.id] ?? o.deliveredCredentials ?? "",
                                })
                              }
                              className="rounded bg-[#D97757] px-2 py-1 text-[11px] text-white hover:bg-[#c56849]"
                            >
                              {o.deliveryStatus === "delivered"
                                ? "Update / Undo"
                                : "Deliver"}
                            </button>
                          </div>
                          <input
                            type="text"
                            value={
                              deliverDraft[o.id] ?? o.deliveredCredentials ?? ""
                            }
                            onChange={(e) =>
                              setDeliverDraft((d) => ({
                                ...d,
                                [o.id]: e.target.value,
                              }))
                            }
                            placeholder="Email | Pass | 2FA / PIN..."
                            className="w-48 rounded border border-[#343434] bg-[#141414] px-2 py-1 text-[10px] text-[#F5F5F5] outline-none focus:border-[#D97757]"
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === "stock" ? (
        <div className="space-y-4">
          <form onSubmit={handleAddStock} className="space-y-2 rounded-xl border border-[#2A2A2A] bg-[#141414] p-3.5 text-xs">
            <div className="font-semibold text-[#F5F5F5]">
              Add Multiple Accounts / Prime Video Profiles to Stock Vault
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={newStockProduct}
                onChange={(e) => setNewStockProduct(e.target.value)}
                className="rounded-lg border border-[#343434] bg-[#1E1E22] px-3 py-2 text-xs outline-none"
              >
                {settings.products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                required
                value={newStockCreds}
                onChange={(e) => setNewStockCreds(e.target.value)}
                placeholder="Paste 1 or 20-30 accounts (one per line): Email | Password | 2FA Key / Profile & PIN..."
                className="flex-1 resize-y rounded-lg border border-[#343434] bg-[#1E1E22] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#D97757] px-4 py-2 font-medium text-white hover:bg-[#c56849]"
              >
                Add Account
              </button>
            </div>
          </form>

          <div className="max-h-72 space-y-2 overflow-y-auto">
            {stock.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#A0A0A0]">
                No accounts in stock yet. Add CapCut, Muse AI, Prime Video profiles, ChatGPT, or Grok accounts above.
              </p>
            ) : (
              stock.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#2A2A2A] bg-[#141414] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-[#D97757]">
                      {s.productName}:
                    </span>{" "}
                    <span className="font-mono text-[11px] text-[#E5E5E5]">
                      {s.credentials}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteStock(s.id)}
                    className="shrink-0 rounded bg-[#2A2A2A] px-2 py-1 text-[10px] text-red-400 hover:bg-[#343434]"
                  >
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                Shop Name
              </label>
              <input
                value={settings.shopName}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, shopName: e.target.value }))
                }
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                WhatsApp Order Number (e.g. 923001234567)
              </label>
              <input
                value={settings.whatsappNumber}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, whatsappNumber: e.target.value }))
                }
                placeholder="923xxxxxxxxx"
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                Currency
              </label>
              <input
                value={settings.currency}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, currency: e.target.value }))
                }
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                Payment Details (JazzCash / EasyPaisa / Bank)
              </label>
              <input
                value={settings.paymentDetails}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, paymentDetails: e.target.value }))
                }
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                ChatGPT / Account Login Guide Video URL (sent on delivery)
              </label>
              <input
                value={settings.chatgptLoginVideoUrl || ""}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    chatgptLoginVideoUrl: e.target.value,
                  }))
                }
                placeholder="https://youtube.com/... or Google Drive video link"
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#2A2A2A] bg-[#141414] p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                Auto-OTP Gmail Address (for accounts needing login OTP)
              </label>
              <input
                type="email"
                value={settings.otpImapEmail || ""}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, otpImapEmail: e.target.value }))
                }
                placeholder="accounts-otp@gmail.com"
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#A0A0A0]">
                Auto-OTP Gmail App Password (16 letters)
              </label>
              <input
                type="password"
                value={settings.otpImapAppPassword || ""}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    otpImapAppPassword: e.target.value,
                  }))
                }
                placeholder="16-digit Google App Password"
                className="w-full rounded-lg border border-[#343434] bg-[#121212] px-3 py-2 text-xs outline-none focus:border-[#D97757]"
              />
            </div>
          </div>

          <div className="grid max-h-96 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-2">
            {settings.products.map((prod, pIdx) => (
              <div
                key={prod.id}
                className="rounded-xl border border-[#2A2A2A] bg-[#141414] p-3 text-xs"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#F5F5F5]">
                    {prod.name}
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] text-[#A0A0A0]">
                    <input
                      type="checkbox"
                      checked={prod.inStock !== false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSettings((s) => ({
                          ...s,
                          products: s.products.map((p, idx) =>
                            idx === pIdx ? { ...p, inStock: checked } : p
                          ),
                        }));
                      }}
                    />
                    In Stock
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={prod.description}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSettings((s) => ({
                      ...s,
                      products: s.products.map((p, idx) =>
                        idx === pIdx ? { ...p, description: val } : p
                      ),
                    }));
                  }}
                  placeholder="Product details / delivery format (for clients & Claude)..."
                  className="mb-2 w-full resize-none rounded border border-[#2E2E34] bg-[#1A1A1F] px-2 py-1 text-[11px] text-[#D4D4D8] outline-none focus:border-[#D97757]"
                />
                <div className="space-y-1.5">
                  {prod.variants.map((v, vIdx) => (
                    <div
                      key={v.label}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-[#A0A0A0]">
                        {v.label}
                      </span>
                      <input
                        type="number"
                        value={v.price}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setSettings((s) => ({
                            ...s,
                            products: s.products.map((p, i) =>
                              i === pIdx
                                ? {
                                    ...p,
                                    variants: p.variants.map((vr, j) =>
                                      j === vIdx ? { ...vr, price: val } : vr
                                    ),
                                  }
                                : p
                            ),
                          }));
                        }}
                        className="w-24 rounded border border-[#343434] bg-[#1E1E22] px-2 py-1 text-right text-xs outline-none focus:border-[#D97757]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            {msg ? (
              <span className="text-xs text-emerald-400">{msg}</span>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={handleSaveShopSettings}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-[#D97757] px-4 py-2 text-xs font-medium text-white hover:bg-[#c56849] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Shop Prices"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
