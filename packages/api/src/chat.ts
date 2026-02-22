import { google } from "@ai-sdk/google";
import { streamText } from "ai";

import { braveSearchTool, weatherTool } from "./tools";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const chatModel = google("gemini-2.0-flash");

const systemPrompt = [
  "You are a helpful AI assistant.",
  "You have two tools available:",
  "  • weather — look up current conditions for any location",
  "  • web_search — search the web for up-to-date information",
  "Use tools whenever a question would benefit from real-time data.",
  "After receiving tool results, synthesise a clear, concise answer.",
].join("\n");

export function streamChat(messages: ChatMessage[]) {
  return streamText({
    model: chatModel,
    system: systemPrompt,
    messages,
    tools: {
      weather: weatherTool,
      web_search: braveSearchTool,
    },
    maxSteps: 5,
  });
}
