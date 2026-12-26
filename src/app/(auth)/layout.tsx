import { Logo } from "@/components/logo";
import { RoadScene } from "@/components/road-scene";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center gap-8 overflow-hidden bg-mist px-4 py-8 sm:py-14">
      <RoadScene className="absolute inset-0 -z-10 size-full" />
      <Logo />
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 sm:p-8">{children}</div>
    </main>
  );
}
