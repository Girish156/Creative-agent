import { getSessionFromCookies } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase";
import { resolveUniqueHandle } from "@/lib/db-workflows";
import type { ProjectAssetMetadata, ProjectAssetType } from "@/lib/templates-types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const body = (await req.json()) as {
    handle?: string;
    assetType?: ProjectAssetType;
    metadata?: ProjectAssetMetadata;
  };

  const { data: existing, error: fetchErr } = await supabase
    .from("project_assets")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return Response.json({ error: "Asset not found." }, { status: 404 });
  }

  const current = existing as {
    project_id: string;
    user_id?: string | null;
    handle: string;
    asset_type: ProjectAssetType;
    metadata: Record<string, unknown>;
  };

  if (current.user_id && current.user_id !== session.id) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const nextHandle =
    body.handle && body.handle.trim() && body.handle.trim() !== current.handle
      ? await resolveUniqueHandle(supabase, current.project_id, body.handle.trim())
      : current.handle;

  const { data: updated, error: updateErr } = await supabase
    .from("project_assets")
    .update({
      handle: nextHandle,
      asset_type: body.assetType ?? current.asset_type,
      metadata: body.metadata ? { ...(current.metadata ?? {}), ...body.metadata } : current.metadata,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (updateErr || !updated) {
    return Response.json({ error: updateErr?.message ?? "Failed to update asset." }, { status: 500 });
  }

  const row = updated as {
    id: string;
    project_id: string;
    handle: string;
    asset_type: ProjectAssetType;
    storage_url: string;
    metadata: ProjectAssetMetadata;
    source_step_id: string | null;
    created_at: string;
  };

  return Response.json({
    asset: {
      id: row.id,
      projectId: row.project_id,
      handle: row.handle,
      assetType: row.asset_type,
      storageUrl: row.storage_url,
      metadata: row.metadata ?? {},
      sourceStepId: row.source_step_id,
      createdAt: row.created_at,
    },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { data: existing } = await supabase
    .from("project_assets")
    .select("user_id")
    .eq("id", id)
    .maybeSingle();

  if (existing && (existing as { user_id?: string | null }).user_id && (existing as { user_id?: string | null }).user_id !== session.id) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const { error } = await supabase.from("project_assets").delete().eq("id", id);
  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ ok: true });
}
