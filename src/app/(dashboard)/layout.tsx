import { signOut } from "@/auth";
import { AppShell } from "@/components/layout/app-shell";
import { prisma } from "@/lib/db";
import { USER_ROLE } from "@/lib/labels";
import { requireSession } from "@/lib/session";
import { getJobDriver } from "@/server/jobs/driver";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  const errors = await prisma.errorLog.count({ where: { retryStatus: { not: "RESOLVED" } } });
  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }
  return (
    <AppShell
      user={{ name: user.name ?? "", email: user.email ?? "", roleLabel: USER_ROLE[user.role] }}
      badges={{ errors }}
      integrationMode={process.env.INTEGRATION_MODE ?? "demo"}
      queueMode={getJobDriver().name}
      signOutAction={signOutAction}
    >
      {children}
    </AppShell>
  );
}
