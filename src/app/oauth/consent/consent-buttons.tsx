"use client";

import { useState } from "react";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export function ConsentButtons() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(accept: boolean) {
    setPending(true);
    setError(null);
    const { error } = await authClient.oauth2.consent({ accept });
    if (error) {
      setPending(false);
      setError("משהו השתבש. נסו לחבר שוב מתוך Claude.");
    }
  }

  return (
    <div className="mt-6 space-y-2">
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => answer(true)} className={BUTTON_PRIMARY}>
          לאשר את החיבור
        </button>
        <button type="button" disabled={pending} onClick={() => answer(false)} className={BUTTON_SECONDARY}>
          ביטול
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
