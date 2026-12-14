import type { AgentAnswer, AgentInputContent, AgentResponseView } from "@fal-ai/client";
import { fal, toSnapshot } from "@/lib/fal";
import {
  DEFAULT_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
  editModelFor,
  imageToVideoModelFor,
} from "@/lib/models";

export const maxDuration = 300;

export type AttachmentPayload = {
  url: string;
  kind: "image" | "video" | "url";
  mime?: string;
};

type Body =
  | {
      kind: "message";
      prompt: string;
      conversationId?: string;
      imageUrl?: string;
      attachment?: AttachmentPayload;
      model?: string;
      videoModel?: string;
    }
  | { kind: "answer"; responseId: string; inputRequestId: string; answer: AgentAnswer }
  | { kind: "resume"; responseId: string };

export async function POST(req: Request) {
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ error: "Server is missing FAL_KEY." }, { status: 500 });
  }
  const body = (await req.json()) as Body;
  const agent = fal.agent;

  let source: AsyncIterable<AgentResponseView>;
  if (body.kind === "message") {
    const prompt = body.prompt?.trim();
    if (!prompt) return Response.json({ error: "Prompt is empty." }, { status: 400 });

    const model = IMAGE_MODELS.some((m) => m.id === body.model) ? body.model! : DEFAULT_MODEL;
    const videoModel = VIDEO_MODELS.some((m) => m.id === body.videoModel)
      ? body.videoModel!
      : DEFAULT_VIDEO_MODEL;

    const attachment: AttachmentPayload | undefined =
      body.attachment ?? (body.imageUrl ? { url: body.imageUrl, kind: "image" } : undefined);

    let text = prompt;
    const content: AgentInputContent[] = [];

    if (attachment?.kind === "image") {
      text = `${prompt}\n\n(Please use ${editModelFor(model)} for this.)`;
      content.push({ type: "input_text", text });
      content.push({ type: "input_image", image_url: attachment.url });
    } else if (attachment?.kind === "video") {
      text = `${prompt}\n\n(Reference video: ${attachment.url})`;
      content.push({ type: "input_text", text });
      content.push({
        type: "input_file",
        file_url: attachment.url,
        mime_type: attachment.mime || "video/mp4",
      });
    } else if (attachment?.kind === "url") {
      const isDirectImageUrl = /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(attachment.url);
      if (isDirectImageUrl) {
        text = `${prompt}\n\n(Reference image URL: ${attachment.url}. Please use ${editModelFor(model)} if editing.)`;
        content.push({ type: "input_text", text });
        content.push({ type: "input_image", image_url: attachment.url });
      } else {
        text = `${prompt}\n\n(Reference URL: ${attachment.url})`;
        content.push({ type: "input_text", text });
      }
    } else {
      content.push({ type: "input_text", text });
    }

    source = agent.stream(
      {
        input: [{ role: "user", content }],
        ...(body.conversationId ? { conversation: body.conversationId } : {}),
        fal: {
          on_ambiguity: "ask",
          generation_settings_overrides: {
            preferredModels: {
              "text-to-image": model,
              "text-to-video": videoModel,
              "image-to-video": imageToVideoModelFor(videoModel),
            },
          },
        },
      },
      { signal: req.signal },
    );
  } else if (body.kind === "answer") {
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

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
      try {
        for await (const snap of source) send({ snapshot: toSnapshot(snap) });
      } catch (err) {
        if (!req.signal.aborted) {
          console.error(err);
          const raw = err instanceof Error ? err.message : "Agent request failed.";
          const message = raw.includes("Provide a fal API key")
            ? "Invalid or missing FAL_KEY in .env.local (expected format: <key_id>:<key_secret>)."
            : raw;
          send({ error: message });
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
