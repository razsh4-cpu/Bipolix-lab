import { get } from "@vercel/blob";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getOrgContext } from "@/lib/session";
import { getPrintFile } from "@/modules/schools/service";

// Downloads a school's 3D file from the private Blob store, signed-in staff only.
export async function GET(_request: Request, { params }: RouteContext<"/api/schools/files/[id]">) {
  const ctx = await getOrgContext();
  if (ctx.isGuest || !ctx.organization || !ctx.role || !can(ctx.role, "school.view")) {
    return new Response("Forbidden", { status: 403 });
  }
  const { id } = await params;
  const file = await getPrintFile(db, ctx.organization.id, id);
  if (!file) return new Response("Not found", { status: 404 });

  const blob = await get(file.blobPathname, { access: "private" });
  if (!blob || blob.statusCode !== 200) return new Response("Not found", { status: 404 });

  return new Response(blob.stream, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.sizeBytes),
      // Always a download: the slicer (Bambu Studio) opens it from there.
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
