import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const alerts = await prisma.alert.findMany({
    orderBy: { createdAt: "desc" },
    include: { video: true },
    take: 100
  });

  return (
    <div className="space-y-5">
      <section className="rounded border border-line bg-white p-5">
        <h1 className="text-xl font-semibold">提醒中心</h1>
        <p className="mt-2 text-sm text-muted">采集失败、快速增长、爆款和开局偏弱都会在这里汇总。</p>
      </section>
      <section className="space-y-3">
        {alerts.length === 0 ? (
          <div className="rounded border border-line bg-white p-8 text-center text-sm text-muted">暂无提醒</div>
        ) : null}
        {alerts.map((alert) => (
          <article key={alert.id} className="rounded border border-line bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{alert.title}</h2>
              <span className="text-xs text-muted">{formatDate(alert.createdAt)}</span>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted">{alert.message}</p>
            {alert.video ? (
              <Link href={`/videos/${alert.video.id}`} className="mt-3 inline-block text-sm text-bilibili">
                查看视频
              </Link>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}
