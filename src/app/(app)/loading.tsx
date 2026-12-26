export default function Loading() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading</span>
      <div className="h-10 w-56 rounded-lg bg-line" />
      <div className="mt-8 h-44 rounded-2xl bg-line" />
    </div>
  );
}
