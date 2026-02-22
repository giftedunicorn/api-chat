import { tool } from "ai";
import { z } from "zod";

interface BraveWebResult {
  title: string;
  url: string;
  description: string;
}

interface BraveSearchResponse {
  web?: { results?: BraveWebResult[] };
}

export const braveSearchTool = tool({
  description:
    "Search the web for current information, news, or any topic using Brave Search.",
  parameters: z.object({
    query: z.string().describe("The search query"),
    count: z
      .number()
      .min(1)
      .max(10)
      .default(5)
      .describe("Number of results to return (1–10)"),
  }),
  execute: async ({ query, count }) => {
    const apiKey = process.env.BRAVE_SEARCH_API_KEY;
    if (!apiKey) {
      return {
        error:
          "Brave Search is not configured. Set the BRAVE_SEARCH_API_KEY environment variable.",
      };
    }

    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", String(count));

    const res = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip",
        "X-Subscription-Token": apiKey,
      },
    });

    if (!res.ok) {
      return { error: `Brave Search API error: ${res.status} ${res.statusText}` };
    }

    const data = (await res.json()) as BraveSearchResponse;

    const results =
      data.web?.results?.map((r) => ({
        title: r.title,
        url: r.url,
        description: r.description,
      })) ?? [];

    return { query, results };
  },
});
