
"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import LogoImg from "@/public/images/logo.png";

import { SigninPage } from "@/app/_components/Signin";
import { SignupPage } from "@/app/_components/Signup";

type AuthMode = "signin" | "signup";

// Scrambled/notched cut-out polygon silhouette
const SCRAMBLED_NOTE_CLIP =
  "polygon(0% 3%, 7% 0%, 16% 2.5%, 27% 0%, 39% 2%, 50% 0.5%, 62% 2.5%, 74% 0%, 86% 2%, 94% 0.5%, 100% 3.5%, 98.5% 15%, 100% 29%, 98% 44%, 100% 60%, 98.5% 75%, 100% 89%, 98% 97%, 88% 100%, 76% 97.5%, 63% 100%, 51% 98%, 38% 100%, 25% 97.5%, 12% 100%, 2% 97.5%, 0% 85%, 1.8% 69%, 0% 53%, 1.5% 36%, 0% 19%)";

const SCRAMBLED_BACK_CLIP =
  "polygon(1% 2%, 12% 0%, 24% 3%, 36% 0.5%, 49% 2.5%, 61% 0%, 75% 2.5%, 88% 0.5%, 99% 2.5%, 98% 18%, 100% 34%, 98% 51%, 100% 68%, 98% 84%, 99% 98%, 85% 100%, 71% 97.5%, 56% 100%, 42% 98%, 27% 100%, 13% 97.5%, 1% 98.5%, 2% 81%, 0% 62%, 2% 43%, 0% 24%)";

function AuthContent() {
  const searchParams = useSearchParams();

  const initialMode: AuthMode =
    searchParams.get("mode") === "signup" ? "signup" : "signin";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const isSignup = mode === "signup";

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-black px-7 py-12 text-[#3B3024] sm:px-8">
      {/* Pure black background */}

      {/* Centered Scrambled Cut-Out Sticky Note */}
      <div className="relative z-10 w-full max-w-110">
        {/* Scrambled cut-out backing sheet */}
        <div
          className="pointer-events-none absolute -inset-1.5 -z-10 translate-x-1.5 translate-y-2 rotate-[2.4deg] bg-[#F2C382]/90 drop-shadow-[0_14px_24px_rgba(0,0,0,0.48)] sm:translate-x-2.5 sm:translate-y-2.5"
          style={{ clipPath: SCRAMBLED_BACK_CLIP }}
          aria-hidden="true"
        />

        {/* Main Unlined Sticky Note */}
        <div
          className="relative px-5 pb-7 pt-8 text-[#3B3024] drop-shadow-[0_22px_38px_rgba(0,0,0,0.58)] transition-all duration-300 sm:px-8 sm:pb-8 sm:pt-9"
          style={{
            clipPath: SCRAMBLED_NOTE_CLIP,
            backgroundColor: isSignup ? "#F4FBF8" : "#FBF0D9",
            backgroundImage: `
              radial-gradient(rgba(59, 48, 36, 0.04) 1px, transparent 0),
              linear-gradient(to bottom, rgba(255, 255, 255, 0.55), rgba(217, 169, 106, 0.14))
            `,
            backgroundSize: "16px 16px, 100% 100%",
          }}
        >
          {/* Top adhesive strip */}
          <div
            className="pointer-events-none mb-4 -mt-3 -mx-5 h-3 border-b border-[#D8B98A]/60 bg-[#EED6A4]/75 sm:-mx-8"
            aria-hidden="true"
          />

          {/* Top Brand */}
          <div className="relative z-10 mb-5 flex flex-col items-center pb-3 text-center">
            <Link
              href="/"
              className="group inline-flex items-center gap-2 rounded-md px-2 py-1 transition hover:scale-[1.02]"
            >
              <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-sm">
                <Image
                  src={LogoImg}
                  alt="Justdy"
                  width={36}
                  height={36}
                  priority
                  className="h-full w-full object-contain"
                />
              </div>

              <span className="text-xl font-black tracking-tight text-[#3B3024]">
                Justdy
              </span>
            </Link>
          </div>

          {/* AUTH FORM */}
          <div className="relative z-10">
            {!isSignup ? (
              <SigninPage onSwitchToSignup={() => setMode("signup")} />
            ) : (
              <SignupPage onSwitchToSignin={() => setMode("signin")} />
            )}
          </div>

          {/* Footer */}
          <div className="relative z-10 mt-6 pt-3 text-center text-[11px] leading-5 text-[#6B5A47]">
            <p>Your information is securely encrypted and protected.</p>

            <p className="mt-0.5 text-[10px] text-[#85725C]">
              © {new Date().getFullYear()} Justdy · Learn with confidence.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-black px-7 text-white">
          <div className="rounded-md border border-[#E7CFA8] bg-[#FBF0D9] px-5 py-3 text-sm font-semibold text-[#3B3024] shadow-lg">
            Loading note...
          </div>
        </main>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
