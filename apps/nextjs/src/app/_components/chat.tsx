"use client";

import { type DynamicToolUIPart, type TextUIPart } from "ai";
import { useChat } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@acme/ui/button";
import { Input } from "@acme/ui/input";

// ─── Tool result types (match what langgraph/tools.ts JSON-serialises) ────────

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

// Parse the raw tool output (a JSON string from our LangChain tools).
function parseOutput(output: unknown): unknown {
  if (typeof output === "string") {
    try {
      return JSON.parse(output);
    } catch {
      return output;
    }
  }
  return output;
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
  );
}

// ─── Weather card ─────────────────────────────────────────────────────────────

function WeatherCard({ part }: { part: DynamicToolUIPart }) {
  const base =
    "flex w-fit items-center gap-2 rounded-lg border px-3 py-1.5 text-xs";
  const theme =
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300";
  const errTheme =
    "border-red-200 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400";

  const args = part.input as { location?: string } | undefined;
  const locationLabel = args?.location ?? "…";

  // Still waiting for the model to finish sending tool args
  if (part.state === "input-streaming") {
    return (
      <div className={`${base} ${theme}`}>
        <span>🌤</span>
        <Spinner />
        <span>Checking weather…</span>
      </div>
    );
  }

  // Args complete, tool not yet executed
  if (part.state === "input-available") {
    return (
      <div className={`${base} ${theme}`}>
        <span>🌤</span>
        <Spinner />
        <span>
          Checking weather for{" "}
          <span className="font-semibold">{locationLabel}</span>…
        </span>
      </div>
    );
  }

  // Tool errored
  if (part.state === "output-error") {
    return (
      <div className={`${base} ${errTheme}`}>
        <span>🌤</span>
        <span>⚠ {part.errorText}</span>
      </div>
    );
  }

  // Tool completed — parse the JSON string returned by our LangChain tool
  const result = parseOutput(part.output) as WeatherSuccess | string;

  if (typeof result === "string") {
    return (
      <div className={`${base} ${errTheme}`}>
        <span>🌤</span>
        <span>⚠ {result}</span>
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

function SearchCard({ part }: { part: DynamicToolUIPart }) {
  const base =
    "flex w-fit items-center gap-2 rounded-lg border px-3 py-1.5 text-xs";
  const theme =
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300";
  const errTheme =
    "border-red-200 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400";

  const args = part.input as { query?: string } | undefined;
  const queryLabel = args?.query ?? "…";

  if (part.state === "input-streaming") {
    return (
      <div className={`${base} ${theme}`}>
        <span>🔍</span>
        <Spinner />
        <span>Searching the web…</span>
      </div>
    );
  }

  if (part.state === "input-available") {
    return (
      <div className={`${base} ${theme}`}>
        <span>🔍</span>
        <Spinner />
        <span>
          Searching the web for{" "}
          <span className="font-semibold">"{queryLabel}"</span>…
        </span>
      </div>
    );
  }

  if (part.state === "output-error") {
    return (
      <div className={`${base} ${errTheme}`}>
        <span>🔍</span>
        <span>⚠ {part.errorText}</span>
      </div>
    );
  }

  const result = parseOutput(part.output) as SearchSuccess | string;

  if (typeof result === "string") {
    return (
      <div className={`${base} ${errTheme}`}>
        <span>🔍</span>
        <span>⚠ {result}</span>
      </div>
    );
  }

  return (
    <div className={`${base} ${theme}`}>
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

// Generic fallback for unknown tools
function GenericToolCard({ part }: { part: DynamicToolUIPart }) {
  const isDone =
    part.state === "output-available" || part.state === "output-error";
  return (
    <div className="flex w-fit items-center gap-2 rounded-lg border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
      <span>⚙</span>
      {isDone ? (
        <span className="text-emerald-600">✓</span>
      ) : (
        <Spinner />
      )}
      <span>
        {isDone ? `${part.toolName} done` : `Running ${part.toolName}…`}
      </span>
    </div>
  );
}

function ToolCard({ part }: { part: DynamicToolUIPart }) {
  if (part.toolName === "weather") return <WeatherCard part={part} />;
  if (part.toolName === "web_search") return <SearchCard part={part} />;
  return <GenericToolCard part={part} />;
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
  // useChat v3: input/handleSubmit removed — manage input state yourself
  const { messages, status, sendMessage, error } = useChat();

  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const isLoading = status === "submitted" || status === "streaming";

  // Show thinking dots only while the server hasn't sent anything yet
  const isThinking = status === "submitted";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    void sendMessage({ text: input });
    setInput("");
  }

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
          {messages.map((m) => {
            // Collect text from all text parts
            const textContent = m.parts
              .filter((p): p is TextUIPart => p.type === "text")
              .map((p) => p.text)
              .join("");

            // Collect tool invocations (dynamic tools from LangGraph)
            const toolParts = m.parts.filter(
              (p): p is DynamicToolUIPart => p.type === "dynamic-tool",
            );

            return (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "user" ? (
                  <div className="max-w-[80%] rounded-2xl bg-primary px-4 py-2.5 text-primary-foreground">
                    <p className="whitespace-pre-wrap text-sm">{textContent}</p>
                  </div>
                ) : (
                  <div className="max-w-[85%] space-y-2">
                    {/*
                     * Tool cards — sourced from message.parts (DynamicToolUIPart).
                     * Each part transitions through states automatically:
                     *   input-streaming → input-available → output-available/output-error
                     */}
                    {toolParts.map((part) => (
                      <ToolCard key={part.toolCallId} part={part} />
                    ))}

                    {/* Streamed text response */}
                    {textContent && (
                      <div className="rounded-2xl bg-muted px-4 py-2.5">
                        <p className="whitespace-pre-wrap text-sm">
                          {textContent}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Thinking dots — shown while waiting for the first server chunk */}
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
            onChange={(e) => setInput(e.target.value)}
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
