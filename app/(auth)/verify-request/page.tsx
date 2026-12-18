import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Mail, ArrowLeft, ShieldCheck } from "lucide-react";

import LogoImg from "@/public/images/logo.png";
import ResendVerification from "@/app/_components/ResendVerification";

interface VerifyRequestPageProps {
  searchParams: Promise<{
    email?: string;
    account?: string;
  }>;
}

export default async function VerifyRequestPage({
  searchParams,
}: VerifyRequestPageProps) {
  const params = await searchParams;

  const email = params.email?.trim() || "";
  const isTutor = params.account === "tutor";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[#050505] px-4 py-10 text-white sm:px-6">
      {/* TikTok-inspired ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-24 top-[-7rem] h-80 w-80 rounded-full bg-[#FE2C55]/15 blur-[100px]" />
        <div className="absolute -right-24 bottom-[-7rem] h-96 w-96 rounded-full bg-[#25F4EE]/10 blur-[110px]" />
        <div className="absolute left-1/2 top-1/2 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/[0.025] blur-[100px]" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-md items-center justify-center">
        <section className="w-full rounded-2xl border border-zinc-800 bg-[#111111]/95 p-6 shadow-[0_24px_90px_rgba(0,0,0,0.65)] backdrop-blur-sm sm:p-8">
          <div className="mb-6 flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#25F4EE]/20 bg-[#25F4EE]/10 shadow-[3px_3px_0_#FE2C55]">
              {isTutor ? (
                <ShieldCheck className="h-9 w-9 text-[#25F4EE]" />
              ) : (
                <CheckCircle2 className="h-9 w-9 text-[#25F4EE]" />
              )}
            </div>
          </div>

          <div className="text-center">
            <div className="mx-auto mb-3 h-1 w-14 rounded-full bg-gradient-to-r from-[#FE2C55] to-[#25F4EE]" />
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-500">
              One more step
            </p>

            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
              {isTutor ? "Tutor account created!" : "Account created!"}
            </h1>

            <p className="mt-3 text-sm leading-6 text-zinc-400">
              {isTutor
                ? "Your Justdy tutor account has been created. Complete these two steps before you can start teaching."
                : "Your Justdy account has been created successfully. Verify your email to get started."}
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
            <div className="flex items-center justify-center gap-2 text-sm font-semibold text-white">
              <Mail className="h-4 w-4 text-[#FE2C55]" />
              <span>Check your verification email</span>
            </div>
            {email ? (
              <p className="mt-2 break-all text-center text-sm font-medium text-[#25F4EE]">
                {email}
              </p>
            ) : null}
          </div>

          {isTutor ? (
            <div className="mt-6 space-y-4 text-left">
              <h2 className="text-sm font-semibold text-white">Your next steps</h2>

              <div className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#FE2C55]/25 bg-[#FE2C55]/10 text-xs font-bold text-[#FE2C55]">
                  1
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Verify your email</p>
                 
                </div>
              </div>

              <div className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#FE2C55]/25 bg-[#FE2C55]/10 text-xs font-bold text-[#FE2C55]">
                  2
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Complete tutor approval</p>
                 
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-amber-200">
                <strong>Important:</strong> Verifying your email does not automatically
                approve your tutor application. Teaching features become available after
                the required approval.
              </div>
            </div>
          ) : (
            <div className="mt-6 text-left">
              <h2 className="text-sm font-semibold text-white">What to do next</h2>
              <ol className="mt-3 space-y-3 text-sm text-zinc-400">
                <li className="flex gap-3">
                  <span>Check your email inbox and verify your email to sign in</span>
                </li>   
              </ol>
            </div>
          )}

          <div className="mt-6">
            <ResendVerification email={email} />
          </div>

          <Link
            href="/auth?mode=signin"
            className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FE2C55] px-5 text-sm font-bold text-white shadow-[3px_3px_0_#25F4EE] transition hover:bg-[#e9274d] active:translate-y-px active:shadow-none"
          >
            Continue to Sign In
          </Link>

          <Link
            href="/"
            className="mt-5 inline-flex w-full items-center justify-center gap-2 text-xs font-medium text-zinc-500 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Justdy
          </Link>

          <footer className="mt-7 border-t border-zinc-800 pt-5 text-center text-[11px] leading-5 text-zinc-500">
            <p>Your information is securely encrypted and protected.</p>
            <p className="mt-1">© {new Date().getFullYear()} Justdy · Learn with confidence.</p>
          </footer>
        </section>
      </div>
    </main>
  );
}
