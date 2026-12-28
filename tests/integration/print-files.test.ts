import { afterAll, describe, expect, it } from "vitest";
import { UploadedPrintFiles, formatFileSize, printFileBlobName, printFileContentType, printFilePrefix } from "@/modules/schools/print-files";
import { addPrintFiles, createSchool, deletePrintFile, getPrintFile, listSchoolsWithRequests, setPrintFilePrinted } from "@/modules/schools/service";
import { createOrgWithAdmin, testDb } from "../helpers";

const db = testDb();
afterAll(() => db.$disconnect());

describe("school print files", () => {
  it("accepts only 3D files, by extension", () => {
    expect(printFileContentType("גלגל שיניים.STL")).toBe("model/stl");
    expect(printFileContentType("model.3mf")).toBe("model/3mf");
    expect(printFileContentType("model.obj")).toBe("model/obj");
    expect(printFileContentType("photo.png")).toBeUndefined();
    expect(printFileContentType("noext")).toBeUndefined();
    expect(printFileBlobName("גלגל שיניים.stl")).toBe("_.stl");
    expect(printFilePrefix("o", "s")).toBe("print-files/o/s/");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(3.5 * 1024 * 1024)).toBe("3.5 MB");
    expect(UploadedPrintFiles.safeParse([]).success).toBe(false);
  });

  it("lists a school's files in upload order with their printed mark", async () => {
    const a = await createOrgWithAdmin(db);
    const b = await createOrgWithAdmin(db);
    const actor = { organizationId: a.org.id, userId: a.user.id };
    const other = { organizationId: b.org.id, userId: b.user.id };
    const school = await createSchool(db, actor, { name: "אולפנא עדי" });
    await expect(addPrintFiles(db, other, school.id, [])).rejects.toThrow("בית הספר לא נמצא");

    const file = (n: string) => ({ fileName: n, blobPathname: `${printFilePrefix(a.org.id, school.id)}${n}-x`, contentType: "model/stl", sizeBytes: 1000 });
    await addPrintFiles(db, actor, school.id, [file("מחזיק מפתחות.stl"), file("שם.stl")]);

    let [listed] = await listSchoolsWithRequests(db, a.org.id);
    expect(listed.printFiles.map((f) => f.fileName)).toEqual(["מחזיק מפתחות.stl", "שם.stl"]);
    expect(listed.printFiles.every((f) => f.printedAt === null)).toBe(true);
    expect(await listSchoolsWithRequests(db, b.org.id)).toEqual([]);

    const first = listed.printFiles[0];
    await expect(setPrintFilePrinted(db, other, first.id, true)).rejects.toThrow("הקובץ לא נמצא");
    await setPrintFilePrinted(db, actor, first.id, true);
    [listed] = await listSchoolsWithRequests(db, a.org.id);
    expect(listed.printFiles[0].printedAt).toBeInstanceOf(Date);
    await setPrintFilePrinted(db, actor, first.id, false);
    expect((await getPrintFile(db, a.org.id, first.id))?.printedAt).toBeNull();

    await expect(deletePrintFile(db, other, first.id)).rejects.toThrow("הקובץ לא נמצא");
    expect(await deletePrintFile(db, actor, first.id)).toBe(file("מחזיק מפתחות.stl").blobPathname);
    [listed] = await listSchoolsWithRequests(db, a.org.id);
    expect(listed.printFiles.map((f) => f.fileName)).toEqual(["שם.stl"]);
    expect(await db.auditLog.count({ where: { organizationId: a.org.id, entityType: "PrintFile" } })).toBe(5);
  });
});
