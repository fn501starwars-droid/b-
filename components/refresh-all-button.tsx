"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import JobProgressPanel, { type JobProgress } from "@/components/job-progress";

export default function RefreshAllButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<JobProgress | null>(null);

  async function refreshAll() {
    setLoading(true);
    setMessage("");
    setProgress(null);
    const response = await fetch("/api/videos/refresh-all", { method: "POST" });
    const payload = await response.json();
    setLoading(false);

    if (!response.ok) {
      setMessage(payload.error ?? "更新失败");
      return;
    }

    setMessage("全部更新任务已开始。视频多时会慢慢更新，进度会自动刷新。");
    pollJob(payload.jobId);
  }

  async function pollJob(jobId: string) {
    let shouldContinue = true;
    while (shouldContinue) {
      const response = await fetch(`/api/crawler-jobs/${jobId}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? "读取更新进度失败");
        return;
      }

      const job = payload.job as JobProgress;
      setProgress(job);
      router.refresh();

      shouldContinue = job.status === "queued" || job.status === "running";
      if (shouldContinue) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
      } else if (job.status === "success") {
        setMessage(`更新完成：成功 ${job.successCount} 条，失败 ${job.failedCount} 条。`);
      } else {
        setMessage(job.errorMessage ?? job.progressMessage ?? "更新失败");
      }
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button
        type="button"
        onClick={refreshAll}
        disabled={disabled || loading}
        className="inline-flex h-10 items-center justify-center rounded border border-bilibili bg-white px-4 text-sm font-medium text-bilibili hover:bg-bilibili/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "正在启动更新..." : "一键更新全部"}
      </button>
      {message ? <span className="max-w-xs text-sm text-muted">{message}</span> : null}
      {progress ? (
        <div className="w-full min-w-[320px] sm:w-[520px]">
          <JobProgressPanel progress={progress} title="更新进度" />
        </div>
      ) : null}
    </div>
  );
}
