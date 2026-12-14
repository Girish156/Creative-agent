import { getSupabaseServerClient, type SavedSkillRow } from "@/lib/supabase";
import type { CatalogIcon, SkillItem } from "@/lib/catalog";

type SkillPayload = Partial<SkillItem>;

export async function GET() {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, skills: [] });
  }

  try {
    const { data, error } = await supabase
      .from("saved_skills")
      .select("id, title, category, description, badge, prompt_prefix, starter_prompt, gradient, icon, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      return Response.json({ configured: true, skills: [], error: error.message }, { status: 500 });
    }

    const skills: SkillItem[] = ((data ?? []) as SavedSkillRow[]).map((s) => ({
      id: s.id,
      title: s.title,
      category: s.category,
      description: s.description,
      badge: s.badge || "Saved",
      promptPrefix: s.prompt_prefix,
      starterPrompt: s.starter_prompt,
      gradient: s.gradient || "from-teal-950/90 via-cyan-950/70 to-slate-950",
      icon: (s.icon as CatalogIcon) || "sparkles",
      isCustom: true,
    }));

    return Response.json({ configured: true, skills });
  } catch (err) {
    return Response.json(
      { configured: true, skills: [], error: err instanceof Error ? err.message : "Failed to load skills." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, ok: false }, { status: 200 });
  }

  try {
    const body = (await req.json()) as SkillPayload;
    const id = typeof body.id === "string" && body.id.trim() ? body.id.trim() : `custom-${crypto.randomUUID()}`;
    const promptText = (body.starterPrompt ?? body.promptPrefix ?? "").trim();
    if (!promptText) {
      return Response.json({ error: "Skill prompt is required." }, { status: 400 });
    }

    const { error } = await supabase.from("saved_skills").upsert(
      {
        id,
        title: (body.title ?? "").trim() || "Custom Recipe",
        category: (body.category ?? "").trim() || "Creative Tools",
        description: (body.description ?? "").trim() || promptText,
        badge: (body.badge ?? "").trim() || "Saved",
        prompt_prefix: (body.promptPrefix ?? "").trim() || promptText,
        starter_prompt: promptText,
        gradient: body.gradient || "from-teal-950/90 via-cyan-950/70 to-slate-950",
        icon: body.icon || "sparkles",
      },
      { onConflict: "id" },
    );

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
    return Response.json({ configured: true, ok: true, id });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to save skill." },
      { status: 500 },
    );
  }
}
