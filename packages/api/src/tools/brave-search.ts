import { env } from "../env";

// ─── Types ────────────────────────────────────────────────────────────────────

interface BraveWebResult {
  title: string;
  url: string;
  description: string;
}

interface BraveSearchResponse {
  web?: { results?: BraveWebResult[] };
}

export interface SearchSuccess {
  query: string;
  results: { title: string; url: string; description: string }[];
}

export interface SearchError {
  error: string;
}

export type SearchResult = SearchSuccess | SearchError;

// ─── Execute ──────────────────────────────────────────────────────────────────

export async function executeBraveSearch({
  query,
  count = 5,
}: {
  query: string;
  count?: number;
}): Promise<SearchResult> {
  const apiKey = env.BRAVE_API_KEY;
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

  return {
    query,
    results:
      data.web?.results?.map((r) => ({
        title: r.title,
        url: r.url,
        description: r.description,
      })) ?? [],
  };
}
