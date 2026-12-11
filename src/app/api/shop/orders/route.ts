import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/adminAuth";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const orderId = req.nextUrl.searchParams.get("orderId")?.trim();
  if (orderId) {
    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json({ error: "DB unavailable" }, { status: 500 });
    }
    const o = await db.collection("shop_orders").findOne({ id: orderId });
    if (!o) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({
      id: String(o.id),
      deliveryStatus: String(o.delivery_status || "pending"),
      paymentStatus: String(o.payment_status || "unpaid"),
      deliveredCredentials: String(o.delivered_credentials || ""),
      createdAt: String(o.created_at || ""),
    });
  }

  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB not configured" }, { status: 500 });
  }

  const orders = await db
    .collection("shop_orders")
    .find({})
    .sort({ created_at: -1 })
    .limit(300)
    .toArray();

  const today = new Date().toISOString().slice(0, 10);
  let totalRevenue = 0;
  let todaySales = 0;
  let pendingCount = 0;
  let deliveredCount = 0;

  const cleanOrders = orders.map((o) => {
    const amount = Number(o.amount || 0);
    const deliveryStatus = String(o.delivery_status || "pending");
    const paymentStatus = String(o.payment_status || "unpaid");
    if (paymentStatus === "paid" || deliveryStatus === "delivered") {
      totalRevenue += amount;
      if (String(o.created_at || "").startsWith(today)) {
        todaySales += amount;
      }
    }
    if (deliveryStatus === "delivered") deliveredCount++;
    else pendingCount++;

    return {
      id: String(o.id),
      clientName: String(o.client_name || ""),
      clientEmail: String(o.client_email || ""),
      whatsapp: String(o.whatsapp || ""),
      productName: String(o.product_name || ""),
      variant: String(o.variant || ""),
      amount,
      currency: String(o.currency || "Rs."),
      paymentNote: String(o.payment_note || ""),
      paymentScreenshot: String(o.payment_screenshot || ""),
      paymentStatus,
      deliveryStatus,
      deliveredCredentials: String(o.delivered_credentials || ""),
      createdAt: String(o.created_at || ""),
    };
  });

  return NextResponse.json({
    orders: cleanOrders,
    stats: {
      totalOrders: cleanOrders.length,
      totalRevenue,
      todaySales,
      pendingCount,
      deliveredCount,
    },
  });
}

export async function POST(req: NextRequest) {
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 500 });
  }

  let authEmail = "";
  try {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      authEmail = (data?.user?.email || "").trim().toLowerCase();
    }
  } catch {
    // ignore
  }
  if (!isAdminRequest(req) && authEmail !== "ayansiddique729@gmail.com") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as {
    clientName?: string;
    clientEmail?: string;
    whatsapp?: string;
    productName?: string;
    variant?: string;
    amount?: number;
    currency?: string;
    paymentNote?: string;
    paymentScreenshot?: string;
  };

  const clientName = (body.clientName || "").trim();
  const clientEmail = (authEmail || body.clientEmail || "").trim();
  const whatsapp = (body.whatsapp || "").trim();
  const productName = (body.productName || "").trim();
  const variant = (body.variant || "").trim();

  if (!clientName || !whatsapp || !productName) {
    return NextResponse.json(
      { error: "Name, WhatsApp number, and product are required." },
      { status: 400 }
    );
  }

  const order = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    client_name: clientName.slice(0, 80),
    client_email: clientEmail.slice(0, 120),
    whatsapp: whatsapp.slice(0, 30),
    product_name: productName.slice(0, 80),
    variant: variant.slice(0, 60),
    amount: Number(body.amount || 0),
    currency: (body.currency || "Rs.").slice(0, 10),
    payment_note: (body.paymentNote || "").slice(0, 160),
    payment_screenshot: (body.paymentScreenshot || "").slice(0, 450_000),
    payment_status: "unpaid",
    delivery_status: "pending",
    created_at: new Date().toISOString(),
  };

  await db.collection("shop_orders").insertOne(order);
  return NextResponse.json({
    ok: true,
    orderId: order.id,
    clientEmail: order.client_email,
  });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB not configured" }, { status: 500 });
  }

  const body = (await req.json()) as {
    id?: string;
    deliveryStatus?: "pending" | "delivered";
    paymentStatus?: "unpaid" | "paid";
    deliveredCredentials?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Order id required" }, { status: 400 });
  }

  const updates: Record<string, string> = {
    updated_at: new Date().toISOString(),
  };
  if (body.deliveryStatus) updates.delivery_status = body.deliveryStatus;
  if (body.paymentStatus) updates.payment_status = body.paymentStatus;
  if (typeof body.deliveredCredentials === "string") {
    updates.delivered_credentials = body.deliveredCredentials.slice(0, 1000);
  }

  await db
    .collection("shop_orders")
    .updateOne({ id: body.id }, { $set: updates });

  return NextResponse.json({ ok: true });
}
