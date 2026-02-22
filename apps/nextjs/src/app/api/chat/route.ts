import { chatModel, systemPrompt } from "@acme/api/chat";
import { streamText } from "ai";

import { env } from "~/env";

// Ensure the API key is validated at startup
void env.GOOGLE_GENERATIVE_AI_API_KEY;

export async function POST(req: Request) {
  const { messages } = (await req.json()) as {
    messages: { role: "user" | "assistant"; content: string }[];
  };

  const result = streamText({
    model: chatModel,
    system: systemPrompt,
    messages,
  });

  return result.toDataStreamResponse();
}
