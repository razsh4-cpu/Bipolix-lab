import { afterAll, describe, expect, it } from "vitest";
import { changeEquipmentProcurement, createEquipment } from "@/modules/equipment/service";
import { changeFaultStatus, markEquipmentFixed, reportFault, updateFault } from "@/modules/maintenance/service";
import { createOrgWithAdmin, testDb } from "../helpers";

const db = testDb();
afterAll(() => db.$disconnect());

describe("return equipment to working", () => {
  it("closes every open fault, logs it, and sets the machine to OPERATIONAL", async () => {
    const { org, user } = await createOrgWithAdmin(db);
    const actor = { organizationId: org.id, userId: user.id };
    const laser = await createEquipment(db, actor, { name: "Laser", category: "לייזר" });
    const a = await reportFault(db, actor, { equipmentId: laser.id, severity: "CRITICAL", description: "no fire" });
    const b = await reportFault(db, actor, { equipmentId: laser.id, severity: "LOW", description: "fan noise" });
    expect((await db.equipment.findUniqueOrThrow({ where: { id: laser.id } })).status).toBe("OUT_OF_SERVICE");

    const res = await markEquipmentFixed(db, actor, laser.id, "הוחלפה עדשה");
    expect(res.closedFaults).toBe(2);
    expect((await db.equipment.findUniqueOrThrow({ where: { id: laser.id } })).status).toBe("OPERATIONAL");
    for (const id of [a.id, b.id]) {
      const f = await db.faultReport.findUniqueOrThrow({ where: { id }, include: { updates: true } });
      expect(f.status).toBe("RESOLVED");
      expect(f.resolvedAt).not.toBeNull();
      expect(f.updates.map((u) => [u.fromStatus, u.toStatus, u.note])).toEqual([["OPEN", "RESOLVED", "סומן כתקין: הוחלפה עדשה"]]);
    }
    // Nothing left to do: a second tap changes nothing.
    expect((await markEquipmentFixed(db, actor, laser.id)).closedFaults).toBe(0);
  });

  it("refuses equipment of another organization", async () => {
    const one = await createOrgWithAdmin(db);
    const two = await createOrgWithAdmin(db);
    const e = await createEquipment(db, { organizationId: one.org.id, userId: one.user.id }, { name: "CNC", category: "CNC" });
    await expect(markEquipmentFixed(db, { organizationId: two.org.id, userId: two.user.id }, e.id)).rejects.toThrow("הציוד לא נמצא");
  });

  it("moves an item between purchasing stages", async () => {
    const { org, user } = await createOrgWithAdmin(db);
    const actor = { organizationId: org.id, userId: user.id };
    const e = await createEquipment(db, actor, { name: "Saw", category: "כללי", procurement: "TO_ORDER" });
    await changeEquipmentProcurement(db, actor, e.id, "ON_ORDER");
    expect((await db.equipment.findUniqueOrThrow({ where: { id: e.id } })).procurement).toBe("ON_ORDER");
    await changeEquipmentProcurement(db, actor, e.id, "IN_SERVICE");
    expect((await db.equipment.findUniqueOrThrow({ where: { id: e.id } })).procurement).toBe("IN_SERVICE");
    expect(await db.auditLog.count({ where: { entityId: e.id, action: "equipment.procurement" } })).toBe(2);
  });

  it("list fault picker keeps the handler, and closing the last open fault returns the machine to OPERATIONAL", async () => {
    const { org, user } = await createOrgWithAdmin(db);
    const actor = { organizationId: org.id, userId: user.id };
    const cnc = await createEquipment(db, actor, { name: "CNC", category: "CNC" });
    const a = await reportFault(db, actor, { equipmentId: cnc.id, severity: "CRITICAL", description: "spindle" });
    const b = await reportFault(db, actor, { equipmentId: cnc.id, severity: "LOW", description: "noise" });
    await updateFault(db, actor, a.id, { status: "IN_PROGRESS", handledBy: "ספק" });

    expect(await changeFaultStatus(db, actor, a.id, "RESOLVED")).toEqual({ machineFixed: false });
    expect((await db.faultReport.findUniqueOrThrow({ where: { id: a.id } })).handledBy).toBe("ספק");
    expect((await db.equipment.findUniqueOrThrow({ where: { id: cnc.id } })).status).toBe("OUT_OF_SERVICE");

    expect(await changeFaultStatus(db, actor, b.id, "CLOSED")).toEqual({ machineFixed: true });
    expect((await db.equipment.findUniqueOrThrow({ where: { id: cnc.id } })).status).toBe("OPERATIONAL");
  });
});
