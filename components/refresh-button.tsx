"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RefreshButton({ videoId }: { videoId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    const response = await fetch(`/api/videos/${videoId}/refresh`, { method: "POST" });
    const payload = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(payload.error ?? "刷新失败");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      {error ? <span className="text-sm text-coral">{error}</span> : null}
      <button
        type="button"
        onClick={refresh}
        disabled={loading}
        className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium hover:border-bilibili hover:text-bilibili disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "刷新中..." : "手动刷新"}
      </button>
    </div>
  );
}
