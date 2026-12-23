import type { AgentAnswer, AgentResponseView } from "@fal-ai/client";
import { fal, toSnapshot, type Snapshot } from "@/lib/fal";
import { getSessionFromCookies, getUserCreditsBalance } from "@/lib/auth";
import { DEFAULT_VIDEO_MODEL } from "@/lib/models";
import {
  findTemplateByIdOrSlug,
  loadWorkflowRunByStepOrId,
  updateWorkflowRunStatus,
} from "@/lib/db-workflows";
import {
  advanceWorkflowProgress,
  finalizeWorkflowStream,
  registerGeneratedArtifactsAsAssets,
  runOrchestratedWorkflow,
  settleGeneratedCredits,
  type OrchestrateRequest,
} from "@/lib/orchestrator";
import { estimateGenerationCredits, formatCredits } from "@/lib/pricing";
import type { WorkflowStreamEvent } from "@/lib/templates-types";

export const maxDuration = 300;

type Body =
  | OrchestrateRequest
  | {
      kind: "answer";
      responseId: string;
      inputRequestId: string;
      answer: AgentAnswer;
      projectId?: string;
      turnKey?: string;
      runId?: string;
      model?: string;
      videoModel?: string;
    }
  | {
      kind: "resume";
      responseId: string;
      projectId?: string;
      turnKey?: string;
      runId?: string;
      model?: string;
      videoModel?: string;
    };

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Please log in to continue." }, { status: 401 });
  }
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ error: "Server is missing FAL_KEY." }, { status: 500 });
  }

  const body = (await req.json()) as Body;
  const enc = new TextEncoder();

  if (body.kind === "answer" || body.kind === "resume") {
    if (body.kind === "answer") {
      const availableCredits = await getUserCreditsBalance(session.id, session.email);
      if (availableCredits <= 0) {
        return Response.json(
          {
            error: "Your credit balance is 0. Please add credits to continue generating.",
            code: "INSUFFICIENT_CREDITS",
            requiredCredits: 3,
            availableCredits,
          },
          { status: 402 },
        );
      }
    }

    const agent = fal.agent;
    let source: AsyncIterable<AgentResponseView>;

    if (body.kind === "answer") {
      try {
        await agent.responses.answer(
          body.responseId,
          { input_request_id: body.inputRequestId, answer: body.answer },
          { idempotencyKey: `${body.responseId}:${body.inputRequestId}` },
        );
      } catch (err) {
        console.error(err);
        return Response.json(
          { error: "Could not send your answer. It may have expired; try sending a new message." },
          { status: 502 },
        );
      }
      source = agent.responses.stream(body.responseId, { signal: req.signal });
    } else {
      source = agent.responses.stream(body.responseId, { signal: req.signal });
    }

    const stream = new ReadableStream({
      async start(controller) {
        const send = (obj: WorkflowStreamEvent) =>
          controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
        try {
          let activeRun = await loadWorkflowRunByStepOrId({
            runId: body.runId,
            projectId: body.projectId,
            turnKey: body.turnKey,
          });
          if (activeRun && activeRun.status !== "running") {
            activeRun = await updateWorkflowRunStatus(activeRun, { status: "running" });
            send({ type: "workflow_run", run: activeRun });
          }

          const progressState = {
            planCompleted: Boolean(
              activeRun?.steps.find((s) => s.stepKey === "plan")?.status === "completed",
            ),
            generateStarted: Boolean(
              activeRun?.steps.find((s) => s.stepKey === "generate")?.status === "running" ||
                activeRun?.steps.find((s) => s.stepKey === "generate")?.status === "completed",
            ),
          };

          let lastView: AgentResponseView | undefined;
          let lastSnap: Snapshot | undefined;
          for await (const view of source) {
            lastView = view;
            lastSnap = toSnapshot(view);
            send({ type: "snapshot", snapshot: lastSnap });

            if (activeRun) {
              activeRun = await advanceWorkflowProgress({
                run: activeRun,
                snapshot: lastSnap,
                model: body.model,
                state: progressState,
                send,
              });
            }
          }

          if (activeRun && body.projectId) {
            await finalizeWorkflowStream({
              run: activeRun,
              lastSnap,
              lastPhase: lastView?.fal.phase,
              projectId: body.projectId,
              turnKey: body.turnKey ?? activeRun.turnKey ?? "",
              promptText: String(activeRun.resolvedInputs?.message || lastSnap?.text || "Generated media"),
              requestedImageModel: body.model,
              requestedVideoModel: body.videoModel,
              userId: session.id,
              userEmail: session.email,
              progressState,
              send,
            });
          } else if (
            lastSnap &&
            lastSnap.phase === "finished" &&
            lastSnap.artifacts.length > 0 &&
            body.projectId
          ) {
            const reg = await registerGeneratedArtifactsAsAssets({
              projectId: body.projectId,
              userId: session.id,
              turnKey: body.turnKey ?? null,
              sourceStepId: null,
              artifacts: lastSnap.artifacts,
              promptText: lastSnap.text || "Generated media",
              mode: "generate",
              sourceAssetId: null,
            });
            lastSnap = { ...lastSnap, artifacts: reg.persistedArtifacts };
            send({ type: "snapshot", snapshot: lastSnap });

            await settleGeneratedCredits({
              userId: session.id,
              userEmail: session.email,
              snapshot: lastSnap,
              mediaSpecs: reg.mediaSpecs,
              requestedImageModel: body.model,
              requestedVideoModel: body.videoModel,
              prompt: lastSnap.text,
              send,
            });
          }
        } catch (err) {
          if (!req.signal.aborted) {
            console.error(err);
            const raw = err instanceof Error ? err.message : "Agent request failed.";
            const message = raw.includes("Provide a fal API key")
              ? "Invalid or missing FAL_KEY in .env.local (expected format: <key_id>:<key_secret>)."
              : raw;
            send({ type: "error", error: message });
          }
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" },
    });
  }

  // Enforce credit check before calling generation model
  const template = body.templateId ? await findTemplateByIdOrSlug(body.templateId) : null;
  const isVideoTemplate = template?.mediaType === "video";
  const estimate = estimateGenerationCredits({
    imageModel: isVideoTemplate ? undefined : (template?.presetConfig?.modelPreference ?? body.model),
    videoModel: body.videoModel ?? (isVideoTemplate ? (template?.presetConfig?.modelPreference ?? DEFAULT_VIDEO_MODEL) : undefined),
    prompt: body.message ?? body.prompt,
  });
  const availableCredits = await getUserCreditsBalance(session.id, session.email);
  if (availableCredits < estimate.requiredCredits) {
    return Response.json(
      {
        error: `Insufficient credits for ${estimate.rate.name}: requires at least ${formatCredits(estimate.requiredCredits)} credits (${estimate.rate.rateLabel}), you have ${formatCredits(availableCredits)}.`,
        code: "INSUFFICIENT_CREDITS",
        requiredCredits: estimate.requiredCredits,
        availableCredits,
        modelName: estimate.rate.name,
      },
      { status: 402 },
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: WorkflowStreamEvent) => {
        controller.enqueue(enc.encode(JSON.stringify(event) + "\n"));
      };
      try {
        await runOrchestratedWorkflow(
          {
            ...body,
            userId: session.id,
            userEmail: session.email,
          },
          req.signal,
          send,
        );
      } catch (err) {
        if (!req.signal.aborted) {
          console.error(err);
          const raw = err instanceof Error ? err.message : "Agent request failed.";
          const message = raw.includes("Provide a fal API key")
            ? "Invalid or missing FAL_KEY in .env.local (expected format: <key_id>:<key_secret>)."
            : raw;
          send({ type: "error", error: message });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" },
  });
}
