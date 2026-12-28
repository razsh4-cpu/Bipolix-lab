import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getOrgContext } from "@/lib/session";
import { MAX_PRINT_FILE_BYTES, PRINT_FILE_CONTENT_TYPES, printFileContentType } from "@/modules/schools/print-files";
import { getSchool } from "@/modules/schools/service";

// Issues a short-lived token so the browser can upload a 3D file straight to
// the private Blob store (avoids the 4.5 MB request limit of functions).
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const ctx = await getOrgContext();
        if (ctx.isGuest || !ctx.organization || !ctx.role || !can(ctx.role, "school.manage")) {
          throw new Error("unauthorized");
        }
        // print-files/<org>/<school>/<name>
        const [root, orgId, schoolId, name, ...rest] = pathname.split("/");
        if (root !== "print-files" || orgId !== ctx.organization.id || !schoolId || !name || rest.length || pathname.includes("..")) {
          throw new Error("bad pathname");
        }
        if (!printFileContentType(name)) throw new Error("unsupported file type");
        if (!(await getSchool(db, ctx.organization.id, schoolId))) throw new Error("unknown school");
        return {
          allowedContentTypes: PRINT_FILE_CONTENT_TYPES,
          maximumSizeInBytes: MAX_PRINT_FILE_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "upload failed" }, { status: 400 });
  }
}
