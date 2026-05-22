"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { formatNumber, formatPercent } from "@/lib/format";
import type { HomepageVisualKey } from "@/lib/settings";

export type DashboardVideo = {
  id: string;
  title: string;
  status: string;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  coins: number;
  danmaku: number;
  interactions: number;
  interactionRate: number;
  viewGrowth: number;
  hourlyViewGrowth: number;
};

const STATUS_COLORS = ["#00a1d6", "#18a058", "#e45757", "#b7791f", "#667085", "#7c3aed"];

export default function DashboardVisuals({ videos, visibleVisuals }: { videos: DashboardVideo[]; visibleVisuals: HomepageVisualKey[] }) {
  if (videos.length === 0 || visibleVisuals.length === 0) return null;

  return (
    <section className="grid gap-5 xl:grid-cols-2">
      {visibleVisuals.map((visualKey) => (
        <DashboardVisualCard key={visualKey} visualKey={visualKey} videos={videos} />
      ))}
    </section>
  );
}

export function DashboardVisualCard({ visualKey, videos }: { visualKey: HomepageVisualKey; videos: DashboardVideo[] }) {
  const topViews = [...videos].sort((a, b) => b.views - a.views).slice(0, 8);
  const topInteractionRates = [...videos]
    .filter((video) => video.views > 0)
    .sort((a, b) => b.interactionRate - a.interactionRate)
    .slice(0, 8);
  const topGrowth = [...videos].sort((a, b) => b.viewGrowth - a.viewGrowth).slice(0, 8);
  const statusData = Object.values(
    videos.reduce<Record<string, { name: string; value: number }>>((acc, video) => {
      acc[video.status] = acc[video.status] ?? { name: video.status, value: 0 };
      acc[video.status].value += 1;
      return acc;
    }, {})
  );
  const scatterData = videos
    .filter((video) => Number.isFinite(video.views) && Number.isFinite(video.interactions))
    .map((video) => ({
      name: video.title,
      views: Math.max(0, video.views),
      interactions: Math.max(0, video.interactions),
      interactionRate: video.interactionRate
    }));

  if (visualKey === "topViews") {
    return (
      <ChartFrame title="播放量排行">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topViews} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 12 }}>
            <CartesianGrid stroke="#e8edf3" horizontal={false} />
            <XAxis type="number" tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} />
            <YAxis dataKey="title" type="category" width={96} tickFormatter={shortTitle} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(value) => formatNumber(Number(value))} labelFormatter={(label) => String(label)} />
            <Bar dataKey="views" name="播放量" fill="#00a1d6" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    );
  }

  if (visualKey === "interactionRates") {
    return (
      <ChartFrame title="互动率排行">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topInteractionRates} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 12 }}>
            <CartesianGrid stroke="#e8edf3" horizontal={false} />
            <XAxis type="number" tickFormatter={(value) => formatPercent(Number(value))} tick={{ fontSize: 12 }} />
            <YAxis dataKey="title" type="category" width={96} tickFormatter={shortTitle} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(value) => formatPercent(Number(value))} />
            <Bar dataKey="interactionRate" name="互动率" fill="#18a058" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    );
  }

  if (visualKey === "statusDistribution") {
    return (
      <ChartFrame title="状态分布">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={56} outerRadius={92} paddingAngle={2}>
              {statusData.map((entry, index) => (
                <Cell key={entry.name} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(value, name) => [`${value} 条`, name]} />
          </PieChart>
        </ResponsiveContainer>
      </ChartFrame>
    );
  }

  if (visualKey === "playInteractionScatter") {
    return (
      <ChartFrame title="播放与互动关系">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 24, bottom: 20, left: 20 }}>
            <CartesianGrid stroke="#e8edf3" />
            <XAxis type="number" dataKey="views" name="播放" domain={[0, "dataMax"]} tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} />
            <YAxis type="number" dataKey="interactions" name="互动" domain={[0, "dataMax"]} tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload as { name?: string; views?: number; interactions?: number; interactionRate?: number };
                return (
                  <div className="max-w-xs rounded border border-line bg-white px-3 py-2 text-sm shadow-sm">
                    <p className="mb-2 font-medium text-ink">{row.name ?? "未命名视频"}</p>
                    <p className="text-muted">
                      播放：<span className="font-medium text-ink">{formatNumber(Number(row.views ?? 0))}</span>
                    </p>
                    <p className="mt-1 text-muted">
                      互动：<span className="font-medium text-ink">{formatNumber(Number(row.interactions ?? 0))}</span>
                    </p>
                    <p className="mt-1 text-muted">
                      互动率：<span className="font-medium text-ink">{formatPercent(Number(row.interactionRate ?? 0))}</span>
                    </p>
                  </div>
                );
              }}
            />
            <Scatter data={scatterData} fill="#e45757" name="视频" />
          </ScatterChart>
        </ResponsiveContainer>
      </ChartFrame>
    );
  }

  if (visualKey === "recentGrowth") {
    return (
      <ChartFrame title="最近一次播放增长">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topGrowth} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 12 }}>
            <CartesianGrid stroke="#e8edf3" horizontal={false} />
            <XAxis type="number" tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} />
            <YAxis dataKey="title" type="category" width={96} tickFormatter={shortTitle} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(value) => formatNumber(Number(value))} />
            <Bar dataKey="viewGrowth" name="播放增长" fill="#b7791f" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    );
  }

  return (
    <section className="rounded border border-line bg-white p-5">
      <h2 className="font-semibold">数据变量矩阵</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[620px] border-collapse text-sm">
          <thead className="bg-paper text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">视频</th>
              <th className="px-3 py-2 font-medium">播放</th>
              <th className="px-3 py-2 font-medium">点赞</th>
              <th className="px-3 py-2 font-medium">评论</th>
              <th className="px-3 py-2 font-medium">收藏</th>
              <th className="px-3 py-2 font-medium">每小时增长</th>
            </tr>
          </thead>
          <tbody>
            {topViews.slice(0, 6).map((video) => (
              <tr key={video.id} className="border-t border-line">
                <td className="px-3 py-2">{shortTitle(video.title)}</td>
                <td className="px-3 py-2">{formatNumber(video.views)}</td>
                <td className="px-3 py-2">{formatNumber(video.likes)}</td>
                <td className="px-3 py-2">{formatNumber(video.comments)}</td>
                <td className="px-3 py-2">{formatNumber(video.favorites)}</td>
                <td className="px-3 py-2">{formatNumber(Math.round(video.hourlyViewGrowth))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ChartFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded border border-line bg-white p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4 h-80">{children}</div>
    </section>
  );
}

function shortTitle(value: string) {
  return value.length > 16 ? `${value.slice(0, 16)}...` : value;
}
