"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteVideoButton({ videoId, title }: { videoId: string; title: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function deleteVideo() {
    const ok = window.confirm(`确定删除《${title}》吗？相关快照、任务记录和提醒也会一起删除。`);
    if (!ok) return;

    setLoading(true);
    setError("");
    const response = await fetch(`/api/videos/${videoId}/delete`, { method: "DELETE" });
    const payload = await response.json();
    setLoading(false);

    if (!response.ok) {
      setError(payload.error ?? "删除失败");
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      {error ? <span className="text-sm text-coral">{error}</span> : null}
      <button
        type="button"
        onClick={deleteVideo}
        disabled={loading}
        className="inline-flex h-10 items-center justify-center rounded border border-coral/40 bg-white px-4 text-sm font-medium text-coral hover:bg-coral/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "删除中..." : "删除视频"}
      </button>
    </div>
  );
}
