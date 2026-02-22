"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useRef } from "react";

import { Button } from "@acme/ui/button";
import { Input } from "@acme/ui/input";

// ─── Annotation types (mirror packages/api/src/langgraph/bridge.ts) ──────────

interface ToolStartAnnotation {
  type: "tool_start";
  toolName: string;
  toolCallId: string;
  args: Record<string, unknown>;
}

interface ToolEndAnnotation {
  type: "tool_end";
  toolName: string;
  toolCallId: string;
  result: unknown;
}

type ToolAnnotation = ToolStartAnnotation | ToolEndAnnotation;

// Pull the per-message annotations and deduplicate by toolCallId so we
// always show the latest state (start → end) for each tool call.
function getToolEvents(annotations: unknown[] | undefined): ToolAnnotation[] {
  if (!annotations?.length) return [];
  const map = new Map<string, ToolAnnotation>();
  for (const raw of annotations) {
    const ann = raw as Partial<ToolAnnotation>;
    if (
      (ann.type === "tool_start" || ann.type === "tool_end") &&
      ann.toolCallId
    ) {
      map.set(ann.toolCallId, ann as ToolAnnotation);
    }
  }
  return [...map.values()];
}

// ─── Tool result types ────────────────────────────────────────────────────────

interface WeatherSuccess {
  location: string;
  temperature: string;
  condition: string;
  feelsLike: string;
  humidity: string;
  windSpeed: string;
}

interface SearchSuccess {
  query: string;
  results: { title: string; url: string; description: string }[];
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
  );
}

// ─── Weather card ─────────────────────────────────────────────────────────────

function WeatherCard({ ann }: { ann: ToolAnnotation }) {
  const args = ann.args as { location?: string };
  const locationLabel = args.location ?? "…";
  const isDone = ann.type === "tool_end";

  const base =
    "flex w-fit items-center gap-2 rounded-lg border px-3 py-1.5 text-xs";
  const theme =
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300";
  const errTheme =
    "border-red-200 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400";

  if (!isDone) {
    return (
      <div className={`${base} ${theme}`}>
        <span>🌤</span>
        <Spinner />
        <span>
          Checking weather for <span className="font-semibold">{locationLabel}</span>…
        </span>
      </div>
    );
  }

  const result = ann.result as WeatherSuccess | { error: string };

  if ("error" in result) {
    return (
      <div className={`${base} ${errTheme}`}>
        <span>🌤</span>
        <span>⚠ {result.error}</span>
      </div>
    );
  }

  return (
    <div className={`${base} ${theme}`}>
      <span>🌤</span>
      <span className="text-emerald-600 dark:text-emerald-400">✓</span>
      <span>
        <span className="font-semibold">{result.location}</span>
        {" · "}
        {result.temperature} · {result.condition} · 💧{result.humidity} · 💨
        {result.windSpeed}
      </span>
    </div>
  );
}

// ─── Search card ──────────────────────────────────────────────────────────────

function SearchCard({ ann }: { ann: ToolAnnotation }) {
  const args = ann.args as { query?: string };
  const queryLabel = args.query ?? "…";
  const isDone = ann.type === "tool_end";

  const base =
    "flex w-fit items-center gap-2 rounded-lg border px-3 py-1.5 text-xs";
  const theme =
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300";
  const errTheme =
    "border-red-200 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400";

  if (!isDone) {
    return (
      <div className={`${base} ${theme}`}>
        <span>🔍</span>
        <Spinner />
        <span>
          Searching the web for <span className="font-semibold">"{queryLabel}"</span>…
        </span>
      </div>
    );
  }

  const result = ann.result as SearchSuccess | { error: string };

  if ("error" in result) {
    return (
      <div className={`${base} ${errTheme}`}>
        <span>🔍</span>
        <span>⚠ {result.error}</span>
      </div>
    );
  }

  return (
    <div className={`${base} ${theme}`}>
      <span>🔍</span>
      <span className="text-emerald-600 dark:text-emerald-400">✓</span>
      <span>
        Found <span className="font-semibold">{result.results.length} results</span>{" "}
        for <span className="font-semibold">"{result.query}"</span>
      </span>
    </div>
  );
}

function ToolCard({ ann }: { ann: ToolAnnotation }) {
  if (ann.toolName === "weather") return <WeatherCard ann={ann} />;
  if (ann.toolName === "web_search") return <SearchCard ann={ann} />;
  // Generic fallback for future tools
  return (
    <div className="flex w-fit items-center gap-2 rounded-lg border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
      <span>⚙</span>
      {ann.type === "tool_start" ? <Spinner /> : <span className="text-emerald-600">✓</span>}
      <span>
        {ann.type === "tool_start"
          ? `Running ${ann.toolName}…`
          : `${ann.toolName} done`}
      </span>
    </div>
  );
}

// ─── Thinking dots ────────────────────────────────────────────────────────────

function ThinkingDots() {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-1 rounded-2xl bg-muted px-4 py-3">
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.3s]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.15s]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60" />
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ChatInterface() {
  const { messages, input, handleInputChange, handleSubmit, isLoading, error } =
    useChat({ api: "/api/chat" });

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const isThinking =
    isLoading && messages[messages.length - 1]?.role === "user";

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      {/* ── Message list ── */}
      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <div className="space-y-1 text-center">
              <p className="text-base font-medium">What can I help you with?</p>
              <p className="text-sm text-muted-foreground">
                I can check weather or search the web in real time.
              </p>
            </div>
          </div>
        )}

        <div className="mx-auto max-w-2xl space-y-6">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {m.role === "user" ? (
                <div className="max-w-[80%] rounded-2xl bg-primary px-4 py-2.5 text-primary-foreground">
                  <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                </div>
              ) : (
                <div className="max-w-[85%] space-y-2">
                  {/*
                   * Tool cards — sourced from message.annotations (written by
                   * the bridge via writeMessageAnnotation). Deduplicated by
                   * toolCallId so tool_end overwrites tool_start in the map.
                   */}
                  {getToolEvents(m.annotations).map((ann, i) => (
                    <ToolCard key={`${ann.toolCallId}-${i}`} ann={ann} />
                  ))}

                  {/* Streamed text response */}
                  {m.content && (
                    <div className="rounded-2xl bg-muted px-4 py-2.5">
                      <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Generic dots — only before first annotation or text arrives */}
          {isThinking && <ThinkingDots />}

          {error && (
            <div className="flex justify-center">
              <p className="text-sm text-destructive">Error: {error.message}</p>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* ── Input bar ── */}
      <div className="border-t p-4">
        <form onSubmit={handleSubmit} className="mx-auto flex max-w-2xl gap-2">
          <Input
            value={input}
            onChange={handleInputChange}
            placeholder="Ask about weather, search the web, or anything else…"
            disabled={isLoading}
            className="flex-1"
          />
          <Button type="submit" disabled={isLoading || !input.trim()}>
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}
