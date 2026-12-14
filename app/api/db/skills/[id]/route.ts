import { getSupabaseServerClient } from "@/lib/supabase";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, ok: false }, { status: 200 });
  }

  try {
    const { error } = await supabase.from("saved_skills").delete().eq("id", id);
    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
    return Response.json({ configured: true, ok: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to delete skill." },
      { status: 500 },
    );
  }
}
