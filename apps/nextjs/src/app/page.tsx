import { Suspense } from "react";
import Link from "next/link";

import { HydrateClient } from "~/trpc/server";
import { ChatInterface } from "./_components/chat";

export default function HomePage() {
  return (
    <HydrateClient>
      <main className="container h-screen py-16">
        <div className="flex flex-col items-center justify-center gap-4">
          <h1 className="text-5xl font-extrabold tracking-tight sm:text-[5rem]">
            Create <span className="text-primary">T3</span> Turbo
          </h1>

          <Link
            href="/chat"
            className="bg-primary text-primary-foreground rounded-full px-6 py-2 text-sm font-semibold transition hover:opacity-90"
          >
            Open AI Chat →
          </Link>

          <div className="w-full max-w-2xl overflow-y-scroll">
            <Suspense
              fallback={
                <div className="flex w-full flex-col gap-4">
                  <div className="bg-muted h-10 w-full animate-pulse rounded-md" />
                  <div className="bg-muted h-10 w-full animate-pulse rounded-md" />
                  <div className="bg-muted h-10 w-full animate-pulse rounded-md" />
                </div>
              }
            >
              <ChatInterface />
              <div className="bg-muted h-10 w-full animate-pulse rounded-md" />
              <div className="bg-muted h-10 w-full animate-pulse rounded-md" />
            </Suspense>
          </div>
        </div>
      </main>
    </HydrateClient>
  );
}
