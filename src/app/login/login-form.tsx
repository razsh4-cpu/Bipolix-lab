"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const invited = params.get("invited") === "1";
  const reset = params.get("reset") === "1";
  // Signing in for a Claude connector: the auth client continues the OAuth flow itself.
  const connector = params.has("sig");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? "יותר מדי ניסיונות התחברות. נסה שוב בעוד דקה."
          : "האימייל או הסיסמה שגויים, או שהמשתמש אינו פעיל.",
      );
      return;
    }
    if (connector) return;
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
      {connector && (
        <p role="status" className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
          התחברו עם החשבון שלכם בדשבורד כדי לחבר אליו את Claude.
        </p>
      )}
      {invited && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          החשבון נוצר. אפשר להתחבר עם הסיסמה שבחרת.
        </p>
      )}
      {reset && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          הסיסמה עודכנה. אפשר להתחבר עם הסיסמה החדשה.
        </p>
      )}
      <div>
        <label htmlFor="email" className="block text-sm font-medium">
          אימייל
        </label>
        <input
          id="email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          defaultValue={params.get("email") ?? undefined}
          onChange={(e) => setEmail(e.currentTarget.value.trim())}
          required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-left focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium">
          סיסמה
        </label>
        <input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-left focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-blue-700 px-4 py-2.5 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {pending ? "מתחבר…" : "התחברות"}
      </button>
      <div className="text-center">
        <Link href={email ? `/forgot?email=${encodeURIComponent(email)}` : "/forgot"} className="text-sm text-blue-700 underline">
          שכחתי סיסמה
        </Link>
      </div>
    </form>
  );
}
