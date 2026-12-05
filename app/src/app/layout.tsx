import type { Metadata } from "next";
import { FoxCompanionProvider } from "@/components/FoxCompanionProvider";
import { LiveSnowFoxStage } from "@/components/LiveSnowFoxStage";
import { TravelNav } from "@/components/TravelNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "知伴 · SyncTrip — 朋友出游防绝交协商与随行助手",
  description:
    "面向 2-5 人短途出游的隐私协商与情绪陪伴助手：出发前保护底线商量共同方案，旅途中稳住气氛平滑改期。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#FAF8F4] text-[#242B28] antialiased selection:bg-[#2E7D6F]/15">
        <FoxCompanionProvider>
          <div className="pb-28">{children}</div>
          <TravelNav />
          <LiveSnowFoxStage />
        </FoxCompanionProvider>
      </body>
    </html>
  );
}
