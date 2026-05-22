import Link from "next/link";
import AutoUpdateControl from "@/components/auto-update-control";
import { getAutoUpdateDashboardData } from "@/lib/auto-update-service";
import { formatDate, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AutoUpdatePage() {
  const data = await getAutoUpdateDashboardData();

  return (
    <div className="space-y-6">
      <section className="rounded border border-line bg-white p-5">
        <Link href="/" className="text-sm text-muted hover:text-ink">
          返回总览
        </Link>
        <p className="mt-3 text-sm text-bilibili">后台任务</p>
        <h1 className="mt-1 text-2xl font-semibold">自动更新</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          查看 15 分钟自动更新是否正在运行、最近任务是否成功，以及粉丝量最近一次是否刷新。
        </p>
      </section>

      <AutoUpdateControl initialData={serializeDashboardData(data)} />

      <section className="grid gap-5 lg:grid-cols-2">
        <section className="rounded border border-line bg-white p-5">
          <h2 className="font-semibold">最近自动更新任务</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead className="bg-paper text-left text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">时间</th>
                  <th className="px-3 py-2 font-medium">任务</th>
                  <th className="px-3 py-2 font-medium">状态</th>
                  <th className="px-3 py-2 font-medium">成功</th>
                  <th className="px-3 py-2 font-medium">失败</th>
                  <th className="px-3 py-2 font-medium">说明</th>
                </tr>
              </thead>
              <tbody>
                {data.latestJobs.length ? (
                  data.latestJobs.map((job) => (
                    <tr key={job.id} className="border-t border-line">
                      <td className="px-3 py-2">{formatDate(job.startedAt ?? job.createdAt)}</td>
                      <td className="px-3 py-2">{jobTypeLabel(job.jobType)}</td>
                      <td className="px-3 py-2">{statusLabel(job.status)}</td>
                      <td className="px-3 py-2">{job.successCount}</td>
                      <td className="px-3 py-2">{job.failedCount}</td>
                      <td className="px-3 py-2 text-muted">{job.progressMessage ?? job.errorMessage ?? "-"}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-muted">
                      还没有自动更新记录。等待下一轮，或点击“立即更新一次”。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded border border-line bg-white p-5">
          <h2 className="font-semibold">粉丝量刷新</h2>
          {data.latestFollowerSnapshot ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <InfoCard label="最近粉丝数" value={formatNumber(data.latestFollowerSnapshot.followers)} />
              <InfoCard label="刷新时间" value={formatDate(data.latestFollowerSnapshot.recordedAt)} />
              <InfoCard label="账号" value={data.latestFollowerSnapshot.accountName ?? data.latestFollowerSnapshot.accountId} />
              <InfoCard label="来源" value={data.latestFollowerSnapshot.source} />
            </div>
          ) : (
            <p className="mt-4 rounded border border-dashed border-line p-4 text-sm text-muted">还没有粉丝量刷新记录。请先在设置里填写 B站空间链接。</p>
          )}

          <h3 className="mt-6 font-medium">最近自动更新提醒</h3>
          <div className="mt-3 space-y-2">
            {data.autoAlerts.length ? (
              data.autoAlerts.map((alert) => (
                <div key={alert.id} className="rounded border border-line p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{alert.title}</span>
                    <span className="text-xs text-muted">{formatDate(alert.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-muted">{alert.message}</p>
                </div>
              ))
            ) : (
              <p className="rounded border border-dashed border-line p-4 text-sm text-muted">暂时没有自动更新提醒。</p>
            )}
          </div>
        </section>
      </section>
    </div>
  );
}

function serializeDashboardData(data: Awaited<ReturnType<typeof getAutoUpdateDashboardData>>) {
  return {
    scheduler: data.scheduler,
    activeJob: data.activeJob
      ? {
          id: data.activeJob.id,
          jobType: data.activeJob.jobType,
          status: data.activeJob.status,
          totalCount: data.activeJob.totalCount,
          processedCount: data.activeJob.processedCount,
          successCount: data.activeJob.successCount,
          failedCount: data.activeJob.failedCount,
          progressMessage: data.activeJob.progressMessage
        }
      : null
  };
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-paper p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function statusLabel(status: string) {
  if (status === "success") return "成功";
  if (status === "failed") return "失败";
  if (status === "running") return "运行中";
  if (status === "queued") return "排队中";
  return status;
}

function jobTypeLabel(value: string) {
  if (value === "auto_import_latest_video") return "检查最新视频";
  if (value === "auto_import_missing_videos") return "扫描新视频";
  if (value === "auto_refresh_all") return "更新视频数据";
  return "自动更新";
}
