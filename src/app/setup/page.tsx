import { Check, CircleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { missingVariables, services, type Service } from "@/server/env";

export const metadata = { title: "Setup", robots: { index: false } };
export const dynamic = "force-dynamic";

const names: Record<Service, string> = {
  database: "Neon database", clerk: "Clerk sign-in", cloudinary: "Cloudinary photos", pusher: "Pusher live updates",
};

/** Developer checklist. Lists variable names only, and is hidden in production. */
export default function SetupPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Logo />
      <h1 className="mt-10 text-4xl font-bold tracking-tight">Connect your services</h1>
      <p className="mt-2 text-lg text-muted">Add the missing keys to <code>.env.local</code>, then restart the app.</p>
      <ul className="mt-8 divide-y divide-line rounded-2xl border border-line bg-card">
        {services.map((service) => {
          const missing = missingVariables(service);
          const Icon = missing.length ? CircleAlert : Check;
          return (
            <li key={service} className="flex gap-4 p-5">
              <Icon className="mt-0.5 shrink-0 text-forest" aria-hidden />
              <div className="min-w-0">
                <h2 className="text-lg font-bold">{names[service]}</h2>
                {missing.length
                  ? <ul className="mt-1 break-all font-mono text-sm text-muted">{missing.map((name) => <li key={name}>{name}</li>)}</ul>
                  : <p className="text-muted">Keys added</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
