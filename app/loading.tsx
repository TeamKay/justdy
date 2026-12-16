function Pulse({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-[#E9E5EE] ${className}`} />;
}

function PostSkeleton({ second = false }: { second?: boolean }) {
  return (
    <article className="overflow-hidden rounded-[20px] border border-white/80 bg-white p-3.5 shadow-[0_6px_24px_rgba(20,12,32,0.13)] sm:p-5" aria-hidden="true">
      <div className="flex items-center gap-3">
        <Pulse className="h-11 w-11 shrink-0 rounded-full sm:h-12 sm:w-12" />
        <div className="min-w-0 flex-1 space-y-2">
          <Pulse className={second ? "h-3 w-28" : "h-3 w-32"} />
          <Pulse className="h-2.5 w-24" />
        </div>
        <Pulse className="h-9 w-9 rounded-full" />
      </div>
      <div className="mt-4 space-y-2">
        <Pulse className="h-3 w-full" />
        <Pulse className="h-3 w-5/6" />
        {!second && <Pulse className="h-3 w-2/3" />}
      </div>
      {!second && <Pulse className="mt-4 aspect-[16/9] w-full rounded-2xl" />}
      {second && <Pulse className="mt-4 h-28 w-full rounded-2xl" />}
      <div className="mt-4 grid grid-cols-[auto_auto_auto_minmax(0,1fr)] items-center gap-3 border-t border-[#302044]/10 bg-[#FCFBFD] px-1 pt-3">
        <Pulse className="h-8 w-14" />
        <Pulse className="h-8 w-16" />
        <Pulse className="h-8 w-14" />
        <Pulse className="ml-auto h-8 w-8 rounded-full" />
      </div>
    </article>
  );
}

export default function CommunityLoading() {
  return (
    <div className="min-h-screen bg-[#20242b] text-[#302044]">
      <header aria-label="Loading Justdy navigation" aria-hidden="true" className="sticky top-0 z-50 border-b border-white/10 bg-[#302044] text-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:h-[68px] lg:gap-4 lg:px-8">
          <div className="flex shrink-0 items-center gap-2">
            <Pulse className="h-9 w-9 rounded-full bg-white/15 ring-2 ring-white/10" />
            <Pulse className="h-6 w-20 bg-white/15" />
          </div>
          <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
            <Pulse className="h-10 w-10 shrink-0 rounded-full bg-white/10" />
            <Pulse className="h-10 min-w-[180px] max-w-sm flex-1 rounded-full bg-white/10" />
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {Array.from({ length: 5 }).map((_, i) => <Pulse key={i} className="h-10 w-10 rounded-full bg-white/10" />)}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2 lg:hidden">
            <Pulse className="h-10 w-10 rounded-full bg-white/10" />
            <Pulse className="h-10 w-10 rounded-full bg-white/10" />
            <Pulse className="h-10 w-10 rounded-full bg-white/10" />
          </div>
        </div>
      </header>

      <main aria-label="Loading community feed" aria-busy="true" className="mx-auto min-h-[calc(100dvh-64px)] w-full max-w-7xl bg-transparent px-3 py-4 pb-40 sm:px-6 sm:py-6 sm:pb-40 lg:min-h-[calc(100vh-68px)] lg:px-12 lg:py-6 lg:pb-6">
        <div className="relative isolate left-1/2 -mt-6 min-h-[calc(100dvh-64px)] w-screen -translate-x-1/2 overflow-x-hidden bg-[#20242b] bg-cover bg-center bg-no-repeat px-3 py-4 sm:px-4 sm:py-6 lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:overflow-hidden lg:px-0 lg:py-0" style={{ backgroundImage: "linear-gradient(rgba(13,18,25,0.38), rgba(13,18,25,0.48)), url('/images/justdy-chalkboard-background.webp')" }}>
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-6 lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)_260px] lg:overflow-hidden">
            <aside className="hidden lg:block" aria-hidden="true">
              <div className="sticky top-5 space-y-5">
                <Pulse className="mx-2 h-64 rounded-sm border border-[#E7D99D]/70 bg-[#FFF4C2]/80 shadow-lg" />
                <Pulse className="mx-2 h-48 rounded-sm border border-[#514064] bg-[#302044]/90 shadow-lg" />
              </div>
            </aside>
            <section className="min-h-0 min-w-0 space-y-3 sm:space-y-4 lg:h-full lg:overflow-hidden" aria-hidden="true">
              <PostSkeleton />
              <PostSkeleton second />
            </section>
            <aside className="hidden lg:block" aria-hidden="true">
              <div className="sticky top-5 space-y-5">
                <Pulse className="mx-2 h-56 rounded-sm border border-[#E7D99D]/70 bg-[#FFF4C2]/80 shadow-lg" />
                <Pulse className="mx-2 h-64 rounded-sm border border-[#E7D99D]/70 bg-[#FFF4C2]/80 shadow-lg" />
              </div>
            </aside>
          </div>
        </div>
      </main>

      <nav aria-label="Loading mobile navigation" aria-hidden="true" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-50 mx-auto max-w-lg rounded-[22px] border border-white/80 bg-white/[0.97] px-1.5 py-1.5 shadow-[0_14px_40px_rgba(24,18,35,0.24)] md:hidden">
        <div className="grid grid-cols-5 items-end">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2">
              {i === 2 ? <Pulse className="-mt-5 h-12 w-12 rounded-full border-[4px] border-white bg-[#147D72]/30" /> : <Pulse className="h-[21px] w-[21px] rounded-md bg-[#E9E5EE]" />}
              <Pulse className="h-2 w-10 rounded bg-[#F0EDF3]" />
            </div>
          ))}
        </div>
      </nav>
      <p className="sr-only" role="status">Loading the latest community posts…</p>
    </div>
  );
}
