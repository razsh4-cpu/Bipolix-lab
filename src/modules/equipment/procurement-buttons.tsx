import type { EquipmentProcurement } from "@/generated/prisma/enums";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui";
import { changeEquipmentProcurementAction } from "./actions";

// What each stage moves to next, in the buyer's words.
export const NEXT_PROCUREMENT: Partial<Record<EquipmentProcurement, { to: EquipmentProcurement; label: string }>> = {
  TO_ORDER: { to: "ON_ORDER", label: "הוזמן ← בהזמנה" },
  ON_ORDER: { to: "IN_SERVICE", label: "הגיע ← ציוד קיים" },
};

const OTHER_STAGES: Record<EquipmentProcurement, { to: EquipmentProcurement; label: string }[]> = {
  TO_ORDER: [{ to: "IN_SERVICE", label: "כבר הגיע ← ציוד קיים" }],
  ON_ORDER: [{ to: "TO_ORDER", label: "בוטלה ההזמנה ← נדרש לרכישה" }],
  IN_SERVICE: [],
};

// One-tap button for the next stage (used in the equipment list).
export function NextProcurementButton({ id, current }: { id: string; current: EquipmentProcurement }) {
  const next = NEXT_PROCUREMENT[current];
  if (!next) return null;
  return (
    <form action={changeEquipmentProcurementAction.bind(null, id, next.to)}>
      <button type="submit" className={`${BUTTON_SECONDARY} whitespace-nowrap`}>{next.label}</button>
    </form>
  );
}

// Card body on the item page: the next stage first, then the other moves.
export function ProcurementStageButtons({ id, current }: { id: string; current: EquipmentProcurement }) {
  const next = NEXT_PROCUREMENT[current];
  return (
    <div className="space-y-2">
      {next && (
        <form action={changeEquipmentProcurementAction.bind(null, id, next.to)}>
          <button type="submit" className={`${BUTTON_PRIMARY} w-full`}>{next.label}</button>
        </form>
      )}
      {OTHER_STAGES[current].map((s) => (
        <form key={s.to} action={changeEquipmentProcurementAction.bind(null, id, s.to)}>
          <button type="submit" className={`${BUTTON_SECONDARY} w-full`}>{s.label}</button>
        </form>
      ))}
    </div>
  );
}
