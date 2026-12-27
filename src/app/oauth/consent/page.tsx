import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { ConsentButtons } from "./consent-buttons";

export const metadata = { title: "חיבור Claude לדשבורד — LabOps" };

// Shown when a staff member connects their own Claude to the dashboard (OAuth consent).
async function Consent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    for (const v of Array.isArray(value) ? value : value ? [value] : []) params.append(key, v);
  }
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  const query = new URLSearchParams([...params].filter(([key]) => signed.has(key)));
  const { secret } = await auth.$context;
  if (!(await verifyOAuthQueryParams(query.toString(), secret))) {
    return <p className="text-red-700">הבקשה לא תקינה או שפג תוקפה. נסו לחבר שוב מתוך Claude.</p>;
  }

  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) redirect("/login");

  const clientId = query.get("client_id") ?? "";
  const client = await auth.api.getOAuthClientPublic({ query: { client_id: clientId }, headers: requestHeaders }).catch(() => null);
  const redirectUri = query.get("redirect_uri") ?? "";
  let redirectHost = redirectUri;
  try {
    redirectHost = new URL(redirectUri).host || redirectUri;
  } catch {}
  let clientHost: string | null = null;
  try {
    clientHost = clientId.startsWith("https://") ? new URL(clientId).host : null;
  } catch {}

  return (
    <>
      <h1 className="text-xl font-bold">חיבור Claude לדשבורד</h1>
      <p className="mt-3 text-sm text-slate-700">
        <span dir="auto" className="font-medium">{client?.client_name ?? "אפליקציה"}</span>
        {" "}מבקשת גישה לדשבורד בשם <span dir="auto" className="font-medium">{session.user.name}</span>.
      </p>
      <dl className="mt-3 space-y-1 text-xs text-slate-500">
        {clientHost && (
          <div>
            מזהה: <span dir="ltr">{clientHost}</span>
          </div>
        )}
        <div>
          תשובה תישלח אל: <span dir="ltr">{redirectHost}</span>
        </div>
      </dl>
      <ul className="mt-4 list-disc space-y-1 ps-5 text-sm text-slate-700">
        <li>Claude יוכל לקרוא את הקוד של הדשבורד ולשלוח הצעות לשינוי בשמכם.</li>
        <li>Claude לא יכול לשנות נתונים, ושום שינוי לא עולה לאתר בלי אישור המנהל.</li>
      </ul>
      <ConsentButtons />
    </>
  );
}

export default function ConsentPage(props: PageProps<"/oauth/consent">) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Suspense fallback={<div className="h-40 animate-pulse rounded bg-slate-100" />}>
          <Consent searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
