import { toBaseMessages, toUIMessageStream } from "@ai-sdk/langchain";
import type { AIMessageChunk } from "@langchain/core/messages";
import type { UIMessage, UIMessageChunk } from "ai";

import { agent } from "./agent";

export { agent } from "./agent";

// ─── Debug logging ────────────────────────────────────────────────────────────

// Minimal shape of the events we care about from agent.streamEvents()
interface LGEvent {
  event: string;
  name: string;
  data: { input?: unknown; output?: unknown; error?: string };
}

/**
 * Wraps the LangGraph streamEvents async iterable and console-logs key
 * lifecycle events so you can follow agent execution in the terminal:
 *
 *   [agent  +0ms] start  messages=3  roles=[user, assistant, user]
 *   [agent  +5ms] llm_start
 *   [agent +312ms] tool_start  weather  { location: "Tokyo" }
 *   [agent +843ms] tool_end    weather  { temperature: "22°C", ... }
 *   [agent +850ms] llm_start
 *   [agent +1.2s]  llm_end
 *   [agent +1.2s]  stream complete
 */
// Generic so the original stream element type is preserved (required by
// toUIMessageStream which expects AsyncIterable<AIMessageChunk>). We cast
// each item to LGEvent internally just for the log statements.
async function* withAgentLogs<T>(
  stream: AsyncIterable<T>,
  startMs: number,
): AsyncIterable<T> {
  for await (const item of stream) {
    const event = item as unknown as LGEvent;
    const elapsed = formatElapsed(startMs);

    switch (event.event) {
      case "on_chat_model_start":
        console.log(`[agent ${elapsed}] llm_start`);
        break;

      case "on_chat_model_end":
        console.log(`[agent ${elapsed}] llm_end`);
        break;

      case "on_tool_start":
        console.log(
          `[agent ${elapsed}] tool_start  ${event.name}`,
          event.data.input ?? "",
        );
        break;

      case "on_tool_end":
        console.log(
          `[agent ${elapsed}] tool_end    ${event.name}`,
          event.data.output ?? "",
        );
        break;

      case "on_tool_error":
        console.error(
          `[agent ${elapsed}] tool_error  ${event.name}`,
          event.data.error ?? "",
        );
        break;
    }

    yield item;
  }
}

function formatElapsed(startMs: number): string {
  const ms = Date.now() - startMs;
  return ms < 1000 ? `+${ms}ms`.padStart(7) : `+${(ms / 1000).toFixed(1)}s`.padStart(7);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Convert a list of AI SDK UIMessages to a LangGraph stream and return it as a
 * ReadableStream<UIMessageChunk> that createUIMessageStreamResponse() can consume.
 *
 * Keeping this in @acme/api means the route file doesn't need a direct
 * dependency on @ai-sdk/langchain.
 */
export async function createAgentStream(
  messages: UIMessage[],
): Promise<ReadableStream<UIMessageChunk>> {
  const startMs = Date.now();
  console.log(
    `[agent   +0ms] start  messages=${messages.length}  roles=[${messages.map((m) => m.role).join(", ")}]`,
  );

  const lcMessages = await toBaseMessages(messages);

  const eventStream = agent.streamEvents(
    { messages: lcMessages },
    { version: "v2" },
  );

  return toUIMessageStream(
    withAgentLogs(eventStream, startMs) as AsyncIterable<AIMessageChunk>,
    {
      onFinish: () => {
        console.log(`[agent ${formatElapsed(startMs)}] stream complete`);
      },
      onError: (err: Error) => {
        console.error(`[agent ${formatElapsed(startMs)}] stream error`, err);
      },
    },
  );
}
