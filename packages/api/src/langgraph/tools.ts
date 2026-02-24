import { tool } from "@langchain/core/tools";
import { z } from "zod";

import type { SearchSuccess } from "../tools/brave-search";
import type { WeatherSuccess } from "../tools/weather";
import { executeBraveSearch } from "../tools/brave-search";
import { executeWeather } from "../tools/weather";

/**
 * LangChain-compatible weather tool.
 * Reuses the same executeWeather() HTTP logic as the AI SDK tool —
 * no duplicated fetch code.
 */
export const weatherLCTool = tool(
  async (input: { location: string }): Promise<string> => {
    const result = await executeWeather(input);
    if ("error" in result) return result.error;
    return JSON.stringify(result satisfies WeatherSuccess);
  },
  {
    name: "weather",
    description:
      "Get current weather conditions for any city or location in the world.",
    schema: z.object({
      location: z
        .string()
        .describe("City name or location, e.g. 'Tokyo' or 'New York, NY'"),
    }),
  },
);

/**
 * LangChain-compatible Brave Search tool.
 * Reuses executeBraveSearch() — same key, same endpoint, same output shape.
 */
export const braveSearchLCTool = tool(
  async (input: { query: string; count?: number }): Promise<string> => {
    const result = await executeBraveSearch(input);
    if ("error" in result) return result.error;
    return JSON.stringify(result satisfies SearchSuccess);
  },
  {
    name: "web_search",
    description:
      "Search the web for current information, news, or any topic using Brave Search.",
    schema: z.object({
      query: z.string().describe("The search query"),
      count: z
        .number()
        .min(1)
        .max(10)
        .default(5)
        .describe("Number of results to return (1–10)"),
    }),
  },
);
