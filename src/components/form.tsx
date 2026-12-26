"use client";
import { useId, useState } from "react";
import { AuthError } from "@/lib/session";

type FieldProps = { label: string; name: string; hint?: string; rows?: number } & React.InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, hint, rows, ...input }: FieldProps) {
  const id = useId();
  const shared = {
    id, name: input.name, required: input.required, maxLength: input.maxLength,
    "aria-describedby": hint ? `${id}-hint` : undefined,
    className: "mt-1.5 block w-full rounded-lg border border-[#8aa39c] bg-white px-3 py-2.5 text-base text-ink",
  };
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      {rows ? <textarea {...shared} rows={rows} defaultValue={input.defaultValue} /> : <input {...input} {...shared} />}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

type FormProps = { submit: string; action: (values: Record<string, string>) => Promise<string | void>; children: React.ReactNode };

/** Handles waiting, errors and confirmation the same way everywhere. An action may return a success message. */
export function Form({ submit, action, children }: FormProps) {
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: string }>({});
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ busy: true });
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
      setState({ done: (await action(values)) || undefined });
    } catch (error) {
      setState({ error: error instanceof AuthError ? error.message : "That didn't save. Check your connection and try again." });
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {children}
      {state.error && <p role="alert" className="rounded-lg bg-[#fdeceb] px-3 py-2 text-[#8c1d18]">{state.error}</p>}
      {state.done && <p role="status" className="rounded-lg bg-mist px-3 py-2">{state.done}</p>}
      <button type="submit" disabled={state.busy} className="btn btn-primary w-full disabled:opacity-60">{state.busy ? "Please wait…" : submit}</button>
    </form>
  );
}
