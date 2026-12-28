import { z } from "zod";
import { requiredText } from "@/lib/forms";

// 3D files Tinkercad (and similar tools) export, by extension.
export const PRINT_FILE_TYPES: Record<string, string> = {
  stl: "model/stl",
  obj: "model/obj",
  "3mf": "model/3mf",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
};
export const PRINT_FILE_CONTENT_TYPES = Object.values(PRINT_FILE_TYPES);
export const PRINT_FILE_ACCEPT = Object.keys(PRINT_FILE_TYPES).map((ext) => `.${ext}`).join(",");
export const MAX_PRINT_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 50;

export function printFileExtension(fileName: string) {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}

// The content type we store a file under, decided by its extension (browsers
// report STL files inconsistently). Undefined = not a supported 3D file.
export function printFileContentType(fileName: string): string | undefined {
  return PRINT_FILE_TYPES[printFileExtension(fileName)];
}

// Every school's files live under their own prefix in the Blob store.
export function printFilePrefix(organizationId: string, schoolId: string) {
  return `print-files/${organizationId}/${schoolId}/`;
}

// Storage-safe name; the original name is kept in the database.
export function printFileBlobName(fileName: string) {
  return fileName.replace(/[^\w.\-]+/g, "_").slice(-100) || "file";
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UploadedPrintFile = z.object({
  fileName: requiredText(255),
  blobPathname: requiredText(500),
});
export const UploadedPrintFiles = z.array(UploadedPrintFile).min(1).max(MAX_FILES_PER_UPLOAD);
