import { HumanMessage, AIMessage } from "@langchain/core/messages";
import { createDataStreamResponse } from "ai";

import { agent, bridgeLangGraphToDataStream } from "@acme/api/langgraph";

import { env } from "~/env";

// Allow up to 60 s for multi-step tool chains on Vercel
export const maxDuration = 60;

// Validate the API key at startup
void env.GOOGLE_GENERATIVE_AI_API_KEY;

type ChatMessage = { role: "user" | "assistant"; content: string };

export async function POST(req: Request) {
  const { messages } = (await req.json()) as { messages: ChatMessage[] };

  const lcMessages = messages.map((m) =>
    m.role === "user" ? new HumanMessage(m.content) : new AIMessage(m.content),
  );

  return createDataStreamResponse({
    execute: async (dataStream) => {
      const eventStream = agent.streamEvents(
        { messages: lcMessages },
        { version: "v2" },
      );
      await bridgeLangGraphToDataStream(eventStream, dataStream);
    },
  });
}
