"use client";
import { changePassword, signOut } from "@/lib/session";
import { Field, Form } from "./form";
import { InstallApp } from "./install-app";
import { NotificationChoices } from "./notification-choices";
import { PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";
import { ThemeToggle } from "./theme-toggle";

export function AccountSettings() {
  return (
    <RequireUser>
      {(user) => (
        <>
          <PageHeader title="Settings">Signed in as {user.email}</PageHeader>
          <div className="max-w-xl space-y-6">
            {/* On larger screens these are in the left panel. */}
            <section className="space-y-4 rounded-2xl border border-line bg-card p-6 lg:hidden">
              <h2 className="text-xl font-bold">Theme</h2>
              <ThemeToggle />
              <InstallApp className="btn w-full gap-2 border border-line hover:bg-mist" />
            </section>
            <NotificationChoices userId={user.user_id} />
            <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
              <h2 className="mb-5 text-xl font-bold">Change password</h2>
              <Form submit="Change password" action={async (values) => {
                await changePassword(values.current, values.next);
                return "Password changed. Your other devices have been signed out.";
              }}>
                <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
                <Field label="New password" name="next" type="password" autoComplete="new-password" required minLength={8} maxLength={128} hint="At least 8 characters" />
              </Form>
            </section>
            <button type="button" onClick={() => void signOut()} className="btn btn-quiet border border-line lg:hidden">Sign out</button>
          </div>
        </>
      )}
    </RequireUser>
  );
}
