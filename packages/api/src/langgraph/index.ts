import { toBaseMessages, toUIMessageStream } from "@ai-sdk/langchain";
import type { UIMessage, UIMessageChunk } from "ai";

import { agent } from "./agent";

export { agent } from "./agent";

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
  const lcMessages = await toBaseMessages(messages);

  const eventStream = agent.streamEvents(
    { messages: lcMessages },
    { version: "v2" },
  );

  return toUIMessageStream(eventStream);
}
