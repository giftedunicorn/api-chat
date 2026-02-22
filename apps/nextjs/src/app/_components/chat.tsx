"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useRef } from "react";

import { Button } from "@acme/ui/button";
import { Input } from "@acme/ui/input";

// ─── Tool result shapes (mirror packages/api/src/tools) ──────────────────────

interface WeatherResult {
  location: string;
  condition: string;
  temperature: string;
  feelsLike: string;
  humidity: string;
  windSpeed: string;
  error?: never;
}

interface WeatherError {
  error: string;
}

interface SearchResult {
  query: string;
  results: { title: string; url: string; description: string }[];
  error?: never;
}

interface SearchError {
  error: string;
}

// ─── Tool invocation types ────────────────────────────────────────────────────

type ToolInvocationState = "partial-call" | "call" | "result";

interface ToolInvocation {
  state: ToolInvocationState;
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  result?: unknown;
}

type MessagePart =
  | { type: "text"; text: string }
  | { type: "tool-invocation"; toolInvocation: ToolInvocation }
  | { type: string };

// ─── Spinner ──────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
  );
}

// ─── Weather tool card ────────────────────────────────────────────────────────

function WeatherCard({ invocation }: { invocation: ToolInvocation }) {
  const args = invocation.args as { location?: string };
  const locationLabel = args.location ?? "…";
  const isDone = invocation.state === "result";

  if (!isDone) {
    return (
      <div className="flex w-fit items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300">
        <span>🌤</span>
        <Spinner />
        <span>
          Checking weather for{" "}
          <span className="font-semibold">{locationLabel}</span>…
        </span>
      </div>
    );
  }

  const result = invocation.result as WeatherResult | WeatherError;

  if ("error" in result) {
    return (
      <div className="flex w-fit items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400">
        <span>🌤</span>
        <span>⚠ {result.error}</span>
      </div>
    );
  }

  return (
    <div className="flex w-fit items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300">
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

// ─── Web search tool card ─────────────────────────────────────────────────────

function SearchCard({ invocation }: { invocation: ToolInvocation }) {
  const args = invocation.args as { query?: string };
  const queryLabel = args.query ?? "…";
  const isDone = invocation.state === "result";

  if (!isDone) {
    return (
      <div className="flex w-fit items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300">
        <span>🔍</span>
        <Spinner />
        <span>
          Searching the web for{" "}
          <span className="font-semibold">"{queryLabel}"</span>…
        </span>
      </div>
    );
  }

  const result = invocation.result as SearchResult | SearchError;

  if ("error" in result) {
    return (
      <div className="flex w-fit items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400">
        <span>🔍</span>
        <span>⚠ {result.error}</span>
      </div>
    );
  }

  return (
    <div className="flex w-fit items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300">
      <span>🔍</span>
      <span className="text-emerald-600 dark:text-emerald-400">✓</span>
      <span>
        Found{" "}
        <span className="font-semibold">{result.results.length} results</span>{" "}
        for <span className="font-semibold">"{result.query}"</span>
      </span>
    </div>
  );
}

// ─── Generic fallback card ────────────────────────────────────────────────────

function GenericToolCard({ invocation }: { invocation: ToolInvocation }) {
  const isDone = invocation.state === "result";
  return (
    <div className="flex w-fit items-center gap-2 rounded-lg border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
      <span>⚙</span>
      {!isDone && <Spinner />}
      {isDone && <span className="text-emerald-600 dark:text-emerald-400">✓</span>}
      <span>
        {isDone
          ? `${invocation.toolName} completed`
          : `Running ${invocation.toolName}…`}
      </span>
    </div>
  );
}

// ─── Dispatcher ───────────────────────────────────────────────────────────────

function ToolCard({ invocation }: { invocation: ToolInvocation }) {
  if (invocation.toolName === "weather") return <WeatherCard invocation={invocation} />;
  if (invocation.toolName === "web_search") return <SearchCard invocation={invocation} />;
  return <GenericToolCard invocation={invocation} />;
}

// ─── Thinking dots (only before first part arrives) ──────────────────────────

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

  // Show generic dots only before the assistant has emitted any part at all
  const lastMsg = messages[messages.length - 1];
  const isThinking =
    isLoading &&
    lastMsg?.role === "user";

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
                  {(m.parts as MessagePart[] | undefined)?.map((part, i) => {
                    if (part.type === "tool-invocation") {
                      return (
                        <ToolCard key={i} invocation={part.toolInvocation} />
                      );
                    }
                    if (part.type === "text" && part.text) {
                      return (
                        <div key={i} className="rounded-2xl bg-muted px-4 py-2.5">
                          <p className="whitespace-pre-wrap text-sm">{part.text}</p>
                        </div>
                      );
                    }
                    return null;
                  }) ??
                    (m.content && (
                      <div className="rounded-2xl bg-muted px-4 py-2.5">
                        <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}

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
