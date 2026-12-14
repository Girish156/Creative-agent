import { listWorkflowRunsForProject } from "@/lib/db-workflows";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId")?.trim();
  if (!projectId) {
    return Response.json({ error: "projectId is required." }, { status: 400 });
  }
  const runs = await listWorkflowRunsForProject(projectId);
  return Response.json({ runs });
}
