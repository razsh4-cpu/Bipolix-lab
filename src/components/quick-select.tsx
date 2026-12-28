"use client";

import { useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/forms";

// A status picker inside a list row: choosing a value saves it right away.
export function QuickSelect({
  action,
  name,
  current,
  options,
  label,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  name: string;
  current: string;
  options: Record<string, string>;
  label: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <select
        name={name}
        defaultValue={current}
        key={current}
        disabled={pending}
        aria-label={label}
        onChange={(ev) => ev.currentTarget.form?.requestSubmit()}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:opacity-60"
      >
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>{text}</option>
        ))}
      </select>
      {pending && <span className="text-xs text-slate-500">שומר…</span>}
      {!pending && state.message && !state.ok && <span className="text-xs text-red-700">{state.message}</span>}
    </form>
  );
}
