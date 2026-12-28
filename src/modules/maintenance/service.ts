import type { PrismaClient } from "@/generated/prisma/client";
import type { FaultStatus } from "@/generated/prisma/enums";
import { writeAudit } from "@/lib/audit";
import { startOfToday } from "@/lib/dates";
import { OPEN_FAULT_STATUSES } from "@/modules/equipment/service";
import { DomainError, type Actor } from "@/modules/types";
import type { FaultReportInput, FaultUpdateInput, MaintenancePlanInput, MaintenanceRecordInput } from "./schema";

// A critical fault takes the machine out of service until an authorised person
// checks it. Closing the fault later does NOT return the machine to service.
export function reportFault(db: PrismaClient, actor: Actor, input: FaultReportInput) {
  return db.$transaction(async (tx) => {
    const equipment = await tx.equipment.findFirst({
      where: { id: input.equipmentId, organizationId: actor.organizationId, archivedAt: null },
    });
    if (!equipment) throw new DomainError("הציוד לא נמצא");

    const fault = await tx.faultReport.create({
      data: { ...input, organizationId: actor.organizationId, reportedById: actor.userId },
    });
    await writeAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: "fault.report",
      entityType: "FaultReport",
      entityId: fault.id,
      details: { equipmentId: equipment.id, severity: input.severity },
    });

    if (input.severity === "CRITICAL" && equipment.status !== "OUT_OF_SERVICE") {
      await tx.equipment.update({ where: { id: equipment.id }, data: { status: "OUT_OF_SERVICE" } });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.userId,
        action: "equipment.status",
        entityType: "Equipment",
        entityId: equipment.id,
        details: { from: equipment.status, to: "OUT_OF_SERVICE", reason: "critical fault reported", faultReportId: fault.id },
      });
    }
    return fault;
  });
}

// Updates status/handler/target date and appends an entry to the fault's log.
export function updateFault(db: PrismaClient, actor: Actor, id: string, input: FaultUpdateInput) {
  return db.$transaction(async (tx) => {
    const existing = await tx.faultReport.findFirst({ where: { id, organizationId: actor.organizationId } });
    if (!existing) throw new DomainError("התקלה לא נמצאה");
    const handledBy = input.handledBy ?? null;
    const expectedFixAt = input.expectedFixAt ?? null;
    const statusChanged = existing.status !== input.status;
    const changed =
      statusChanged ||
      existing.handledBy !== handledBy ||
      existing.expectedFixAt?.getTime() !== expectedFixAt?.getTime() ||
      Boolean(input.note);
    if (!changed) return existing;

    const isDone = input.status === "RESOLVED" || input.status === "CLOSED";
    const fault = await tx.faultReport.update({
      where: { id },
      data: { status: input.status, handledBy, expectedFixAt, resolvedAt: isDone ? (existing.resolvedAt ?? new Date()) : null },
    });
    await tx.faultUpdate.create({
      data: {
        organizationId: actor.organizationId,
        faultReportId: id,
        authorId: actor.userId,
        fromStatus: statusChanged ? existing.status : null,
        toStatus: statusChanged ? input.status : null,
        note: input.note ?? null,
      },
    });
    await writeAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: "fault.update",
      entityType: "FaultReport",
      entityId: id,
      details: { from: existing.status, to: input.status, handledBy, expectedFixAt: expectedFixAt?.toISOString() ?? null },
    });
    return fault;
  });
}

// One tap "back to working": closes every open fault of the machine as handled
// (each gets a log entry) and sets the machine itself to "תקין".
export function markEquipmentFixed(db: PrismaClient, actor: Actor, equipmentId: string, note?: string) {
  return db.$transaction(async (tx) => {
    const org = actor.organizationId;
    const equipment = await tx.equipment.findFirst({ where: { id: equipmentId, organizationId: org, archivedAt: null } });
    if (!equipment) throw new DomainError("הציוד לא נמצא");
    const openFaults = await tx.faultReport.findMany({
      where: { organizationId: org, equipmentId, status: { in: [...OPEN_FAULT_STATUSES] } },
    });
    if (openFaults.length === 0 && equipment.status === "OPERATIONAL") return { closedFaults: 0 };

    const now = new Date();
    const logNote = note ? `סומן כתקין: ${note}` : "סומן כתקין";
    for (const f of openFaults) {
      await tx.faultReport.update({ where: { id: f.id }, data: { status: "RESOLVED", resolvedAt: now } });
      await tx.faultUpdate.create({
        data: { organizationId: org, faultReportId: f.id, authorId: actor.userId, fromStatus: f.status, toStatus: "RESOLVED", note: logNote },
      });
      await writeAudit(tx, {
        organizationId: org,
        actorId: actor.userId,
        action: "fault.update",
        entityType: "FaultReport",
        entityId: f.id,
        details: { from: f.status, to: "RESOLVED", reason: "marked fixed" },
      });
    }
    if (equipment.status !== "OPERATIONAL") {
      await tx.equipment.update({ where: { id: equipmentId }, data: { status: "OPERATIONAL" } });
      await writeAudit(tx, {
        organizationId: org,
        actorId: actor.userId,
        action: "equipment.status",
        entityType: "Equipment",
        entityId: equipmentId,
        details: { from: equipment.status, to: "OPERATIONAL", reason: note ?? "marked fixed" },
      });
    }
    return { closedFaults: openFaults.length };
  });
}

// List-row status picker. Keeps handler/target date. When the machine's last
// open fault is closed this way, the machine goes back to "תקין" too.
export async function changeFaultStatus(db: PrismaClient, actor: Actor, id: string, status: FaultStatus) {
  const existing = await db.faultReport.findFirst({ where: { id, organizationId: actor.organizationId } });
  if (!existing) throw new DomainError("התקלה לא נמצאה");
  await updateFault(db, actor, id, {
    status,
    handledBy: existing.handledBy ?? undefined,
    expectedFixAt: existing.expectedFixAt ?? undefined,
  });
  const isDone = status === "RESOLVED" || status === "CLOSED";
  if (!isDone) return { machineFixed: false };
  const stillOpen = await db.faultReport.count({
    where: { organizationId: actor.organizationId, equipmentId: existing.equipmentId, status: { in: [...OPEN_FAULT_STATUSES] } },
  });
  if (stillOpen > 0) return { machineFixed: false };
  await markEquipmentFixed(db, actor, existing.equipmentId);
  return { machineFixed: true };
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function recordMaintenance(db: PrismaClient, actor: Actor, input: MaintenanceRecordInput) {
  const { planId, ...data } = input;
  return db.$transaction(async (tx) => {
    const org = actor.organizationId;
    const equipment = await tx.equipment.findFirst({ where: { id: data.equipmentId, organizationId: org } });
    if (!equipment) throw new DomainError("הציוד לא נמצא");
    if (data.faultReportId) {
      const fault = await tx.faultReport.findFirst({ where: { id: data.faultReportId, organizationId: org, equipmentId: equipment.id } });
      if (!fault) throw new DomainError("התקלה לא שייכת לציוד הזה");
    }
    const record = await tx.maintenanceRecord.create({ data: { ...data, organizationId: org, performedById: actor.userId } });

    // Completing a planned treatment moves the plan forward by its interval.
    if (planId) {
      const plan = await tx.maintenancePlan.findFirst({ where: { id: planId, organizationId: org, equipmentId: equipment.id, isActive: true } });
      if (!plan) throw new DomainError("תוכנית התחזוקה לא נמצאה");
      if (plan.intervalDays) {
        await tx.maintenancePlan.update({ where: { id: plan.id }, data: { nextDueAt: addDays(data.performedAt, plan.intervalDays) } });
      } else {
        await tx.maintenancePlan.update({ where: { id: plan.id }, data: { isActive: false } });
      }
    }
    await writeAudit(tx, {
      organizationId: org,
      actorId: actor.userId,
      action: "maintenance.record",
      entityType: "MaintenanceRecord",
      entityId: record.id,
      details: { equipmentId: equipment.id, planId: planId ?? null, faultReportId: data.faultReportId ?? null },
    });
    return record;
  });
}

export function createMaintenancePlan(db: PrismaClient, actor: Actor, input: MaintenancePlanInput) {
  return db.$transaction(async (tx) => {
    const equipment = await tx.equipment.findFirst({ where: { id: input.equipmentId, organizationId: actor.organizationId, archivedAt: null } });
    if (!equipment) throw new DomainError("הציוד לא נמצא");
    const plan = await tx.maintenancePlan.create({ data: { ...input, organizationId: actor.organizationId } });
    await writeAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: "maintenance.plan.create",
      entityType: "MaintenancePlan",
      entityId: plan.id,
      details: { source: input.source, intervalDays: input.intervalDays ?? null },
    });
    return plan;
  });
}

export function deactivateMaintenancePlan(db: PrismaClient, actor: Actor, id: string) {
  return db.$transaction(async (tx) => {
    const plan = await tx.maintenancePlan.findFirst({ where: { id, organizationId: actor.organizationId, isActive: true } });
    if (!plan) throw new DomainError("התוכנית לא נמצאה");
    await tx.maintenancePlan.update({ where: { id }, data: { isActive: false } });
    await writeAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: "maintenance.plan.deactivate",
      entityType: "MaintenancePlan",
      entityId: id,
    });
  });
}

export type FaultFilter = "open" | "all";

export async function getMaintenanceOverview(db: PrismaClient, organizationId: string, faultFilter: FaultFilter, now = new Date()) {
  const today = startOfToday(now);
  const [faults, plans, records] = await Promise.all([
    db.faultReport.findMany({
      where: { organizationId, ...(faultFilter === "open" ? { status: { in: [...OPEN_FAULT_STATUSES] } } : {}) },
      orderBy: [{ reportedAt: "desc" }],
      take: 100,
      include: { equipment: { select: { id: true, name: true } }, reportedBy: { select: { name: true } } },
    }),
    db.maintenancePlan.findMany({
      where: { organizationId, isActive: true },
      orderBy: { nextDueAt: "asc" },
      include: { equipment: { select: { id: true, name: true } } },
    }),
    db.maintenanceRecord.findMany({
      where: { organizationId },
      orderBy: { performedAt: "desc" },
      take: 20,
      include: { equipment: { select: { id: true, name: true } }, performedBy: { select: { name: true } } },
    }),
  ]);
  const severityRank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const;
  faults.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  return { faults, plans: plans.map((p) => ({ ...p, isOverdue: p.nextDueAt < today })), records };
}

export function getFault(db: PrismaClient, organizationId: string, id: string) {
  return db.faultReport.findFirst({
    where: { id, organizationId },
    include: {
      equipment: { select: { id: true, name: true, status: true } },
      reportedBy: { select: { name: true } },
      maintenance: { orderBy: { performedAt: "desc" }, include: { performedBy: { select: { name: true } } } },
      updates: { orderBy: { createdAt: "desc" }, include: { author: { select: { name: true } } } },
    },
  });
}

export function equipmentOptions(db: PrismaClient, organizationId: string) {
  return db.equipment.findMany({
    where: { organizationId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
