"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, X } from "lucide-react";
import { updateSocialProfile } from "@/app/actions/social-profile";

type Props = {
  displayName: string;
  bio: string | null;
};

export default function SocialProfileEditDialog({ displayName, bio }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(displayName);
  const [about, setAbout] = useState(bio ?? "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await updateSocialProfile({ displayName: name.trim(), bio: about.trim() });
      if (!result.success) {
        setError(result.error || "Could not save your profile. Please try again.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#4b555d] bg-[#2b3238] px-4 text-xs font-semibold text-[#f4f0e8] transition hover:border-teal-400 hover:bg-teal-400/10">
        <Pencil className="h-3.5 w-3.5" /> Edit profile
      </button>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="profile-edit-title" className="w-full max-w-lg rounded-t-2xl border border-[#454b52] bg-[#20252b] p-5 text-[#f4f0e8] shadow-2xl sm:rounded-2xl">
            <header className="mb-5 flex items-center justify-between">
              <div>
                <h2 id="profile-edit-title" className="text-base font-bold">Edit your profile</h2>
                <p className="mt-1 text-xs text-slate-400">Update the name and bio shown on your community profile.</p>
              </div>
              <button type="button" aria-label="Close profile editor" disabled={pending} onClick={() => setOpen(false)} className="rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
            </header>
            <form onSubmit={submit} className="space-y-4">
              <label className="block text-xs font-semibold text-slate-300">Display name
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required className="mt-2 h-11 w-full rounded-lg border border-[#4b555d] bg-[#171b20] px-3 text-sm text-white outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20" />
              </label>
              <label className="block text-xs font-semibold text-slate-300">Bio
                <textarea value={about} onChange={(event) => setAbout(event.target.value)} maxLength={300} rows={4} placeholder="Tell the Justdy community a little about yourself…" className="mt-2 w-full resize-y rounded-lg border border-[#4b555d] bg-[#171b20] p-3 text-sm leading-6 text-white outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20" />
                <span className="mt-1 block text-right text-[11px] text-slate-500">{about.length}/300</span>
              </label>
              {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-xs text-red-200">{error}</p>}
              <div className="flex gap-2 pt-1">
                <button type="button" disabled={pending} onClick={() => setOpen(false)} className="h-11 flex-1 rounded-lg border border-[#4b555d] text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={pending || !name.trim()} className="h-11 flex-1 rounded-lg bg-teal-500 text-xs font-bold text-[#10201f] hover:bg-teal-400 disabled:opacity-50">{pending ? "Saving…" : "Save profile"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
