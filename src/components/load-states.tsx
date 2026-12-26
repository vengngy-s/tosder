export function Loading() {
  return <div role="status" className="h-44 animate-pulse rounded-2xl bg-line"><span className="sr-only">Loading</span></div>;
}

export function LoadFailed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <section role="alert" className="rounded-2xl border border-line bg-card p-6">
      <h2 className="text-xl font-bold">{what} didn&apos;t load</h2>
      <p className="mt-1 text-muted">Check your internet connection, then try again.</p>
      <button type="button" onClick={retry} className="btn btn-primary mt-4">Try again</button>
    </section>
  );
}
