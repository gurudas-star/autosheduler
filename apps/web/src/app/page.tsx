import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="relative min-h-screen overflow-hidden px-6 py-10 md:px-12">
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-tide/20 blur-3xl glow-orb" />
      <div className="pointer-events-none absolute right-0 top-40 h-80 w-80 rounded-full bg-ember/15 blur-3xl glow-orb" />

      <header className="mx-auto flex max-w-6xl items-center justify-between animate-rise">
        <div className="font-display text-3xl font-bold tracking-tight text-ink md:text-4xl">
          AgencyFlow
        </div>
        <div className="flex gap-3 text-sm font-medium">
          <Link
            href="/client/login"
            className="rounded-full px-4 py-2 text-ink/80 hover:bg-white/50"
          >
            Client portal
          </Link>
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-ink/80 hover:bg-white/50"
          >
            Agency log in
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-tide px-4 py-2 text-white shadow-sm hover:bg-tide/90"
          >
            Start free
          </Link>
        </div>
      </header>

      <section className="mx-auto mt-24 max-w-4xl animate-rise-delay">
        <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-ink md:text-7xl">
          Schedule Reels.
          <br />
          Get client approval.
          <br />
          Publish on time.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-ink/70">
          AgencyFlow helps agencies manage Instagram, Facebook, and YouTube Shorts
          with magic-link client approvals and AI-assisted captions — never
          auto-published without a human.
        </p>
        <div className="mt-10 flex flex-wrap gap-4">
          <Link
            href="/signup"
            className="rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white"
          >
            Create your agency
          </Link>
          <Link
            href="/login"
            className="rounded-full border border-ink/15 bg-white/60 px-6 py-3 text-sm font-semibold backdrop-blur"
          >
            Open dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}
