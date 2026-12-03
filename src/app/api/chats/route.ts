import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";
import { createServerSupabase } from "@/lib/supabase/server";

const MAX_USER_STORAGE_BYTES = 150 * 1024 * 1024; // 150 MB per user

async function getCurrentUser() {
  const supabase = await createServerSupabase();
  if (!supabase) return { supabase: null, user: null };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function GET(req: NextRequest) {
  const { supabase, user } = await getCurrentUser();
  const db = await getMongoDb();
  const conversationId = req.nextUrl.searchParams.get("conversationId");

  // Prefer MongoDB if configured (only persist for logged-in users; guests are not saved)
  if (db) {
    if (!user) {
      return NextResponse.json({
        conversations: [],
        configured: true,
        storage: "mongodb",
        user: null,
      });
    }
    const ownerId = user.id;

    if (conversationId) {
      const msgs = await db
        .collection("messages")
        .find({ conversation_id: conversationId, owner_id: ownerId })
        .sort({ created_at: 1 })
        .toArray();

      return NextResponse.json({
        messages: msgs.map((m) => ({
          id: m.id || String(m._id),
          role: m.role,
          content: m.content,
          attachments: m.attachments || [],
          sources: m.sources || [],
          created_at: m.created_at,
        })),
      });
    }

    const convs = await db
      .collection("conversations")
      .find({ owner_id: ownerId })
      .sort({ updated_at: -1 })
      .limit(50)
      .toArray();

    return NextResponse.json({
      conversations: convs.map((c) => ({
        id: c.id || String(c._id),
        title: c.title,
        model: c.model,
        system_prompt: c.system_prompt || null,
        updated_at: c.updated_at,
      })),
      configured: true,
      storage: "mongodb",
      user: user ? { id: user.id, email: user.email } : null,
    });
  }

  // Fallback to Supabase if MongoDB is not configured
  if (!supabase) {
    return NextResponse.json({ conversations: [], configured: false });
  }

  if (!user) {
    return NextResponse.json({
      conversations: [],
      configured: true,
      user: null,
    });
  }

  if (conversationId) {
    const { data: messages, error } = await supabase
      .from("messages")
      .select("id, role, content, attachments, sources, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ messages: messages ?? [] });
  }

  const { data: conversations, error } = await supabase
    .from("conversations")
    .select("id, title, model, system_prompt, updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    conversations: conversations ?? [],
    configured: true,
    storage: "supabase",
    user: { id: user.id, email: user.email },
  });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getCurrentUser();
  const db = await getMongoDb();
  const body = await req.json();
  const { action } = body;

  if (db) {
    if (!user) {
      return NextResponse.json(
        { error: "Guest chats are not saved. Please sign in." },
        { status: 401 }
      );
    }
    const ownerId = user.id;

    if (action === "create_conversation") {
      const {
        title = "New Chat",
        model = "claude-sonnet-4-5",
        systemPrompt = null,
      } = body;
      const now = new Date().toISOString();
      const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const doc = {
        id,
        owner_id: ownerId,
        title,
        model,
        system_prompt: systemPrompt,
        created_at: now,
        updated_at: now,
      };
      await db.collection("conversations").insertOne(doc);
      return NextResponse.json({
        conversation: {
          id: doc.id,
          title: doc.title,
          model: doc.model,
          system_prompt: doc.system_prompt,
          updated_at: doc.updated_at,
        },
      });
    }

    if (action === "save_message") {
      const {
        conversationId,
        role,
        content,
        attachments = [],
        sources = [],
      } = body;
      const incomingBytes =
        Buffer.byteLength(String(content || ""), "utf8") +
        Buffer.byteLength(JSON.stringify(attachments || []), "utf8") +
        Buffer.byteLength(JSON.stringify(sources || []), "utf8");

      const plan = await getUserPlanConfig(user?.email);
      const storageCol = db.collection("user_storage");
      const usageDoc = await storageCol.findOne({ owner_id: ownerId });
      const currentBytes = (usageDoc?.bytes_used as number) || 0;
      if (currentBytes + incomingBytes > plan.storageBytes) {
        const limitMb = Math.round(plan.storageBytes / (1024 * 1024));
        return NextResponse.json(
          {
            error: `Storage limit reached (${limitMb} MB on ${plan.name} plan). Delete old chats or upgrade.`,
          },
          { status: 413 }
        );
      }

      const now = new Date().toISOString();
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const doc = {
        id,
        conversation_id: conversationId,
        owner_id: ownerId,
        role,
        content,
        attachments,
        sources,
        byte_size: incomingBytes,
        created_at: now,
      };
      await db.collection("messages").insertOne(doc);
      await storageCol.updateOne(
        { owner_id: ownerId },
        { $inc: { bytes_used: incomingBytes }, $set: { updated_at: now } },
        { upsert: true }
      );
      await db
        .collection("conversations")
        .updateOne(
          { id: conversationId, owner_id: ownerId },
          { $set: { updated_at: now } }
        );

      return NextResponse.json({
        message: {
          id: doc.id,
          role: doc.role,
          content: doc.content,
          attachments: doc.attachments,
          sources: doc.sources,
          created_at: doc.created_at,
        },
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  // Supabase fallback
  if (!supabase) {
    return NextResponse.json(
      { error: "No database configured" },
      { status: 400 }
    );
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (action === "create_conversation") {
    const {
      title = "New Chat",
      model = "claude-sonnet-4-5",
      systemPrompt = null,
    } = body;
    const { data, error } = await supabase
      .from("conversations")
      .insert({
        user_id: user.id,
        title,
        model,
        system_prompt: systemPrompt,
      })
      .select("id, title, model, system_prompt, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ conversation: data });
  }

  if (action === "save_message") {
    const {
      conversationId,
      role,
      content,
      attachments = [],
      sources = [],
    } = body;
    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role,
        content,
        attachments,
        sources,
      })
      .select("id, role, content, attachments, sources, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId);

    return NextResponse.json({ message: data });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const { supabase, user } = await getCurrentUser();
  const db = await getMongoDb();
  const id = req.nextUrl.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  if (db) {
    if (!user) {
      return NextResponse.json(
        { error: "Guest chats are not saved. Please sign in." },
        { status: 401 }
      );
    }
    const ownerId = user.id;
    await db
      .collection("conversations")
      .deleteOne({ id, owner_id: ownerId });
    await db
      .collection("messages")
      .deleteMany({ conversation_id: id, owner_id: ownerId });
    return NextResponse.json({ ok: true });
  }

  if (!supabase) {
    return NextResponse.json(
      { error: "No database configured" },
      { status: 400 }
    );
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await supabase
    .from("conversations")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
