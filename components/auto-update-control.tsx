"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type AutoUpdatePayload = {
  activeJob: AutoJob | null;
  scheduler: {
    started: boolean;
    running: boolean;
    lastRunAt: string | null;
    nextRunAt: string | null;
    lastMessage: string | null;
    intervalMinutes: number;
  };
};

type AutoJob = {
  id: string;
  jobType: string;
  status: string;
  totalCount: number;
  processedCount: number;
  successCount: number;
  failedCount: number;
  progressMessage: string | null;
};

export default function AutoUpdateControl({ initialData }: { initialData: AutoUpdatePayload }) {
  const router = useRouter();
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function refreshStatus() {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("/api/auto-update", { cache: "no-store", signal: controller.signal });
      const payload = await response.json();
      if (response.ok) setData(payload);
    } catch {
      setMessage("当前网络下读取自动更新状态超时。后台任务不会因此中断，可以稍后刷新。");
    } finally {
      window.clearTimeout(timer);
    }
  }

  useEffect(() => {
    if (!data.activeJob) return;
    const timer = window.setInterval(() => {
      void refreshStatus();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [data.activeJob?.id]);

  async function runNow() {
    setLoading(true);
    setMessage("");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/auto-update", { method: "POST", signal: controller.signal });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? "启动失败");
        return;
      }
      setData(payload);
      setMessage(payload.result?.reason ?? "已启动一轮自动更新。");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error && error.name === "AbortError" ? "启动请求超时。可以点“刷新状态”查看后台是否已启动。" : "启动失败，请稍后再试。");
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }

  const activeJob = data.activeJob;
  const percent = activeJob && activeJob.totalCount > 0 ? Math.round((activeJob.processedCount / activeJob.totalCount) * 100) : 0;

  return (
    <section className="rounded border border-line bg-white p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-semibold">自动更新控制台</h2>
          <p className="mt-2 text-sm text-muted">
            自动更新跟随固定时间点运行：每小时 00、15、30、45 分更新粉丝量、扫描空间新视频，再更新全部视频数据。这里可以查看运行状态，也可以立即手动触发一轮。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={refreshStatus} className="h-10 rounded border border-line px-4 text-sm font-medium text-ink hover:border-bilibili">
            刷新状态
          </button>
          <button type="button" onClick={runNow} disabled={loading || Boolean(activeJob)} className="h-10 rounded bg-bilibili px-4 text-sm font-medium text-white disabled:opacity-50">
            {loading ? "启动中..." : activeJob ? "更新运行中" : "立即更新一次"}
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-4">
        <StateCard label="调度器" value={data.scheduler.started ? "已启动" : "未启动"} />
        <StateCard label="执行状态" value={activeJob ? `${jobTypeLabel(activeJob.jobType)}运行中` : data.scheduler.running ? "准备中" : "空闲"} />
        <StateCard label="上次触发" value={data.scheduler.lastRunAt ? formatDateTime(data.scheduler.lastRunAt) : "-"} />
        <StateCard label="下次预计" value={data.scheduler.nextRunAt ? formatDateTime(data.scheduler.nextRunAt) : "-"} />
      </div>

      {activeJob ? (
        <div className="mt-5 rounded border border-line p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">当前全部更新任务</span>
            <span className="text-muted">{percent}%</span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded bg-paper">
            <div className="h-full bg-bilibili transition-all" style={{ width: `${percent}%` }} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <StateCard label="已处理" value={`${activeJob.processedCount}/${activeJob.totalCount}`} compact />
            <StateCard label="成功" value={String(activeJob.successCount)} compact />
            <StateCard label="失败" value={String(activeJob.failedCount)} compact />
          </div>
          <p className="mt-3 text-sm text-muted">{activeJob.progressMessage ?? "正在处理..."}</p>
        </div>
      ) : null}

      {data.scheduler.lastMessage || message ? <p className="mt-4 text-sm text-muted">{message || data.scheduler.lastMessage}</p> : null}
    </section>
  );
}

function StateCard({ label, value, compact }: { label: string; value: string; compact?: boolean }) {
  return (
    <div className={`rounded border border-line bg-paper ${compact ? "px-3 py-2" : "p-4"}`}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function jobTypeLabel(value: string) {
  if (value === "manual_refresh_all") return "手动更新";
  if (value === "auto_refresh_all") return "自动更新";
  if (value === "auto_import_latest_video") return "检查最新视频";
  if (value === "auto_import_missing_videos") return "新视频扫描";
  return "更新任务";
}
