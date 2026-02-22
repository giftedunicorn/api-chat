# Vercel AI SDK — How It Works & Key Features

> This doc uses the code in this repo as running examples.
> Stack: Next.js · Gemini 2.0 Flash · `ai` v4 · `@ai-sdk/google` · `@ai-sdk/react`

---

## Table of Contents

1. [The Big Picture](#1-the-big-picture)
2. [The Streaming Protocol](#2-the-streaming-protocol)
3. [Core Server API](#3-core-server-api)
4. [Core Client API](#4-core-client-api)
5. [Tools & Agents](#5-tools--agents)
6. [Structured Output](#6-structured-output)
7. [Multi-modal Input](#7-multi-modal-input)
8. [Embeddings](#8-embeddings)
9. [Middleware & Telemetry](#9-middleware--telemetry)
10. [Provider Swap in One Line](#10-provider-swap-in-one-line)
11. [Patterns & Tips](#11-patterns--tips)

---

## 1. The Big Picture

The AI SDK is three things layered on top of each other:

```
┌─────────────────────────────────────────┐
│           Provider layer                │
│  @ai-sdk/google  @ai-sdk/openai  etc.   │  ← normalises every LLM API
├─────────────────────────────────────────┤
│             Core layer  (ai)            │
│  streamText  generateText  streamObject │  ← runs on the server
├─────────────────────────────────────────┤
│           UI layer (@ai-sdk/react)      │
│  useChat  useCompletion  useObject      │  ← runs in the browser
└─────────────────────────────────────────┘
```

**Provider layer** normalises every vendor's quirky HTTP API into a single `LanguageModel` interface.
**Core layer** calls the model, handles tool execution loops, and serialises everything into a streaming protocol.
**UI layer** deserialises that stream and exposes reactive state — no WebSockets, no polling, no custom state management needed.

### In this repo

```
packages/api/src/chat.ts        ← core layer (server)
apps/nextjs/src/app/api/chat/route.ts   ← transport (HTTP boundary)
apps/nextjs/src/app/_components/chat.tsx  ← UI layer (browser)
```

---

## 2. The Streaming Protocol

When you call `result.toDataStreamResponse()`, the response body is a **persistent chunked HTTP stream**. It never closes until the model is done. Each line is one event:

```
<type_code>:<json_payload>\n
```

| Code | Event | When it fires |
|------|-------|---------------|
| `0:` | Text delta | Every new token the model emits |
| `b:` | Tool call start | Model decides to invoke a tool |
| `c:` | Tool args delta | Args stream in character-by-character |
| `a:` | Tool call complete | Full args received |
| `9:` | Tool result | Tool executed, result returned to model |
| `e:` | Step finish | One model turn complete |
| `d:` | Stream finish | Entire generation done |
| `3:` | Error | Something went wrong |

### What an actual stream looks like

Ask: *"What's the weather in Tokyo?"*

```
b:{"toolCallId":"call_1","toolName":"weather"}
c:{"toolCallId":"call_1","argsTextDelta":"{\"loc"}
c:{"toolCallId":"call_1","argsTextDelta":"ation\":\"Tokyo\"}"}
a:{"toolCallId":"call_1","toolName":"weather","args":{"location":"Tokyo"}}
9:{"toolCallId":"call_1","result":{"location":"Tokyo, Japan","temperature":"22°C","condition":"Clear sky",...}}
e:{"finishReason":"tool-calls","usage":{"promptTokens":120,"completionTokens":18}}
0:"The "
0:"current "
0:"weather "
0:"in "
0:"Tokyo "
0:"is "
0:"22°C "
0:"and clear."
d:{"finishReason":"stop","usage":{"promptTokens":210,"completionTokens":34}}
```

`useChat` parses this stream and maintains `message.parts[]` as live reactive state:

```
b: → parts: [{ type: "tool-invocation", state: "partial-call", toolName: "weather" }]
c: → parts: [{ ..., args: { location: "Tok" } }]           // re-render
a: → parts: [{ ..., state: "call", args: { location: "Tokyo" } }]  // re-render
9: → parts: [{ ..., state: "result", result: {...} }]       // re-render
0: → parts: [..., { type: "text", text: "The " }]           // re-render
```

**Every re-render is triggered by a new chunk arriving over the wire.** React does the rest.

---

## 3. Core Server API

### `streamText` — the workhorse

```ts
import { streamText } from "ai";
import { google } from "@ai-sdk/google";

const result = streamText({
  model: google("gemini-2.0-flash"),
  system: "You are a helpful assistant.",
  messages,          // { role, content }[]
  tools,             // tool definitions
  maxSteps: 5,       // allow multi-turn tool loops
  temperature: 0.7,
  maxTokens: 2000,
});

return result.toDataStreamResponse();
```

### `generateText` — when you don't need streaming

```ts
import { generateText } from "ai";

const { text, usage, finishReason } = await generateText({
  model: google("gemini-2.0-flash"),
  prompt: "Summarise this article in 3 bullet points: ...",
});

console.log(text);         // "• Point one\n• Point two\n• ..."
console.log(usage);        // { promptTokens: 800, completionTokens: 60 }
console.log(finishReason); // "stop"
```

Use `generateText` for background jobs, cron tasks, or any server-side work where you don't need to stream to a browser.

### Reading the stream on the server

You can also consume the stream server-side for logging, post-processing, etc.:

```ts
const result = streamText({ model, messages });

// Async iterator — fires for every token
for await (const chunk of result.textStream) {
  process.stdout.write(chunk);
}

// Resolved values available after streaming completes
const finalText = await result.text;
const usage     = await result.usage;
const steps     = await result.steps; // every tool call round-trip
```

---

## 4. Core Client API

### `useChat` — chat with streaming + tool visibility

```tsx
import { useChat } from "@ai-sdk/react";

const {
  messages,           // Message[] — the full conversation
  input,              // current textarea value
  handleInputChange,  // onChange handler
  handleSubmit,       // onSubmit handler
  isLoading,          // true while stream is open
  error,              // Error | undefined
  stop,               // cancel the stream
  reload,             // retry last message
  append,             // programmatically add a message
} = useChat({ api: "/api/chat" });
```

#### `message.parts` — the key to rich UIs

Each `Message` from the assistant has a `parts` array. Instead of rendering `message.content` (a plain string), iterate `parts` to get granular control:

```tsx
{message.parts.map((part, i) => {
  if (part.type === "text") {
    return <p key={i}>{part.text}</p>;              // streams token by token
  }
  if (part.type === "tool-invocation") {
    return <ToolCard key={i} invocation={part.toolInvocation} />;
  }
})}
```

`toolInvocation.state` transitions: `"partial-call"` → `"call"` → `"result"`

This is exactly how the tool status cards in this repo work.

### `useCompletion` — single prompt, no history

```tsx
import { useCompletion } from "@ai-sdk/react";

const { completion, input, handleInputChange, handleSubmit } = useCompletion({
  api: "/api/complete",
});

// completion streams in as text
return <p>{completion}</p>;
```

Good for: autocomplete, summarise-on-demand, single-shot text generation.

### `useObject` — stream structured JSON

```tsx
import { useObject } from "@ai-sdk/react";
import { z } from "zod";

const { object, submit, isLoading } = useObject({
  api: "/api/extract",
  schema: z.object({
    title: z.string(),
    tags: z.array(z.string()),
    sentiment: z.enum(["positive", "negative", "neutral"]),
  }),
});

// object.title streams in character by character
// object.tags[0] appears as soon as the first array item is complete
return <pre>{JSON.stringify(object, null, 2)}</pre>;
```

---

## 5. Tools & Agents

### Defining a tool

```ts
import { tool } from "ai";
import { z } from "zod";

const weatherTool = tool({
  description: "Get current weather for a location",
  parameters: z.object({
    location: z.string().describe("City name, e.g. 'Tokyo'"),
  }),
  execute: async ({ location }) => {
    const data = await fetchWeather(location); // your logic here
    return { temperature: "22°C", condition: "Sunny" };
  },
});
```

**Three parts:**
1. `description` — what the model reads to decide *when* to use it
2. `parameters` — Zod schema → auto-converted to JSON Schema for the model
3. `execute` — runs on the server, result sent back to the model

### `maxSteps` — multi-turn agent loops

Without `maxSteps`, the stream stops after the first tool call. With it, the model can chain:

```
User: "Search for the best coffee shops in Tokyo then check the weather there"

Step 1: model → calls web_search("best coffee shops Tokyo")
Step 2: model reads result → calls weather("Tokyo")
Step 3: model reads both results → writes final answer
```

```ts
streamText({
  model,
  messages,
  tools: { weather: weatherTool, web_search: braveSearchTool },
  maxSteps: 5,  // max rounds of tool call → result → model
});
```

### Human-in-the-loop tools (no `execute`)

If you omit `execute`, the tool call pauses the stream and hands back the args to the client. The UI decides what to do next:

```ts
const confirmTool = tool({
  description: "Ask the user to confirm a destructive action",
  parameters: z.object({
    action: z.string(),
    details: z.string(),
  }),
  // no execute — control returns to the client
});
```

Client receives `state: "call"` and can show a confirmation dialog, then call `append()` with the tool result to continue.

---

## 6. Structured Output

### `generateObject` — guaranteed JSON that matches your schema

```ts
import { generateObject } from "ai";
import { z } from "zod";

const { object } = await generateObject({
  model: google("gemini-2.0-flash"),
  schema: z.object({
    name: z.string(),
    technologies: z.array(z.string()),
    difficulty: z.enum(["beginner", "intermediate", "advanced"]),
    estimatedHours: z.number(),
  }),
  prompt: "Create a project idea for learning Rust",
});

// object is fully typed — no JSON.parse, no casting
console.log(object.name);           // "CLI Task Manager"
console.log(object.technologies);   // ["Rust", "Tokio", "SQLite"]
console.log(object.difficulty);     // "intermediate"
```

The SDK uses the provider's structured output / function-calling mode to guarantee the schema is respected — no more `JSON.parse(text.match(/```json(.*?)```/s)[1])` hacks.

### `streamObject` — stream JSON as it forms

```ts
import { streamObject } from "ai";

const { partialObjectStream } = streamObject({
  model: google("gemini-2.0-flash"),
  schema: z.object({ title: z.string(), summary: z.string(), keyPoints: z.array(z.string()) }),
  prompt: "Summarise the history of the internet",
});

for await (const partial of partialObjectStream) {
  console.log(partial);
  // { title: "Hist" }
  // { title: "History of the" }
  // { title: "History of the Internet", summary: "The intern" }
  // ...
}
```

Combined with `useObject` on the client, each field renders as soon as it's available.

---

## 7. Multi-modal Input

### Images

```ts
import { generateText } from "ai";

const { text } = await generateText({
  model: google("gemini-2.0-flash"),
  messages: [
    {
      role: "user",
      content: [
        { type: "text", text: "What's wrong with this code?" },
        {
          type: "image",
          image: new URL("https://example.com/screenshot.png"),
          // or: image: fs.readFileSync("./screenshot.png") (Buffer)
          // or: image: base64String
        },
      ],
    },
  ],
});
```

### Files / PDFs

```ts
messages: [
  {
    role: "user",
    content: [
      { type: "text", text: "Summarise this document" },
      {
        type: "file",
        data: pdfBuffer,
        mimeType: "application/pdf",
      },
    ],
  },
]
```

---

## 8. Embeddings

### Single embedding

```ts
import { embed } from "ai";
import { google } from "@ai-sdk/google";

const { embedding } = await embed({
  model: google.textEmbeddingModel("text-embedding-004"),
  value: "The quick brown fox",
});

console.log(embedding); // Float32Array of 768 dimensions
```

### Batch embeddings (much faster for large sets)

```ts
import { embedMany } from "ai";

const { embeddings } = await embedMany({
  model: google.textEmbeddingModel("text-embedding-004"),
  values: ["first document", "second document", "third document"],
});

// embeddings[0], embeddings[1], embeddings[2]
```

### Cosine similarity for semantic search

```ts
import { cosineSimilarity } from "ai";

const score = cosineSimilarity(embedding1, embedding2);
// 1.0 = identical meaning, 0.0 = unrelated, -1.0 = opposite
```

---

## 9. Middleware & Telemetry

### Logging middleware

Wrap any model to intercept every call without changing business logic:

```ts
import { wrapLanguageModel, extractReasoningMiddleware } from "ai";

const loggingMiddleware = {
  wrapGenerate: async ({ doGenerate, params }) => {
    console.log("→ prompt tokens:", params.prompt.length);
    const result = await doGenerate();
    console.log("← completion tokens:", result.usage?.completionTokens);
    return result;
  },
  wrapStream: async ({ doStream, params }) => {
    const { stream, ...rest } = await doStream();
    // you can intercept the stream here
    return { stream, ...rest };
  },
};

const wrappedModel = wrapLanguageModel({
  model: google("gemini-2.0-flash"),
  middleware: loggingMiddleware,
});
```

### Built-in: reasoning extraction

Strip `<think>…</think>` blocks from models that emit them (e.g. DeepSeek, QwQ):

```ts
import { wrapLanguageModel, extractReasoningMiddleware } from "ai";

const model = wrapLanguageModel({
  model: google("gemini-2.0-flash-thinking"),
  middleware: extractReasoningMiddleware({ tagName: "think" }),
});

// result now has a separate .reasoning field
const result = streamText({ model, prompt: "..." });
const reasoning = await result.reasoning; // the model's chain-of-thought
const text      = await result.text;      // the final answer only
```

### OpenTelemetry

```ts
streamText({
  model,
  messages,
  experimental_telemetry: {
    isEnabled: true,
    functionId: "chat-endpoint",
    metadata: { userId: session.userId },
  },
});
```

Traces appear in any OTel-compatible backend (Langfuse, Datadog, Honeycomb, etc.) with full token counts, latency per step, and tool call spans.

---

## 10. Provider Swap in One Line

Because every provider implements the same `LanguageModel` interface, switching models is a one-line change:

```ts
// Google Gemini (current)
import { google } from "@ai-sdk/google";
const model = google("gemini-2.0-flash");

// OpenAI GPT-4o
import { openai } from "@ai-sdk/openai";
const model = openai("gpt-4o");

// Anthropic Claude
import { anthropic } from "@ai-sdk/anthropic";
const model = anthropic("claude-opus-4-6");

// Ollama (local, free)
import { ollama } from "ollama-ai-provider";
const model = ollama("llama3.2");

// Groq (fast inference)
import { groq } from "@ai-sdk/groq";
const model = groq("llama-3.1-70b-versatile");
```

`streamText`, `generateText`, `generateObject`, `useChat` — everything above works identically regardless of which model you plug in. The provider layer handles all the API differences.

---

## 11. Patterns & Tips

### Pattern: separate model config from business logic

```ts
// packages/api/src/chat.ts  ← single source of truth
export const chatModel  = google("gemini-2.0-flash");
export const embedModel = google.textEmbeddingModel("text-embedding-004");

// anywhere in the codebase
import { chatModel } from "@acme/api/chat";
const result = streamText({ model: chatModel, ... });
```

One change here → propagates everywhere. No hunting across route files.

### Pattern: tool registry

```ts
// packages/api/src/tools/index.ts
export const tools = {
  weather:    weatherTool,
  web_search: braveSearchTool,
  // add more here without touching chat.ts
};

// packages/api/src/chat.ts
import { tools } from "./tools";
streamText({ model, messages, tools, maxSteps: 5 });
```

### Pattern: `onStepFinish` for side effects

```ts
streamText({
  model,
  messages,
  tools,
  maxSteps: 5,
  onStepFinish: ({ text, toolCalls, toolResults, usage }) => {
    // runs after EACH step — great for logging or saving to DB
    await db.insert(chatLogs).values({
      step: toolCalls[0]?.toolName ?? "text",
      tokens: usage.totalTokens,
    });
  },
});
```

### Pattern: abort a stream

```ts
// client
const { stop } = useChat({ api: "/api/chat" });
<button onClick={stop}>Stop generating</button>

// server — pass a signal so the model call is cancelled too
export async function POST(req: Request) {
  const result = streamText({
    model,
    messages,
    abortSignal: req.signal, // ← browser AbortSignal propagates through
  });
  return result.toDataStreamResponse();
}
```

### Pattern: stream custom metadata alongside text

```ts
import { createDataStream, createDataStreamResponse } from "ai";

export async function POST(req: Request) {
  return createDataStreamResponse({
    execute: async (dataStream) => {
      // write arbitrary JSON the client can read via useChat's `data` field
      dataStream.writeData({ step: "fetching context", timestamp: Date.now() });

      const result = streamText({ model, messages, tools });
      result.mergeIntoDataStream(dataStream);
    },
  });
}

// client
const { data } = useChat({ api: "/api/chat" });
// data = [{ step: "fetching context", timestamp: 1234567890 }, ...]
```

---

## Quick Reference

| Goal | Function |
|------|----------|
| Stream text to browser | `streamText` + `toDataStreamResponse` + `useChat` |
| Generate text server-side | `generateText` |
| Guaranteed JSON output | `generateObject` |
| Stream JSON to browser | `streamObject` + `useObject` |
| Single-shot completion UI | `useCompletion` |
| Semantic search | `embed` / `embedMany` + `cosineSimilarity` |
| Agent with tools | `streamText` + `tools` + `maxSteps` |
| Human-in-the-loop | `tool()` without `execute` |
| Intercept any model | `wrapLanguageModel` + middleware |
| Observability | `experimental_telemetry` |
| Switch LLM provider | Change one import |
