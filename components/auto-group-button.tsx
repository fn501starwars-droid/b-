"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AutoGroupButton() {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");

  async function runAutoGroup() {
    setRunning(true);
    setMessage("");
    const response = await fetch("/api/groups/auto-assign", { method: "POST" });
    const payload = await response.json();
    setRunning(false);
    if (!response.ok) {
      setMessage(payload.error ?? "自动分组失败");
      return;
    }
    setMessage(`已按世界地理创建 ${payload.createdGroupCount} 个分区，匹配 ${payload.matchedVideoCount} 条视频，新增 ${payload.createdMembershipCount} 个关联。`);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={runAutoGroup}
        disabled={running}
        className="h-10 rounded border border-bilibili bg-white px-4 text-sm font-medium text-bilibili hover:bg-bilibili/10 disabled:opacity-50"
      >
        {running ? "自动分区中..." : "一键地理分区"}
      </button>
      {message ? <span className="text-sm text-muted">{message}</span> : null}
    </div>
  );
}
