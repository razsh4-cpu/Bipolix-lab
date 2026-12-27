import { Suspense } from "react";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "שכחתי סיסמה — LabOps", robots: { index: false, follow: false } };

async function Form({ searchParams }: PageProps<"/forgot">) {
  const email = (await searchParams).email;
  return <ForgotForm email={typeof email === "string" ? email : undefined} />;
}

export default function ForgotPage(props: PageProps<"/forgot">) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">שכחתי סיסמה</h1>
        <p className="mt-1 text-sm text-slate-600">נשלח קישור לבחירת סיסמה חדשה למייל שאיתו נכנסים למערכת.</p>
        <Suspense>
          <Form {...props} />
        </Suspense>
      </div>
    </main>
  );
}
