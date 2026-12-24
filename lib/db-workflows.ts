import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingUserIdColumnError, recordUserOwnedChatId } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase";
import {
  BUILTIN_AGENT_SKILLS,
  BUILTIN_IMAGE_TEMPLATES,
  sanitizeAssetHandle,
  type AgentSkill,
  type AgentTemplate,
  type MediaScope,
  type ProjectAsset,
  type ProjectAssetMetadata,
  type ProjectAssetType,
  type SkillDefaultConfig,
  type TemplateIconName,
  type WorkflowRunRecord,
  type WorkflowRunStatus,
  type WorkflowStepDef,
  type WorkflowStepRecord,
  type WorkflowStepStatus,
} from "@/lib/templates-types";

type AgentSkillRow = {
  id: string;
  slug: string;
  name: string;
  category: string;
  media_type?: MediaScope | null;
  description: string;
  preview_url?: string | null;
  icon: string | null;
  system_instruction: string;
  rules: unknown;
  workflow_steps: unknown;
  default_config: unknown;
  is_system: boolean;
  is_active: boolean;
  sort_order: number;
};

type AgentTemplateRow = {
  id: string;
  slug: string;
  title: string;
  category: string;
  media_type?: MediaScope | null;
  description: string | null;
  preview_url: string | null;
  tags: string[] | null;
  badge: string | null;
  gradient: string | null;
  icon: string | null;
  prompt_template: string;
  variables: unknown;
  preset_config: unknown;
  is_system: boolean;
  sort_order: number;
};

type ProjectAssetRow = {
  id: string;
  project_id: string;
  handle: string;
  asset_type: ProjectAssetType;
  storage_url: string;
  metadata: unknown;
  source_step_id: string | null;
  created_at: string;
};

type WorkflowRunRow = {
  id: string;
  project_id: string;
  turn_key: string | null;
  skill_id?: string | null;
  template_id: string | null;
  status: WorkflowRunStatus;
  resolved_inputs: unknown;
  current_step_index: number;
  created_at: string;
  updated_at: string;
};

type WorkflowStepRow = {
  id: string;
  run_id: string;
  step_index: number;
  step_key: string;
  title: string;
  status: WorkflowStepStatus;
  input_payload: unknown;
  output_payload: unknown;
  created_at: string;
  updated_at: string;
};

const BUILTIN_PREVIEW_BY_SLUG = new Map(
  BUILTIN_IMAGE_TEMPLATES.filter((t) => Boolean(t.previewUrl)).map((t) => [t.slug, t.previewUrl]),
);

const BUILTIN_SKILL_PREVIEW_BY_SLUG = new Map(
  BUILTIN_AGENT_SKILLS.filter((s) => Boolean(s.previewUrl)).map((s) => [s.slug, s.previewUrl]),
);

const BUILTIN_SKILL_MEDIA_BY_SLUG = new Map(
  BUILTIN_AGENT_SKILLS.map((s) => [s.slug, s.mediaType]),
);

const BUILTIN_TEMPLATE_MEDIA_BY_SLUG = new Map(
  BUILTIN_IMAGE_TEMPLATES.map((t) => [t.slug, t.mediaType]),
);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function mapSkillRow(row: AgentSkillRow): AgentSkill {
  const inferredMedia: MediaScope =
    row.media_type === "video" || row.media_type === "image"
      ? row.media_type
      : BUILTIN_SKILL_MEDIA_BY_SLUG.get(row.slug) ??
        (/video|ugc|story|social/i.test(row.category) ? "video" : "image");
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    mediaType: inferredMedia,
    description: row.description,
    previewUrl: row.preview_url || BUILTIN_SKILL_PREVIEW_BY_SLUG.get(row.slug) || null,
    icon: (row.icon as TemplateIconName) || "sparkles",
    systemInstruction: row.system_instruction,
    rules: Array.isArray(row.rules) ? row.rules.filter((r): r is string => typeof r === "string") : [],
    workflowSteps: Array.isArray(row.workflow_steps) ? (row.workflow_steps as WorkflowStepDef[]) : [],
    defaultConfig: isObj(row.default_config) ? (row.default_config as SkillDefaultConfig) : {},
    isSystem: row.is_system,
    isActive: row.is_active ?? true,
    sortOrder: row.sort_order ?? 0,
  };
}

function mapTemplateRow(row: AgentTemplateRow): AgentTemplate {
  const inferredMedia: MediaScope =
    row.media_type === "video" || row.media_type === "image"
      ? row.media_type
      : BUILTIN_TEMPLATE_MEDIA_BY_SLUG.get(row.slug) ??
        (/video|ugc|motion|reveal|reel|story/i.test(row.category) ? "video" : "image");
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    mediaType: inferredMedia,
    description: row.description || "",
    previewUrl: row.preview_url || BUILTIN_PREVIEW_BY_SLUG.get(row.slug) || null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    badge: row.badge || "Image",
    gradient: row.gradient || "from-indigo-950/90 via-sky-950/60 to-slate-950",
    icon: (row.icon as TemplateIconName) || "sparkles",
    promptTemplate: row.prompt_template,
    variables: Array.isArray(row.variables) ? (row.variables as AgentTemplate["variables"]) : [],
    presetConfig: isObj(row.preset_config) ? (row.preset_config as AgentTemplate["presetConfig"]) : {},
    isSystem: row.is_system,
    sortOrder: row.sort_order ?? 0,
  };
}

function mapAssetRow(row: ProjectAssetRow): ProjectAsset {
  return {
    id: row.id,
    projectId: row.project_id,
    handle: row.handle,
    assetType: row.asset_type,
    storageUrl: row.storage_url,
    metadata: isObj(row.metadata) ? (row.metadata as ProjectAssetMetadata) : {},
    sourceStepId: row.source_step_id,
    createdAt: row.created_at,
  };
}

function mapStepRow(row: WorkflowStepRow): WorkflowStepRecord {
  return {
    id: row.id,
    runId: row.run_id,
    stepIndex: row.step_index,
    stepKey: row.step_key,
    title: row.title,
    status: row.status,
    inputPayload: isObj(row.input_payload) ? row.input_payload : {},
    outputPayload: isObj(row.output_payload)
      ? (row.output_payload as WorkflowStepRecord["outputPayload"])
      : {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function ensureChatExists(
  supabase: SupabaseClient | null,
  projectId: string,
  titleHint?: string,
  userId?: string | null,
) {
  if (!supabase || !projectId.trim()) return;
  try {
    const { data: existing, error: selectErr } = await supabase
      .from("chats")
      .select("id, user_id")
      .eq("id", projectId)
      .maybeSingle();

    if (!selectErr && existing) {
      if (userId && !(existing as { user_id?: string | null }).user_id) {
        await supabase.from("chats").update({ user_id: userId }).eq("id", projectId).is("user_id", null);
      }
      if (userId && (!(existing as { user_id?: string | null }).user_id || (existing as { user_id?: string | null }).user_id === userId)) {
        await recordUserOwnedChatId(userId, projectId);
      }
      return;
    }

    if (selectErr && isMissingUserIdColumnError(selectErr)) {
      const { data: existingNoCol } = await supabase
        .from("chats")
        .select("id")
        .eq("id", projectId)
        .maybeSingle();
      if (!existingNoCol) {
        await supabase.from("chats").insert({
          id: projectId,
          title: titleHint?.trim() || "Untitled creation",
        });
      }
      if (userId && !existingNoCol) {
        await recordUserOwnedChatId(userId, projectId);
      }
      return;
    }

    if (!existing) {
      const { error: insertErr } = await supabase.from("chats").insert({
        id: projectId,
        user_id: userId ?? null,
        title: titleHint?.trim() || "Untitled creation",
      });
      if (insertErr && isMissingUserIdColumnError(insertErr)) {
        await supabase.from("chats").insert({
          id: projectId,
          title: titleHint?.trim() || "Untitled creation",
        });
      }
      if (userId) {
        await recordUserOwnedChatId(userId, projectId);
      }
    }
  } catch {
    // Non-fatal if DB unreachable or table missing
  }
}

export async function listAgentSkills(): Promise<{
  skills: AgentSkill[];
  source: "supabase" | "fallback";
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { skills: BUILTIN_AGENT_SKILLS, source: "fallback" };
  }

  try {
    const { data, error } = await supabase
      .from("agent_skills")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      return {
        skills: BUILTIN_AGENT_SKILLS,
        source: "fallback",
        error: error.message,
      };
    }

    const dbSkills = ((data ?? []) as AgentSkillRow[]).map(mapSkillRow);
    return {
      skills: dbSkills.length > 0 ? dbSkills : BUILTIN_AGENT_SKILLS,
      source: dbSkills.length > 0 ? "supabase" : "fallback",
    };
  } catch (err) {
    return {
      skills: BUILTIN_AGENT_SKILLS,
      source: "fallback",
      error: err instanceof Error ? err.message : "Database lookup failed",
    };
  }
}

export async function findSkillByIdOrSlug(skillIdOrSlug?: string | null): Promise<AgentSkill | null> {
  if (!skillIdOrSlug) return null;
  const { skills } = await listAgentSkills();
  return skills.find((s) => s.id === skillIdOrSlug || s.slug === skillIdOrSlug) ?? null;
}

export async function listImageTemplates(): Promise<{
  templates: AgentTemplate[];
  source: "supabase" | "fallback";
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { templates: BUILTIN_IMAGE_TEMPLATES, source: "fallback" };
  }

  try {
    const { data, error } = await supabase
      .from("agent_templates")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      return {
        templates: BUILTIN_IMAGE_TEMPLATES,
        source: "fallback",
        error: error.message,
      };
    }

    const dbTemplates = ((data ?? []) as AgentTemplateRow[]).map(mapTemplateRow);
    const dbSlugs = new Set(dbTemplates.map((t) => t.slug));
    const missingBuiltins = BUILTIN_IMAGE_TEMPLATES.filter((t) => !dbSlugs.has(t.slug));
    const mergedTemplates = [...dbTemplates, ...missingBuiltins].sort((a, b) => a.sortOrder - b.sortOrder);
    return {
      templates: mergedTemplates.length > 0 ? mergedTemplates : BUILTIN_IMAGE_TEMPLATES,
      source: dbTemplates.length > 0 ? "supabase" : "fallback",
    };
  } catch (err) {
    return {
      templates: BUILTIN_IMAGE_TEMPLATES,
      source: "fallback",
      error: err instanceof Error ? err.message : "Database lookup failed",
    };
  }
}

export async function findTemplateByIdOrSlug(templateIdOrSlug?: string | null): Promise<AgentTemplate | null> {
  if (!templateIdOrSlug) return null;
  const { templates } = await listImageTemplates();
  return templates.find((t) => t.id === templateIdOrSlug || t.slug === templateIdOrSlug) ?? null;
}

export async function listProjectAssets(projectId: string): Promise<ProjectAsset[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase || !projectId) return [];
  try {
    const { data, error } = await supabase
      .from("project_assets")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return (data as ProjectAssetRow[]).map(mapAssetRow);
  } catch {
    return [];
  }
}

export async function resolveUniqueHandle(
  supabase: SupabaseClient,
  projectId: string,
  desiredHandle: string,
): Promise<string> {
  const base = sanitizeAssetHandle(desiredHandle);
  const { data } = await supabase
    .from("project_assets")
    .select("handle")
    .eq("project_id", projectId);

  const existingLower = new Set(
    ((data ?? []) as Array<{ handle: string }>).map((r) => r.handle.toLowerCase()),
  );
  if (!existingLower.has(base.toLowerCase())) return base;

  for (let i = 2; i < 999; i++) {
    const candidate = `${base}_${i}`;
    if (!existingLower.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}_${Date.now().toString().slice(-4)}`;
}

export async function createProjectAsset(input: {
  projectId: string;
  userId?: string | null;
  handle: string;
  assetType: ProjectAssetType;
  storageUrl: string;
  metadata?: ProjectAssetMetadata;
  sourceStepId?: string | null;
  titleHint?: string;
}): Promise<ProjectAsset | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  await ensureChatExists(supabase, input.projectId, input.titleHint, input.userId);
  const handle = await resolveUniqueHandle(supabase, input.projectId, input.handle);

  const { data, error } = await supabase
    .from("project_assets")
    .insert({
      project_id: input.projectId,
      user_id: input.userId ?? null,
      handle,
      asset_type: input.assetType,
      storage_url: input.storageUrl,
      metadata: input.metadata ?? {},
      source_step_id: input.sourceStepId ?? null,
    })
    .select("*")
    .single();

  if (error || !data) return null;
  return mapAssetRow(data as ProjectAssetRow);
}

export async function createWorkflowRunWithSteps(input: {
  projectId: string;
  userId?: string | null;
  turnKey: string;
  skill?: AgentSkill | null;
  template: AgentTemplate | null;
  status: WorkflowRunStatus;
  resolvedInputs: Record<string, unknown>;
  stepDefs: WorkflowStepDef[];
}): Promise<WorkflowRunRecord> {
  const supabase = getSupabaseServerClient();
  const now = new Date().toISOString();

  let dbSkillId: string | null = input.skill?.id ?? null;
  let dbTemplateId: string | null = input.template?.id ?? null;

  if (supabase) {
    try {
      await ensureChatExists(
        supabase,
        input.projectId,
        String(input.resolvedInputs.message || "Workflow"),
        input.userId,
      );

      if (dbSkillId) {
        const { data: sk } = await supabase
          .from("agent_skills")
          .select("id")
          .eq("id", dbSkillId)
          .maybeSingle();
        if (!sk) dbSkillId = null;
      }

      if (dbTemplateId) {
        const { data: tpl } = await supabase
          .from("agent_templates")
          .select("id")
          .eq("id", dbTemplateId)
          .maybeSingle();
        if (!tpl) dbTemplateId = null;
      }

      let { data: runRow, error: runErr } = await supabase
        .from("agent_workflow_runs")
        .insert({
          project_id: input.projectId,
          user_id: input.userId ?? null,
          turn_key: input.turnKey,
          skill_id: dbSkillId,
          template_id: dbTemplateId,
          status: input.status,
          resolved_inputs: input.resolvedInputs,
          current_step_index: 0,
        })
        .select("*")
        .single();

      if (runErr && /skill_id/i.test(runErr.message ?? "")) {
        const retry = await supabase
          .from("agent_workflow_runs")
          .insert({
            project_id: input.projectId,
            user_id: input.userId ?? null,
            turn_key: input.turnKey,
            template_id: dbTemplateId,
            status: input.status,
            resolved_inputs: input.resolvedInputs,
            current_step_index: 0,
          })
          .select("*")
          .single();
        runRow = retry.data;
        runErr = retry.error;
      }

      if (!runErr && runRow) {
        const typedRun = runRow as WorkflowRunRow;
        const stepsPayload = input.stepDefs.map((s, idx) => ({
          run_id: typedRun.id,
          step_index: idx,
          step_key: s.key,
          title: s.label,
          status: idx === 0 ? "running" : "pending",
          input_payload: idx === 0 ? input.resolvedInputs : {},
          output_payload: {},
        }));

        const { data: stepRows } = await supabase
          .from("agent_workflow_steps")
          .insert(stepsPayload)
          .select("*")
          .order("step_index", { ascending: true });

        return {
          id: typedRun.id,
          projectId: typedRun.project_id,
          turnKey: typedRun.turn_key,
          skillId: input.skill?.id ?? typedRun.skill_id ?? null,
          skillName: input.skill?.name ?? null,
          templateId: input.template?.id ?? null,
          templateTitle: input.template?.title ?? null,
          status: typedRun.status,
          resolvedInputs: input.resolvedInputs,
          currentStepIndex: typedRun.current_step_index,
          steps: ((stepRows ?? []) as WorkflowStepRow[]).map(mapStepRow),
          createdAt: typedRun.created_at,
          updatedAt: typedRun.updated_at,
        };
      }
    } catch {
      // Fall through to in-memory record if DB tables are not yet migrated
    }
  }

  const fallbackRunId = crypto.randomUUID();
  return {
    id: fallbackRunId,
    projectId: input.projectId,
    turnKey: input.turnKey,
    skillId: input.skill?.id ?? null,
    skillName: input.skill?.name ?? null,
    templateId: input.template?.id ?? null,
    templateTitle: input.template?.title ?? null,
    status: input.status,
    resolvedInputs: input.resolvedInputs,
    currentStepIndex: 0,
    steps: input.stepDefs.map((s, idx) => ({
      id: crypto.randomUUID(),
      runId: fallbackRunId,
      stepIndex: idx,
      stepKey: s.key,
      title: s.label,
      status: idx === 0 ? "running" : "pending",
      inputPayload: idx === 0 ? input.resolvedInputs : {},
      outputPayload: {},
      createdAt: now,
      updatedAt: now,
    })),
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateWorkflowRunStatus(
  run: WorkflowRunRecord,
  patch: {
    status?: WorkflowRunStatus;
    currentStepIndex?: number;
    resolvedInputs?: Record<string, unknown>;
  },
): Promise<WorkflowRunRecord> {
  const next: WorkflowRunRecord = {
    ...run,
    status: patch.status ?? run.status,
    currentStepIndex: patch.currentStepIndex ?? run.currentStepIndex,
    resolvedInputs: patch.resolvedInputs ?? run.resolvedInputs,
    updatedAt: new Date().toISOString(),
  };

  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      await supabase
        .from("agent_workflow_runs")
        .update({
          status: next.status,
          current_step_index: next.currentStepIndex,
          resolved_inputs: next.resolvedInputs,
          updated_at: next.updatedAt,
        })
        .eq("id", next.id);
    } catch {
      // Ignore if fallback in-memory run
    }
  }
  return next;
}

export async function updateWorkflowStepState(
  run: WorkflowRunRecord,
  stepId: string,
  patch: {
    status?: WorkflowStepStatus;
    inputPayload?: Record<string, unknown>;
    outputPayload?: WorkflowStepRecord["outputPayload"];
  },
): Promise<WorkflowStepRecord | null> {
  const idx = run.steps.findIndex((s) => s.id === stepId);
  if (idx === -1) return null;

  const updated: WorkflowStepRecord = {
    ...run.steps[idx],
    status: patch.status ?? run.steps[idx].status,
    inputPayload: patch.inputPayload ?? run.steps[idx].inputPayload,
    outputPayload: patch.outputPayload ?? run.steps[idx].outputPayload,
    updatedAt: new Date().toISOString(),
  };
  run.steps[idx] = updated;

  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      await supabase
        .from("agent_workflow_steps")
        .update({
          status: updated.status,
          input_payload: updated.inputPayload,
          output_payload: updated.outputPayload,
          updated_at: updated.updatedAt,
        })
        .eq("id", updated.id);
    } catch {
      // Ignore if fallback in-memory run
    }
  }

  return updated;
}

export async function loadWorkflowRunByStepOrId(params: {
  runId?: string;
  stepId?: string;
  projectId?: string;
  turnKey?: string;
}): Promise<WorkflowRunRecord | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  try {
    let targetRunId = params.runId;
    if (!targetRunId && params.stepId) {
      const { data: stepRow } = await supabase
        .from("agent_workflow_steps")
        .select("run_id")
        .eq("id", params.stepId)
        .maybeSingle();
      targetRunId = (stepRow as { run_id?: string } | null)?.run_id;
    }
    if (!targetRunId && params.turnKey) {
      let query = supabase
        .from("agent_workflow_runs")
        .select("id")
        .eq("turn_key", params.turnKey);
      if (params.projectId) query = query.eq("project_id", params.projectId);
      const { data: runByTurn } = await query
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      targetRunId = (runByTurn as { id?: string } | null)?.id;
    }
    if (!targetRunId) return null;

    const [{ data: runRow }, { data: stepRows }, { templates }, { skills }] = await Promise.all([
      supabase.from("agent_workflow_runs").select("*").eq("id", targetRunId).maybeSingle(),
      supabase
        .from("agent_workflow_steps")
        .select("*")
        .eq("run_id", targetRunId)
        .order("step_index", { ascending: true }),
      listImageTemplates(),
      listAgentSkills(),
    ]);

    if (!runRow) return null;
    const typedRun = runRow as WorkflowRunRow;
    const resolvedInputs = isObj(typedRun.resolved_inputs) ? typedRun.resolved_inputs : {};
    const resolvedSkillRef =
      typedRun.skill_id ??
      (typeof resolvedInputs.skillId === "string" ? resolvedInputs.skillId : null);
    const skill = resolvedSkillRef ? skills.find((s) => s.id === resolvedSkillRef || s.slug === resolvedSkillRef) : null;
    const template = typedRun.template_id ? templates.find((t) => t.id === typedRun.template_id) : null;

    return {
      id: typedRun.id,
      projectId: typedRun.project_id,
      turnKey: typedRun.turn_key,
      skillId: resolvedSkillRef ?? null,
      skillName: skill?.name ?? (typeof resolvedInputs.skillName === "string" ? resolvedInputs.skillName : null),
      templateId: typedRun.template_id,
      templateTitle: template?.title ?? null,
      status: typedRun.status,
      resolvedInputs,
      currentStepIndex: typedRun.current_step_index,
      steps: ((stepRows ?? []) as WorkflowStepRow[]).map(mapStepRow),
      createdAt: typedRun.created_at,
      updatedAt: typedRun.updated_at,
    };
  } catch {
    return null;
  }
}

export async function listWorkflowRunsForProject(projectId: string): Promise<WorkflowRunRecord[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase || !projectId) return [];

  try {
    const [{ data: runRows, error }, { templates }, { skills }] = await Promise.all([
      supabase
        .from("agent_workflow_runs")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: true }),
      listImageTemplates(),
      listAgentSkills(),
    ]);

    if (error || !runRows || runRows.length === 0) return [];

    const typedRuns = runRows as WorkflowRunRow[];
    const runIds = typedRuns.map((r) => r.id);

    const { data: stepRows } = await supabase
      .from("agent_workflow_steps")
      .select("*")
      .in("run_id", runIds)
      .order("step_index", { ascending: true });

    const stepsByRun = new Map<string, WorkflowStepRecord[]>();
    for (const s of (stepRows ?? []) as WorkflowStepRow[]) {
      const list = stepsByRun.get(s.run_id) ?? [];
      list.push(mapStepRow(s));
      stepsByRun.set(s.run_id, list);
    }

    return typedRuns.map((r) => {
      const resolvedInputs = isObj(r.resolved_inputs) ? r.resolved_inputs : {};
      const resolvedSkillRef =
        r.skill_id ??
        (typeof resolvedInputs.skillId === "string" ? resolvedInputs.skillId : null);
      const skill = resolvedSkillRef ? skills.find((s) => s.id === resolvedSkillRef || s.slug === resolvedSkillRef) : null;
      const template = r.template_id ? templates.find((t) => t.id === r.template_id) : null;
      return {
        id: r.id,
        projectId: r.project_id,
        turnKey: r.turn_key,
        skillId: resolvedSkillRef ?? null,
        skillName: skill?.name ?? (typeof resolvedInputs.skillName === "string" ? resolvedInputs.skillName : null),
        templateId: r.template_id,
        templateTitle: template?.title ?? null,
        status: r.status,
        resolvedInputs,
        currentStepIndex: r.current_step_index,
        steps: stepsByRun.get(r.id) ?? [],
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
  } catch {
    return [];
  }
}

export async function loadTurnSnapshotFromDb(turnKey?: string | null): Promise<{
  key: string;
  chatId: string;
  snap: Record<string, unknown> | null;
  error: string | null;
} | null> {
  const cleanKey = turnKey?.trim();
  if (!cleanKey) return null;
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("chat_turns")
      .select("key, chat_id, snap, error")
      .eq("key", cleanKey)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as {
      key: string;
      chat_id: string;
      snap: Record<string, unknown> | null;
      error: string | null;
    };
    return {
      key: row.key,
      chatId: row.chat_id,
      snap: isObj(row.snap) ? row.snap : null,
      error: row.error ?? null,
    };
  } catch {
    return null;
  }
}

export async function persistTurnSnapshotToDb(params: {
  chatId?: string | null;
  turnKey?: string | null;
  userId?: string | null;
  prompt?: string | null;
  conversationId?: string | null;
  snap?: unknown;
  error?: string | null;
}): Promise<void> {
  const chatId = params.chatId?.trim();
  const turnKey = params.turnKey?.trim();
  if (!chatId || !turnKey) return;
  const supabase = getSupabaseServerClient();
  if (!supabase) return;

  try {
    const nowIso = new Date().toISOString();
    await ensureChatExists(supabase, chatId, params.prompt ?? undefined, params.userId);

    const chatUpdate: Record<string, unknown> = { updated_at: nowIso };
    if (params.conversationId) {
      chatUpdate.conversation_id = params.conversationId;
    }
    await supabase.from("chats").update(chatUpdate).eq("id", chatId);

    const { data: existingTurn } = await supabase
      .from("chat_turns")
      .select("key")
      .eq("key", turnKey)
      .maybeSingle();

    if (existingTurn) {
      const patch: Record<string, unknown> = { updated_at: nowIso };
      if (params.snap !== undefined) patch.snap = params.snap;
      if (params.error !== undefined) patch.error = params.error;
      await supabase.from("chat_turns").update(patch).eq("key", turnKey);
    } else {
      const { count } = await supabase
        .from("chat_turns")
        .select("key", { count: "exact", head: true })
        .eq("chat_id", chatId);

      await supabase.from("chat_turns").insert({
        key: turnKey,
        chat_id: chatId,
        position: typeof count === "number" ? count : 0,
        prompt: params.prompt?.trim() || "Creative request",
        snap: params.snap ?? null,
        error: params.error ?? null,
        updated_at: nowIso,
      });
    }
  } catch {
    // Non-fatal background sync guard
  }
}

export async function markRunAndTurnCancelled(params: {
  projectId?: string | null;
  turnKey?: string | null;
  runId?: string | null;
}): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return;

  try {
    const activeRun = await loadWorkflowRunByStepOrId({
      runId: params.runId ?? undefined,
      projectId: params.projectId ?? undefined,
      turnKey: params.turnKey ?? undefined,
    });
    if (activeRun && activeRun.status !== "completed") {
      await updateWorkflowRunStatus(activeRun, { status: "failed" });
      for (const step of activeRun.steps) {
        if (step.status === "running" || step.status === "needs_revision") {
          await updateWorkflowStepState(activeRun, step.id, {
            status: "failed",
            outputPayload: {
              ...(step.outputPayload ?? {}),
              summary: "Generation stopped by user",
            },
          });
        }
      }
    }

    if (params.turnKey) {
      const existing = await loadTurnSnapshotFromDb(params.turnKey);
      const nextSnap = existing?.snap
        ? { ...existing.snap, status: "cancelled", phase: "finished" }
        : undefined;
      await persistTurnSnapshotToDb({
        chatId: params.projectId ?? existing?.chatId,
        turnKey: params.turnKey,
        snap: nextSnap,
        error: "Generation stopped by user.",
      });
    }
  } catch {
    // Ignore cancellation persistence failure
  }
}
