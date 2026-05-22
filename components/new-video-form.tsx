"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import JobProgressPanel, { type JobProgress } from "@/components/job-progress";

export default function NewVideoForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<JobProgress | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSummary("");
    setProgress(null);

    const response = await fetch("/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url })
    });
    const payload = await response.json();
    setLoading(false);

    if (!response.ok) {
      setError(payload.error ?? "添加失败");
      return;
    }

    if (payload.type === "space") {
      setSummary("空间导入任务已开始。视频较多时可以等很久，进度会自动刷新。");
      pollJob(payload.jobId);
    } else {
      router.push(`/videos/${payload.video.id}`);
      router.refresh();
    }
  }

  async function pollJob(jobId: string) {
    let shouldContinue = true;
    while (shouldContinue) {
      const response = await fetch(`/api/crawler-jobs/${jobId}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "读取导入进度失败");
        return;
      }

      const job = payload.job as JobProgress;
      setProgress(job);
      router.refresh();

      shouldContinue = job.status === "queued" || job.status === "running";
      if (shouldContinue) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
      } else {
        if (job.status === "success") {
          setSummary(
            `导入结束：共 ${job.totalCount} 条，已处理 ${job.processedCount} 条，成功 ${job.successCount} 条，跳过 ${job.skippedCount} 条，失败 ${job.failedCount} 条。`
          );
        } else {
          setError(job.errorMessage ?? job.progressMessage ?? "导入失败，请稍后重试。");
        }
      }
    }
  }

  return (
    <form className="mt-5 space-y-4" onSubmit={onSubmit}>
      <label className="block text-sm font-medium" htmlFor="url">
        视频链接、空间链接或多条 BV 链接
      </label>
      <textarea
        id="url"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder={"https://space.bilibili.com/123456\nhttps://www.bilibili.com/video/BV...\nBV..."}
        className="min-h-28 w-full rounded border border-line bg-white px-3 py-2 outline-none focus:border-bilibili"
      />
      <p className="text-sm text-muted">
        如果空间导入被 B站 412 拦截，可以先在 B站空间里复制多个视频链接，粘贴到这里批量逐条导入。
      </p>
      {error ? <p className="rounded border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-coral">{error}</p> : null}
      {summary ? <p className="rounded border border-mint/30 bg-mint/10 px-3 py-2 text-sm text-mint">{summary}</p> : null}
      {progress ? <JobProgressPanel progress={progress} title="导入进度" /> : null}
      <button
        type="submit"
        disabled={loading || !url.trim()}
        className="inline-flex h-10 items-center justify-center rounded bg-bilibili px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "正在导入..." : "开始导入"}
      </button>
    </form>
  );
}
