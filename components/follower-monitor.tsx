"use client";

import { useEffect, useMemo, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, formatNumber, proxiedImageUrl } from "@/lib/format";

type FollowerSnapshotView = {
  id?: string;
  followers: number;
  recordedAt: Date | string;
  accountName?: string | null;
  avatarUrl?: string | null;
};

type FollowerGrowthPoint = {
  recordedAt: string;
  followers: number;
  followerGrowth: number;
  followerSnapshotId?: string;
  totalViews?: number;
  viewGrowth?: number;
  videoSnapshotIds?: string[];
  videoSnapshotTitles?: string[];
};

type FollowerHistoryPoint = {
  id: string;
  recordedAt: string;
  followers: number;
  accountName?: string | null;
  avatarUrl?: string | null;
};

type VideoViewHistoryPoint = {
  id: string;
  videoId: string;
  title: string;
  recordedAt: string;
  views: number;
};

type VideoViewGrowthPoint = {
  recordedAt: string;
  totalViews: number;
  viewGrowth: number;
  videoSnapshotIds: string[];
  videoSnapshotTitles: string[];
};

const GROWTH_INTERVAL_OPTIONS = [
  { value: 15, label: "15 分钟" },
  { value: 30, label: "30 分钟" },
  { value: 60, label: "1 小时" },
  { value: 120, label: "2 小时" },
  { value: 360, label: "6 小时" },
  { value: 1440, label: "1 天" }
];

const GROWTH_RANGE_OPTIONS = [
  { value: 12, label: "12 小时" },
  { value: 24, label: "24 小时" },
  { value: 36, label: "36 小时" },
  { value: 48, label: "48 小时" }
];

export default function FollowerMonitor({
  accountUrl,
  latest,
  previous,
  followerHistory,
  videoViewHistory
}: {
  accountUrl: string;
  latest: FollowerSnapshotView | null;
  previous: FollowerSnapshotView | null;
  followerHistory: FollowerHistoryPoint[];
  videoViewHistory: VideoViewHistoryPoint[];
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [growthRangeHours, setGrowthRangeHours] = useState(48);
  const [growthIntervalMinutes, setGrowthIntervalMinutes] = useState(30);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [hoveredPoint, setHoveredPoint] = useState<FollowerGrowthPoint | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; point: FollowerGrowthPoint } | null>(null);
  const delta = latest && previous ? latest.followers - previous.followers : null;
  const avatarUrl = proxiedImageUrl(latest?.avatarUrl);
  const accountName = latest?.accountName ?? "B站账号";
  const comparisonLabel = previous ? `较 ${formatDate(previous.recordedAt)}` : "较上个有效点";
  const filteredFollowerHistory = useMemo(() => filterByRecentHours(followerHistory, growthRangeHours), [followerHistory, growthRangeHours]);
  const filteredVideoViewHistory = useMemo(() => filterByRecentHours(videoViewHistory, growthRangeHours), [videoViewHistory, growthRangeHours]);
  const growthPoints = useMemo(
    () => buildGrowthPoints(filteredFollowerHistory, filteredVideoViewHistory, growthIntervalMinutes),
    [filteredFollowerHistory, filteredVideoViewHistory, growthIntervalMinutes]
  );

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  async function refresh() {
    setSaving(true);
    setMessage("");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("/api/followers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
        signal: controller.signal
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? "刷新失败");
        return;
      }
      setMessage("粉丝数已更新。");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error && error.name === "AbortError" ? "当前网络下粉丝刷新超时，已停止等待。稍后会自动重试。" : "刷新失败，请稍后再试。");
    } finally {
      window.clearTimeout(timer);
      setSaving(false);
    }
  }

  async function deleteDataPoints(type: "follower" | "videoSnapshot", ids: string[]) {
    const cleanIds = Array.from(new Set(ids.filter(Boolean)));
    if (!cleanIds.length) return;
    const label = type === "follower" ? "粉丝点" : "播放点";
    if (!window.confirm(`确定删除这个${label}吗？删除后曲线会重新计算。`)) return;
    setDeletingId(cleanIds[0]);
    setContextMenu(null);
    setMessage("");
    try {
      const response = await fetch("/api/data-points", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type, ids: cleanIds })
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? "删除失败");
        return;
      }
      setMessage("异常数据已删除。");
      router.refresh();
    } catch {
      setMessage("删除失败，请稍后再试。");
    } finally {
      setDeletingId("");
    }
  }

  function openPointMenu(event: ReactMouseEvent<HTMLDivElement>) {
    const point = hoveredPoint;
    if (!point?.followerSnapshotId && !point?.videoSnapshotIds?.length) return;
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY, point });
  }

  return (
    <section className="overflow-hidden rounded border border-line bg-white">
      <div className="flex flex-col gap-5 bg-gradient-to-r from-sky-50 via-white to-rose-50 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white bg-paper shadow-sm">
            {avatarUrl && !avatarFailed ? (
              <img src={avatarUrl} alt={accountName} className="h-full w-full object-cover" onError={() => setAvatarFailed(true)} />
            ) : (
              <span className="text-xl font-semibold text-muted">{accountName.slice(0, 1)}</span>
            )}
          </div>
          <div>
            <p className="text-sm text-bilibili">粉丝量监视</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{accountUrl ? accountName : "未设置监视账号"}</h2>
              {accountUrl ? (
                <a href={accountUrl} target="_blank" rel="noreferrer" className="text-xs text-muted hover:text-bilibili">
                  打开空间
                </a>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted">
              {latest ? `最近更新：${formatDate(latest.recordedAt)} · 自动每 15 分钟更新一次` : "在设置里填写 B站空间链接后即可开始监视。视频和粉丝量会每 15 分钟自动更新。"}
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 lg:min-w-[430px]">
          <div className="rounded border border-white/80 bg-white/80 p-3 shadow-sm">
            <p className="text-xs text-muted">当前粉丝</p>
            <p className="mt-1 text-2xl font-semibold">{latest && latest.followers > 0 ? formatNumber(latest.followers) : "-"}</p>
          </div>
          <div className="rounded border border-white/80 bg-white/80 p-3 shadow-sm">
            <p className="text-xs text-muted">{comparisonLabel}</p>
            <p className={delta === null ? "mt-1 text-2xl font-semibold text-muted" : delta >= 0 ? "mt-1 text-2xl font-semibold text-emerald-600" : "mt-1 text-2xl font-semibold text-coral"}>
              {delta === null ? "-" : `${delta >= 0 ? "+" : ""}${formatNumber(delta)}`}
            </p>
          </div>
          <div className="flex flex-col gap-2 rounded border border-white/80 bg-white/80 p-3 shadow-sm">
            {accountUrl ? (
              <button type="button" onClick={refresh} disabled={saving} className="h-9 rounded bg-bilibili px-3 text-sm font-medium text-white disabled:opacity-50">
                {saving ? "刷新中..." : latest ? "刷新" : "开始监视"}
              </button>
            ) : (
              <Link href="/settings" className="inline-flex h-9 items-center justify-center rounded bg-bilibili px-3 text-sm font-medium text-white">
                去设置
              </Link>
            )}
            <Link href="/settings" className="text-center text-xs text-muted hover:text-ink">
              修改账号
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-line bg-white px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">粉丝与播放增量趋势</h3>
            <p className="mt-1 text-sm text-muted">最近 {growthRangeHours} 小时，粉丝增量和视频总播放量增量按同一时间间隔形成点。</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted">
              时间范围
              <select
                value={growthRangeHours}
                onChange={(event) => setGrowthRangeHours(Number(event.target.value))}
                className="h-9 rounded border border-line bg-white px-2 text-ink outline-none focus:border-bilibili"
              >
                {GROWTH_RANGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    最近 {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              点间隔
              <select
                value={growthIntervalMinutes}
                onChange={(event) => setGrowthIntervalMinutes(Number(event.target.value))}
                className="h-9 rounded border border-line bg-white px-2 text-ink outline-none focus:border-bilibili"
              >
                {GROWTH_INTERVAL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-xs text-muted">{growthPoints.length} 个点</span>
          </div>
        </div>
        <div className="relative mt-4 h-56" onContextMenu={openPointMenu} onClick={() => setContextMenu(null)}>
          {growthPoints.length >= 2 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={growthPoints}
                margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
                onMouseMove={(state) => {
                  const payload = state?.activePayload?.[0]?.payload as FollowerGrowthPoint | undefined;
                  if (payload) setHoveredPoint(payload);
                }}
                onMouseLeave={() => setHoveredPoint(null)}
              >
                <CartesianGrid stroke="#e8edf3" vertical={false} />
                <XAxis dataKey="recordedAt" tickFormatter={formatHalfHourTick} minTickGap={28} tick={{ fontSize: 12 }} />
                <YAxis yAxisId="followers" tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} width={48} />
                <YAxis yAxisId="views" orientation="right" tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} width={58} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]?.payload as FollowerGrowthPoint;
                    return (
                      <div className="rounded border border-line bg-white px-3 py-2 text-sm shadow-sm">
                        <p className="font-medium text-ink">{formatDate(row.recordedAt)}</p>
                        <p className="mt-2 text-muted">
                          粉丝增量：
                          <span className={row.followerGrowth >= 0 ? "font-medium text-bilibili" : "font-medium text-coral"}>{`${row.followerGrowth >= 0 ? "+" : ""}${formatNumber(row.followerGrowth)}`}</span>
                        </p>
                        <p className="mt-1 text-muted">
                          播放增量：
                          <span className={(row.viewGrowth ?? 0) >= 0 ? "font-medium text-amber-600" : "font-medium text-coral"}>{row.viewGrowth === undefined ? "-" : `${row.viewGrowth >= 0 ? "+" : ""}${formatNumber(row.viewGrowth)}`}</span>
                        </p>
                        <p className="mt-1 text-muted">
                          当时粉丝：<span className="font-medium text-ink">{formatNumber(row.followers)}</span>
                        </p>
                        <p className="mt-1 text-muted">
                          当时总播放：<span className="font-medium text-ink">{formatNumber(row.totalViews)}</span>
                        </p>
                      </div>
                    );
                  }}
                />
                <Line yAxisId="followers" type="monotone" dataKey="followerGrowth" name="粉丝增量" stroke="#00a1d6" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                <Line yAxisId="views" type="monotone" dataKey="viewGrowth" name="播放增量" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded border border-dashed border-line text-sm text-muted">
              当前间隔下还需要至少两个点。保持看板运行一段时间，或把点间隔调小后再看。
            </div>
          )}
          {contextMenu ? (
            <div
              className="fixed z-50 min-w-56 rounded border border-line bg-white py-1 text-sm shadow-lg"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="border-b border-line px-3 py-2 text-xs text-muted">{formatDate(contextMenu.point.recordedAt)}</div>
              {contextMenu.point.followerSnapshotId ? (
                <button
                  type="button"
                  disabled={deletingId === contextMenu.point.followerSnapshotId}
                  onClick={() => deleteDataPoints("follower", [contextMenu.point.followerSnapshotId!])}
                  className="block w-full px-3 py-2 text-left text-coral hover:bg-paper disabled:opacity-50"
                >
                  删除这个粉丝点
                </button>
              ) : null}
              {contextMenu.point.videoSnapshotIds?.length ? (
                <button
                  type="button"
                  disabled={deletingId === contextMenu.point.videoSnapshotIds[0]}
                  onClick={() => deleteDataPoints("videoSnapshot", contextMenu.point.videoSnapshotIds ?? [])}
                  className="block w-full px-3 py-2 text-left text-coral hover:bg-paper disabled:opacity-50"
                >
                  删除这个播放点
                </button>
              ) : null}
              <button type="button" onClick={() => setContextMenu(null)} className="block w-full px-3 py-2 text-left text-muted hover:bg-paper">
                取消
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {message ? <p className="border-t border-line px-5 py-3 text-sm text-muted">{message}</p> : null}
    </section>
  );
}

function filterByRecentHours<T extends { recordedAt: string }>(history: T[], hours: number) {
  const cutoff = Date.now() - hours * 3600000;
  return history.filter((item) => new Date(item.recordedAt).getTime() >= cutoff);
}

function buildGrowthPoints(followerHistory: FollowerHistoryPoint[], videoViewHistory: VideoViewHistoryPoint[], intervalMinutes: number): FollowerGrowthPoint[] {
  const followerPoints = buildFollowerGrowthPoints(followerHistory, intervalMinutes);
  const viewPoints = buildVideoViewGrowthPoints(videoViewHistory, intervalMinutes);
  const buckets = new Map<number, FollowerGrowthPoint>();
  let lastFollowers = 0;

  for (const point of followerPoints) {
    const bucket = new Date(point.recordedAt).getTime();
    lastFollowers = point.followers;
    buckets.set(bucket, point);
  }

  for (const point of viewPoints) {
    const bucket = new Date(point.recordedAt).getTime();
    const existing = buckets.get(bucket);
    buckets.set(bucket, {
      recordedAt: point.recordedAt,
      followers: existing?.followers ?? lastFollowers,
      followerGrowth: existing?.followerGrowth ?? 0,
      followerSnapshotId: existing?.followerSnapshotId,
      totalViews: point.totalViews,
      viewGrowth: point.viewGrowth,
      videoSnapshotIds: point.videoSnapshotIds,
      videoSnapshotTitles: point.videoSnapshotTitles
    });
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a - b)
    .map(([, point]) => point);
}

function buildFollowerGrowthPoints(history: FollowerHistoryPoint[], intervalMinutes: number): FollowerGrowthPoint[] {
  const bucketMs = intervalMinutes * 60 * 1000;
  const buckets = new Map<number, FollowerHistoryPoint>();

  for (const snapshot of history) {
    const recordedAt = new Date(snapshot.recordedAt).getTime();
    const bucket = Math.floor(recordedAt / bucketMs) * bucketMs;
    const existing = buckets.get(bucket);
    if (!existing || new Date(existing.recordedAt).getTime() < recordedAt) {
      buckets.set(bucket, snapshot);
    }
  }

  const points = Array.from(buckets.entries()).sort(([a], [b]) => a - b);
  return points.map(([bucket, snapshot], index) => {
    const previous = points[index - 1]?.[1];
    return {
      recordedAt: new Date(bucket).toISOString(),
      followers: snapshot.followers,
      followerGrowth: previous ? snapshot.followers - previous.followers : 0,
      followerSnapshotId: snapshot.id
    };
  });
}

function buildVideoViewGrowthPoints(history: VideoViewHistoryPoint[], intervalMinutes: number): VideoViewGrowthPoint[] {
  const bucketMs = intervalMinutes * 60 * 1000;
  const buckets = new Map<number, Map<string, VideoViewHistoryPoint>>();

  for (const snapshot of history) {
    const recordedAt = new Date(snapshot.recordedAt).getTime();
    if (!Number.isFinite(recordedAt)) continue;
    const bucket = Math.floor(recordedAt / bucketMs) * bucketMs;
    const videoSnapshots = buckets.get(bucket) ?? new Map<string, VideoViewHistoryPoint>();
    const existing = videoSnapshots.get(snapshot.videoId);
    if (!existing || new Date(existing.recordedAt).getTime() < recordedAt) {
      videoSnapshots.set(snapshot.videoId, snapshot);
    }
    buckets.set(bucket, videoSnapshots);
  }

  const latestViewsByVideo = new Map<string, number>();
  let previousTotal: number | null = null;

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a - b)
    .map(([bucket, videoSnapshots]) => {
      for (const snapshot of videoSnapshots.values()) {
        latestViewsByVideo.set(snapshot.videoId, snapshot.views);
      }
      const totalViews = Array.from(latestViewsByVideo.values()).reduce((sum, views) => sum + views, 0);
      const viewGrowth = previousTotal === null ? 0 : totalViews - previousTotal;
      previousTotal = totalViews;
      return {
        recordedAt: new Date(bucket).toISOString(),
        totalViews,
        viewGrowth,
        videoSnapshotIds: Array.from(videoSnapshots.values()).map((snapshot) => snapshot.id),
        videoSnapshotTitles: Array.from(new Set(Array.from(videoSnapshots.values()).map((snapshot) => snapshot.title))).slice(0, 3)
      };
    });
}

function formatHalfHourTick(value: string) {
  const date = new Date(value);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
