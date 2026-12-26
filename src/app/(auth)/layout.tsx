import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { RoadScene } from "@/components/road-scene";
import { isConfigured } from "@/server/env";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured("clerk")) redirect("/setup");
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center gap-8 bg-mist px-4 py-8">
      <RoadScene className="absolute inset-0 -z-10 size-full" />
      <Logo />
      {children}
    </main>
  );
}
