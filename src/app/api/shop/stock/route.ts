import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB not configured" }, { status: 500 });
  }

  const items = await db
    .collection("shop_stock")
    .find({})
    .sort({ created_at: -1 })
    .limit(500)
    .toArray();

  return NextResponse.json({
    items: items.map((x) => ({
      id: String(x.id),
      productId: String(x.product_id || ""),
      productName: String(x.product_name || ""),
      credentials: String(x.credentials || ""),
      status: String(x.status || "available"),
      assignedOrderId: String(x.assigned_order_id || ""),
      createdAt: String(x.created_at || ""),
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB not configured" }, { status: 500 });
  }

  const body = (await req.json()) as {
    productId?: string;
    productName?: string;
    credentials?: string;
  };

  if (!body.productName?.trim() || !body.credentials?.trim()) {
    return NextResponse.json(
      { error: "Product name and account credentials are required" },
      { status: 400 }
    );
  }

  const entry = {
    id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    product_id: (body.productId || "").trim(),
    product_name: body.productName.trim().slice(0, 80),
    credentials: body.credentials.trim().slice(0, 1000),
    status: "available",
    assigned_order_id: "",
    created_at: new Date().toISOString(),
  };

  await db.collection("shop_stock").insertOne(entry);
  return NextResponse.json({ ok: true, id: entry.id });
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
    status?: "available" | "used";
    assignedOrderId?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Stock id required" }, { status: 400 });
  }

  await db.collection("shop_stock").updateOne(
    { id: body.id },
    {
      $set: {
        status: body.status || "used",
        assigned_order_id: body.assignedOrderId || "",
        updated_at: new Date().toISOString(),
      },
    }
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Stock id required" }, { status: 400 });
  }

  const db = await getMongoDb();
  if (db) {
    await db.collection("shop_stock").deleteOne({ id });
  }
  return NextResponse.json({ ok: true });
}
