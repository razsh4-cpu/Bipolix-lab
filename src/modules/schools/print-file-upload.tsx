"use client";

import { upload } from "@vercel/blob/client";
import { useRef, useState } from "react";
import {
  MAX_FILES_PER_UPLOAD,
  MAX_PRINT_FILE_BYTES,
  PRINT_FILE_ACCEPT,
  printFileBlobName,
  printFileContentType,
  printFilePrefix,
} from "./print-files";
import type { ActionState } from "@/lib/forms";

// Keeps "שם.stl" readable inside a Hebrew sentence (the extension would flip otherwise).
const isolate = (text: string) => `\u2068${text}\u2069`;

type Status = { tone: "info" | "ok" | "error"; text: string } | null;

// Drop or pick 3D files (STL from Tinkercad etc.); each goes straight to the
// private Blob store and is then added to the school's list.
export function PrintFileUpload({
  organizationId,
  schoolId,
  action,
}: {
  organizationId: string;
  schoolId: string;
  action: (uploaded: { fileName: string; blobPathname: string }[]) => Promise<ActionState>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function send(list: FileList | File[]) {
    const files = Array.from(list);
    if (files.length === 0 || busy) return;
    if (files.length > MAX_FILES_PER_UPLOAD) {
      setStatus({ tone: "error", text: `אפשר להעלות עד ${MAX_FILES_PER_UPLOAD} קבצים בכל פעם` });
      return;
    }
    const bad = files.find((f) => !printFileContentType(f.name));
    if (bad) {
      setStatus({ tone: "error", text: `"${isolate(bad.name)}" אינו קובץ תלת־ממד נתמך (STL, OBJ, 3MF, GLB, GLTF)` });
      return;
    }
    const big = files.find((f) => f.size > MAX_PRINT_FILE_BYTES);
    if (big) {
      setStatus({ tone: "error", text: `"${isolate(big.name)}" גדול מ-100MB` });
      return;
    }

    setBusy(true);
    const uploaded: { fileName: string; blobPathname: string }[] = [];
    try {
      for (const [i, file] of files.entries()) {
        setStatus({ tone: "info", text: files.length > 1 ? `מעלה ${i + 1} מתוך ${files.length}: ${file.name}` : `מעלה ${file.name}…` });
        const blob = await upload(`${printFilePrefix(organizationId, schoolId)}${printFileBlobName(file.name)}`, file, {
          access: "private",
          handleUploadUrl: "/api/schools/files/upload",
          contentType: printFileContentType(file.name),
        });
        uploaded.push({ fileName: file.name, blobPathname: blob.pathname });
      }
      const result = await action(uploaded);
      setStatus({ tone: result.ok ? "ok" : "error", text: result.message ?? (result.ok ? "נוסף" : "ההעלאה נכשלה") });
    } catch {
      setStatus({ tone: "error", text: "העלאת הקבצים נכשלה. בדקו את החיבור ונסו שוב." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const tone = { info: "text-slate-600", ok: "text-green-700", error: "text-red-700" };
  return (
    <div className="mb-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void send(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm transition ${
          dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:bg-slate-100"
        } ${busy ? "pointer-events-none opacity-60" : ""}`}
      >
        <span className="font-medium text-slate-800">{busy ? "מעלה…" : "העלאת קבצים להדפסה"}</span>
        <span className="text-xs text-slate-500">גררו לכאן או לחצו לבחירה · STL / OBJ / 3MF מטינקרקאד · אפשר כמה קבצים יחד</span>
        <input
          ref={input}
          type="file"
          multiple
          accept={PRINT_FILE_ACCEPT}
          className="sr-only"
          disabled={busy}
          onChange={(e) => e.target.files && void send(e.target.files)}
        />
      </label>
      {status && (
        <p role="status" className={`mt-1 text-sm ${tone[status.tone]}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}

export function DeletePrintFileButton({ fileName, action }: { fileName: string; action: () => Promise<void> }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`למחוק את "${fileName}"?`)) e.preventDefault();
      }}
    >
      <button type="submit" className="text-xs text-slate-500 underline hover:text-red-700">מחיקה</button>
    </form>
  );
}
