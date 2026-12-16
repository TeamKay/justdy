"use client";

import { useState } from "react";
import { Flag, X } from "lucide-react";
import { toast } from "sonner";

import { createSocialReport } from "@/app/actions/social-report";

type ReportTargetType = "PROFILE" | "POST" | "COMMENT" | "ANSWER";

type Props = {
  targetType: ReportTargetType;
  targetId: string;
  isAuthenticated: boolean;
  canParticipate: boolean;
};

const REPORT_REASONS = [
  { value: "SPAM", label: "Spam or misleading content" },
  { value: "HARASSMENT", label: "Harassment or bullying" },
  { value: "CHILD_SAFETY", label: "Child safety concern" },
  {
    value: "INAPPROPRIATE_CONTENT",
    label: "Inappropriate content",
  },
  { value: "MISINFORMATION", label: "Misinformation" },
  { value: "OTHER", label: "Other" },
] as const;

export default function SocialReportButton({
  targetType,
  targetId,
  isAuthenticated,
  canParticipate,
}: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [pending, setPending] = useState(false);

  if (!isAuthenticated || !canParticipate) {
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || !reason) return;

    setPending(true);

    try {
      const result = await createSocialReport({
        targetType,
        targetId,
        reason,
        details,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(result.message);
      setOpen(false);
      setReason("");
      setDetails("");
    } catch {
      toast.error("Unable to submit your report. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const targetLabel =
    targetType === "ANSWER" ? "answer" : targetType.toLowerCase();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#655B70] transition hover:bg-red-50 hover:text-red-600"
        aria-label={`Report ${targetLabel}`}
        title={`Report ${targetLabel}`}
      >
        <Flag className="h-4 w-4" />
        <span>Report</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={() => {
            if (!pending) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="social-report-title"
            aria-describedby="social-report-description"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="social-report-title"
                  className="text-lg font-bold text-[#302044]"
                >
                  Report this {targetLabel}
                </h2>
                <p
                  id="social-report-description"
                  className="mt-2 text-sm leading-6 text-[#655B70]"
                >
                  Tell us why this content should be reviewed. Reports are
                  confidential and will be reviewed by the moderation team.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={pending}
                aria-label="Close report form"
                className="rounded-full p-1 text-[#655B70] hover:bg-gray-100 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="social-report-reason"
                  className="mb-2 block text-sm font-semibold text-[#302044]"
                >
                  Reason for reporting
                </label>

                <select
                  id="social-report-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  required
                  disabled={pending}
                  className="w-full rounded-xl border border-[#302044]/15 bg-white px-3 py-3 text-sm text-[#302044] outline-none focus:border-[#147D72]"
                >
                  <option value="">Select a reason</option>
                  {REPORT_REASONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="social-report-details"
                  className="mb-2 block text-sm font-semibold text-[#302044]"
                >
                  Additional details (optional)
                </label>

                <textarea
                  id="social-report-details"
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  maxLength={2000}
                  rows={4}
                  disabled={pending}
                  placeholder="Provide any additional information that may help us review this report."
                  className="w-full resize-y rounded-xl border border-[#302044]/15 px-3 py-3 text-sm text-[#302044] outline-none focus:border-[#147D72]"
                />

                <p className="mt-1 text-right text-xs text-[#91889A]">
                  {details.length}/2000
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={pending}
                  className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-[#655B70] hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={pending || !reason}
                  className="rounded-xl bg-[#147D72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#10685F] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pending ? "Submitting..." : "Submit report"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
