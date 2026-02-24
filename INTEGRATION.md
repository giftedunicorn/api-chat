# Realtime Tool-Calling Status in Chat — Integration Summary

## Goal

Stream a LangGraph agent's tool-call lifecycle (start → running → done/error) to the React
frontend in real time, using only official SDKs with no hand-written bridge code.

---

## Key Package Versions

| Package | Version | Role |
|---|---|---|
| `ai` | `^6.0.0` | Core types (`UIMessage`, `UIMessageChunk`) + `createUIMessageStreamResponse` |
| `@ai-sdk/react` | `^3.0.0` | `useChat` hook with new `sendMessage` / `status` API |
| `@ai-sdk/langchain` | `^2.0.103` | Official adapter: `toBaseMessages` + `toUIMessageStream` |
| `@langchain/langgraph` | `^1.1.5` | `createReactAgent` + `.streamEvents()` |
| `@langchain/core` | `^1.1.27` | LangChain tool primitives |

> **Critical**: `@ai-sdk/langchain@2.x` requires `ai@6.x`. They are tightly coupled — don't mix
> major versions.

---

## Architecture

```
React (useChat)
  ↕  HTTP stream
Next.js Route Handler  (POST /api/chat)
  ↓  createAgentStream()
@acme/api/langgraph
  1. toBaseMessages(UIMessage[])        → LangChain BaseMessage[]
  2. agent.streamEvents({ messages })   → IterableReadableStream<StreamEvent>
  3. toUIMessageStream(eventStream)     → ReadableStream<UIMessageChunk>
  ↑  createUIMessageStreamResponse()
```

---

## The Official Bridge (`@ai-sdk/langchain`)

Two functions do all the work:

```ts
// packages/api/src/langgraph/index.ts
import { toBaseMessages, toUIMessageStream } from "@ai-sdk/langchain";

export async function createAgentStream(messages: UIMessage[]) {
  const lcMessages = await toBaseMessages(messages);            // AI SDK → LangChain
  const eventStream = agent.streamEvents(                       // LangGraph run
    { messages: lcMessages }, { version: "v2" }
  );
  return toUIMessageStream(eventStream, { onFinish, onError }); // LangChain → AI SDK stream
}
```

The route handler is then trivial:

```ts
// apps/nextjs/src/app/api/chat/route.ts
return createUIMessageStreamResponse({ stream: await createAgentStream(messages) });
```

---

## Tool Status in the Frontend (`DynamicToolUIPart`)

In `ai@6`, tool calls are no longer in `message.annotations` — they live in `message.parts` with
`type: "dynamic-tool"` and automatically transition through states as the stream progresses:

```
input-streaming → input-available → output-available | output-error
```

```tsx
// apps/nextjs/src/app/_components/chat.tsx
const toolParts = message.parts.filter(
  (p): p is DynamicToolUIPart => p.type === "dynamic-tool"
);

// Each part exposes:
//   .toolName   — name of the tool called
//   .state      — current lifecycle state (see above)
//   .input      — parsed tool arguments (available from input-available onwards)
//   .output     — tool return value (available when output-available)
//   .errorText  — error message (available when output-error)
```

No polling, no manual state management — the stream pushes state transitions automatically.

---

## `useChat` v3 Breaking Changes (`@ai-sdk/react@3.x`)

```ts
// OLD (@ai-sdk/react v1)
const { messages, handleSubmit, input, handleInputChange, isLoading } = useChat();

// NEW (@ai-sdk/react v3)
const { messages, status, sendMessage, error } = useChat();
const [input, setInput] = useState("");                          // manage input yourself
const isLoading = status === "submitted" || status === "streaming";
void sendMessage({ text: input });                               // replaces handleSubmit
```

`status` values: `"submitted"` | `"streaming"` | `"ready"` | `"error"`

`UIMessage` no longer has a `content: string` field. All content — text and tool calls — lives in
`message.parts`:

```ts
// Text
const text = message.parts
  .filter((p): p is TextUIPart => p.type === "text")
  .map((p) => p.text)
  .join("");

// Tool calls
const tools = message.parts.filter(
  (p): p is DynamicToolUIPart => p.type === "dynamic-tool"
);
```

---

## LangGraph Agent Setup

```ts
// createReactAgent builds the agent_node → tool_node loop automatically:
//   START → agent_node ──(tool calls?)──→ tool_node → agent_node → ...
//                       ↘──(no tools)──→ END

export const agent = createReactAgent({
  llm: model,
  tools: [weatherLCTool, braveSearchLCTool],
  prompt: systemPrompt,   // note: messageModifier is deprecated in langgraph v1+
});
```

Tools must return a string. Return `JSON.stringify(result)` for structured data — the tool part's
`.output` on the frontend will be that JSON string, so use `JSON.parse(part.output)` to render it.

---

## One Gotcha: TypeScript Cast Required

`toUIMessageStream` expects `AsyncIterable<AIMessageChunk>` but `streamEvents()` returns
`IterableReadableStream<StreamEvent>`. At runtime it works correctly; TypeScript needs a cast:

```ts
import type { AIMessageChunk } from "@langchain/core/messages";

toUIMessageStream(
  wrappedStream as AsyncIterable<AIMessageChunk>,
  callbacks,
)
```
