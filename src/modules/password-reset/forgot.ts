"use server";

import { z } from "zod";
import { appBaseUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import type { ActionState } from "@/lib/forms";
import { isMailConfigured, sendMail } from "@/lib/mailer";
import { requestPasswordResetByEmail, SELF_RESET_TTL_MINUTES } from "./service";

export type ForgotState = ActionState & { sent?: boolean };

const Email = z.email().max(200);

// Public. Always answers the same way, whether or not the address is registered.
export async function forgotPasswordAction(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const parsed = Email.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { ok: false, message: "כתובת מייל לא תקינה", values: { email: String(formData.get("email") ?? "") } };
  if (!isMailConfigured()) return { ok: false, message: "שליחת מיילים עדיין לא הוגדרה. פנו למנהל המערכת." };

  const request = await requestPasswordResetByEmail(db, parsed.data);
  if (request) {
    const link = `${await appBaseUrl()}/reset/${request.token}`;
    try {
      await sendMail({
        to: request.email,
        subject: "איפוס סיסמה ל-LabOps",
        text: [
          `שלום ${request.name},`,
          "",
          "ביקשת לאפס את הסיסמה ל-LabOps. לבחירת סיסמה חדשה יש להיכנס לקישור:",
          link,
          "",
          `הקישור חד-פעמי ובתוקף ל-${SELF_RESET_TTL_MINUTES} דקות.`,
          "אם לא ביקשת איפוס, אפשר להתעלם מהמייל. הסיסמה הנוכחית לא תשתנה.",
        ].join("\n"),
      });
    } catch (error) {
      console.error("forgot-password: sending failed:", error instanceof Error ? error.message : error);
      return { ok: false, message: "שליחת המייל נכשלה. נסו שוב בעוד כמה דקות או פנו למנהל המערכת." };
    }
  }
  return { ok: true, sent: true, message: "אם המייל רשום במערכת, נשלח אליו קישור לבחירת סיסמה חדשה. כדאי לבדוק גם בתיקיית הספאם." };
}
