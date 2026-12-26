import { CloudOff, Compass, Luggage, UsersRound } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Milestone } from "@/components/milestone";
import { RoadScene } from "@/components/road-scene";

const experiences = [
  { icon: Luggage, title: "Plan your own trip", text: "Lay out each day, keep bookings and documents in one place, and watch your spending against your budget." },
  { icon: UsersRound, title: "Bring everyone in", text: "Invite friends and family to edit the plan with you, chat about it, and see who owes whom." },
  { icon: Compass, title: "Share the road", text: "Publish a trip when you're ready, and borrow ideas from routes other travellers have taken." },
];

export default function LandingPage() {
  return (
    <>
      <div className="relative isolate flex min-h-[min(46rem,92dvh)] flex-col overflow-hidden bg-mist">
        <RoadScene className="absolute inset-x-0 bottom-0 -z-10 h-[56%] w-full xl:h-full" />
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-8">
          <Logo />
          <nav aria-label="Account" className="flex gap-2">
            <Link href="/sign-in" className="btn hover:bg-white/60">Sign in</Link>
            <Link href="/sign-up" className="btn btn-primary hidden sm:inline-flex">Sign up</Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8 sm:pt-14">
          <h1 className="max-w-[12ch] text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-7xl">Good trips start together.</h1>
          <p className="mt-5 max-w-[42ch] text-lg sm:text-xl">Plan the days, split the costs and keep everyone on the same road, even without a signal.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/sign-up" className="btn btn-primary">Start planning</Link>
            <Link href="/explore" className="btn btn-quiet">Explore trips</Link>
          </div>
        </main>
      </div>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-8" aria-labelledby="experiences">
        <h2 id="experiences" className="max-w-[20ch] text-3xl font-bold tracking-tight sm:text-4xl">One place for the whole journey</h2>
        <ul className="mt-10 grid gap-10 md:grid-cols-3">
          {experiences.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-5 md:block">
              <Milestone className="h-24 w-[4.25rem] shrink-0"><Icon size={24} aria-hidden /></Milestone>
              <div className="md:border-t-4 md:border-dashed md:border-cap md:pt-5">
                <h3 className="text-xl font-bold">{title}</h3>
                <p className="mt-2 max-w-[40ch] text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-forest-deep text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-16 sm:px-8 md:flex-row md:items-center">
          <CloudOff size={44} className="shrink-0 text-cap" aria-hidden />
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">No signal? Keep going.</h2>
            <p className="mt-2 max-w-[60ch] text-white/85">Open your plan and record expenses offline. Tosder syncs your changes when you reconnect.</p>
          </div>
        </div>
      </section>
      <footer className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><Logo /></footer>
    </>
  );
}
