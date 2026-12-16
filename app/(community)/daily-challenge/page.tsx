
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  Trophy,
} from "lucide-react";

import DailyChallengeCard from "@/app/_components/community/DailyChallengeCard";

export const metadata = {
  title: "Daily Challenge | Justdy",
  description:
    "Take today's learning challenge, test your knowledge and earn points on Justdy.",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function DailyChallengePage() {
  return (
    <main className="min-h-screen bg-[#090D12] px-4 pb-28 pt-6 text-white sm:px-6 sm:pt-8">
      <div className="mx-auto w-full max-w-3xl">

        {/* Back navigation */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to community
        </Link>

        {/* Challenge heading */}
        <section className="mt-7 overflow-hidden rounded-2xl border border-[#6ED5C4]/20 bg-gradient-to-br from-[#302044] via-[#251936] to-[#101419] p-5 shadow-xl sm:p-8">

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#6ED5C4]/15 text-[#6ED5C4]">
              <Sparkles className="h-6 w-6" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6ED5C4]">
                Justdy Learning
              </p>
              <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
                Daily Challenge
              </h1>
            </div>
          </div>

          <p className="mt-5 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
            Challenge yourself every day. Solve questions,
            test your understanding and earn points as you
            continue your learning journey.
          </p>

          <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#A8E7DC]">
            <Trophy className="h-4 w-4" />
            Learn something new every day.
          </div>
        </section>

        {/* Actual interactive challenge */}
        <section className="mt-6">
          <DailyChallengeCard />
        </section>

      </div>
    </main>
  );
}
