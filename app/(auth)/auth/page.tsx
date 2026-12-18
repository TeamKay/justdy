"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import LogoImg from "@/public/images/logo.png";

import { SigninPage } from "@/app/_components/Signin";
import { SignupPage } from "@/app/_components/Signup";

type AuthMode = "signin" | "signup";

function AuthContent() {
  const searchParams = useSearchParams();
  const initialMode: AuthMode = searchParams.get("mode") === "signup" ? "signup" : "signin";
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const isSignup = mode === "signup";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[#050505] px-4 py-10 text-white sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-[-7rem] h-80 w-80 rounded-full bg-[#FE2C55]/15 blur-[100px]" />
        <div className="absolute -right-24 bottom-[-7rem] h-96 w-96 rounded-full bg-[#25F4EE]/10 blur-[110px]" />
      </div>

      <section className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111111] px-6 py-8 shadow-[0_24px_90px_rgba(0,0,0,0.65)] sm:px-9 sm:py-10">
        <div className="mb-8 flex justify-center">
          <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-80">
            <Image src={LogoImg} alt="Justdy" width={42} height={42} priority className="h-10 w-10 object-contain" />
            <span className="text-2xl font-black tracking-tight text-white">Justdy</span>
          </Link>
        </div>

       
        <div>
          {!isSignup
            ? <SigninPage onSwitchToSignup={() => setMode("signup")} />
            : <SignupPage onSwitchToSignin={() => setMode("signin")} />}
        </div>

        <footer className="mt-8 border-t border-zinc-800 pt-5 text-center text-[11px] leading-5 text-zinc-500">
          <p>Your information is securely encrypted and protected.</p>
          <p className="mt-1">© {new Date().getFullYear()} Justdy · Learn with confidence.</p>
        </footer>
      </section>
    </main>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={
      <main className="flex min-h-screen items-center justify-center bg-[#050505] px-6 text-white">
        <div className="flex items-center gap-3 text-sm text-zinc-300">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-700 border-t-[#FE2C55]" />
          Loading Justdy…
        </div>
      </main>
    }>
      <AuthContent />
    </Suspense>
  );
}
