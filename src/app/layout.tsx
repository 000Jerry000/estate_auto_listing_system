import type { Metadata } from "next";
import { Toaster } from "sonner";
import { ConfirmProvider } from "@/components/ui/dialog";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "タダヘヤ 物件自動掲載管理", template: "%s｜タダヘヤ 物件自動掲載管理" },
  description: "ATBB・ITANDI BB の物件情報を収集し、ジモティーへの掲載を自動化する管理システム",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <ConfirmProvider>{children}</ConfirmProvider>
        <Toaster richColors position="top-right" closeButton />
      </body>
    </html>
  );
}
