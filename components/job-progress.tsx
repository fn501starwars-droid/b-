"use client";

export type JobProgress = {
  id: string;
  status: string;
  totalCount: number;
  processedCount: number;
  successCount: number;
  skippedCount: number;
  failedCount: number;
  progressMessage: string | null;
  errorMessage: string | null;
};

export default function JobProgressPanel({ progress, title = "任务进度" }: { progress: JobProgress; title?: string }) {
  const percent = progress.totalCount > 0 ? Math.round((progress.processedCount / progress.totalCount) * 100) : 0;
  return (
    <div className="rounded border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{title}</span>
        <span className="text-muted">{percent}%</span>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded bg-paper">
        <div className="h-full bg-bilibili transition-all" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-5">
        <ProgressStat label="总数" value={progress.totalCount} />
        <ProgressStat label="已处理" value={progress.processedCount} />
        <ProgressStat label="成功" value={progress.successCount} />
        <ProgressStat label="跳过" value={progress.skippedCount} />
        <ProgressStat label="失败" value={progress.failedCount} />
      </div>
      <p className="mt-3 text-sm text-muted">{progress.progressMessage ?? progress.errorMessage ?? "正在处理..."}</p>
    </div>
  );
}

function ProgressStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded bg-paper px-3 py-2">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 font-semibold">{value}</div>
    </div>
  );
}
