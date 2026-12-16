
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  CircleHelp,
  Clock3,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  Trophy,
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

function difficultyClass(difficulty: string) {
  switch (difficulty.toUpperCase()) {
    case "EASY":
      return "bg-emerald-50 text-emerald-700";
    case "HARD":
      return "bg-rose-50 text-rose-700";
    default:
      return "bg-amber-50 text-amber-800";
  }
}

export default function DailyChallengeCard() {
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [attempt, setAttempt] = useState<ChallengeAttempt | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState("");
  const [hintVisible, setHintVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [accessMessage, setAccessMessage] = useState("");
  const [accessHref, setAccessHref] = useState("");

  const loadChallenge = useCallback(async (signal?: AbortSignal) => {


    try {
      const response = await fetch("/api/daily-challenge", {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal,
      });

      const data = (await response.json()) as ChallengeResponse;
      setError("");
        setAccessMessage("");
        setAccessHref("");

      if (!response.ok) {
        if (response.status === 401) {
          setAccessMessage("Sign in to take part in your daily learning challenge.");
          setAccessHref("/auth?mode=signin");
          return;
        }

        if (response.status === 409) {
          setAccessMessage(
            "Add your school grade to receive a challenge matched to your learning level.",
          );
          setAccessHref("/settings");
          return;
        }

        throw new Error(data.error || "We couldn't load today's challenge.");
      }

      setChallenge(data.challenge ?? null);
      setAttempt(data.attempt ?? null);
    } catch (loadError) {
      if (loadError instanceof Error && loadError.name === "AbortError") {
        return;
      }

      setError(
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load today's challenge.",
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

 useEffect(() => {
  const controller = new AbortController();

  void Promise.resolve().then(() => {
    if (!controller.signal.aborted) {
      return loadChallenge(controller.signal);
    }
  });

  return () => controller.abort();
}, [loadChallenge]);

  async function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!challenge || !selectedAnswer || submitting || attempt) {
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/daily-challenge", {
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

      const data = (await response.json()) as SubmissionResponse;

      if (response.ok && data.success && data.result) {
        setAttempt({
          isCorrect: data.result.isCorrect,
          score: data.result.score,
          submittedAt: new Date().toISOString(),
          correctAnswer: data.result.correctAnswer,
          explanation: data.result.explanation,
        });
        return;
      }

      // A previous submission is never replaced or scored again.
      if (response.status === 409 && data.attempt) {
        setAttempt(data.attempt);
        setSelectedAnswer("");
        setError(
          "Your answer was already recorded. Here is your saved result.",
        );
        return;
      }

      throw new Error(data.error || "Your answer could not be submitted.");
    } catch (submitError) {
      setError(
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
      className="mb-5 overflow-hidden rounded-lg border border-[#5b5b5088] bg-[#5b5b5088] shadow-sm"
    >
      <div className="p-5 sm:p-6">
        {loading ? (
          <div
            className="flex items-center justify-center gap-3 py-9 text-sm text-slate-600"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle className="h-5 w-5 animate-spin text-[#147D72]" />
            Preparing your daily challenge...
          </div>
        ) : accessMessage ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-start gap-3">
              <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold text-amber-950">
                  Your challenge is almost ready
                </p>
                <p className="mt-1 text-sm leading-6 text-amber-900">
                  {accessMessage}
                </p>
                <Link
                  href={accessHref}
                  className="mt-3 inline-flex font-semibold text-[#12685F] underline underline-offset-4"
                >
                  Continue
                </Link>
              </div>
            </div>
          </div>
        ) : error && !challenge ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
            <p className="text-sm font-medium text-rose-800" role="alert">
              {error}
            </p>
            <button
              type="button"
             onClick={() => {
                setLoading(true);
                void loadChallenge();
                }}
              className="mt-3 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-rose-800 ring-1 ring-rose-200 hover:bg-rose-100"
            >
              Try again
            </button>
          </div>
        ) : !challenge ? (
          <div className="py-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#E9F5F2] text-[#147D72]">
              <BookOpen className="h-6 w-6" />
            </div>
            <h3 className="mt-3 font-bold text-white">
              Your next challenge is being prepared!
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#ecec0f77]">
              There&apos;s no challenge assigned to your grade today. Check
              back soon for your next learning mission.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#E9F5F2] px-3 py-1 text-xs font-bold text-[#12685F]">
                {challenge.subject}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {challenge.gradeLevel}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${difficultyClass(challenge.difficulty)}`}
              >
                {challenge.difficulty}
              </span>
              <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Trophy className="h-3.5 w-3.5" />
                {challenge.points} points
              </span>
            </div>

            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#147D72]">
                {challenge.topic}
              </p>
              <h3 className="mt-1 text-xl font-bold text-slate-900">
                {challenge.title}
              </h3>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                {challenge.question}
              </p>
            </div>

            {challenge.hint && !attempt && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setHintVisible((visible) => !visible)}
                  aria-expanded={hintVisible}
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  <Lightbulb className="h-4 w-4" />
                  {hintVisible ? "Hide hint" : "Need a hint?"}
                </button>

                {hintVisible && (
                  <p className="mt-2 rounded-lg bg-amber-50/70 p-3 text-sm leading-6 text-amber-950">
                    {challenge.hint}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={submitAnswer} className="mt-5">
              <fieldset disabled={Boolean(attempt) || submitting}>
                <legend className="mb-3 text-sm font-bold text-slate-900">
                  Choose your answer
                </legend>

                <div className="grid gap-2 sm:grid-cols-2">
                  {challenge.options.map((option, index) => {
                    const selected = selectedAnswer === option;

                    return (
                      <label
                        key={`${index}-${option}`}
                        className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                          selected
                            ? "border-[#147D72] bg-[#E9F5F2] text-[#105D55] ring-2 ring-[#147D72]/15"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#147D72]/50 hover:bg-slate-50"
                        } ${attempt || submitting ? "cursor-not-allowed opacity-75" : ""}`}
                      >
                        <input
                          type="radio"
                          name="daily-challenge-answer"
                          value={option}
                          checked={selected}
                          onChange={() => setSelectedAnswer(option)}
                          className="h-4 w-4 accent-[#147D72]"
                        />
                        <span className="font-medium">{option}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {!attempt && (
                <button
                  type="submit"
                  disabled={!selectedAnswer || submitting}
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#147D72] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#10685F] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Checking your answer...
                    </>
                  ) : (
                    <>
                      Submit my answer
                      <BookOpen className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </form>

            {error && (
              <p className="mt-3 text-sm text-rose-700" role="alert">
                {error}
              </p>
            )}

            {attempt && (
              <div
                className={`mt-5 rounded-xl border p-4 sm:p-5 ${
                  attempt.isCorrect
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-sky-200 bg-sky-50"
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="flex items-start gap-3">
                  {attempt.isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                  ) : (
                    <CircleHelp className="mt-0.5 h-6 w-6 shrink-0 text-sky-700" />
                  )}

                  <div className="min-w-0">
                    <h4
                      className={`font-bold ${
                        attempt.isCorrect
                          ? "text-emerald-950"
                          : "text-sky-950"
                      }`}
                    >
                      {attempt.isCorrect
                        ? "Brilliant work! You got it right."
                        : "Good effort! Every challenge is a chance to learn."}
                    </h4>

                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      You earned {attempt.score} points.
                    </p>

                    <p className="mt-3 text-sm leading-6 text-slate-700">
                      <strong>Correct answer:</strong>{" "}
                      {attempt.correctAnswer}
                    </p>

                    <p className="mt-2 text-sm leading-6 text-slate-700">
                      <strong>Let&apos;s understand why:</strong>{" "}
                      {attempt.explanation}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!attempt && (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5" />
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
