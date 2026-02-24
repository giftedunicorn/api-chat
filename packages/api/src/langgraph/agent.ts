import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";

import { env } from "../env";
import { braveSearchLCTool, weatherLCTool } from "./tools";

const model = new ChatGoogleGenerativeAI({
  apiKey: env.GEMINI_API_KEY,
  model: "gemini-2.0-flash",
  streaming: true,
});

const systemPrompt = [
  "You are a helpful AI assistant.",
  "You have two tools available:",
  "  • weather — look up current conditions for any location",
  "  • web_search — search the web for up-to-date information",
  "Use tools whenever a question would benefit from real-time data.",
  "After receiving tool results, synthesise a clear, concise answer.",
].join("\n");

/**
 * Compiled LangGraph ReAct agent.
 *
 * The graph topology is:
 *   START → agent_node ──(tool calls?)──→ tool_node → agent_node → ...
 *                      ↘──(no tools)──→ END
 *
 * createReactAgent builds and compiles this loop automatically.
 * Call agent.streamEvents({ messages }, { version: "v2" }) to run it.
 */
export const agent = createReactAgent({
  llm: model,
  tools: [weatherLCTool, braveSearchLCTool],
  prompt: systemPrompt,
});
