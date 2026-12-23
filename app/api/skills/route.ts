import { getSessionFromCookies } from "@/lib/auth";
import { listAgentSkills } from "@/lib/db-workflows";
import { getSupabaseServerClient } from "@/lib/supabase";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category")?.trim();
  const mediaType = searchParams.get("mediaType")?.trim();

  const data = await listAgentSkills();
  let skills = data.skills;
  if (mediaType === "image" || mediaType === "video") {
    skills = skills.filter((s) => s.mediaType === mediaType);
  }
  if (category && category !== "All") {
    skills = skills.filter((s) => s.category === category);
  }

  return Response.json({
    skills,
    source: data.source,
    ...(data.error ? { warning: data.error } : {}),
  });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const body = (await req.json()) as {
    name?: string;
    category?: string;
    mediaType?: "image" | "video";
    description?: string;
    systemInstruction?: string;
    rules?: string[];
    defaultConfig?: Record<string, unknown>;
  };

  const name = body.name?.trim();
  const systemInstruction = body.systemInstruction?.trim();
  const mediaType = body.mediaType === "video" ? "video" : "image";
  const rules = Array.isArray(body.rules)
    ? body.rules.map((r) => String(r).trim()).filter(Boolean)
    : [];

  if (!name || (!systemInstruction && rules.length === 0)) {
    return Response.json(
      { error: "Skill name and systemInstruction or rules are required." },
      { status: 400 },
    );
  }

  const slug = `skill-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}-${Date.now().toString(36)}`;
  const { data, error } = await supabase
    .from("agent_skills")
    .insert({
      slug,
      name,
      category: body.category?.trim() || (mediaType === "video" ? "Social Content" : "Product & E-Commerce"),
      media_type: mediaType,
      description: body.description?.trim() || rules[0] || "Custom skill rules",
      system_instruction: systemInstruction || rules.join(" "),
      rules,
      default_config: body.defaultConfig ?? {},
      is_system: false,
      created_by: session.id,
      is_active: true,
    })
    .select("*")
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ skill: data }, { status: 201 });
}
