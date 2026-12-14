import { getSupabaseServerClient } from "@/lib/supabase";
import { listImageTemplates } from "@/lib/db-workflows";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category")?.trim();

  const data = await listImageTemplates();
  const templates =
    category && category !== "All"
      ? data.templates.filter((t) => t.category === category)
      : data.templates;

  return Response.json({
    templates,
    source: data.source,
    ...(data.error ? { warning: data.error } : {}),
  });
}

export async function POST(req: Request) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const body = (await req.json()) as {
    title?: string;
    category?: string;
    description?: string;
    promptTemplate?: string;
    variables?: unknown[];
    presetConfig?: Record<string, unknown>;
    tags?: string[];
  };

  const title = body.title?.trim();
  const promptTemplate = body.promptTemplate?.trim();
  if (!title || !promptTemplate) {
    return Response.json({ error: "Title and promptTemplate are required." }, { status: 400 });
  }

  const slug = `tpl-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}-${Date.now().toString(36)}`;
  const { data, error } = await supabase
    .from("agent_templates")
    .insert({
      slug,
      title,
      category: body.category?.trim() || "Scenes & Worlds",
      description: body.description?.trim() || "",
      prompt_template: promptTemplate,
      variables: Array.isArray(body.variables) ? body.variables : [],
      preset_config: body.presetConfig ?? {},
      tags: Array.isArray(body.tags) ? body.tags : [],
      badge: "Custom Image",
      is_system: false,
    })
    .select("*")
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ template: data }, { status: 201 });
}
