"use client";
import { changePassword, signOut } from "@/lib/session";
import { Field, Form } from "./form";
import { PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";

export function AccountSettings() {
  return (
    <RequireUser>
      {(user) => (
        <>
          <PageHeader title="Settings">Signed in as {user.email}</PageHeader>
          <div className="max-w-xl space-y-6">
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
            <button type="button" onClick={() => void signOut()} className="btn btn-quiet border border-line">Sign out</button>
          </div>
        </>
      )}
    </RequireUser>
  );
}
