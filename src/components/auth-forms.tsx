"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthError, confirmEmail, resetPassword, sendCode, signIn, signUp } from "@/lib/session";
import { Field, Form } from "./form";
import { useSession } from "./session-provider";

const email = <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />;
const code = <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title="6 digits" required maxLength={6} />;
const Title = ({ children }: { children: React.ReactNode }) => <h1 className="mb-6 text-3xl font-bold tracking-tight">{children}</h1>;
const Aside = ({ children }: { children: React.ReactNode }) => <p className="mt-6 text-muted [&_a]:font-semibold [&_a]:text-forest [&_a]:underline">{children}</p>;

function useLeaveWhenSignedIn() {
  const { status } = useSession();
  const router = useRouter();
  // "failed" means the person has a session but their account didn't load. The dashboard offers a retry.
  useEffect(() => { if (status === "signed-in" || status === "failed") router.replace("/dashboard"); }, [status, router]);
}

function ConfirmEmail({ address }: { address: string }) {
  const [sent, setSent] = useState("");
  return (
    <>
      <Title>Check your email</Title>
      <p className="mb-6 text-muted">We sent a code to <strong className="break-all text-ink">{address}</strong>. If you can&apos;t find it, check your spam folder.</p>
      <Form submit="Confirm email" action={(values) => confirmEmail(address, values.code)}>{code}</Form>
      <button type="button" className="mt-6 min-h-11 font-semibold text-forest underline"
        onClick={() => sendCode(address, "email-verification").then(() => setSent("A new code is on its way."), (error: Error) => setSent(error.message))}>
        Send a new code
      </button>
      <p role="status" className="text-muted">{sent}</p>
    </>
  );
}

export function SignInForm() {
  const [unconfirmed, setUnconfirmed] = useState("");
  useLeaveWhenSignedIn();
  if (unconfirmed) return <ConfirmEmail address={unconfirmed} />;
  return (
    <>
      <Title>Welcome back</Title>
      <Form submit="Sign in" action={async (values) => {
        try {
          await signIn(values.email, values.password);
        } catch (error) {
          if (!(error instanceof AuthError) || error.code !== "EMAIL_NOT_VERIFIED") throw error;
          setUnconfirmed(values.email);
        }
      }}>
        {email}
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      </Form>
      <Aside><Link href="/reset-password">Forgot your password?</Link></Aside>
      <Aside>New to Tosder? <Link href="/sign-up">Create an account</Link></Aside>
    </>
  );
}

export function SignUpForm() {
  const [created, setCreated] = useState("");
  useLeaveWhenSignedIn();
  if (created) return <ConfirmEmail address={created} />;
  return (
    <>
      <Title>Create your account</Title>
      <Form submit="Create account" action={async (values) => {
        if (await signUp(values.name.trim(), values.email, values.password)) setCreated(values.email);
      }}>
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
        <Title>Choose a new password</Title>
        <p className="mb-6 text-muted">If <strong className="break-all text-ink">{address}</strong> has an account, we sent it a code.</p>
        <Form submit="Change password" action={async (values) => { await resetPassword(address, values.code, values.password); setDone(true); }}>
          {code}
          <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} hint="At least 8 characters" />
        </Form>
      </>
    );
  }
  return (
    <>
      <Title>Reset your password</Title>
      <Form submit="Send code" action={async (values) => { await sendCode(values.email, "forget-password"); setAddress(values.email); }}>{email}</Form>
      <Aside><Link href="/sign-in">Back to sign in</Link></Aside>
    </>
  );
}
