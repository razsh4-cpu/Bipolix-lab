"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, TextField } from "@/components/form-fields";
import { BUTTON_PRIMARY } from "@/components/ui";
import { forgotPasswordAction, type ForgotState } from "@/modules/password-reset/forgot";

export function ForgotForm({ email }: { email?: string }) {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, { ok: false } as ForgotState);
  if (state.sent) {
    return (
      <div className="mt-6 space-y-4">
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>
        <Link href="/login" className="inline-block text-sm text-blue-700 underline">חזרה להתחברות</Link>
      </div>
    );
  }
  return (
    <form action={formAction} className="mt-6 space-y-4" noValidate>
      <FormMessage state={state} />
      <TextField name="email" label="אימייל" type="email" dir="ltr" state={state} required defaultValue={email} />
      <button type="submit" disabled={pending} className={`${BUTTON_PRIMARY} w-full`}>{pending ? "שולח…" : "שליחת קישור איפוס"}</button>
      <div className="text-center">
        <Link href="/login" className="text-sm text-blue-700 underline">חזרה להתחברות</Link>
      </div>
    </form>
  );
}
