import type { AgentArtifact, AgentInputRequest, AgentMessage, AgentOperation } from "@fal-ai/client";
import { getSessionFromCookies, getUserOwnedConversationIds } from "@/lib/auth";
import { fal, type Snapshot } from "@/lib/fal";
import type { StoredTurn } from "@/lib/catalog";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ error: "Server is missing FAL_KEY." }, { status: 500 });
  }

  const ownedConvIds = await getUserOwnedConversationIds(session.id);
  if (!ownedConvIds.has(id)) {
    return Response.json({ error: "Conversation not found." }, { status: 404 });
  }

  try {
    const page = await fal.agent.conversations.items.list(id, { limit: 100 });
    const items = [...page.data].sort((a, b) => a.sequence_number - b.sequence_number);

    const turns: StoredTurn[] = [];
    let current: StoredTurn | null = null;

    const ensureSnap = (turn: StoredTurn, responseId: string): Snapshot => {
      if (!turn.snap) {
        turn.snap = {
          id: responseId,
          conversationId: id,
          status: "completed",
          phase: "finished",
          text: "",
          error: null,
          activity: null,
          operations: [],
          artifacts: [],
          pendingInputs: [],
        };
      }
      return turn.snap;
    };

    for (const item of items) {
      if (item.type === "input") {
        let promptText = "";
        let imageUrl: string | undefined;
        let attachment: StoredTurn["attachment"];

        if (typeof item.input === "string") {
          promptText = item.input;
        } else if (Array.isArray(item.input)) {
          for (const msg of item.input) {
            for (const part of msg.content) {
              if (part.type === "input_text") {
                promptText = promptText ? `${promptText}\n${part.text}` : part.text;
              } else if (part.type === "input_image") {
                imageUrl = part.image_url;
                attachment = { url: part.image_url, kind: "image" };
              } else if (part.type === "input_file") {
                attachment = {
                  url: part.file_url,
                  kind: part.mime_type?.startsWith("video/") ? "video" : "url",
                  mime: part.mime_type,
                };
              }
            }
          }
        }

        const cleanPrompt = promptText
          .replace(/\n\n\((Please use [^)]+ for this\.|Reference (?:video|URL|image URL): [^)]+)\)$/i, "")
          .trim();

        current = {
          key: item.id,
          prompt: cleanPrompt || "Prompt",
          imageUrl,
          attachment,
        };
        turns.push(current);
      } else if (item.type === "output" && current) {
        const snap = ensureSnap(current, item.response_id ?? item.id);
        const out = item.item;
        if (out.type === "message") {
          const msg = out as AgentMessage;
          const texts = msg.content
            .filter((c): c is Extract<typeof c, { type: "output_text" }> => c.type === "output_text")
            .map((c) => c.text)
            .join("\n");
          if (texts) snap.text = snap.text ? `${snap.text}\n${texts}` : texts;
        } else if (out.type === "fal.operation") {
          const op = out as AgentOperation;
          snap.operations.push({
            id: op.id,
            name: op.name,
            status: op.status,
            progress: op.progress ?? null,
          });
        } else if (out.type === "fal.artifact") {
          const art = out as AgentArtifact;
          snap.artifacts.push({
            id: art.id,
            mediaType: art.media_type ?? null,
            files: (art.files ?? []).map((f) => ({ url: f.url, mime: f.mime_type })),
          });
        } else if (out.type === "fal.input_request") {
          const req = out as AgentInputRequest;
          if (req.status === "pending") {
            snap.pendingInputs.push(req);
            snap.phase = "waiting_for_input";
          }
        }
      }
    }

    return Response.json({ turns });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Could not load conversation history." }, { status: 502 });
  }
}
