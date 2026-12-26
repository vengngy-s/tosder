"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section role="alert">
      <h1 className="text-3xl font-bold">This page didn&apos;t load</h1>
      <p className="mt-2 text-muted">Check your connection, then try again.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-6">Try again</button>
    </section>
  );
}
