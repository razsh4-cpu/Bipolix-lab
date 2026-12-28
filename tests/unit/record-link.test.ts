import { describe, expect, it } from "vitest";
import { linkLabel } from "@/components/external-link";
import { TaskInput } from "@/modules/tasks/schema";

describe("record link field", () => {
  const base = { title: "רכישת מסכת עבודה" };

  it("adds https:// to a pasted address without it", () => {
    const r = TaskInput.parse({ ...base, link: "www.ace.co.il/mask" });
    expect(r.link).toBe("https://www.ace.co.il/mask");
  });

  it("keeps a full address as is", () => {
    const r = TaskInput.parse({ ...base, link: "https://drive.google.com/drive/folders/abc" });
    expect(r.link).toBe("https://drive.google.com/drive/folders/abc");
  });

  it("is optional", () => {
    expect(TaskInput.parse(base).link).toBeUndefined();
  });

  it("rejects text that is not a link", () => {
    const r = TaskInput.safeParse({ ...base, link: "מסכה טובה" });
    expect(r.success).toBe(false);
  });

  it("rejects non-web schemes", () => {
    expect(TaskInput.safeParse({ ...base, link: "javascript:alert(1)" }).success).toBe(false);
  });

  it("shows the site name as the link text", () => {
    expect(linkLabel("https://www.ace.co.il/mask?x=1")).toBe("ace.co.il");
  });
});
