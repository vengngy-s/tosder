"use client";
import { useId, useState } from "react";
import { UserError } from "@/lib/errors";

type FieldProps = { label: string; name: string; hint?: string; rows?: number } & React.InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, hint, rows, ...input }: FieldProps) {
  const id = useId();
  const shared = {
    id, name: input.name, required: input.required, maxLength: input.maxLength,
    "aria-describedby": hint ? `${id}-hint` : undefined,
    className: "mt-1.5 block w-full rounded-lg border border-field bg-card px-3 py-2.5 text-base text-ink",
  };
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      {rows ? <textarea {...shared} rows={rows} defaultValue={input.defaultValue} /> : <input {...input} {...shared} />}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, name, defaultValue, onChange, children }: { label: string; name: string; defaultValue?: string; onChange?: (value: string) => void; children: React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <select id={id} name={name} defaultValue={defaultValue} onChange={(event) => onChange?.(event.target.value)} className="mt-1.5 block h-12 w-full rounded-lg border border-field bg-card px-3 text-base text-ink">{children}</select>
    </div>
  );
}

type FormProps = { submit: string; onCancel?: () => void; action: (values: Record<string, string>) => Promise<string | void>; children: React.ReactNode };

/** Handles waiting, errors and confirmation the same way everywhere. An action may return a success message. */
export function Form({ submit, action, onCancel, children }: FormProps) {
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: string }>({});
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Safari can keep calling a form invalid after a date is cleared, so each field is asked instead.
    const invalid = [...event.currentTarget.elements].find((field): field is HTMLInputElement => "validity" in field && !(field as HTMLInputElement).validity.valid);
    if (invalid) { invalid.reportValidity(); return; }
    setState({ busy: true });
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
      setState({ done: (await action(values)) || undefined });
    } catch (error) {
      setState({ error: error instanceof UserError ? error.message : "That didn't save. Check your connection and try again." });
    }
  }
  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5">
      {children}
      {state.error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{state.error}</p>}
      {state.done && <p role="status" className="rounded-lg bg-mist px-3 py-2">{state.done}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={state.busy} className="btn btn-primary flex-1 disabled:opacity-60">{state.busy ? "Please wait…" : submit}</button>
        {onCancel && <button type="button" onClick={onCancel} className="btn btn-quiet border border-line">Cancel</button>}
      </div>
    </form>
  );
}
