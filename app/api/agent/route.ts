import type { AgentAnswer, AgentResponseView } from "@fal-ai/client";
import { fal, toSnapshot, type Snapshot } from "@/lib/fal";
import {
  registerGeneratedArtifactsAsAssets,
  runOrchestratedWorkflow,
  type OrchestrateRequest,
} from "@/lib/orchestrator";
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
    }
  | { kind: "resume"; responseId: string; projectId?: string; turnKey?: string };

export async function POST(req: Request) {
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ error: "Server is missing FAL_KEY." }, { status: 500 });
  }

  const body = (await req.json()) as Body;
  const enc = new TextEncoder();

  if (body.kind === "answer" || body.kind === "resume") {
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
        const send = (obj: unknown) => controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
        try {
          let lastSnap: Snapshot | undefined;
          for await (const view of source) {
            lastSnap = toSnapshot(view);
            send({ type: "snapshot", snapshot: lastSnap });
          }

          if (
            lastSnap &&
            lastSnap.phase === "finished" &&
            lastSnap.artifacts.length > 0 &&
            body.projectId
          ) {
            const reg = await registerGeneratedArtifactsAsAssets({
              projectId: body.projectId,
              turnKey: body.turnKey ?? null,
              sourceStepId: null,
              artifacts: lastSnap.artifacts,
              promptText: lastSnap.text || "Generated media",
            });
            lastSnap = { ...lastSnap, artifacts: reg.persistedArtifacts };
            send({ type: "snapshot", snapshot: lastSnap });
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

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: WorkflowStreamEvent) => {
        controller.enqueue(enc.encode(JSON.stringify(event) + "\n"));
      };
      try {
        await runOrchestratedWorkflow(body, req.signal, send);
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
