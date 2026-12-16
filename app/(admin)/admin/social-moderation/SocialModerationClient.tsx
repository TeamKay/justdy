
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { moderateSocialReport } from "@/app/actions/social-moderation";

type QueueItem = {
  id: string;
  targetType: "PROFILE" | "POST" | "COMMENT" | "ANSWER" | "STORY";
  targetId: string;
  reason: string;
  details: string | null;
  status: "OPEN" | "UNDER_REVIEW" | "ACTIONED" | "DISMISSED";
  createdAt: string;
  reviewedAt: string | null;
  reviewer: { name: string | null } | null;
  target: {
    exists: boolean;
    label: string;
    excerpt: string;
    currentStatus: string | null;
  };
};

type QueueStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "ACTIONED"
  | "DISMISSED"
  | "ALL";

type ModerationAction =
  | "REVIEW"
  | "DISMISS"
  | "WARNING"
  | "REMOVE"
  | "RESTRICT"
  | "SUSPEND"
  | "RESTORE";

const FILTERS: { value: QueueStatus; label: string }[] = [
  { value: "OPEN", label: "Open" },
  { value: "UNDER_REVIEW", label: "Under review" },
  { value: "ACTIONED", label: "Actioned" },
  { value: "DISMISSED", label: "Dismissed" },
  { value: "ALL", label: "All reports" },
];

const ACTIONS_REQUIRING_REASON: ModerationAction[] = [
  "WARNING",
  "REMOVE",
  "RESTRICT",
  "SUSPEND",
];

export default function SocialModerationClient({
  initialItems,
  initialStatus,
}: {
  initialItems: QueueItem[];
  initialStatus: QueueStatus;
}) {
  const router = useRouter();
  const items = initialItems;

  const [status, setStatus] = useState<QueueStatus>(initialStatus);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function runAction(reportId: string, action: ModerationAction) {
    const reason = reasonById[reportId]?.trim() ?? "";

    if (ACTIONS_REQUIRING_REASON.includes(action) && !reason) {
      toast.error("Enter a reason before applying this action.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await moderateSocialReport({
          reportId,
          action,
          reason,
        });

        if (!result.success) {
          toast.error(result.error);
          return;
        }

        toast.success(result.message);
        setReasonById((current) => {
          const next = { ...current };
          delete next[reportId];
          return next;
        });
        router.refresh();
      } catch {
        toast.error("Unable to complete this action. Please try again.");
      }
    });
  }

  function changeFilter(nextStatus: QueueStatus) {
    setStatus(nextStatus);
    router.push(`/admin/social-moderation?status=${nextStatus}`);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Administration
        </p>

        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Social moderation
        </h1>

        <p className="max-w-3xl text-sm text-slate-600">
          Review member reports, apply proportionate moderation and retain an
          auditable record of decisions. Reporter identities are not displayed
          in this queue.
        </p>
      </header>

      <nav
        aria-label="Report status filters"
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => changeFilter(filter.value)}
            aria-pressed={status === filter.value}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
              status === filter.value
                ? "border-emerald-700 bg-emerald-700 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-emerald-600"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </nav>

      {items.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900">
            No reports in this view
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            New member reports will appear here when submitted.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      {item.targetType === "STORY" ? "STORY" : item.targetType}
                    </span>

                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      {item.status.replaceAll("_", " ")}
                    </span>

                    <span className="text-xs text-slate-500">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-slate-900">
                    {item.target.label}
                  </h2>

                  <p className="mt-1 text-sm text-slate-600">
                    Reason: {item.reason.replaceAll("_", " ")}
                  </p>
                  {item.targetType === "STORY" && (
                    <p className="mt-1 text-xs text-slate-500">
                      Story content is governed by its own visibility setting and
                      24-hour expiry. Profile visibility does not override Story
                      visibility.
                    </p>
                  )}
                </div>

                <span className="text-xs text-slate-500">
                  Report {item.id}
                </span>
              </div>

              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <p className="whitespace-pre-wrap break-words text-sm text-slate-800">
                  {item.details || "No additional details were supplied."}
                </p>

                <div className="mt-3 border-t border-slate-200 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {item.targetType === "STORY" ? "Reported Story" : "Reported content"}
                  </p>

                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">
                    {item.target.excerpt}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Current target status:{" "}
                    {item.target.currentStatus ?? "Unavailable"}
                  </p>
                </div>
              </div>

              {!item.target.exists && (
                <p className="mt-3 text-sm text-amber-700">
                  The target no longer exists. You can dismiss this report.
                </p>
              )}

              {item.status !== "ACTIONED" &&
                item.status !== "DISMISSED" && (
                  <div className="mt-4 space-y-3">
                    <label
                      className="block text-sm font-medium text-slate-700"
                      htmlFor={`reason-${item.id}`}
                    >
                      Moderator note / reason
                    </label>

                    <textarea
                      id={`reason-${item.id}`}
                      value={reasonById[item.id] ?? ""}
                      onChange={(event) =>
                        setReasonById((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      maxLength={2000}
                      rows={2}
                      placeholder="Record why this decision is appropriate..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                    />

                    <div className="flex flex-wrap gap-2">
                      {item.status === "OPEN" && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => runAction(item.id, "REVIEW")}
                          className="rounded-lg border px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                        >
                          Mark under review
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => runAction(item.id, "DISMISS")}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                      >
                        Dismiss
                      </button>

                      <button
                        type="button"
                        disabled={pending || !item.target.exists}
                        onClick={() => runAction(item.id, "WARNING")}
                        className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-50"
                      >
                        Record internal warning
                      </button>

                      {item.targetType !== "PROFILE" && (
                        <button
                          type="button"
                          disabled={pending || !item.target.exists}
                          onClick={() => runAction(item.id, "REMOVE")}
                          className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {item.targetType === "STORY" ? "Remove Story" : "Remove content"}
                        </button>
                      )}

                      {item.targetType === "PROFILE" && (
                        <>
                          <button
                            type="button"
                            disabled={pending || !item.target.exists}
                            onClick={() => runAction(item.id, "RESTRICT")}
                            className="rounded-lg border border-orange-300 px-3 py-2 text-sm font-semibold text-orange-800 disabled:opacity-50"
                          >
                            Restrict profile
                          </button>

                          <button
                            type="button"
                            disabled={pending || !item.target.exists}
                            onClick={() => runAction(item.id, "SUSPEND")}
                            className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                          >
                            Suspend profile
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

              {item.status === "ACTIONED" && (
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => runAction(item.id, "RESTORE")}
                    className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-50"
                  >
                    {item.targetType === "STORY"
                      ? "Attempt Story restoration"
                      : "Attempt safe restoration"}
                  </button>
                  {item.targetType === "STORY" && (
                    <p className="mt-2 text-xs text-slate-500">
                      A removed Story can only be restored while it remains within
                      its original expiry window. Expired Stories cannot be restored.
                    </p>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Showing up to 100 reports, newest first. Moderator decisions are
        recorded in the social moderation audit log.
      </p>
    </div>
  );
}
