"use client";

import { useActionState } from "react";
import type { TaskStatus } from "@/generated/prisma/enums";
import { initialActionState, type ActionState } from "@/lib/forms";
import { TASK_STATUS_LABELS } from "@/lib/labels";

// Status picker in the task list: choosing a status saves it right away.
export function TaskQuickStatus({
  action,
  current,
  title,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  current: TaskStatus;
  title: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <select
        name="status"
        defaultValue={current}
        key={current}
        disabled={pending}
        aria-label={`סטטוס המשימה ${title}`}
        onChange={(ev) => ev.currentTarget.form?.requestSubmit()}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:opacity-60"
      >
        {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
          <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>
        ))}
      </select>
      {pending && <span className="text-xs text-slate-500">שומר…</span>}
      {!pending && state.message && !state.ok && <span className="text-xs text-red-700">{state.message}</span>}
    </form>
  );
}
