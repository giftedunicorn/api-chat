"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useRef } from "react";

import { Button } from "@acme/ui/button";
import { Input } from "@acme/ui/input";

// ─── Types ────────────────────────────────────────────────────────────────────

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

// ─── Tool status card ─────────────────────────────────────────────────────────

const TOOL_META: Record<string, { icon: string; verb: string }> = {
  weather: { icon: "🌤", verb: "Checking weather" },
  web_search: { icon: "🔍", verb: "Searching the web" },
};

function ToolCard({ invocation }: { invocation: ToolInvocation }) {
  const meta = TOOL_META[invocation.toolName] ?? {
    icon: "⚙",
    verb: `Running ${invocation.toolName}`,
  };
  const isDone = invocation.state === "result";

  // Build a human-readable detail string from the tool args
  const detail =
    invocation.toolName === "weather"
      ? `for "${String(invocation.args.location ?? "")}"`
      : invocation.toolName === "web_search"
        ? `"${String(invocation.args.query ?? "")}"`
        : "";

  return (
    <div
      className={`flex w-fit items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
        isDone
          ? "border-border bg-muted/40 text-muted-foreground"
          : "border-primary/30 bg-primary/5 text-primary"
      }`}
    >
      <span>{meta.icon}</span>
      {!isDone && (
        <span className="inline-block animate-spin text-[10px]">⟳</span>
      )}
      {isDone && <span className="text-emerald-500">✓</span>}
      <span>
        {isDone ? `${meta.verb} done` : `${meta.verb} ${detail}`}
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

  // True while the assistant hasn't emitted any parts yet for the latest turn
  const isThinking =
    isLoading &&
    messages[messages.length - 1]?.role === "user";

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      {/* ── Message list ── */}
      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <div className="space-y-1 text-center">
              <p className="text-base font-medium">What can I help you with?</p>
              <p className="text-sm text-muted-foreground">
                Ask me anything — I can check weather or search the web.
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
                // ── User bubble ──
                <div className="max-w-[80%] rounded-2xl bg-primary px-4 py-2.5 text-primary-foreground">
                  <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                </div>
              ) : (
                // ── Assistant turn: render each part in order ──
                <div className="max-w-[85%] space-y-2">
                  {(m.parts as MessagePart[] | undefined)?.map((part, i) => {
                    if (part.type === "tool-invocation") {
                      return (
                        <ToolCard
                          key={i}
                          invocation={part.toolInvocation}
                        />
                      );
                    }
                    if (part.type === "text" && part.text) {
                      return (
                        <div
                          key={i}
                          className="rounded-2xl bg-muted px-4 py-2.5"
                        >
                          <p className="whitespace-pre-wrap text-sm">
                            {part.text}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }) ??
                    // Fallback for messages that have no parts yet
                    (m.content && (
                      <div className="rounded-2xl bg-muted px-4 py-2.5">
                        <p className="whitespace-pre-wrap text-sm">
                          {m.content}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}

          {/* Thinking indicator — shown before the first assistant part arrives */}
          {isThinking && <ThinkingDots />}

          {error && (
            <div className="flex justify-center">
              <p className="text-sm text-destructive">
                Error: {error.message}
              </p>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* ── Input bar ── */}
      <div className="border-t p-4">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-2xl gap-2"
        >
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
