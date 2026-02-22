import { google } from "@ai-sdk/google";

export const chatModel = google("gemini-2.0-flash");

export const systemPrompt =
  "You are a helpful AI assistant. Answer questions clearly and concisely.";
