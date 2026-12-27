"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { keptInvitation } from "@/lib/people";
import { resetPassword, sendResetCode, signIn, signUp } from "@/lib/session";
import { Field, Form } from "./form";
import { useSession } from "./session-provider";

const email = <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />;
const code = <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title="6 digits" required maxLength={6} />;
const Title = ({ children }: { children: React.ReactNode }) => <h1 className="mb-6 text-3xl font-bold tracking-tight">{children}</h1>;
const Aside = ({ children }: { children: React.ReactNode }) => <p className="mt-6 text-muted [&_a]:font-semibold [&_a]:text-link [&_a]:underline">{children}</p>;

function useLeaveWhenSignedIn() {
  const { status } = useSession();
  const router = useRouter();
  // "failed" means the person has a session but their account didn't load. The dashboard offers a retry.
  useEffect(() => { if (status === "signed-in" || status === "failed") { const invitation = keptInvitation(); router.replace(invitation ? `/join#${invitation}` : "/dashboard"); } }, [status, router]);
}

export function SignInForm() {
  useLeaveWhenSignedIn();
  return (
    <>
      <Title>Welcome back</Title>
      <Form submit="Sign in" action={(values) => signIn(values.email, values.password)}>
        {email}
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      </Form>
      <Aside><Link href="/reset-password">Forgot your password?</Link></Aside>
      <Aside>New to Tosder? <Link href="/sign-up">Create an account</Link></Aside>
    </>
  );
}

export function SignUpForm() {
  useLeaveWhenSignedIn();
  return (
    <>
      <Title>Create your account</Title>
      <Form submit="Create account" action={(values) => signUp(values.name.trim(), values.email, values.password)}>
        <Field label="Name" name="name" autoComplete="name" required maxLength={80} />
        {email}
        <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} hint="At least 8 characters" />
      </Form>
      <Aside>Already have an account? <Link href="/sign-in">Sign in</Link></Aside>
    </>
  );
}

export function ResetPasswordForm() {
  const [address, setAddress] = useState("");
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <>
        <Title>Password changed</Title>
        <p className="mb-6 text-muted">Sign in with your new password. Your other devices have been signed out.</p>
        <Link href="/sign-in" className="btn btn-primary w-full">Sign in</Link>
      </>
    );
  }
  if (address) {
    return (
      <>
        <Title>Reset your password</Title>
        <p>If <strong className="break-all">{address}</strong> has an account, we sent it a 6-digit code to choose a new password. The code works for a short time.</p>
        <div className="my-6 rounded-lg bg-mist px-4 py-3">
          <p className="font-semibold">No email after a few minutes?</p>
          <p className="mt-1">
            Check your spam folder. This email may not have an account yet. You can{" "}
            <Link href="/sign-up" className="font-semibold text-link underline">create an account</Link> or{" "}
            <button type="button" onClick={() => setAddress("")} className="font-semibold text-link underline">try another email</button>.
          </p>
        </div>
        <Form submit="Change password" action={async (values) => { await resetPassword(address, values.code, values.password); setDone(true); }}>
          {code}
          <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} hint="At least 8 characters" />
        </Form>
        <Aside><Link href="/sign-in">Back to sign in</Link></Aside>
      </>
    );
  }
  return (
    <>
      <Title>Reset your password</Title>
      <Form submit="Send code" action={async (values) => { await sendResetCode(values.email); setAddress(values.email); }}>{email}</Form>
      <Aside><Link href="/sign-in">Back to sign in</Link></Aside>
    </>
  );
}
