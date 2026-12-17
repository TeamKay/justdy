"use client";

import { useEffect, useState, useTransition } from "react";
import { joinSocialChallenge, submitSocialChallengeAnswer } from "@/app/actions/social-challenge";
import type { SocialFeedViewer } from "@/lib/social/feed";

type ChallengeData = {
  id: string;
  opensAt: Date | string;
  closesAt: Date | string;
  maxScore: number;
  status: string;
  participantCount: number;
  viewerJoined: boolean;
  viewerSubmission: {
    answer: string;
    status: string;
    score: number | null;
    feedback: string | null;
    submittedAt: Date | string;
  } | null;
};

type Props = {
  challenge: ChallengeData;
  viewer: SocialFeedViewer;
};

function formatDate(value: Date | string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function SocialChallengeParticipation({ challenge, viewer }: Props) {
  const [joined, setJoined] = useState(challenge.viewerJoined);
  const [participantCount, setParticipantCount] = useState(challenge.participantCount);
  const [answer, setAnswer] = useState(challenge.viewerSubmission?.answer ?? "");
  const [submission, setSubmission] = useState(challenge.viewerSubmission);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

 // Keep render pure and avoid server/client hydration time mismatches.
const [now, setNow] = useState(0);

useEffect(() => {
  const updateNow = () => setNow(Date.now());

  updateNow();

  const intervalId = window.setInterval(updateNow, 30_000);

  return () => window.clearInterval(intervalId);
}, []);
  const opensAt = new Date(challenge.opensAt).getTime();
  const closesAt = new Date(challenge.closesAt).getTime();
  const isOpen = challenge.status === "OPEN" && now >= opensAt && now < closesAt;
  const hasOpened = now >= opensAt;
  const hasClosed = now >= closesAt;

  function join() {
    setMessage(null);
    startTransition(async () => {
      const result = await joinSocialChallenge(challenge.id);
      if (!result.success) {
        setMessage(result.error);
        return;
      }
      setJoined(true);
      setParticipantCount(result.participantCount);
      setMessage(result.alreadyJoined ? "You’ve already joined." : "You’re in! You can now submit your answer.");
    });
  }

  function submit() {
    setMessage(null);
    startTransition(async () => {
      const result = await submitSocialChallengeAnswer(challenge.id, answer);
      if (!result.success) {
        setMessage(result.error);
        return;
      }
      setSubmission({
        answer,
        status: result.submission.status,
        score: null,
        feedback: null,
        submittedAt: result.submission.submittedAt,
      });
      setMessage("Answer submitted. You can update it until the deadline; updates reset grading and feedback.");
    });
  }

  return (
    <section className="mt-4 rounded-xl border border-[#3987FF]/25 bg-[#121C2B]/95 p-4 text-[#F1F0EC] shadow-inner sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3987FF]/30 bg-[#3987FF]/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#8AB8FF]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3987FF]" />
            Justdy Challenge
          </div>
          <p className="mt-3 text-sm text-[#AAB6C8]">
            {hasClosed ? "Challenge closed" : hasOpened ? "Submission deadline" : "Opens"}{" "}
            <span className="font-semibold text-[#E5EAF2]">{formatDate(hasClosed ? challenge.closesAt : hasOpened ? challenge.closesAt : challenge.opensAt)}</span>
          </p>
          <p className="mt-1 text-xs text-[#8795AA]">
            {participantCount} participant{participantCount === 1 ? "" : "s"} · Up to {challenge.maxScore} points
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${isOpen ? "bg-emerald-400/10 text-emerald-300" : "bg-white/5 text-[#9DA6B5]"}`}>
          {isOpen ? "Open" : !hasOpened ? "Coming soon" : hasClosed ? "Closed" : challenge.status}
        </span>
      </div>

      {!viewer.isAuthenticated ? (
        <p className="mt-4 rounded-lg bg-white/5 px-3 py-3 text-sm text-[#AAB6C8]">
          Sign in and complete your learning profile to join and submit an answer.
        </p>
      ) : !viewer.canParticipate ? (
        <p className="mt-4 rounded-lg bg-white/5 px-3 py-3 text-sm text-[#AAB6C8]">
          {viewer.participationMessage || "Your account is not currently eligible to participate."}
        </p>
      ) : !isOpen ? (
        <p className="mt-4 rounded-lg bg-white/5 px-3 py-3 text-sm text-[#AAB6C8]">
          {hasClosed ? "The deadline has passed. Answers can no longer be submitted or updated." : "This challenge has not opened yet."}
        </p>
      ) : (
        <div className="mt-4">
          {!joined ? (
            <button type="button" onClick={join} disabled={isPending} className="rounded-lg bg-[#3987FF] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#2676ED] disabled:cursor-not-allowed disabled:opacity-60">
              {isPending ? "Joining…" : "Join challenge"}
            </button>
          ) : (
            <>
              <p className="mb-3 text-sm font-semibold text-emerald-300">You’ve joined this challenge.</p>
              <label htmlFor={`challenge-answer-${challenge.id}`} className="mb-2 block text-sm font-semibold text-[#DCE5F2]">
                Your answer
              </label>
              <textarea id={`challenge-answer-${challenge.id}`} value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={20000} rows={5} placeholder="Write your solution and explain your steps…" className="w-full resize-y rounded-lg border border-white/10 bg-[#0B111B] p-3 text-sm leading-6 text-[#F1F0EC] outline-none placeholder:text-[#6E7B8E] focus:border-[#3987FF] focus:ring-2 focus:ring-[#3987FF]/20" />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#8190A5]">{answer.length}/20,000 characters</span>
                <button type="button" onClick={submit} disabled={isPending || !answer.trim()} className="rounded-lg bg-[#3987FF] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#2676ED] disabled:cursor-not-allowed disabled:opacity-60">
                  {isPending ? "Submitting…" : submission ? "Update answer" : "Submit answer"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {submission && (
        <div className="mt-4 rounded-lg border border-white/10 bg-black/20 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#8AB8FF]">Your submission · {submission.status}</p>
          <p className="mt-1 text-xs text-[#8997AA]">Submitted {formatDate(submission.submittedAt)}</p>
          {submission.status === "GRADED" && submission.score !== null && (
            <p className="mt-2 text-sm font-bold text-emerald-300">Score: {submission.score}/{challenge.maxScore}</p>
          )}
          {submission.status === "GRADED" && submission.feedback && (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#D6DFEB]">{submission.feedback}</p>
          )}
          {submission.status !== "GRADED" && (
            <p className="mt-2 text-sm text-[#AAB6C8]">Awaiting administrator grading and feedback.</p>
          )}
        </div>
      )}

      {message && <p role="status" className="mt-3 text-sm text-[#8AB8FF]">{message}</p>}
    </section>
  );
}
