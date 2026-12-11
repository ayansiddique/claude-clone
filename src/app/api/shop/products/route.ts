import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/adminAuth";
import { createServerSupabase } from "@/lib/supabase/server";
import { DEFAULT_SHOP_SETTINGS, ShopSettings } from "@/lib/shopCatalog";

const SHOP_OWNER_EMAIL = "ayansiddique729@gmail.com";

export async function GET(req: NextRequest) {
  const admin = isAdminRequest(req);
  let userEmail = "";
  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      userEmail = (data?.user?.email || "").trim().toLowerCase();
    }
  } catch {
    // ignore
  }
  if (!admin && userEmail !== SHOP_OWNER_EMAIL) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const db = await getMongoDb();
    if (db) {
      const [doc, stockDocs] = await Promise.all([
        db.collection("shop_config").findOne({ id: "default" }),
        db
          .collection("shop_stock")
          .find({ status: "available" })
          .project({ product_name: 1 })
          .toArray(),
      ]);

      const stockCounts: Record<string, number> = {};
      for (const s of stockDocs) {
        const key = String(s.product_name || "").trim().toLowerCase();
        if (key) stockCounts[key] = (stockCounts[key] || 0) + 1;
      }

      if (doc) {
        return NextResponse.json({
          shopName: doc.shopName || DEFAULT_SHOP_SETTINGS.shopName,
          whatsappNumber: doc.whatsappNumber || "",
          currency: doc.currency || DEFAULT_SHOP_SETTINGS.currency,
          paymentDetails:
            doc.paymentDetails || DEFAULT_SHOP_SETTINGS.paymentDetails,
          chatgptLoginVideoUrl: doc.chatgptLoginVideoUrl || "",
          otpEnabled: Boolean(doc.otpImapEmail && doc.otpImapAppPassword),
          stockCounts,
          ...(admin
            ? {
                otpImapEmail: doc.otpImapEmail || "",
                otpImapAppPassword: doc.otpImapAppPassword || "",
              }
            : {}),
          products:
            Array.isArray(doc.products) && doc.products.length > 0
              ? doc.products
              : DEFAULT_SHOP_SETTINGS.products,
        });
      }
      return NextResponse.json({ ...DEFAULT_SHOP_SETTINGS, stockCounts });
    }
  } catch {
    // fallback to defaults
  }
  return NextResponse.json({ ...DEFAULT_SHOP_SETTINGS, stockCounts: {} });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB not configured" }, { status: 500 });
  }

  const body = (await req.json()) as Partial<ShopSettings>;
  const payload: ShopSettings & { id: string; updated_at: string } = {
    id: "default",
    shopName: (body.shopName || DEFAULT_SHOP_SETTINGS.shopName).trim(),
    whatsappNumber: (body.whatsappNumber || "").replace(/[^0-9+]/g, ""),
    currency: (body.currency || "Rs.").trim(),
    paymentDetails: (
      body.paymentDetails || DEFAULT_SHOP_SETTINGS.paymentDetails
    ).trim(),
    chatgptLoginVideoUrl: (body.chatgptLoginVideoUrl || "").trim(),
    otpImapEmail: (body.otpImapEmail || "").trim(),
    otpImapAppPassword: (body.otpImapAppPassword || "").trim(),
    products:
      Array.isArray(body.products) && body.products.length > 0
        ? body.products
        : DEFAULT_SHOP_SETTINGS.products,
    updated_at: new Date().toISOString(),
  };

  await db
    .collection("shop_config")
    .updateOne({ id: "default" }, { $set: payload }, { upsert: true });

  return NextResponse.json({ ok: true, settings: payload });
}
