import type { DataStreamWriter } from "ai";

// ─── Annotation types (mirrored by the frontend) ─────────────────────────────

export interface ToolStartAnnotation {
  type: "tool_start";
  toolName: string;
  toolCallId: string;
  args: unknown;
}

export interface ToolEndAnnotation {
  type: "tool_end";
  toolName: string;
  toolCallId: string;
  result: unknown;
}

export type ToolAnnotation = ToolStartAnnotation | ToolEndAnnotation;

// ─── LangGraph event shape (subset we care about) ────────────────────────────

interface LangGraphEvent {
  event: string;
  name: string;
  run_id: string;
  data?: {
    chunk?: {
      content?: string | Array<{ type: string; text?: string }>;
    };
    input?: unknown;
    output?: unknown;
  };
}

// ─── Bridge ───────────────────────────────────────────────────────────────────

/**
 * Consumes a LangGraph streamEvents() async iterable and writes the
 * relevant events into an AI SDK DataStreamWriter so the frontend's
 * useChat hook can render them in real time.
 *
 * Mapping:
 *   on_chat_model_stream → writeTextDelta()          → message.content
 *   on_tool_start        → writeMessageAnnotation()  → message.annotations
 *   on_tool_end          → writeMessageAnnotation()  → message.annotations
 */
export async function bridgeLangGraphToDataStream(
  eventStream: AsyncIterable<LangGraphEvent>,
  dataStream: DataStreamWriter,
): Promise<void> {
  for await (const event of eventStream) {
    const { event: eventType, name, run_id, data } = event;

    // ── Text tokens from the LLM ──────────────────────────────────────────
    if (eventType === "on_chat_model_stream") {
      const content = data?.chunk?.content;

      // Plain string token (Gemini, OpenAI, …)
      if (typeof content === "string" && content) {
        dataStream.writeTextDelta(content);
      }

      // Array-of-parts token (some providers return structured content)
      if (Array.isArray(content)) {
        for (const part of content) {
          if (part?.type === "text" && part.text) {
            dataStream.writeTextDelta(part.text);
          }
        }
      }
    }

    // ── Tool call started ─────────────────────────────────────────────────
    if (eventType === "on_tool_start") {
      dataStream.writeMessageAnnotation({
        type: "tool_start",
        toolName: name,
        toolCallId: run_id,
        args: data?.input ?? {},
      } satisfies ToolStartAnnotation);
    }

    // ── Tool call completed ───────────────────────────────────────────────
    if (eventType === "on_tool_end") {
      const rawOutput = data?.output;

      // Tools return JSON strings — parse back so the frontend can
      // display typed result data (temperature, result count, etc.)
      let result: unknown = rawOutput;
      if (typeof rawOutput === "string") {
        try {
          result = JSON.parse(rawOutput);
        } catch {
          result = rawOutput;
        }
      }

      dataStream.writeMessageAnnotation({
        type: "tool_end",
        toolName: name,
        toolCallId: run_id,
        result,
      } satisfies ToolEndAnnotation);
    }
  }
}
