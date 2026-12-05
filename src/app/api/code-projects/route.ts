import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getMongoDb } from "@/lib/mongodb";
import { getUserPlanConfig } from "@/lib/plans";

export async function GET() {
  const supabase = await createServerSupabase();
  const userRes = supabase ? await supabase.auth.getUser() : null;
  const user = userRes?.data?.user || null;

  if (!user) {
    return NextResponse.json({ projects: [], limit: 3 });
  }

  const plan = await getUserPlanConfig(user.email);
  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({
      projects: [],
      limit: plan.codeProjectsLimit,
    });
  }

  const projects = await db
    .collection("code_projects")
    .find({ owner_id: user.id })
    .sort({ updated_at: -1 })
    .limit(50)
    .toArray();

  return NextResponse.json({
    projects: projects.map((p) => ({
      id: p.id,
      title: p.title,
      files: p.files || [],
      messages: p.messages || [],
      updated_at: p.updated_at,
    })),
    limit: plan.codeProjectsLimit,
  });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const userRes = supabase ? await supabase.auth.getUser() : null;
  const user = userRes?.data?.user || null;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "Database unavailable" },
      { status: 500 }
    );
  }

  const body = (await req.json()) as {
    id?: string;
    title?: string;
    files?: unknown[];
    messages?: unknown[];
  };

  const projectId = (body.id || "").trim();
  if (!projectId) {
    return NextResponse.json(
      { error: "Project id is required" },
      { status: 400 }
    );
  }

  const col = db.collection("code_projects");
  const existing = await col.findOne({ id: projectId, owner_id: user.id });

  if (!existing) {
    const plan = await getUserPlanConfig(user.email);
    const count = await col.countDocuments({ owner_id: user.id });
    if (count >= plan.codeProjectsLimit) {
      return NextResponse.json(
        {
          error: `Claude Code project limit reached (${count}/${plan.codeProjectsLimit} on ${plan.name} plan). Delete an old project or upgrade.`,
          code: "PROJECT_LIMIT_REACHED",
        },
        { status: 429 }
      );
    }
  }

  const now = new Date().toISOString();
  await col.updateOne(
    { id: projectId, owner_id: user.id },
    {
      $set: {
        id: projectId,
        owner_id: user.id,
        title: (body.title || "Untitled Project").slice(0, 80),
        files: body.files || [],
        messages: body.messages || [],
        updated_at: now,
      },
    },
    { upsert: true }
  );

  return NextResponse.json({ ok: true, id: projectId, updated_at: now });
}

export async function DELETE(req: NextRequest) {
  const supabase = await createServerSupabase();
  const userRes = supabase ? await supabase.auth.getUser() : null;
  const user = userRes?.data?.user || null;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Project id required" }, { status: 400 });
  }

  const db = await getMongoDb();
  if (db) {
    await db.collection("code_projects").deleteOne({ id, owner_id: user.id });
  }

  return NextResponse.json({ ok: true });
}
