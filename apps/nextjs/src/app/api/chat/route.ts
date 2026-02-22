import type { ChatMessage } from "@acme/api/chat";
import { streamChat } from "@acme/api/chat";

import { env } from "~/env";

// Allow up to 60 s for multi-step tool chains on Vercel
export const maxDuration = 60;

// Ensure the API key is validated at startup
void env.GOOGLE_GENERATIVE_AI_API_KEY;

export async function POST(req: Request) {
  const { messages } = (await req.json()) as { messages: ChatMessage[] };

  const result = streamChat(messages);

  return result.toDataStreamResponse();
}
