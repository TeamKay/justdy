import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export default function LearnerVerificationSuccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-black px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-[#E7CFA8] bg-[#FBF0D9] p-8 text-center text-[#3B3024] shadow-xl">
        <div className="mb-5 flex justify-center">
          <CheckCircle2 className="h-14 w-14 text-green-600" />
        </div>

        <h1 className="text-2xl font-extrabold">
          Email verified successfully!
        </h1>

        <p className="mt-4 text-sm leading-6 text-[#6B5A47]">
          Your Justdy account email has been verified. Sign in to join the
          learning community, explore learning activities, and participate
          in your daily challenge.
        </p>

        <Link
          href="/auth?mode=signin"
          className="mt-8 inline-flex w-full items-center justify-center rounded-lg bg-[#3987FF] px-6 py-3 font-semibold text-white transition hover:bg-blue-600"
        >
          Sign in to Justdy
        </Link>
      </section>
    </main>
  );
}