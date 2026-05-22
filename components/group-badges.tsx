"use client";

import type { MouseEvent } from "react";
import { useRouter } from "next/navigation";

export type VideoGroupBadge = {
  id: string;
  name: string;
  color: string;
};

export default function GroupBadges({ groups, videoId }: { groups: VideoGroupBadge[]; videoId?: string }) {
  const router = useRouter();

  async function removeGroup(event: MouseEvent, group: VideoGroupBadge) {
    if (!videoId) return;
    event.preventDefault();
    const ok = window.confirm(`从这个视频移除分组「${group.name}」？`);
    if (!ok) return;
    const response = await fetch(`/api/videos/${videoId}/groups`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ groupIds: groups.filter((item) => item.id !== group.id).map((item) => item.id) })
    });
    if (response.ok) router.refresh();
  }

  if (groups.length === 0) return <span className="text-xs text-muted">未分组</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {groups.map((group) => (
        <span
          key={group.id}
          onContextMenu={(event) => removeGroup(event, group)}
          title={videoId ? "右键从这个视频移除该分组" : undefined}
          className={`inline-flex rounded px-2 py-1 text-xs font-medium text-white ${videoId ? "cursor-context-menu" : ""}`}
          style={{ backgroundColor: group.color }}
        >
          {group.name}
        </span>
      ))}
    </div>
  );
}
