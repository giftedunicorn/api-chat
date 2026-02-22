import { ChatInterface } from "../_components/chat";

export const metadata = { title: "Chat" };

export default function ChatPage() {
  return (
    <main className="flex min-h-screen flex-col">
      <header className="border-b px-4 py-3">
        <h1 className="text-lg font-semibold">AI Chat</h1>
      </header>
      <ChatInterface />
    </main>
  );
}
