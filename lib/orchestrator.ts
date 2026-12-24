import type { AgentInputContent, AgentResponseView } from "@fal-ai/client";
import { fal, toSnapshot, type Snapshot, type SnapshotArtifactFile } from "@/lib/fal";
import { deductUserCredits } from "@/lib/auth";
import { computeActualGenerationCredits, type GeneratedMediaSpec } from "@/lib/pricing";
import {
  DEFAULT_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
  describeModelLabel,
  editModelFor,
  imageToVideoModelFor,
  modelSupportsEdit,
} from "@/lib/models";
import {
  createProjectAsset,
  createWorkflowRunWithSteps,
  findSkillByIdOrSlug,
  findTemplateByIdOrSlug,
  listProjectAssets,
  loadWorkflowRunByStepOrId,
  persistTurnSnapshotToDb,
  updateWorkflowRunStatus,
  updateWorkflowStepState,
} from "@/lib/db-workflows";
import {
  persistRemoteMediaUrlToDb,
  resolveAndValidateSourceMediaAsset,
  type MediaMode,
} from "@/lib/media-storage";
import type { AttachmentRole } from "@/lib/catalog";
import {
  extractMentionHandles,
  interpolateTemplate,
  sanitizeAssetHandle,
  type AgentSkill,
  type AgentTemplate,
  type ProjectAsset,
  type ProjectAssetType,
  type WorkflowRunRecord,
  type WorkflowStepDef,
  type WorkflowStreamEvent,
} from "@/lib/templates-types";

export type AttachmentPayload = {
  url: string;
  falUrl?: string;
  mediaId?: string;
  kind: "image" | "video" | "url";
  role?: AttachmentRole;
  name?: string;
  mime?: string;
};

export type OrchestrateRequest = {
  kind?: "message";
  projectId?: string;
  turnKey?: string;
  message?: string;
  prompt?: string;
  conversationId?: string;
  skillId?: string | null;
  templateId?: string | null;
  templateVariables?: Record<string, string>;
  mentionedAssetIds?: string[];
  reviseStepId?: string;
  existingRunId?: string;
  clarificationAnswers?: Record<string, string>;
  attachment?: AttachmentPayload;
  imageUrl?: string;
  model?: string;
  videoModel?: string;
  userId?: string;
  userEmail?: string;
};

function defaultStepDefs(template: AgentTemplate | null, skill?: AgentSkill | null): WorkflowStepDef[] {
  if (skill && Array.isArray(skill.workflowSteps) && skill.workflowSteps.length > 0) {
    return skill.workflowSteps;
  }
  if (template) {
    if (template.mediaType === "video") {
      return [
        { key: "clarify", label: "Confirm Inputs", kind: "clarify" },
        { key: "plan", label: "Motion Direction", kind: "plan" },
        { key: "generate", label: "Generate Video", kind: "generate" },
        { key: "assemble", label: "Save Clip", kind: "assemble" },
      ];
    }
    return [
      { key: "clarify", label: "Confirm Inputs", kind: "clarify" },
      { key: "plan", label: "Image Direction", kind: "plan" },
      { key: "generate", label: "Generate Image", kind: "generate" },
      { key: "assemble", label: "Save Asset", kind: "assemble" },
    ];
  }
  return [
    { key: "clarify", label: "Confirm Brief", kind: "clarify" },
    { key: "plan", label: "Visual Plan", kind: "plan" },
    { key: "generate", label: "Generate Media", kind: "generate" },
    { key: "assemble", label: "Save Asset", kind: "assemble" },
  ];
}

function buildAssetsContextBlock(assets: ProjectAsset[]): string {
  if (assets.length === 0) return "";
  const lines = assets.map((a) => {
    const metaParts: string[] = [];
    if (a.metadata?.description) metaParts.push(`description="${String(a.metadata.description)}"`);
    if (a.metadata?.prompt) metaParts.push(`prompt="${String(a.metadata.prompt)}"`);
    if (a.metadata?.dimensions) metaParts.push(`dimensions=${String(a.metadata.dimensions)}`);
    return `- @${a.handle} (type=${a.assetType}, url=${a.storageUrl}${metaParts.length ? `, ${metaParts.join(", ")}` : ""})`;
  });
  return `[PROJECT ASSETS FOR CONTINUITY]\nMaintain strict visual/character/product consistency with these referenced project assets:\n${lines.join("\n")}`;
}

function buildDirectorPrompt(params: {
  userMessage: string;
  skill?: AgentSkill | null;
  template: AgentTemplate | null;
  mode?: MediaMode;
  attachmentKind?: "image" | "video" | "url";
  clarificationAnswers?: Record<string, string>;
  mentionedAssets: ProjectAsset[];
  model: string;
  hasImageInput: boolean;
  revisionContext?: {
    targetStepTitle: string;
    targetStepKey: string;
    priorOutputsText: string;
  };
}): string {
  const sections: string[] = [];

  if (params.skill) {
    sections.push(`[ACTIVE SKILL RULESET: ${params.skill.name} (${params.skill.category})]`);
    sections.push(`System Direction: ${params.skill.systemInstruction}`);
    if (params.skill.rules.length > 0) {
      sections.push(
        `[MANDATORY SKILL RULES — FOLLOW STRICTLY]\n${params.skill.rules.map((r, idx) => `${idx + 1}. ${r}`).join("\n")}`,
      );
    }
    const cfgEntries = Object.entries(params.skill.defaultConfig ?? {}).filter(
      ([, v]) => typeof v === "string" && v.trim().length > 0,
    );
    if (cfgEntries.length > 0) {
      sections.push(
        `Skill creative defaults (unless overridden by user): ${cfgEntries.map(([k, v]) => `${k}=${String(v)}`).join(", ")}`,
      );
    }
  }

  if (params.template) {
    const isVideoTpl = params.template.mediaType === "video";
    sections.push(
      `[${isVideoTpl ? "VIDEO TEMPLATE" : "IMAGE TEMPLATE"}: ${params.template.title} (${params.template.category})]`,
    );
    sections.push(
      isVideoTpl
        ? "Generate a crisp, cinematic VIDEO (not a static image) matching this template's camera movement, motion pacing, aesthetic, and aspect ratio."
        : "Generate a crisp, high-craft still image (not a video) matching this template's composition, aesthetic, and aspect ratio.",
    );
    const p = params.template.presetConfig;
    const pHints: string[] = [];
    if (p.aspectRatio) pHints.push(`aspect_ratio=${p.aspectRatio}`);
    if (p.style) pHints.push(`style=${p.style}`);
    if (pHints.length > 0) sections.push(`Template config: ${pHints.join(", ")}`);
  }

  if (params.mode === "edit") {
    sections.push(
      `[EDIT MODE]\nDirectly edit the attached ${params.attachmentKind || "image"} according to the user's instructions while preserving unaltered subject identity, framing, and details.`,
    );
  } else if (params.mode === "reference" && params.attachmentKind) {
    sections.push(
      `[REFERENCE MODE]\nUse the attached ${params.attachmentKind} as visual style, composition, or subject reference for a fresh generation.`,
    );
  }

  if (params.clarificationAnswers && Object.keys(params.clarificationAnswers).length > 0) {
    const pairs = Object.entries(params.clarificationAnswers)
      .filter(([, v]) => Boolean(v?.trim()))
      .map(([k, v]) => `- ${k}: ${v.trim()}`);
    if (pairs.length > 0) {
      sections.push(`[USER CLARIFICATION DETAILS]\n${pairs.join("\n")}`);
    }
  }

  const assetsBlock = buildAssetsContextBlock(params.mentionedAssets);
  if (assetsBlock) sections.push(assetsBlock);

  if (params.revisionContext) {
    sections.push(
      `[SINGLE-STEP REVISION MODE]\nYou are revising ONLY the step "${params.revisionContext.targetStepTitle}" (${params.revisionContext.targetStepKey}). Preserve all other established characters, products, and composition choices.\nPrior context:\n${params.revisionContext.priorOutputsText || "None"}`,
    );
  }

  sections.push(`[USER REQUEST]\n${params.userMessage}`);

  if (params.hasImageInput) {
    sections.push(`(Use ${editModelFor(params.model)} when editing or restyling attached reference images.)`);
  }

  return sections.join("\n\n");
}

function buildAgentContent(params: {
  directorPrompt: string;
  attachment?: AttachmentPayload;
  mentionedAssets: ProjectAsset[];
}): AgentInputContent[] {
  const content: AgentInputContent[] = [{ type: "input_text", text: params.directorPrompt }];
  const attachedUrls = new Set<string>();

  const attachmentPublicUrl = params.attachment?.falUrl || params.attachment?.url || "";
  if (params.attachment?.kind === "image" && /^https?:\/\//i.test(attachmentPublicUrl)) {
    content.push({ type: "input_image", image_url: attachmentPublicUrl });
    attachedUrls.add(attachmentPublicUrl);
  } else if (params.attachment?.kind === "video" && /^https?:\/\//i.test(attachmentPublicUrl)) {
    content.push({
      type: "input_file",
      file_url: attachmentPublicUrl,
      mime_type: params.attachment.mime || "video/mp4",
    });
    attachedUrls.add(attachmentPublicUrl);
  } else if (params.attachment?.kind === "url") {
    const isDirectImg = /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(params.attachment.url);
    if (isDirectImg) {
      content.push({ type: "input_image", image_url: params.attachment.url });
      attachedUrls.add(params.attachment.url);
    }
  }

  for (const asset of params.mentionedAssets) {
    const candidateUrl =
      typeof asset.metadata?.falUrl === "string" && /^https?:\/\//i.test(asset.metadata.falUrl)
        ? asset.metadata.falUrl
        : /^https?:\/\//i.test(asset.storageUrl)
          ? asset.storageUrl
          : "";
    if (!candidateUrl || attachedUrls.has(candidateUrl)) {
      continue;
    }
    if (asset.assetType === "image" || asset.assetType === "character" || asset.assetType === "product") {
      content.push({ type: "input_image", image_url: candidateUrl });
      attachedUrls.add(candidateUrl);
    } else if (asset.assetType === "video") {
      content.push({
        type: "input_file",
        file_url: candidateUrl,
        mime_type: (typeof asset.metadata?.mime === "string" && asset.metadata.mime) || "video/mp4",
      });
      attachedUrls.add(candidateUrl);
    }
  }

  return content;
}

export async function registerGeneratedArtifactsAsAssets(params: {
  projectId: string;
  userId?: string | null;
  turnKey?: string | null;
  sourceStepId: string | null;
  artifacts: Snapshot["artifacts"];
  promptText: string;
  templateSlug?: string | null;
  mode?: MediaMode;
  sourceAssetId?: string | null;
  sourceUrl?: string | null;
  titleHint?: string;
}): Promise<{
  assets: ProjectAsset[];
  persistedArtifacts: Snapshot["artifacts"];
  mediaSpecs: GeneratedMediaSpec[];
}> {
  const created: ProjectAsset[] = [];
  const persistedArtifacts: Snapshot["artifacts"] = [];
  const mediaSpecs: GeneratedMediaSpec[] = [];
  const persistedMode: MediaMode =
    params.mode === "edit" || params.mode === "reference" ? params.mode : "generate";
  const persistedSourceId = persistedMode === "edit" ? (params.sourceAssetId ?? null) : null;
  const persistedSourceUrl = persistedMode === "edit" && persistedSourceId ? (params.sourceUrl ?? null) : null;
  let seq = 1;

  for (const art of params.artifacts) {
    const nextFiles: SnapshotArtifactFile[] = [];
    for (const file of art.files ?? []) {
      const kind = art.mediaType ?? file.mime?.split("/")[0] ?? "image";
      const assetType: ProjectAssetType =
        kind === "video" ? "video" : kind === "audio" ? "audio" : "image";
      const mediaType =
        assetType === "video" ? "video" : assetType === "audio" ? "audio" : "image";

      const basePrefix =
        assetType === "video"
          ? "Clip"
          : assetType === "audio"
            ? "Audio"
            : params.templateSlug?.includes("portrait")
              ? "Portrait"
              : params.templateSlug?.includes("logo")
                ? "Logo"
                : params.templateSlug?.includes("product")
                  ? "ProductShot"
                  : "Image";

      const stored = await persistRemoteMediaUrlToDb({
        url: file.url,
        projectId: params.projectId,
        userId: params.userId,
        turnKey: params.turnKey ?? null,
        source: "generated",
        mode: persistedMode,
        sourceAssetId: persistedSourceId,
        mediaType,
        mimeType: file.mime || (mediaType === "video" ? "video/mp4" : "image/png"),
        fileName: `${basePrefix}${seq}`,
      });

      mediaSpecs.push({
        mediaType,
        width: stored.width ?? art.width,
        height: stored.height ?? art.height,
        durationSeconds: stored.durationSeconds ?? art.durationSeconds,
      });

      const resolvedUrl = stored.dbUrl || file.url;
      nextFiles.push({
        url: resolvedUrl,
        mime: file.mime,
        mediaId: stored.id,
        falUrl: file.url,
        mode: stored.mode,
        sourceAssetId: stored.sourceAssetId,
        sourceUrl: persistedSourceUrl,
      });

      const asset = await createProjectAsset({
        projectId: params.projectId,
        userId: params.userId,
        handle: `${basePrefix}${seq}`,
        assetType,
        storageUrl: resolvedUrl,
        metadata: {
          prompt: params.promptText.slice(0, 500),
          mime: file.mime,
          origin: "generated",
          templateSlug: params.templateSlug ?? undefined,
          mediaId: stored.id,
          falUrl: file.url,
          storedInDb: stored.storedInDb,
          mode: stored.mode,
          sourceAssetId: stored.sourceAssetId,
        },
        sourceStepId: params.sourceStepId,
        titleHint: params.titleHint,
      });
      if (asset) created.push(asset);
      seq += 1;
    }
    persistedArtifacts.push({
      ...art,
      files: nextFiles,
    });
  }

  return { assets: created, persistedArtifacts, mediaSpecs };
}

const settledResponseIds = new Set<string>();

export async function settleGeneratedCredits(params: {
  userId?: string;
  userEmail?: string;
  snapshot: Snapshot;
  mediaSpecs: GeneratedMediaSpec[];
  requestedImageModel?: string;
  requestedVideoModel?: string;
  prompt?: string;
  send: (event: WorkflowStreamEvent) => void;
}) {
  if (!params.userId || params.mediaSpecs.length === 0) return;
  if (params.snapshot.id && settledResponseIds.has(params.snapshot.id)) return;
  if (params.snapshot.id) {
    settledResponseIds.add(params.snapshot.id);
    if (settledResponseIds.size > 500) {
      const oldest = settledResponseIds.values().next().value;
      if (oldest) settledResponseIds.delete(oldest);
    }
  }

  const operationNames = params.snapshot.operations
    .filter((o) => o.status === "completed" || Boolean(o.name))
    .map((o) => o.name);

  const charge = computeActualGenerationCredits({
    artifacts: params.mediaSpecs,
    operationNames,
    requestedImageModel: params.requestedImageModel,
    requestedVideoModel: params.requestedVideoModel,
    prompt: params.prompt,
  });

  if (charge.credits <= 0) return;

  const res = await deductUserCredits({
    userId: params.userId,
    email: params.userEmail,
    amount: charge.credits,
    modelName: charge.rate.name,
    detail: charge.breakdown,
    responseId: params.snapshot.id,
  });

  params.send({
    type: "credits_updated",
    credits: res.balance,
    deducted: res.deducted,
    modelName: charge.rate.name,
    breakdown: charge.breakdown,
  });
}

export async function advanceWorkflowProgress(params: {
  run: WorkflowRunRecord;
  snapshot: Snapshot;
  model?: string;
  state: { planCompleted: boolean; generateStarted: boolean };
  send: (event: WorkflowStreamEvent) => void;
}): Promise<WorkflowRunRecord> {
  let run = params.run;
  const planStep = run.steps.find((s) => s.stepKey === "plan") ?? run.steps[1];
  const generateStep = run.steps.find((s) => s.stepKey === "generate") ?? run.steps[2];

  if (!params.state.planCompleted && (params.snapshot.operations.length > 0 || params.snapshot.artifacts.length > 0)) {
    params.state.planCompleted = true;
    if (planStep && planStep.status !== "completed") {
      const completedPlan = await updateWorkflowStepState(run, planStep.id, {
        status: "completed",
        outputPayload: {
          summary: "Visual direction & prompt prepared",
          text: params.snapshot.text || "Prepared visual direction and started media generation.",
        },
      });
      if (completedPlan) params.send({ type: "step_completed", runId: run.id, step: completedPlan });
    }
    if (generateStep && !params.state.generateStarted) {
      params.state.generateStarted = true;
      run = await updateWorkflowRunStatus(run, { currentStepIndex: generateStep.stepIndex });
      const startedGen = await updateWorkflowStepState(run, generateStep.id, {
        status: "running",
        inputPayload: { ...(generateStep.inputPayload ?? {}), model: params.model },
      });
      if (startedGen) params.send({ type: "step_started", runId: run.id, step: startedGen });
    }
  }
  return run;
}

export async function finalizeWorkflowStream(params: {
  run: WorkflowRunRecord;
  lastSnap: Snapshot | undefined;
  lastPhase?: string;
  projectId: string;
  turnKey: string;
  promptText: string;
  templateSlug?: string | null;
  requestedImageModel?: string;
  requestedVideoModel?: string;
  userId?: string;
  userEmail?: string;
  progressState: { planCompleted: boolean; generateStarted: boolean };
  send: (event: WorkflowStreamEvent) => void;
}): Promise<Snapshot | undefined> {
  let run = params.run;
  let lastSnap = params.lastSnap;
  const planStep = run.steps.find((s) => s.stepKey === "plan") ?? run.steps[1];
  const generateStep = run.steps.find((s) => s.stepKey === "generate") ?? run.steps[2];
  const assembleStep = run.steps.find((s) => s.stepKey === "assemble") ?? run.steps[3];

  if (params.lastPhase === "waiting_for_input") {
    run = await updateWorkflowRunStatus(run, { status: "clarifying" });
    await persistTurnSnapshotToDb({
      chatId: params.projectId,
      turnKey: params.turnKey,
      userId: params.userId,
      prompt: params.promptText,
      conversationId: lastSnap?.conversationId,
      snap: lastSnap,
    });
    params.send({ type: "workflow_run", run });
    return lastSnap;
  }

  if (!lastSnap || ["failed", "cancelled", "incomplete"].includes(lastSnap.status)) {
    run = await updateWorkflowRunStatus(run, { status: "failed" });
    const failingStep = params.progressState.generateStarted ? generateStep : planStep;
    const stopSummary =
      lastSnap?.status === "cancelled"
        ? "Generation stopped by user"
        : lastSnap?.error?.message || "Generation did not complete";
    if (failingStep) {
      await updateWorkflowStepState(run, failingStep.id, {
        status: "failed",
        outputPayload: { summary: stopSummary },
      });
    }
    await persistTurnSnapshotToDb({
      chatId: params.projectId,
      turnKey: params.turnKey,
      userId: params.userId,
      prompt: params.promptText,
      conversationId: lastSnap?.conversationId,
      snap: lastSnap,
      error: lastSnap?.status === "cancelled" ? "Generation stopped by user." : (lastSnap?.error?.message ?? undefined),
    });
    params.send({ type: "workflow_run", run });
    return lastSnap;
  }

  if (!params.progressState.planCompleted && planStep && planStep.status !== "completed") {
    params.progressState.planCompleted = true;
    const completedPlan = await updateWorkflowStepState(run, planStep.id, {
      status: "completed",
      outputPayload: {
        summary: "Direction completed",
        text: lastSnap.text || "Direction completed.",
      },
    });
    if (completedPlan) params.send({ type: "step_completed", runId: run.id, step: completedPlan });
  }

  let newAssets: ProjectAsset[] = [];
  if (generateStep) {
    if (!params.progressState.generateStarted) {
      params.progressState.generateStarted = true;
      const startedGen = await updateWorkflowStepState(run, generateStep.id, { status: "running" });
      if (startedGen) params.send({ type: "step_started", runId: run.id, step: startedGen });
    }

    if (lastSnap.artifacts.length > 0) {
      const runModeRaw = run.resolvedInputs?.mode;
      const runMode: MediaMode =
        runModeRaw === "edit" || runModeRaw === "reference" ? runModeRaw : "generate";
      const runSourceAssetId =
        runMode === "edit" && typeof run.resolvedInputs?.sourceAssetId === "string"
          ? run.resolvedInputs.sourceAssetId
          : null;
      const runSourceUrl =
        runMode === "edit" && typeof run.resolvedInputs?.sourceUrl === "string"
          ? run.resolvedInputs.sourceUrl
          : null;

      const reg = await registerGeneratedArtifactsAsAssets({
        projectId: params.projectId,
        userId: params.userId,
        turnKey: params.turnKey,
        sourceStepId: generateStep.id,
        artifacts: lastSnap.artifacts,
        promptText: params.promptText,
        templateSlug: params.templateSlug,
        mode: runMode,
        sourceAssetId: runSourceAssetId,
        sourceUrl: runSourceUrl,
        titleHint: params.promptText,
      });
      newAssets = reg.assets;
      lastSnap = { ...lastSnap, artifacts: reg.persistedArtifacts };
      params.send({ type: "snapshot", snapshot: lastSnap });

      await settleGeneratedCredits({
        userId: params.userId,
        userEmail: params.userEmail,
        snapshot: lastSnap,
        mediaSpecs: reg.mediaSpecs,
        requestedImageModel: params.requestedImageModel,
        requestedVideoModel: params.requestedVideoModel,
        prompt: params.promptText,
        send: params.send,
      });
    }

    const completedGen = await updateWorkflowStepState(run, generateStep.id, {
      status: "completed",
      outputPayload: {
        summary:
          newAssets.length > 0
            ? `Generated ${newAssets.length} reusable asset${newAssets.length === 1 ? "" : "s"} (${newAssets.map((a) => `@${a.handle}`).join(", ")})`
            : "Generation step completed",
        text: lastSnap.text,
        artifacts: lastSnap.artifacts,
        registeredAssets: newAssets.map((a) => ({
          id: a.id,
          handle: a.handle,
          assetType: a.assetType,
          storageUrl: a.storageUrl,
        })),
      },
    });
    if (completedGen) {
      params.send({ type: "step_completed", runId: run.id, step: completedGen, newAssets });
    }
  }

  if (assembleStep) {
    run = await updateWorkflowRunStatus(run, { currentStepIndex: assembleStep.stepIndex });
    const startedAsm = await updateWorkflowStepState(run, assembleStep.id, { status: "running" });
    if (startedAsm) params.send({ type: "step_started", runId: run.id, step: startedAsm });

    const completedAsm = await updateWorkflowStepState(run, assembleStep.id, {
      status: "completed",
      outputPayload: {
        summary:
          newAssets.length > 0
            ? `Ready: ${newAssets.map((a) => `@${a.handle}`).join(", ")} saved to Project Assets`
            : "Workflow finished",
        text: lastSnap.text,
        artifacts: lastSnap.artifacts,
        registeredAssets: newAssets.map((a) => ({
          id: a.id,
          handle: a.handle,
          assetType: a.assetType,
          storageUrl: a.storageUrl,
        })),
      },
    });
    if (completedAsm) params.send({ type: "step_completed", runId: run.id, step: completedAsm });
  }

  run = await updateWorkflowRunStatus(run, { status: "completed" });
  await persistTurnSnapshotToDb({
    chatId: params.projectId,
    turnKey: params.turnKey,
    userId: params.userId,
    prompt: params.promptText,
    conversationId: lastSnap.conversationId,
    snap: lastSnap,
    error: null,
  });
  const latestAssets = await listProjectAssets(params.projectId);
  params.send({
    type: "final_output",
    runId: run.id,
    run,
    steps: run.steps,
    assets: latestAssets,
    snapshot: lastSnap,
  });
  return lastSnap;
}

export async function runOrchestratedWorkflow(
  body: OrchestrateRequest,
  signal: AbortSignal,
  send: (event: WorkflowStreamEvent) => void,
) {
  const projectId = (body.projectId || crypto.randomUUID()).trim();
  const turnKey = (body.turnKey || crypto.randomUUID()).trim();
  const rawMessage = (body.message ?? body.prompt ?? "").trim();

  if (!rawMessage && !body.templateId && !body.reviseStepId) {
    send({ type: "error", error: "Message is empty." });
    return;
  }

  const skill = await findSkillByIdOrSlug(body.skillId);
  const template = await findTemplateByIdOrSlug(body.templateId);

  const isVideoTemplate = template?.mediaType === "video";
  const prefModel = template?.presetConfig?.modelPreference;
  const requestedImageModel =
    !isVideoTemplate && prefModel && IMAGE_MODELS.some((m) => m.id === prefModel)
      ? prefModel
      : !isVideoTemplate
        ? body.model
        : undefined;
  const requestedVideoModel =
    body.videoModel && VIDEO_MODELS.some((m) => m.id === body.videoModel)
      ? body.videoModel
      : isVideoTemplate
        ? (prefModel && VIDEO_MODELS.some((m) => m.id === prefModel) ? prefModel : DEFAULT_VIDEO_MODEL)
        : undefined;

  const validImageModel = IMAGE_MODELS.some((m) => m.id === requestedImageModel) ? requestedImageModel : undefined;
  const validVideoModel = VIDEO_MODELS.some((m) => m.id === requestedVideoModel) ? requestedVideoModel : undefined;
  const model = isVideoTemplate ? undefined : (validImageModel ?? (!validVideoModel ? DEFAULT_MODEL : undefined));
  const videoModel = validVideoModel && !model ? validVideoModel : undefined;

  const preferredModels = videoModel
    ? {
        "text-to-video": videoModel,
        "image-to-video": imageToVideoModelFor(videoModel),
      }
    : {
        "text-to-image": model ?? DEFAULT_MODEL,
      };

  const attachment: AttachmentPayload | undefined =
    body.attachment ?? (body.imageUrl ? { url: body.imageUrl, kind: "image" } : undefined);

  // 1. Handle Single-Step Revision (`reviseStepId`)
  if (body.reviseStepId) {
    await executePartialRevision({
      reviseStepId: body.reviseStepId,
      revisionInstruction: rawMessage,
      mentionedAssetIds: body.mentionedAssetIds,
      attachment,
      model,
      videoModel,
      conversationId: body.conversationId,
      userId: body.userId,
      userEmail: body.userEmail,
      signal,
      send,
    });
    return;
  }

  // 2. Hydrate Template & Variables
  let hydratedMessage = rawMessage;
  if (template) {
    const interpolated = interpolateTemplate(template, body.templateVariables ?? {});
    hydratedMessage = rawMessage || interpolated;
  }

  // 3. Hydrate Project Assets & @mentions
  let allProjectAssets = await listProjectAssets(projectId);

  if (attachment && (attachment.kind === "image" || attachment.kind === "video")) {
    const alreadyExists = allProjectAssets.some(
      (a) =>
        a.storageUrl === attachment.url ||
        (attachment.falUrl && a.metadata?.falUrl === attachment.falUrl),
    );
    if (!alreadyExists) {
      const baseName = attachment.name
        ? sanitizeAssetHandle(attachment.name.replace(/\.[^.]+$/, ""))
        : attachment.kind === "video"
          ? "RefVideo"
          : "RefImage";
      const createdUploadAsset = await createProjectAsset({
        projectId,
        userId: body.userId,
        handle: baseName,
        assetType: attachment.kind === "video" ? "video" : "image",
        storageUrl: attachment.url,
        metadata: {
          description: `Uploaded ${attachment.kind} reference`,
          mime: attachment.mime,
          origin: "upload",
          mediaId: attachment.mediaId,
          falUrl: attachment.falUrl ?? attachment.url,
        },
        titleHint: hydratedMessage,
      });
      if (createdUploadAsset) {
        allProjectAssets = [createdUploadAsset, ...allProjectAssets];
      }
    }
  }

  const handleTokens = extractMentionHandles(hydratedMessage).map((h) => h.toLowerCase());
  const mentionedSet = new Set(body.mentionedAssetIds ?? []);
  const mentionedAssets = allProjectAssets.filter(
    (a) => mentionedSet.has(a.id) || handleTokens.includes(a.handle.toLowerCase()),
  );

  // Determine attachment role; if media is attached without a role, ask via OpenUI before running
  const rawRoleAnswer = String(body.clarificationAnswers?.attachment_role ?? "").trim().toLowerCase();
  const clarifiedRole: AttachmentRole | undefined =
    rawRoleAnswer === "edit" || rawRoleAnswer === "edit this"
      ? "edit"
      : rawRoleAnswer === "reference" || rawRoleAnswer === "use as reference"
        ? "reference"
        : undefined;
  const resolvedAttachmentRole: AttachmentRole | undefined =
    attachment && (attachment.kind === "image" || attachment.kind === "video")
      ? (attachment.role ?? clarifiedRole)
      : undefined;

  // Derive mode strictly server-side: 'edit' if asset has role 'edit', 'reference' if any other attachment, else 'generate'
  const derivedMode: MediaMode =
    resolvedAttachmentRole === "edit"
      ? "edit"
      : attachment || mentionedAssets.length > 0
        ? "reference"
        : "generate";

  // 4. Create or resume Workflow Run
  const stepDefs = defaultStepDefs(template, skill);
  const resolvedInputs: Record<string, unknown> = {
    message: hydratedMessage,
    mode: derivedMode,
    sourceAssetId: null,
    sourceUrl: null,
    skillId: skill?.id ?? null,
    skillSlug: skill?.slug ?? null,
    skillName: skill?.name ?? null,
    templateVariables: body.templateVariables ?? {},
    clarificationAnswers: body.clarificationAnswers ?? {},
    mentionedHandles: mentionedAssets.map((a) => a.handle),
    attachmentUrl: attachment?.url ?? null,
    aspectRatio:
      body.clarificationAnswers?.aspect_ratio ??
      body.templateVariables?.aspect_ratio ??
      template?.presetConfig?.aspectRatio ??
      skill?.defaultConfig?.aspectRatio ??
      null,
  };

  let run: WorkflowRunRecord;
  if (body.existingRunId) {
    const loaded = await loadWorkflowRunByStepOrId({ runId: body.existingRunId });
    run =
      loaded ??
      (await createWorkflowRunWithSteps({
        projectId,
        userId: body.userId,
        turnKey,
        skill,
        template,
        status: "running",
        resolvedInputs,
        stepDefs,
      }));
  } else {
    run = await createWorkflowRunWithSteps({
      projectId,
      userId: body.userId,
      turnKey,
      skill,
      template,
      status: "running",
      resolvedInputs,
      stepDefs,
    });
  }

  // Clarification Gate: if an image/video is attached without a role, ask via OpenUI choice chips
  if (attachment && (attachment.kind === "image" || attachment.kind === "video") && !resolvedAttachmentRole) {
    run = await updateWorkflowRunStatus(run, { status: "clarifying", currentStepIndex: 0, resolvedInputs });
    const clarifyStep = run.steps.find((s) => s.stepKey === "clarify") ?? run.steps[0];
    if (clarifyStep) {
      await updateWorkflowStepState(run, clarifyStep.id, {
        status: "needs_revision",
        inputPayload: resolvedInputs,
        outputPayload: { summary: "Waiting for attachment role selection (Edit vs Reference)" },
      });
    }
    send({ type: "workflow_run", run });
    send({
      type: "clarification_needed",
      runId: run.id,
      step: clarifyStep,
      clarification: {
        runId: run.id,
        title: "How should I use your attachment?",
        prompt: `Choose whether to directly edit this ${attachment.kind} or use it as visual reference.`,
        questions: [
          {
            key: "attachment_role",
            label: `Use attached ${attachment.kind} as`,
            type: "select",
            required: true,
            options: ["Edit this", "Use as reference"],
          },
        ],
        quickReplies: ["Edit this", "Use as reference"],
      },
    });
    return;
  }

  // Strict server-side validation for edit mode (model support, ownership, matching media type)
  let verifiedSourceAssetId: string | null = null;
  let verifiedSourceUrl: string | null = null;
  if (derivedMode === "edit") {
    const activeImageForCheck = videoModel ? undefined : (model ?? DEFAULT_MODEL);
    if (!modelSupportsEdit(activeImageForCheck, videoModel)) {
      const activeName = describeModelLabel(activeImageForCheck, videoModel);
      const errMsg = `Selected model (${activeName}) does not support editing. Please select an edit-capable model (Nano Banana, Nano Banana 2, or Nano Banana Pro).`;
      await updateWorkflowRunStatus(run, { status: "failed", resolvedInputs });
      send({ type: "error", error: errMsg });
      return;
    }

    const expectedMediaType: "image" | "video" = videoModel ? "video" : "image";
    const sourceCheck = await resolveAndValidateSourceMediaAsset({
      assetId: attachment?.mediaId,
      url: attachment?.url,
      falUrl: attachment?.falUrl,
      userId: body.userId,
      expectedMediaType,
    });
    if (!sourceCheck.ok) {
      await updateWorkflowRunStatus(run, { status: "failed", resolvedInputs });
      send({ type: "error", error: sourceCheck.error });
      return;
    }

    verifiedSourceAssetId = sourceCheck.id;
    verifiedSourceUrl = attachment?.url || sourceCheck.sourceUrl;
    resolvedInputs.sourceAssetId = verifiedSourceAssetId;
    resolvedInputs.sourceUrl = verifiedSourceUrl;
  }

  run = await updateWorkflowRunStatus(run, { status: "running", resolvedInputs });
  send({ type: "workflow_run", run });

  // Step 0: Clarify / Confirm -> Completed
  const clarifyStep = run.steps.find((s) => s.stepKey === "clarify") ?? run.steps[0];
  if (clarifyStep) {
    const summaryParts: string[] = [];
    if (skill) summaryParts.push(`Skill "${skill.name}" rules active`);
    if (template) summaryParts.push(`Template "${template.title}" locked`);
    if (mentionedAssets.length) summaryParts.push(`Continuity: ${mentionedAssets.map((a) => `@${a.handle}`).join(", ")}`);
    const completedClarify = await updateWorkflowStepState(run, clarifyStep.id, {
      status: "completed",
      inputPayload: resolvedInputs,
      outputPayload: {
        summary: summaryParts.join(" · ") || "Creative brief locked",
        text: hydratedMessage,
      },
    });
    if (completedClarify) {
      send({ type: "step_completed", runId: run.id, step: completedClarify });
    }
  }

  const planStep = run.steps.find((s) => s.stepKey === "plan") ?? run.steps[1];

  if (planStep) {
    run = await updateWorkflowRunStatus(run, { currentStepIndex: planStep.stepIndex });
    const startedPlan = await updateWorkflowStepState(run, planStep.id, {
      status: "running",
      inputPayload: {
        message: hydratedMessage,
        skill: skill?.slug ?? null,
        template: template?.slug ?? null,
      },
    });
    if (startedPlan) send({ type: "step_started", runId: run.id, step: startedPlan });
  }

  const hasVisualInput =
    attachment?.kind === "image" ||
    mentionedAssets.some((a) => a.assetType === "image" || a.assetType === "character" || a.assetType === "product");

  const directorPrompt = buildDirectorPrompt({
    userMessage: hydratedMessage,
    skill,
    template,
    mode: derivedMode,
    attachmentKind: attachment?.kind,
    clarificationAnswers: body.clarificationAnswers,
    mentionedAssets,
    model: model ?? DEFAULT_MODEL,
    hasImageInput: hasVisualInput,
  });

  const content = buildAgentContent({
    directorPrompt,
    attachment,
    mentionedAssets,
  });

  let lastView: AgentResponseView | undefined;
  let lastSnap: Snapshot | undefined;

  const source = fal.agent.stream(
    {
      input: [{ role: "user", content }],
      ...(body.conversationId ? { conversation: body.conversationId } : {}),
      fal: {
        on_ambiguity: "ask",
        generation_settings_overrides: {
          preferredModels,
        },
      },
    },
    { signal },
  );

  const progressState = { planCompleted: false, generateStarted: false };
  let persistedInitialTurn = false;

  for await (const view of source) {
    lastView = view;
    lastSnap = toSnapshot(view);
    send({ type: "snapshot", snapshot: lastSnap });

    if (!persistedInitialTurn && lastSnap.id) {
      persistedInitialTurn = true;
      await persistTurnSnapshotToDb({
        chatId: projectId,
        turnKey,
        userId: body.userId,
        prompt: hydratedMessage,
        conversationId: lastSnap.conversationId,
        snap: lastSnap,
      });
    }

    run = await advanceWorkflowProgress({
      run,
      snapshot: lastSnap,
      model,
      state: progressState,
      send,
    });
  }

  await finalizeWorkflowStream({
    run,
    lastSnap,
    lastPhase: lastView?.fal.phase,
    projectId,
    turnKey,
    promptText: hydratedMessage,
    templateSlug: template?.slug,
    requestedImageModel: model,
    requestedVideoModel: videoModel,
    userId: body.userId,
    userEmail: body.userEmail,
    progressState,
    send,
  });
}

async function executePartialRevision(params: {
  reviseStepId: string;
  revisionInstruction: string;
  mentionedAssetIds?: string[];
  attachment?: AttachmentPayload;
  model?: string;
  videoModel?: string;
  conversationId?: string;
  userId?: string;
  userEmail?: string;
  signal: AbortSignal;
  send: (event: WorkflowStreamEvent) => void;
}) {
  const run = await loadWorkflowRunByStepOrId({ stepId: params.reviseStepId });
  if (!run) {
    params.send({ type: "error", error: "Could not locate workflow run for this step revision." });
    return;
  }

  const targetIndex = run.steps.findIndex((s) => s.id === params.reviseStepId);
  if (targetIndex === -1) {
    params.send({ type: "error", error: "Target workflow step not found." });
    return;
  }

  const targetStep = run.steps[targetIndex];
  const skill = await findSkillByIdOrSlug(
    run.skillId ?? (typeof run.resolvedInputs?.skillId === "string" ? run.resolvedInputs.skillId : null),
  );
  const template = await findTemplateByIdOrSlug(run.templateId);
  const allAssets = await listProjectAssets(run.projectId);

  const handleTokens = extractMentionHandles(params.revisionInstruction).map((h) => h.toLowerCase());
  const mentionedSet = new Set(params.mentionedAssetIds ?? []);
  const mentionedAssets = allAssets.filter(
    (a) =>
      mentionedSet.has(a.id) ||
      handleTokens.includes(a.handle.toLowerCase()) ||
      (Array.isArray(run.resolvedInputs.mentionedHandles) &&
        (run.resolvedInputs.mentionedHandles as string[]).some(
          (h) => h.toLowerCase() === a.handle.toLowerCase(),
        )),
  );

  const priorOutputsText = run.steps
    .slice(0, targetIndex)
    .map((s) => `- ${s.title}: ${s.outputPayload?.text || s.outputPayload?.summary || "Completed"}`)
    .join("\n");

  const updatedRun = await updateWorkflowRunStatus(run, {
    status: "running",
    currentStepIndex: targetStep.stepIndex,
  });
  params.send({ type: "workflow_run", run: updatedRun });

  const startedTarget = await updateWorkflowStepState(updatedRun, targetStep.id, {
    status: "running",
    inputPayload: {
      ...targetStep.inputPayload,
      revisionInstruction: params.revisionInstruction,
    },
  });
  if (startedTarget) {
    params.send({ type: "step_started", runId: updatedRun.id, step: startedTarget });
  }

  const revisionPrompt = params.revisionInstruction.trim()
    ? `Revise step "${targetStep.title}": ${params.revisionInstruction.trim()}`
    : `Regenerate step "${targetStep.title}" with a fresh high-craft variation while keeping prior context consistent.`;

  const directorPrompt = buildDirectorPrompt({
    userMessage: revisionPrompt,
    skill,
    template,
    mentionedAssets,
    model: params.model ?? DEFAULT_MODEL,
    hasImageInput: Boolean(params.attachment?.kind === "image" || mentionedAssets.length > 0),
    revisionContext: {
      targetStepTitle: targetStep.title,
      targetStepKey: targetStep.stepKey,
      priorOutputsText,
    },
  });

  const content = buildAgentContent({
    directorPrompt,
    attachment: params.attachment,
    mentionedAssets,
  });

  const revisionPreferredModels = params.videoModel
    ? {
        "text-to-video": params.videoModel,
        "image-to-video": imageToVideoModelFor(params.videoModel),
      }
    : {
        "text-to-image": params.model ?? DEFAULT_MODEL,
      };

  let lastSnap: Snapshot | undefined;
  const source = fal.agent.stream(
    {
      input: [{ role: "user", content }],
      ...(params.conversationId ? { conversation: params.conversationId } : {}),
      fal: {
        on_ambiguity: "ask",
        generation_settings_overrides: {
          preferredModels: revisionPreferredModels,
        },
      },
    },
    { signal: params.signal },
  );

  let persistedRevisionStart = false;
  for await (const view of source) {
    lastSnap = toSnapshot(view);
    params.send({ type: "snapshot", snapshot: lastSnap });

    if (!persistedRevisionStart && lastSnap.id && updatedRun.turnKey) {
      persistedRevisionStart = true;
      await persistTurnSnapshotToDb({
        chatId: updatedRun.projectId,
        turnKey: updatedRun.turnKey,
        userId: params.userId,
        prompt: revisionPrompt,
        conversationId: lastSnap.conversationId,
        snap: lastSnap,
      });
    }
  }

  if (!lastSnap || ["failed", "cancelled", "incomplete"].includes(lastSnap.status)) {
    await updateWorkflowStepState(updatedRun, targetStep.id, {
      status: "failed",
      outputPayload: {
        ...targetStep.outputPayload,
        summary: lastSnap?.error?.message || "Step revision failed",
      },
    });
    await updateWorkflowRunStatus(updatedRun, { status: "failed" });
    params.send({ type: "workflow_run", run: updatedRun });
    return;
  }

  let newAssets: ProjectAsset[] = [];
  if (lastSnap.artifacts.length > 0) {
    const revModeRaw = updatedRun.resolvedInputs?.mode;
    const revMode: MediaMode =
      revModeRaw === "edit" || revModeRaw === "reference" ? revModeRaw : "generate";
    const revSourceAssetId =
      revMode === "edit" && typeof updatedRun.resolvedInputs?.sourceAssetId === "string"
        ? updatedRun.resolvedInputs.sourceAssetId
        : null;
    const revSourceUrl =
      revMode === "edit" && typeof updatedRun.resolvedInputs?.sourceUrl === "string"
        ? updatedRun.resolvedInputs.sourceUrl
        : null;

    const reg = await registerGeneratedArtifactsAsAssets({
      projectId: updatedRun.projectId,
      userId: params.userId,
      turnKey: updatedRun.turnKey,
      sourceStepId: targetStep.id,
      artifacts: lastSnap.artifacts,
      promptText: revisionPrompt,
      templateSlug: template?.slug,
      mode: revMode,
      sourceAssetId: revSourceAssetId,
      sourceUrl: revSourceUrl,
    });
    newAssets = reg.assets;
    lastSnap = { ...lastSnap, artifacts: reg.persistedArtifacts };
    params.send({ type: "snapshot", snapshot: lastSnap });

    await settleGeneratedCredits({
      userId: params.userId,
      userEmail: params.userEmail,
      snapshot: lastSnap,
      mediaSpecs: reg.mediaSpecs,
      requestedImageModel: params.model,
      requestedVideoModel: params.videoModel,
      prompt: revisionPrompt,
      send: params.send,
    });
  }

  const completedTarget = await updateWorkflowStepState(updatedRun, targetStep.id, {
    status: "completed",
    outputPayload: {
      summary:
        newAssets.length > 0
          ? `Revised with ${newAssets.map((a) => `@${a.handle}`).join(", ")}`
          : `Revised ${targetStep.title}`,
      text: lastSnap.text,
      artifacts: lastSnap.artifacts,
      registeredAssets: newAssets.map((a) => ({
        id: a.id,
        handle: a.handle,
        assetType: a.assetType,
        storageUrl: a.storageUrl,
      })),
    },
  });
  if (completedTarget) {
    params.send({ type: "step_completed", runId: updatedRun.id, step: completedTarget, newAssets });
  }

  const assembleStep = updatedRun.steps.find((s) => s.stepKey === "assemble");
  if (assembleStep && assembleStep.id !== targetStep.id && newAssets.length > 0) {
    const completedAsm = await updateWorkflowStepState(updatedRun, assembleStep.id, {
      status: "completed",
      outputPayload: {
        ...assembleStep.outputPayload,
        summary: `Updated with revised ${newAssets.map((a) => `@${a.handle}`).join(", ")}`,
        artifacts: lastSnap.artifacts,
      },
    });
    if (completedAsm) {
      params.send({ type: "step_completed", runId: updatedRun.id, step: completedAsm });
    }
  }

  const finishedRun = await updateWorkflowRunStatus(updatedRun, { status: "completed" });
  if (updatedRun.turnKey) {
    await persistTurnSnapshotToDb({
      chatId: updatedRun.projectId,
      turnKey: updatedRun.turnKey,
      userId: params.userId,
      prompt: revisionPrompt,
      conversationId: lastSnap.conversationId,
      snap: lastSnap,
      error: null,
    });
  }
  const latestAssets = await listProjectAssets(updatedRun.projectId);
  params.send({
    type: "final_output",
    runId: finishedRun.id,
    run: finishedRun,
    steps: finishedRun.steps,
    assets: latestAssets,
    snapshot: lastSnap,
  });
}
