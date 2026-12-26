import Link from "next/link";
import { Milestone } from "@/components/milestone";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center px-6">
      <Milestone className="h-36 w-28 text-2xl">404</Milestone>
      <h1 className="mt-8 text-4xl font-bold">This road ends here</h1>
      <p className="mt-2 text-lg text-muted">The page may have moved, or you may not have access to it.</p>
      <Link href="/" className="btn btn-primary mt-6">Go to the home page</Link>
    </main>
  );
}
