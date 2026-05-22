"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import GroupBadges, { type VideoGroupBadge } from "@/components/group-badges";
import { formatDate } from "@/lib/format";

type VideoRow = {
  id: string;
  title: string;
  author: string;
  publishedAt: string | null;
  groups: VideoGroupBadge[];
};

type SortDirection = "desc" | "asc";

export default function GroupBulkAssigner({ videos, groups }: { videos: VideoRow[]; groups: VideoGroupBadge[] }) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [groupId, setGroupId] = useState("");
  const [action, setAction] = useState<"add" | "remove" | "clear">("add");
  const [query, setQuery] = useState("");
  const [filterGroupId, setFilterGroupId] = useState("all");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [message, setMessage] = useState("");

  const visibleVideos = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return videos
      .filter((video) => {
        const matchesQuery = !keyword || video.title.toLowerCase().includes(keyword) || video.author.toLowerCase().includes(keyword);
        const matchesGroup =
          filterGroupId === "all" ||
          (filterGroupId === "none" ? video.groups.length === 0 : video.groups.some((group) => group.id === filterGroupId));
        return matchesQuery && matchesGroup;
      })
      .sort((a, b) => {
        const aTime = a.publishedAt ? new Date(a.publishedAt).getTime() : -Infinity;
        const bTime = b.publishedAt ? new Date(b.publishedAt).getTime() : -Infinity;
        return sortDirection === "asc" ? aTime - bTime : bTime - aTime;
      });
  }, [videos, query, filterGroupId, sortDirection]);

  function toggleOne(id: string) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleAll() {
    const visibleIds = visibleVideos.map((video) => video.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? selectedIds.filter((id) => !visibleIds.includes(id)) : [...new Set([...selectedIds, ...visibleIds])]);
  }

  async function applyBulkGroups() {
    setMessage("");
    const response = await fetch("/api/videos/groups/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ videoIds: selectedIds, groupId, action })
    });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error ?? "批量分组失败");
      return;
    }
    setSelectedIds([]);
    setMessage(`已更新 ${payload.updatedCount} 条视频。`);
    router.refresh();
  }

  return (
    <section className="rounded border border-line bg-white p-5">
      <h2 className="font-semibold">批量给视频分组</h2>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索标题或作者"
          className="h-9 rounded border border-line px-3 outline-none focus:border-bilibili"
        />
        <select value={filterGroupId} onChange={(event) => setFilterGroupId(event.target.value)} className="h-9 rounded border border-line bg-white px-2">
          <option value="all">全部视频</option>
          <option value="none">未分组</option>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        <select value={sortDirection} onChange={(event) => setSortDirection(event.target.value as SortDirection)} className="h-9 rounded border border-line bg-white px-2">
          <option value="desc">发布时间从新到旧</option>
          <option value="asc">发布时间从旧到新</option>
        </select>
        <span className="text-muted">已选 {selectedIds.length} 条</span>
        <select value={action} onChange={(event) => setAction(event.target.value as "add" | "remove" | "clear")} className="h-9 rounded border border-line bg-white px-2">
          <option value="add">加入分组</option>
          <option value="remove">移除分组</option>
          <option value="clear">清空分组</option>
        </select>
        {action !== "clear" ? (
          <select value={groupId} onChange={(event) => setGroupId(event.target.value)} className="h-9 rounded border border-line bg-white px-2">
            <option value="">选择内容分组</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        ) : null}
        <button type="button" onClick={applyBulkGroups} disabled={selectedIds.length === 0 || (action !== "clear" && !groupId)} className="h-9 rounded bg-bilibili px-3 text-white disabled:opacity-50">
          应用
        </button>
        {message ? <span className="text-muted">{message}</span> : null}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="bg-paper text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">
                <input type="checkbox" checked={visibleVideos.length > 0 && visibleVideos.every((video) => selectedIds.includes(video.id))} onChange={toggleAll} />
              </th>
              <th className="px-3 py-2 font-medium">视频</th>
              <th className="px-3 py-2 font-medium">作者</th>
              <th className="px-3 py-2 font-medium">发布时间</th>
              <th className="px-3 py-2 font-medium">当前分组</th>
            </tr>
          </thead>
          <tbody>
            {visibleVideos.map((video) => (
              <tr key={video.id} className="border-t border-line">
                <td className="px-3 py-2">
                  <input type="checkbox" checked={selectedIds.includes(video.id)} onChange={() => toggleOne(video.id)} />
                </td>
                <td className="px-3 py-2 font-medium">{video.title}</td>
                <td className="px-3 py-2 text-muted">{video.author}</td>
                <td className="px-3 py-2 text-muted">{formatDate(video.publishedAt)}</td>
                <td className="px-3 py-2">
                  <GroupBadges groups={video.groups} videoId={video.id} />
                </td>
              </tr>
            ))}
            {visibleVideos.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted">
                  没有符合条件的视频。
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
