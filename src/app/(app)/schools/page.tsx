import Link from "next/link";
import { Suspense } from "react";
import { Badge, BUTTON_SECONDARY, Card, EmptyState, LinkButton, ListSkeleton, PageHeader } from "@/components/ui";
import type { PrintRequestStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/forms";
import { PRINT_REQUEST_STATUS_LABELS, PRINT_REQUEST_STATUS_TONES } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import { blobConfigured } from "@/lib/blob";
import { addPrintFilesAction, deletePrintFileAction, setPrintFilePrintedAction, setPrintRequestStatusAction } from "@/modules/schools/actions";
import { formatFileSize, printFileExtension } from "@/modules/schools/print-files";

// "גלגל.stl" → "גלגל": the extension is shown as a tag so Hebrew names don't flip it.
function baseName(fileName: string) {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}
import { DeletePrintFileButton, PrintFileUpload } from "@/modules/schools/print-file-upload";
import { listSchoolsWithRequests, PRINT_REQUEST_STATUS_ORDER } from "@/modules/schools/service";

export const metadata = { title: "בתי ספר — LabOps" };

const NEXT_STATUS: Partial<Record<PrintRequestStatus, PrintRequestStatus>> = {
  PENDING: "PRINTING",
  PRINTING: "PRINTED",
  PRINTED: "DELIVERED",
};

type Request = Awaited<ReturnType<typeof listSchoolsWithRequests>>[number]["printRequests"][number];

function RequestRow({ r, canManage, showLinks }: { r: Request; canManage: boolean; showLinks: boolean }) {
  const next = NEXT_STATUS[r.status];
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-line font-medium">{r.description}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            {r.quantity != null && <span>כמות: {r.quantity}</span>}
            {r.filesUrl && showLinks && (
              <a href={r.filesUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-700 underline">
                קבצי תלת־ממד ↗
              </a>
            )}
            <span>עודכן {formatDate(r.updatedAt)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={PRINT_REQUEST_STATUS_TONES[r.status]}>{PRINT_REQUEST_STATUS_LABELS[r.status]}</Badge>
          {canManage && <Link href={`/schools/requests/${r.id}/edit`} className="text-sm text-blue-700 underline">עריכה</Link>}
        </div>
      </div>
      {canManage && next && (
        <form action={setPrintRequestStatusAction.bind(null, r.id, next)} className="mt-2">
          <button type="submit" className={`${BUTTON_SECONDARY} !px-3 !py-1 text-xs`}>
            סימון: {PRINT_REQUEST_STATUS_LABELS[next]}
          </button>
        </form>
      )}
    </li>
  );
}

type PrintFile = Awaited<ReturnType<typeof listSchoolsWithRequests>>[number]["printFiles"][number];

function CheckMark({ printed }: { printed: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold ${
        printed ? "border-green-600 bg-green-600 text-white" : "border-slate-400 bg-white text-transparent"
      }`}
    >
      ✓
    </span>
  );
}

function PrintFileRow({ f, index, canManage, showLinks }: { f: PrintFile; index: number; canManage: boolean; showLinks: boolean }) {
  const printed = Boolean(f.printedAt);
  const ext = printFileExtension(f.fileName);
  const label = printed ? `סימון "${f.fileName}" כלא הודפס` : `סימון "${f.fileName}" כהודפס`;
  return (
    <li className="flex items-center gap-3 py-2">
      {canManage ? (
        <form action={setPrintFilePrintedAction.bind(null, f.id, !printed)}>
          <button type="submit" aria-label={label} title={label} className="block rounded-md focus-visible:outline-2 focus-visible:outline-blue-600">
            <CheckMark printed={printed} />
          </button>
        </form>
      ) : (
        <span title={printed ? "הודפס" : "טרם הודפס"}>
          <CheckMark printed={printed} />
        </span>
      )}
      <span className="w-6 shrink-0 text-xs text-slate-400">{index}.</span>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2" title={f.fileName}>
          <span className={`truncate font-medium ${printed ? "text-slate-500" : ""}`} dir="auto">{baseName(f.fileName)}</span>
          {ext && <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600" dir="ltr">{ext}</span>}
        </p>
        <p className="text-xs text-slate-500">
          {printed ? <span className="text-green-700">הודפס {formatDate(f.printedAt)}</span> : "טרם הודפס"}
          {" · "}
          {formatFileSize(f.sizeBytes)} · הועלה {formatDate(f.createdAt)}
        </p>
      </div>
      {showLinks && (
        <a href={`/api/schools/files/${f.id}`} className="text-sm text-blue-700 underline" download>
          הורדה
        </a>
      )}
      {canManage && <DeletePrintFileButton fileName={f.fileName} action={deletePrintFileAction.bind(null, f.id)} />}
    </li>
  );
}

function PrintFiles({
  organizationId,
  schoolId,
  files,
  canManage,
  showLinks,
  uploadsOn,
}: {
  organizationId: string;
  schoolId: string;
  files: PrintFile[];
  canManage: boolean;
  showLinks: boolean;
  uploadsOn: boolean;
}) {
  const printed = files.filter((f) => f.printedAt).length;
  if (!canManage && files.length === 0) return null;
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <h3 className="mb-2 text-sm font-semibold text-slate-700">
        קבצי הדפסה{files.length > 0 && <span className="font-normal text-slate-500"> · הודפסו {printed} מתוך {files.length}</span>}
      </h3>
      {canManage &&
        (uploadsOn ? (
          <PrintFileUpload organizationId={organizationId} schoolId={schoolId} action={addPrintFilesAction.bind(null, schoolId)} />
        ) : (
          <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            העלאת קבצים תופעל אחרי חיבור אחסון קבצים (Vercel Blob) לפרויקט.
          </p>
        ))}
      {files.length === 0 ? (
        <p className="text-sm text-slate-500">עדיין לא הועלו קבצים.</p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {files.map((f, i) => <PrintFileRow key={f.id} f={f} index={i + 1} canManage={canManage} showLinks={showLinks} />)}
        </ol>
      )}
    </div>
  );
}

async function Schools() {
  const ctx = await requirePermission("school.view");
  const schools = await listSchoolsWithRequests(db, ctx.organization.id);
  const canManage = !ctx.isGuest && can(ctx.role, "school.manage");
  // Links to the schools' files are for signed-in staff, not the public view.
  const showLinks = !ctx.isGuest;
  const uploadsOn = blobConfigured();
  const rank = (s: PrintRequestStatus) => PRINT_REQUEST_STATUS_ORDER.indexOf(s);

  return (
    <>
      <PageHeader title="בתי ספר — בקשות הדפסה" actions={canManage && <LinkButton href="/schools/new" variant="secondary">בית ספר חדש</LinkButton>} />
      <p className="-mt-2 mb-4 text-sm text-slate-600">מה כל בית ספר צריך שנדפיס עבורו, קבצי ההדפסה שלו ומה כבר הודפס.</p>
      {schools.length === 0 ? (
        <EmptyState>
          עדיין לא נוספו בתי ספר.
          {canManage && <> <Link href="/schools/new" className="text-blue-700 underline">להוספת בית ספר</Link></>}
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {schools.map((school) => {
            const open = school.printRequests.filter((r) => r.status !== "DELIVERED").sort((a, b) => rank(a.status) - rank(b.status));
            const delivered = school.printRequests.filter((r) => r.status === "DELIVERED").reverse();
            const waiting = open.filter((r) => r.status === "PENDING").length;
            return (
              <section key={school.id} id={`school-${school.id}`} className="scroll-mt-20">
                <Card
                  title={`${school.name}${waiting ? ` · ${waiting} ממתינות` : ""}`}
                  actions={
                    canManage && (
                      <div className="flex items-center gap-3">
                        <Link href={`/schools/${school.id}/edit`} className="text-xs text-slate-500 underline">שינוי שם</Link>
                        <LinkButton href={`/schools/requests/new?school=${school.id}`}>בקשה חדשה</LinkButton>
                      </div>
                    )
                  }
                >
                  {open.length === 0 ? (
                    <p className="py-2 text-sm text-slate-500">אין הדפסות פתוחות.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {open.map((r) => <RequestRow key={r.id} r={r} canManage={canManage} showLinks={showLinks} />)}
                    </ul>
                  )}
                  {delivered.length > 0 && (
                    <details className="mt-2 border-t border-slate-100 pt-2">
                      <summary className="cursor-pointer text-sm text-slate-600">נמסרו ({delivered.length})</summary>
                      <ul className="divide-y divide-slate-100">
                        {delivered.map((r) => <RequestRow key={r.id} r={r} canManage={canManage} showLinks={showLinks} />)}
                      </ul>
                    </details>
                  )}
                  <PrintFiles
                    organizationId={ctx.organization.id}
                    schoolId={school.id}
                    files={school.printFiles}
                    canManage={canManage}
                    showLinks={showLinks}
                    uploadsOn={uploadsOn}
                  />
                </Card>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

export default function SchoolsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Schools />
    </Suspense>
  );
}
