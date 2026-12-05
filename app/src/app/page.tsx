"use client";

import Link from "next/link";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";

export default function Cover() {
  const { say } = useFoxCompanion();
  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-20">
      <section className="max-w-md space-y-6">
        <p className="text-sm tracking-widest text-[#356c60]">SyncTrip</p>
        <h1 className="text-5xl font-bold text-[#263d35]">知伴</h1>
        <p className="text-xl leading-relaxed">和朋友一起商量下一趟旅行。</p>
        <p className="leading-7 text-[#53635a]">各自选想去的地方，让小雪狐把大家的想法排进同一份行程。路上想换个走法，也可以一起改。</p>
        <Link className="inline-block rounded-full bg-[#286a59] px-6 py-3 text-white" href="/start"
          onClick={() => say("你好，我是知伴。这次打算去哪儿？", "welcome", { speak: false })}>
          开始计划
        </Link>
        <Link href="/history" className="ml-4 text-[#286a59] underline underline-offset-4">我的旅行足迹</Link>
      </section>
    </main>
  );
}
