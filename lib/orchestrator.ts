import type { AgentInputContent, AgentResponseView } from "@fal-ai/client";
import { fal, toSnapshot, type Snapshot } from "@/lib/fal";
import {
  DEFAULT_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
  editModelFor,
  imageToVideoModelFor,
} from "@/lib/models";
import {
  createProjectAsset,
  createWorkflowRunWithSteps,
  findTemplateByIdOrSlug,
  listProjectAssets,
  loadWorkflowRunByStepOrId,
  updateWorkflowRunStatus,
  updateWorkflowStepState,
} from "@/lib/db-workflows";
import { persistRemoteMediaUrlToDb } from "@/lib/media-storage";
import {
  extractMentionHandles,
  interpolateTemplate,
  sanitizeAssetHandle,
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
};

function defaultStepDefs(template: AgentTemplate | null): WorkflowStepDef[] {
  if (template) {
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
  template: AgentTemplate | null;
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

  if (params.template) {
    sections.push(`[IMAGE TEMPLATE: ${params.template.title} (${params.template.category})]`);
    sections.push("Generate a crisp, high-craft still image (not a video) matching this template's composition, aesthetic, and aspect ratio.");
    const p = params.template.presetConfig;
    const pHints: string[] = [];
    if (p.aspectRatio) pHints.push(`aspect_ratio=${p.aspectRatio}`);
    if (p.style) pHints.push(`style=${p.style}`);
    if (pHints.length > 0) sections.push(`Template config: ${pHints.join(", ")}`);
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
  turnKey?: string | null;
  sourceStepId: string | null;
  artifacts: Snapshot["artifacts"];
  promptText: string;
  templateSlug?: string | null;
  titleHint?: string;
}): Promise<{ assets: ProjectAsset[]; persistedArtifacts: Snapshot["artifacts"] }> {
  const created: ProjectAsset[] = [];
  const persistedArtifacts: Snapshot["artifacts"] = [];
  let seq = 1;

  for (const art of params.artifacts) {
    const nextFiles: Array<{ url: string; mime: string }> = [];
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
        turnKey: params.turnKey ?? null,
        source: "generated",
        mediaType,
        mimeType: file.mime || (mediaType === "video" ? "video/mp4" : "image/png"),
        fileName: `${basePrefix}${seq}`,
      });

      const resolvedUrl = stored.dbUrl || file.url;
      nextFiles.push({ url: resolvedUrl, mime: file.mime });

      const asset = await createProjectAsset({
        projectId: params.projectId,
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

  return { assets: created, persistedArtifacts };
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

  const template = await findTemplateByIdOrSlug(body.templateId);

  const requestedImageModel =
    template?.presetConfig?.modelPreference && IMAGE_MODELS.some((m) => m.id === template.presetConfig.modelPreference)
      ? template.presetConfig.modelPreference
      : body.model;
  const validImageModel = IMAGE_MODELS.some((m) => m.id === requestedImageModel) ? requestedImageModel : undefined;
  const validVideoModel = VIDEO_MODELS.some((m) => m.id === body.videoModel) ? body.videoModel : undefined;
  const model = validImageModel ?? (!validVideoModel ? DEFAULT_MODEL : undefined);
  const videoModel = validVideoModel && !validImageModel ? validVideoModel : undefined;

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

  // 4. Create or resume Workflow Run
  const stepDefs = defaultStepDefs(template);
  const resolvedInputs: Record<string, unknown> = {
    message: hydratedMessage,
    templateVariables: body.templateVariables ?? {},
    clarificationAnswers: body.clarificationAnswers ?? {},
    mentionedHandles: mentionedAssets.map((a) => a.handle),
    attachmentUrl: attachment?.url ?? null,
    aspectRatio:
      body.clarificationAnswers?.aspect_ratio ??
      body.templateVariables?.aspect_ratio ??
      template?.presetConfig?.aspectRatio ??
      null,
  };

  let run: WorkflowRunRecord;
  if (body.existingRunId) {
    const loaded = await loadWorkflowRunByStepOrId({ runId: body.existingRunId });
    run =
      loaded ??
      (await createWorkflowRunWithSteps({
        projectId,
        turnKey,
        template,
        status: "running",
        resolvedInputs,
        stepDefs,
      }));
  } else {
    run = await createWorkflowRunWithSteps({
      projectId,
      turnKey,
      template,
      status: "running",
      resolvedInputs,
      stepDefs,
    });
  }

  run = await updateWorkflowRunStatus(run, { status: "running", resolvedInputs });
  send({ type: "workflow_run", run });

  // Step 0: Clarify / Confirm -> Completed
  const clarifyStep = run.steps.find((s) => s.stepKey === "clarify") ?? run.steps[0];
  if (clarifyStep) {
    const completedClarify = await updateWorkflowStepState(run, clarifyStep.id, {
      status: "completed",
      inputPayload: resolvedInputs,
      outputPayload: {
        summary: mentionedAssets.length
          ? `Brief confirmed with ${mentionedAssets.map((a) => `@${a.handle}`).join(", ")}`
          : template
            ? `Template "${template.title}" inputs locked`
            : "Creative brief locked",
        text: hydratedMessage,
      },
    });
    if (completedClarify) {
      send({ type: "step_completed", runId: run.id, step: completedClarify });
    }
  }

  const planStep = run.steps.find((s) => s.stepKey === "plan") ?? run.steps[1];
  const generateStep = run.steps.find((s) => s.stepKey === "generate") ?? run.steps[2];
  const assembleStep = run.steps.find((s) => s.stepKey === "assemble") ?? run.steps[3];

  if (planStep) {
    run = await updateWorkflowRunStatus(run, { currentStepIndex: planStep.stepIndex });
    const startedPlan = await updateWorkflowStepState(run, planStep.id, {
      status: "running",
      inputPayload: { message: hydratedMessage, template: template?.slug ?? null },
    });
    if (startedPlan) send({ type: "step_started", runId: run.id, step: startedPlan });
  }

  const hasVisualInput =
    attachment?.kind === "image" ||
    mentionedAssets.some((a) => a.assetType === "image" || a.assetType === "character" || a.assetType === "product");

  const directorPrompt = buildDirectorPrompt({
    userMessage: hydratedMessage,
    template,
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
  let planCompleted = false;
  let generateStarted = false;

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

  for await (const view of source) {
    lastView = view;
    lastSnap = toSnapshot(view);
    send({ type: "snapshot", snapshot: lastSnap });

    if (!planCompleted && (lastSnap.operations.length > 0 || lastSnap.artifacts.length > 0)) {
      planCompleted = true;
      if (planStep) {
        const completedPlan = await updateWorkflowStepState(run, planStep.id, {
          status: "completed",
          outputPayload: {
            summary: "Visual direction & prompt prepared",
            text: lastSnap.text || "Prepared visual direction and started image generation.",
          },
        });
        if (completedPlan) send({ type: "step_completed", runId: run.id, step: completedPlan });
      }
      if (generateStep && !generateStarted) {
        generateStarted = true;
        run = await updateWorkflowRunStatus(run, { currentStepIndex: generateStep.stepIndex });
        const startedGen = await updateWorkflowStepState(run, generateStep.id, {
          status: "running",
          inputPayload: { model },
        });
        if (startedGen) send({ type: "step_started", runId: run.id, step: startedGen });
      }
    }
  }

  if (lastView?.fal.phase === "waiting_for_input") {
    run = await updateWorkflowRunStatus(run, { status: "clarifying" });
    send({ type: "workflow_run", run });
    return;
  }

  if (!lastSnap || ["failed", "cancelled", "incomplete"].includes(lastSnap.status)) {
    run = await updateWorkflowRunStatus(run, { status: "failed" });
    const failingStep = generateStarted ? generateStep : planStep;
    if (failingStep) {
      await updateWorkflowStepState(run, failingStep.id, {
        status: "failed",
        outputPayload: { summary: lastSnap?.error?.message || "Generation did not complete" },
      });
    }
    send({ type: "workflow_run", run });
    return;
  }

  if (!planCompleted && planStep) {
    planCompleted = true;
    const completedPlan = await updateWorkflowStepState(run, planStep.id, {
      status: "completed",
      outputPayload: {
        summary: "Direction completed",
        text: lastSnap.text || "Direction completed.",
      },
    });
    if (completedPlan) send({ type: "step_completed", runId: run.id, step: completedPlan });
  }

  let newAssets: ProjectAsset[] = [];
  if (generateStep) {
    if (!generateStarted) {
      const startedGen = await updateWorkflowStepState(run, generateStep.id, { status: "running" });
      if (startedGen) send({ type: "step_started", runId: run.id, step: startedGen });
    }

    if (lastSnap.artifacts.length > 0) {
      const reg = await registerGeneratedArtifactsAsAssets({
        projectId,
        turnKey,
        sourceStepId: generateStep.id,
        artifacts: lastSnap.artifacts,
        promptText: hydratedMessage,
        templateSlug: template?.slug,
        titleHint: hydratedMessage,
      });
      newAssets = reg.assets;
      lastSnap = { ...lastSnap, artifacts: reg.persistedArtifacts };
      send({ type: "snapshot", snapshot: lastSnap });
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
      send({ type: "step_completed", runId: run.id, step: completedGen, newAssets });
    }
  }

  if (assembleStep) {
    run = await updateWorkflowRunStatus(run, { currentStepIndex: assembleStep.stepIndex });
    const startedAsm = await updateWorkflowStepState(run, assembleStep.id, { status: "running" });
    if (startedAsm) send({ type: "step_started", runId: run.id, step: startedAsm });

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
    if (completedAsm) send({ type: "step_completed", runId: run.id, step: completedAsm });
  }

  run = await updateWorkflowRunStatus(run, { status: "completed" });
  const latestAssets = await listProjectAssets(projectId);
  send({
    type: "final_output",
    runId: run.id,
    run,
    steps: run.steps,
    assets: latestAssets,
    snapshot: lastSnap,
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

  for await (const view of source) {
    lastSnap = toSnapshot(view);
    params.send({ type: "snapshot", snapshot: lastSnap });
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
    const reg = await registerGeneratedArtifactsAsAssets({
      projectId: updatedRun.projectId,
      turnKey: updatedRun.turnKey,
      sourceStepId: targetStep.id,
      artifacts: lastSnap.artifacts,
      promptText: revisionPrompt,
      templateSlug: template?.slug,
    });
    newAssets = reg.assets;
    lastSnap = { ...lastSnap, artifacts: reg.persistedArtifacts };
    params.send({ type: "snapshot", snapshot: lastSnap });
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
