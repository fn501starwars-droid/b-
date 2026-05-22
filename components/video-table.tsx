"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import GroupBadges, { type VideoGroupBadge } from "@/components/group-badges";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import type { MetricDefinition, MetricKey } from "@/lib/settings";

type SortDirection = "desc" | "asc";
type SortKey = "publishedAt" | "latestSnapshotAt" | MetricKey;

type VideoTableRow = {
  id: string;
  title: string;
  author: string;
  status: string;
  statusKey?: string;
  publishedAt: string | null;
  latestSnapshotAt: string | null;
  groups: VideoGroupBadge[];
  metrics: Record<string, number | null>;
};

export default function VideoTable({
  rows,
  listMetrics,
  metricDefinitions,
  groups
}: {
  rows: VideoTableRow[];
  listMetrics: MetricKey[];
  metricDefinitions: MetricDefinition[];
  groups: VideoGroupBadge[];
}) {
  const [sortKey, setSortKey] = useState<SortKey>("publishedAt");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [filterGroupId, setFilterGroupId] = useState("all");
  const [query, setQuery] = useState("");
  const definitionMap = new Map(metricDefinitions.map((definition) => [definition.key, definition]));
  const sortOptions = [
    { key: "publishedAt", label: "发布时间" },
    { key: "latestSnapshotAt", label: "最近快照" },
    ...listMetrics.map((key) => ({ key, label: definitionMap.get(key)?.label ?? key }))
  ] as Array<{ key: SortKey; label: string }>;

  const filteredRows = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesGroup =
        filterGroupId === "all" ||
        (filterGroupId === "none" && row.groups.length === 0) ||
        row.groups.some((group) => group.id === filterGroupId);
      if (!matchesGroup) return false;
      if (!keyword) return true;
      return (
        row.title.toLowerCase().includes(keyword) ||
        row.author.toLowerCase().includes(keyword) ||
        row.status.toLowerCase().includes(keyword) ||
        row.groups.some((group) => group.name.toLowerCase().includes(keyword))
      );
    });
  }, [rows, filterGroupId, query]);

  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      const aValue = sortValue(a, sortKey);
      const bValue = sortValue(b, sortKey);
      const result = aValue - bValue;
      return direction === "asc" ? result : -result;
    });
  }, [filteredRows, sortKey, direction]);

  if (rows.length === 0) {
    return <div className="p-8 text-center text-sm text-muted">还没有视频档案。先添加一个 B站链接，第一条曲线就会长出来。</div>;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 text-sm">
        <label className="flex min-w-[260px] flex-1 items-center gap-2">
          <span className="text-muted">搜索</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="标题、作者、状态或分组"
            className="h-9 w-full rounded border border-line bg-white px-3 outline-none focus:border-bilibili"
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="text-muted">排序</span>
          <select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value as SortKey)}
            className="h-9 rounded border border-line bg-white px-2 outline-none focus:border-bilibili"
          >
            {sortOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-muted">方向</span>
          <select
            value={direction}
            onChange={(event) => setDirection(event.target.value as SortDirection)}
            className="h-9 rounded border border-line bg-white px-2 outline-none focus:border-bilibili"
          >
            <option value="desc">从高到低 / 从新到旧</option>
            <option value="asc">从低到高 / 从旧到新</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-muted">分组</span>
          <select
            value={filterGroupId}
            onChange={(event) => setFilterGroupId(event.target.value)}
            className="h-9 rounded border border-line bg-white px-2 outline-none focus:border-bilibili"
          >
            <option value="all">全部分组</option>
            <option value="none">未分组</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1180px] border-collapse text-sm">
          <thead className="bg-paper text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">视频</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">内容分组</th>
              <th className="px-4 py-3 font-medium">发布时间</th>
              {listMetrics.map((key) => (
                <th key={key} className="px-4 py-3 font-medium">
                  {definitionMap.get(key)?.label ?? key}
                </th>
              ))}
              <th className="px-4 py-3 font-medium">最近快照</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="px-4 py-3">
                  <Link href={`/videos/${row.id}`} className="font-medium hover:text-bilibili">
                    {row.title}
                  </Link>
                  <div className="mt-1 text-xs text-muted">{row.author}</div>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={row.status} statusKey={row.statusKey} />
                </td>
                <td className="px-4 py-3">
                  <GroupBadges groups={row.groups} videoId={row.id} />
                </td>
                <td className="px-4 py-3">{formatDate(row.publishedAt)}</td>
                {listMetrics.map((key) => {
                  const definition = definitionMap.get(key);
                  const value = row.metrics[key] ?? null;
                  return (
                    <td key={key} className="px-4 py-3">
                      {definition?.type === "percent" ? formatPercent(value) : formatNumber(value)}
                    </td>
                  );
                })}
                <td className="px-4 py-3">{formatDate(row.latestSnapshotAt)}</td>
              </tr>
            ))}
            {sortedRows.length === 0 ? (
              <tr>
                <td colSpan={listMetrics.length + 5} className="border-t border-line px-4 py-10 text-center text-muted">
                  没有找到匹配的视频。
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}

function sortValue(row: VideoTableRow, key: SortKey) {
  if (key === "publishedAt" || key === "latestSnapshotAt") {
    const value = row[key];
    return value ? new Date(value).getTime() : -Infinity;
  }
  return row.metrics[key] ?? -Infinity;
}

function StatusBadge({ status, statusKey }: { status: string; statusKey?: string }) {
  const tone =
    statusKey === "hot" || status === "爆款"
      ? "bg-coral/10 text-coral"
      : statusKey === "fastGrowth" || statusKey === "potential" || status === "快速增长" || status === "潜力视频"
        ? "bg-mint/10 text-mint"
        : statusKey === "weakStart" || statusKey === "lowPerformance" || status === "开局偏弱" || status === "表现低于预期"
          ? "bg-amber/10 text-amber"
          : "bg-paper text-muted";
  return <span className={`inline-flex rounded px-2 py-1 text-xs font-medium ${tone}`}>{status}</span>;
}
