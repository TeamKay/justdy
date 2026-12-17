
"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  BookOpen,
  CheckCircle2,
  CircleHelp,
  Clock3,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  Trophy,
  ArrowRight,
  RefreshCw,
  Sparkles,
} from "lucide-react";

type DailyChallenge = {
  id: string;
  challengeDate: string;
  gradeLevel: string;
  subject: string;
  topic: string;
  difficulty: string;
  title: string;
  question: string;
  options: string[];
  hint: string | null;
  points: number;
};

type ChallengeAttempt = {
  isCorrect: boolean;
  score: number;
  submittedAt: string;
  correctAnswer: string;
  explanation: string;
};

type ChallengeResponse = {
  challenge?: DailyChallenge | null;
  attempt?: ChallengeAttempt | null;
  message?: string;
  error?: string;
  accessStatus?: number;
};

type SubmissionResponse = {
  success?: boolean;
  result?: {
    isCorrect: boolean;
    score: number;
    correctAnswer: string;
    explanation: string;
    message: string;
  };
  attempt?: ChallengeAttempt | null;
  error?: string;
};

type ChallengeFetchError = Error & {
  status?: number;
};

const CHALLENGE_API = "/api/daily-challenge";

async function fetchChallenge(
  url: string,
): Promise<ChallengeResponse> {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
  });

  const data = (await response.json()) as ChallengeResponse;

  // Keep authentication and grade-level requirements
  // as displayable states rather than generic fetch errors.
  if (response.status === 401 || response.status === 409) {
    return {
      ...data,
      accessStatus: response.status,
    };
  }

  if (!response.ok) {
    const error = new Error(
      data.error || "We couldn't load today's challenge.",
    ) as ChallengeFetchError;

    error.status = response.status;
    throw error;
  }

  return data;
}

function difficultyClass(difficulty: string) {
  switch (difficulty.toUpperCase()) {
    case "EASY":
      return "border-emerald-400/20 bg-emerald-400/10 text-emerald-300";
    case "HARD":
      return "border-rose-400/20 bg-rose-400/10 text-rose-300";
    default:
      return "border-amber-400/20 bg-amber-400/10 text-amber-300";
  }
}

export default function DailyChallengeCard() {
  const [selectedAnswer, setSelectedAnswer] = useState("");
  const [hintVisible, setHintVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const {
    data,
    error: fetchError,
    isLoading,
    mutate,
  } = useSWR<ChallengeResponse, ChallengeFetchError>(
    CHALLENGE_API,
    fetchChallenge,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      shouldRetryOnError: false,
    },
  );

  const challenge = data?.challenge ?? null;
  const attempt = data?.attempt ?? null;
  const accessStatus = data?.accessStatus;

  const accessMessage =
    accessStatus === 401
      ? "Sign in to take part in your daily learning challenge."
      : accessStatus === 409
        ? "Add your school grade to receive a challenge matched to your learning level."
        : "";

  const accessHref =
    accessStatus === 401
      ? "/auth?mode=signin"
      : accessStatus === 409
        ? "/learner/complete-profile"
        : "";

  async function submitAnswer(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !challenge ||
      !selectedAnswer ||
      submitting ||
      attempt
    ) {
      return;
    }

    setSubmitting(true);
    setSubmitError("");

    try {
      const response = await fetch(CHALLENGE_API, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          challengeId: challenge.id,
          answer: selectedAnswer,
        }),
      });

      const resultData =
        (await response.json()) as SubmissionResponse;

      if (
        response.ok &&
        resultData.success &&
        resultData.result
      ) {
        const savedAttempt: ChallengeAttempt = {
          isCorrect: resultData.result.isCorrect,
          score: resultData.result.score,
          submittedAt: new Date().toISOString(),
          correctAnswer: resultData.result.correctAnswer,
          explanation: resultData.result.explanation,
        };

        // Update SWR cache directly.
        // No extra GET request or effect-based state update.
        await mutate(
          {
            challenge,
            attempt: savedAttempt,
          },
          {
            revalidate: false,
          },
        );

        return;
      }

      // If the learner has already submitted an answer,
      // display the server's previously saved attempt.
      if (response.status === 409 && resultData.attempt) {
        await mutate(
          {
            challenge,
            attempt: resultData.attempt,
          },
          {
            revalidate: false,
          },
        );

        setSelectedAnswer("");
        setSubmitError(
          "Your answer was already recorded. Here is your saved result.",
        );

        return;
      }

      throw new Error(
        resultData.error ||
          "Your answer could not be submitted.",
      );
    } catch (submitError) {
      setSubmitError(
        submitError instanceof Error
          ? submitError.message
          : "Your answer could not be submitted. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="daily-challenge-heading"
      className="mb-5 overflow-hidden rounded-2xl border border-[#3987FF]/20 bg-[#151B24]/95 shadow-[0_12px_45px_rgba(0,0,0,0.25)]"
    >
      {/* Header */}
      <div className="border-b border-white/[0.07] bg-gradient-to-r from-[#182438] via-[#17202C] to-[#151B24] px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3987FF]/25 bg-[#3987FF]/10 text-[#65A5FF]">
            <Trophy className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#65A5FF]">
              Justdy Learning
            </p>

            <h2
              id="daily-challenge-heading"
              className="mt-1 text-lg font-bold text-white sm:text-xl"
            >
              Daily Challenge
            </h2>
          </div>

          <div className="ml-auto hidden items-center gap-1.5 rounded-full border border-[#3987FF]/20 bg-[#3987FF]/10 px-3 py-1.5 text-xs font-semibold text-[#8DBBFF] sm:flex">
            <Sparkles className="h-3.5 w-3.5" />
            Learn something new
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-7">
        {/* Loading */}
        {isLoading ? (
          <div
            className="flex flex-col items-center justify-center gap-3 py-12 text-center"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle className="h-7 w-7 animate-spin text-[#3987FF]" />

            <p className="text-sm font-medium text-slate-300">
              Preparing your daily challenge...
            </p>

            <p className="text-xs text-slate-500">
              Finding a challenge for your learning level
            </p>
          </div>
        ) : accessMessage ? (
          /* Login / grade-level access */
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                <LockKeyhole className="h-5 w-5" />
              </div>

              <div className="min-w-0">
                <h3 className="font-bold text-white">
                  Your challenge is almost ready
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-300">
                  {accessMessage}
                </p>

                <Link
                  href={accessHref}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#3987FF] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#2675ED]"
                >
                  {accessStatus === 409 ? "Complete profile" : "Continue"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        ) : fetchError ? (
          /* Fetch error */
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-5">
            <p
              className="text-sm leading-6 text-rose-300"
              role="alert"
            >
              {fetchError.message ||
                "We couldn't load today's challenge."}
            </p>

            <button
              type="button"
              onClick={() => void mutate()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-400/20 bg-rose-400/10 px-4 py-2.5 text-sm font-semibold text-rose-200 transition hover:bg-rose-400/20"
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </button>
          </div>
        ) : !challenge ? (
          /* No challenge available */
          <div className="py-8 text-center sm:py-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3987FF]/20 bg-[#3987FF]/10 text-[#65A5FF]">
              <BookOpen className="h-7 w-7" />
            </div>

            <h3 className="mt-4 text-lg font-bold text-white">
              Your next challenge is being prepared!
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
              There&apos;s no challenge assigned to your grade today.
              Check back soon for your next learning mission.
            </p>

            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-500">
              <Clock3 className="h-3.5 w-3.5" />
              New challenges arrive daily
            </div>
          </div>
        ) : (
          <>
            {/* Challenge metadata */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#3987FF]/20 bg-[#3987FF]/10 px-3 py-1.5 text-xs font-bold text-[#8DBBFF]">
                {challenge.subject}
              </span>

              <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-300">
                {challenge.gradeLevel}
              </span>

              <span
                className={`rounded-full border px-3 py-1.5 text-xs font-bold ${difficultyClass(challenge.difficulty)}`}
              >
                {challenge.difficulty}
              </span>

              <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-400/[0.06] px-3 py-1.5 text-xs font-bold text-amber-300">
                <Trophy className="h-3.5 w-3.5" />
                {challenge.points} points
              </span>
            </div>

            {/* Question */}
            <div className="mt-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#65A5FF]">
                {challenge.topic}
              </p>

              <h3 className="mt-2 text-xl font-bold leading-snug text-white sm:text-2xl">
                {challenge.title}
              </h3>

              <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#0E141C] p-4 sm:p-5">
                <p className="whitespace-pre-wrap text-sm leading-7 text-slate-300 sm:text-base">
                  {challenge.question}
                </p>
              </div>
            </div>

            {/* Hint */}
            {challenge.hint && !attempt && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() =>
                    setHintVisible((visible) => !visible)
                  }
                  aria-expanded={hintVisible}
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-2.5 text-sm font-semibold text-amber-300 transition hover:bg-amber-400/[0.12]"
                >
                  <Lightbulb className="h-4 w-4" />
                  {hintVisible ? "Hide hint" : "Need a hint?"}
                </button>

                {hintVisible && (
                  <div className="mt-3 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Helpful hint
                    </p>

                    <p className="mt-2 text-sm leading-6 text-slate-300">
                      {challenge.hint}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Answer form */}
            <form onSubmit={submitAnswer} className="mt-6">
              <fieldset disabled={Boolean(attempt) || submitting}>
                <legend className="mb-3 text-sm font-bold text-white">
                  Choose your answer
                </legend>

                <div className="grid gap-3 sm:grid-cols-2">
                  {challenge.options.map((option, index) => {
                    const selected = selectedAnswer === option;

                    return (
                      <label
                        key={`${index}-${option}`}
                        className={`group flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                          selected
                            ? "border-[#3987FF] bg-[#3987FF]/10 ring-2 ring-[#3987FF]/20"
                            : "border-white/[0.08] bg-[#0E141C] hover:border-[#3987FF]/40 hover:bg-[#3987FF]/[0.04]"
                        } ${
                          attempt || submitting
                            ? "cursor-not-allowed opacity-75"
                            : ""
                        }`}
                      >
                        <input
                          type="radio"
                          name="daily-challenge-answer"
                          value={option}
                          checked={selected}
                          onChange={() => setSelectedAnswer(option)}
                          className="h-4 w-4 shrink-0 accent-[#3987FF]"
                        />

                        <span
                          className={`font-medium leading-6 ${
                            selected
                              ? "text-[#8DBBFF]"
                              : "text-slate-300"
                          }`}
                        >
                          {option}
                        </span>

                        {selected && (
                          <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-[#65A5FF]" />
                        )}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {!attempt && (
                <button
                  type="submit"
                  disabled={!selectedAnswer || submitting}
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#3987FF] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#2675ED] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Checking your answer...
                    </>
                  ) : (
                    <>
                      Submit my answer
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </form>

            {/* Submission error */}
            {submitError && (
              <p
                className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm leading-6 text-rose-300"
                role="alert"
              >
                {submitError}
              </p>
            )}

            {/* Result */}
            {attempt && (
              <div
                className={`mt-6 rounded-xl border p-4 sm:p-5 ${
                  attempt.isCorrect
                    ? "border-emerald-400/20 bg-emerald-400/[0.06]"
                    : "border-[#3987FF]/20 bg-[#3987FF]/[0.06]"
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      attempt.isCorrect
                        ? "bg-emerald-400/10 text-emerald-300"
                        : "bg-[#3987FF]/10 text-[#65A5FF]"
                    }`}
                  >
                    {attempt.isCorrect ? (
                      <CheckCircle2 className="h-6 w-6" />
                    ) : (
                      <CircleHelp className="h-6 w-6" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h4 className="font-bold text-white">
                      {attempt.isCorrect
                        ? "Brilliant work! You got it right."
                        : "Good effort! Every challenge is a chance to learn."}
                    </h4>

                    <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/[0.06] px-3 py-1.5 text-sm font-bold text-amber-300">
                      <Trophy className="h-4 w-4" />
                      You earned {attempt.score} points
                    </p>

                    <div className="mt-4 space-y-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Correct answer
                        </p>

                        <p className="mt-1 text-sm leading-6 text-slate-200">
                          {attempt.correctAnswer}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Let&apos;s understand why
                        </p>

                        <p className="mt-1 text-sm leading-6 text-slate-300">
                          {attempt.explanation}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Footer */}
            {!attempt && (
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.07] pt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <LockKeyhole className="h-3.5 w-3.5" />
                  One submission per challenge
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5" />
                  Earn points for correct answers
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
