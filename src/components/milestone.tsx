/** A roadside kilometre stone: Tosder's marker for places, days and empty states. */
export function Milestone({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col overflow-hidden rounded-t-full border-2 border-night bg-white text-night ${className}`}>
      <div className="h-[42%] border-b-2 border-night bg-cap" />
      <div className="flex flex-1 items-center justify-center font-display font-bold">{children}</div>
    </div>
  );
}
