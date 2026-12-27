import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, ListSkeleton, PageHeader } from "@/components/ui";
import { getOrgContext } from "@/lib/session";

export const metadata = { title: "שדרוג הדשבורד עם Claude — LabOps" };

const REPO_URL = "https://github.com/razsh4-cpu/Bipolix-lab";

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "פותחים חשבונות (פעם אחת)",
    body: (
      <>
        חשבון חינמי ב-<a className="text-blue-700 underline" href="https://github.com/signup" target="_blank" rel="noreferrer">GitHub</a> וחשבון ב-<a className="text-blue-700 underline" href="https://claude.ai" target="_blank" rel="noreferrer">Claude</a>. שלחו למנהל המערכת את שם המשתמש שלכם ב-GitHub.
      </>
    ),
  },
  {
    title: "מאשרים את ההזמנה (פעם אחת)",
    body: "המנהל מזמין אתכם לפרויקט, ו-GitHub שולח לכם הזמנה במייל. לוחצים על הקישור ומאשרים.",
  },
  {
    title: "פותחים את Claude Code",
    body: (
      <>
        נכנסים ל-<a className="text-blue-700 underline" href="https://claude.ai/code" target="_blank" rel="noreferrer">claude.ai/code</a>, מחברים את GitHub כשמתבקשים, ובוחרים את המאגר <a className="text-blue-700 underline" href={REPO_URL} target="_blank" rel="noreferrer" dir="ltr">Bipolix-lab</a>.
      </>
    ),
  },
  {
    title: "מבקשים את השינוי בעברית",
    body: "כותבים מה אתם רוצים לראות, באיזה מסך ולמה. Claude מכיר את כללי המערכת, בונה את השינוי ושולח אותו לאישור.",
  },
  {
    title: "המנהל מאשר",
    body: "המנהל בודק את השינוי. רק אחרי האישור שלו השינוי עולה לאתר, ואז כולם רואים אותו.",
  },
];

const EXAMPLES = [
  "בעמוד המלאי, תוסיף כפתור שמדפיס את רשימת החומרים שחסרים.",
  "בדשבורד, תציג ליד כל מכונה מתי היה הטיפול האחרון שלה.",
  "בלו״ז המשאית, תוסיף שדה של מספר משתתפים לכל סדנה.",
];

async function Upgrade() {
  const ctx = await getOrgContext();
  if (ctx.isGuest) redirect("/login");

  return (
    <>
      <PageHeader title="שדרוג הדשבורד עם Claude" />
      <p className="-mt-2 mb-4 max-w-3xl text-sm text-slate-600">
        כל איש צוות יכול להציע שיפור לדשבורד עצמו, כמו מסך חדש, כפתור או שדה, בעזרת ה-Claude שלו. לא צריך לדעת לתכנת.
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title="איך זה עובד">
            <ol className="space-y-4">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">{i + 1}</span>
                  <div>
                    <div className="font-medium">{step.title}</div>
                    <p className="text-sm text-slate-700">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="דוגמאות לבקשות">
            <ul className="space-y-2 text-sm text-slate-700">
              {EXAMPLES.map((e) => (
                <li key={e} className="rounded-lg bg-slate-50 px-3 py-2">{e}</li>
              ))}
            </ul>
          </Card>
          <Card title="חשוב לדעת">
            <ul className="list-disc space-y-1 ps-5 text-sm text-slate-700">
              <li>שום שינוי לא עולה לאתר בלי אישור המנהל.</li>
              <li>Claude לא מוחק נתונים ולא משנה הרשאות.</li>
              <li>רק רעיון, בלי לבנות? כתבו אותו ב<Link className="text-blue-700 underline" href="/suggestions">הצעות לשיפור</Link>.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}

export default function UpgradePage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Upgrade />
    </Suspense>
  );
}
