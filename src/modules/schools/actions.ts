"use server";

import { del, head } from "@vercel/blob";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { PrintRequestStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { formToObject, validationError, type ActionState } from "@/lib/forms";
import { requirePermission } from "@/lib/session";
import { DomainError } from "@/modules/types";
import { MAX_PRINT_FILE_BYTES, PRINT_FILE_CONTENT_TYPES, UploadedPrintFiles, printFileContentType, printFilePrefix } from "./print-files";
import { PrintRequestInput, SchoolInput } from "./schema";
import {
  addPrintFiles,
  createPrintRequest,
  createSchool,
  deletePrintFile,
  renameSchool,
  setPrintFilePrinted,
  setPrintRequestStatus,
  updatePrintRequest,
  type NewPrintFile,
} from "./service";

async function actor() {
  const ctx = await requirePermission("school.manage");
  return { organizationId: ctx.organization.id, userId: ctx.user.id };
}

function domainFailure(error: unknown): ActionState {
  if (error instanceof DomainError) return { ok: false, message: error.message };
  throw error;
}

export async function createSchoolAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor();
  const parsed = SchoolInput.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  try {
    await createSchool(db, who, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  redirect("/schools");
}

export async function renameSchoolAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor();
  const parsed = SchoolInput.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  try {
    await renameSchool(db, who, id, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  redirect("/schools");
}

export async function createPrintRequestAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor();
  const parsed = PrintRequestInput.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  try {
    await createPrintRequest(db, who, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  redirect(`/schools#school-${parsed.data.schoolId}`);
}

export async function updatePrintRequestAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor();
  const parsed = PrintRequestInput.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  try {
    await updatePrintRequest(db, who, id, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  redirect(`/schools#school-${parsed.data.schoolId}`);
}

// One-tap "move to the next stage" button in the list.
export async function setPrintRequestStatusAction(id: string, status: PrintRequestStatus): Promise<void> {
  const who = await actor();
  if (!Object.values(PrintRequestStatus).includes(status)) return;
  await setPrintRequestStatus(db, who, id, status);
  refresh();
}

// Called after the browser has uploaded the files straight to Blob storage.
export async function addPrintFilesAction(schoolId: string, uploaded: unknown): Promise<ActionState> {
  const who = await actor();
  const parsed = UploadedPrintFiles.safeParse(uploaded);
  const prefix = printFilePrefix(who.organizationId, schoolId);
  if (!parsed.success || parsed.data.some((f) => !f.blobPathname.startsWith(prefix))) {
    return { ok: false, message: "העלאת הקבצים נכשלה, נסו שוב" };
  }
  const discardAll = () => Promise.all(parsed.data.map((f) => del(f.blobPathname).catch(() => undefined)));

  // Trust what storage reports, not what the browser sent.
  const files: NewPrintFile[] = [];
  for (const f of parsed.data) {
    let stored;
    try {
      stored = await head(f.blobPathname);
    } catch {
      await discardAll();
      return { ok: false, message: `הקובץ ${f.fileName} לא נמצא באחסון, נסו להעלות שוב` };
    }
    if (stored.size > MAX_PRINT_FILE_BYTES || !PRINT_FILE_CONTENT_TYPES.includes(stored.contentType) || !printFileContentType(f.fileName)) {
      await discardAll();
      return { ok: false, message: `סוג או גודל הקובץ ${f.fileName} אינו נתמך` };
    }
    files.push({ fileName: f.fileName, blobPathname: stored.pathname, contentType: stored.contentType, sizeBytes: stored.size });
  }

  try {
    await addPrintFiles(db, who, schoolId, files);
  } catch (error) {
    await discardAll();
    return domainFailure(error);
  }
  refresh();
  return { ok: true, message: files.length === 1 ? "הקובץ נוסף" : `נוספו ${files.length} קבצים` };
}

// The check mark at the start of a file's row.
export async function setPrintFilePrintedAction(id: string, printed: boolean): Promise<void> {
  const who = await actor();
  await setPrintFilePrinted(db, who, id, printed === true);
  refresh();
}

export async function deletePrintFileAction(id: string): Promise<void> {
  const who = await actor();
  const pathname = await deletePrintFile(db, who, id);
  // The record is gone either way; a leftover file is harmless.
  await del(pathname).catch(() => undefined);
  refresh();
}
