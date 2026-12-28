"use client";

import { useActionState } from "react";
import { FormMessage, TextField } from "@/components/form-fields";
import { initialActionState, type ActionState } from "@/lib/forms";

const BUTTON_FIXED =
  "inline-flex w-full items-center justify-center rounded-lg bg-green-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60";

// "החזרה לתקין": closes the machine's open faults and sets it back to working.
export function MarkFixedForm({
  action,
  openFaults,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  openFaults: number;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="space-y-3">
      <p className="text-sm text-slate-600">
        {openFaults === 0
          ? "הציוד יחזור לסטטוס תקין."
          : openFaults === 1
            ? "התקלה הפתוחה תיסגור כטופלה והציוד יחזור לסטטוס תקין."
            : `${openFaults} התקלות הפתוחות ייסגרו כטופלו והציוד יחזור לסטטוס תקין.`}
      </p>
      <TextField name="note" label="מה תוקן? (לא חובה)" state={state} />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={BUTTON_FIXED}>
        {pending ? "מעדכן…" : "✓ החזרה לתקין"}
      </button>
    </form>
  );
}
