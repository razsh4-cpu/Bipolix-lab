import { Card } from "@/components/ui";
import { formatDate } from "@/lib/forms";
import { CopyText } from "./copy-text";

type Proposal = { id: string; title: string; prNumber: number; prUrl: string; createdAt: Date; author: { name: string } };

// Shown to signed-in staff on the suggestions page: how to connect their own Claude, and what was proposed.
export function ConnectorCard({ url, ready, isAdmin, proposals }: { url: string; ready: boolean; isAdmin: boolean; proposals: Proposal[] }) {
  return (
    <Card title="שדרוג הדשבורד עם ה-Claude שלכם">
      <p className="text-sm text-slate-700">
        רוצים לבנות את השינוי בעצמכם? מחברים את הדשבורד ל-Claude פעם אחת, ואז מבקשים ממנו בעברית. Claude שולח את השינוי לאישור המנהל, ורק אחרי האישור הוא עולה לאתר.
      </p>
      <ol className="mt-3 list-decimal space-y-1 ps-5 text-sm text-slate-700">
        <li>
          ב-Claude: <span className="font-medium">הגדרות ← מחברים (Connectors) ← הוספת מחבר מותאם (Add custom connector)</span>.
        </li>
        <li>מדביקים את הכתובת הזו, ומתחברים עם החשבון שלכם בדשבורד:</li>
      </ol>
      <div className="mt-2">
        <CopyText value={url} />
      </div>
      {!ready && isAdmin && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          כדי שהצעות יגיעו ל-GitHub צריך להוסיף ב-Vercel את המשתנה GITHUB_UPGRADES_TOKEN (פעם אחת).
        </p>
      )}
      {proposals.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">שינויים שנשלחו לאישור</h3>
          <ul className="mt-1 divide-y divide-slate-100 text-sm">
            {proposals.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <a href={p.prUrl} target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline">
                  {p.title}
                </a>
                <span className="text-xs text-slate-500">
                  {p.author.name} · {formatDate(p.createdAt)} · #{p.prNumber}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
