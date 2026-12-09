import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertSetup } from "@/components/AlertSetup";
import { SkySkeleton } from "@/components/Skeletons";

export const metadata: Metadata = { title: "Sunrise alerts" };

export default function AlertsPage() {
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT?.replace(/^@/, "") || null;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-5 sm:px-6 sm:pt-8">
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl">Sunrise alerts</h1>
        <p className="mt-2 text-mist-300">
          A Telegram message around 9 PM when one of your beaches is worth the alarm, and silence on dull days. No account, no email.
        </p>
      </header>
      <Suspense fallback={<SkySkeleton className="h-96 !rounded-[1.75rem]" />}>
        <AlertSetup botName={bot} />
      </Suspense>
    </div>
  );
}
