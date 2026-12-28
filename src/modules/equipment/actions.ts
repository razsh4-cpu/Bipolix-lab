"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { formToObject, validationError, type ActionState } from "@/lib/forms";
import { requirePermission } from "@/lib/session";
import { markEquipmentFixed } from "@/modules/maintenance/service";
import { DomainError } from "@/modules/types";
import { EquipmentInput, EquipmentStatusChange } from "./schema";
import { EquipmentProcurement } from "@/generated/prisma/enums";
import { archiveEquipment, changeEquipmentProcurement, changeEquipmentStatus, createEquipment, updateEquipment } from "./service";

async function actor(permission: Parameters<typeof requirePermission>[0]) {
  const ctx = await requirePermission(permission);
  return { organizationId: ctx.organization.id, userId: ctx.user.id };
}

function domainFailure(error: unknown): ActionState {
  if (error instanceof DomainError) return { ok: false, message: error.message };
  throw error;
}

export async function createEquipmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor("equipment.manage");
  const parsed = EquipmentInput.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  let id: string;
  try {
    id = (await createEquipment(db, who, parsed.data)).id;
  } catch (error) {
    return domainFailure(error);
  }
  redirect(`/equipment/${id}`);
}

export async function updateEquipmentAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor("equipment.manage");
  const parsed = EquipmentInput.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  try {
    await updateEquipment(db, who, id, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  redirect(`/equipment/${id}`);
}

export async function changeEquipmentStatusAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor("equipment.returnToService");
  const parsed = EquipmentStatusChange.safeParse(formToObject(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  try {
    await changeEquipmentStatus(db, who, id, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  refresh();
  return { ok: true, message: "הסטטוס עודכן" };
}

// List-row picker: "תקין" also closes the machine's open faults, like "החזרה לתקין".
export async function quickEquipmentStatusAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor("equipment.returnToService");
  const parsed = EquipmentStatusChange.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, message: "סטטוס לא תקין" };
  try {
    if (parsed.data.status === "OPERATIONAL") await markEquipmentFixed(db, who, id);
    else await changeEquipmentStatus(db, who, id, parsed.data);
  } catch (error) {
    return domainFailure(error);
  }
  refresh();
  return { ok: true, message: "הסטטוס עודכן" };
}

export async function quickProcurementAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const who = await actor("equipment.manage");
  const procurement = formData.get("procurement");
  if (typeof procurement !== "string" || !(Object.values(EquipmentProcurement) as string[]).includes(procurement)) {
    return { ok: false, message: "שלב לא תקין" };
  }
  try {
    await changeEquipmentProcurement(db, who, id, procurement as EquipmentProcurement);
  } catch (error) {
    return domainFailure(error);
  }
  refresh();
  return { ok: true, message: "השלב עודכן" };
}

export async function changeEquipmentProcurementAction(id: string, procurement: EquipmentProcurement): Promise<void> {
  const who = await actor("equipment.manage");
  if (!Object.values(EquipmentProcurement).includes(procurement)) throw new DomainError("שלב לא תקין");
  await changeEquipmentProcurement(db, who, id, procurement);
  refresh();
}

export async function archiveEquipmentAction(id: string): Promise<void> {
  const who = await actor("equipment.manage");
  await archiveEquipment(db, who, id);
  redirect("/equipment");
}
