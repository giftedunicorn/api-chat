import { google } from "@ai-sdk/google";
import { streamText } from "ai";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const chatModel = google("gemini-2.0-flash");

const systemPrompt =
  "You are a helpful AI assistant. Answer questions clearly and concisely.";

export function streamChat(messages: ChatMessage[]) {
  return streamText({
    model: chatModel,
    system: systemPrompt,
    messages,
  });
}
