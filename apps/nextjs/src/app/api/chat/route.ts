import type { UIMessage } from "ai";
import { createUIMessageStreamResponse } from "ai";

import { createAgentStream } from "@acme/api/langgraph";

import { env } from "~/env";

// Allow up to 60 s for multi-step tool chains on Vercel
export const maxDuration = 60;

// Validate the API key at startup
void env.GOOGLE_GENERATIVE_AI_API_KEY;

export async function POST(req: Request) {
  const { messages } = (await req.json()) as { messages: UIMessage[] };

  return createUIMessageStreamResponse({
    stream: await createAgentStream(messages),
  });
}
