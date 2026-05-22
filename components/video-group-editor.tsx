"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GroupBadges, { type VideoGroupBadge } from "@/components/group-badges";

export default function VideoGroupEditor({
  videoId,
  groups,
  selectedGroups
}: {
  videoId: string;
  groups: VideoGroupBadge[];
  selectedGroups: VideoGroupBadge[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(selectedGroups.map((group) => group.id));
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(nextSelected = selected) {
    setSaving(true);
    setMessage("");
    const response = await fetch(`/api/videos/${videoId}/groups`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ groupIds: nextSelected })
    });
    const payload = await response.json();
    setSaving(false);
    if (!response.ok) {
      setMessage(payload.error ?? "保存失败");
      return;
    }
    setMessage("分组已保存。");
    router.refresh();
  }

  function toggle(groupId: string) {
    setSelected((current) => (current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId]));
  }

  return (
    <section className="rounded border border-line bg-white p-5">
      <h2 className="font-semibold">内容分组</h2>
      <div className="mt-3">
        <GroupBadges groups={selectedGroups} videoId={videoId} />
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => (
          <label key={group.id} className="flex items-center gap-2 rounded border border-line px-3 py-2 text-sm">
            <input type="checkbox" checked={selected.includes(group.id)} onChange={() => toggle(group.id)} />
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: group.color }} />
            <span>{group.name}</span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => save()} disabled={saving} className="h-10 rounded bg-bilibili px-4 text-sm font-medium text-white disabled:opacity-50">
          保存分组
        </button>
        <Link href="/groups" className="inline-flex h-10 items-center rounded border border-line px-3 text-sm text-muted hover:text-ink">
          管理分组
        </Link>
        {message ? <span className="text-sm text-muted">{message}</span> : null}
      </div>
    </section>
  );
}
