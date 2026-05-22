"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { formatNumber, formatPercent } from "@/lib/format";

export type GroupPerformanceRow = {
  id: string;
  name: string;
  color: string;
  description: string | null;
  count: number;
  totalViews: number;
  averageViews: number;
  totalInteractions: number;
  averageInteractionRate: number;
  hotCount: number;
  topVideoTitle: string;
  topVideoViews: number;
};

export default function GroupPerformance({ rows, summary }: { rows: GroupPerformanceRow[]; summary: { groupedVideos: number; ungroupedVideos: number; totalGroups: number } }) {
  const activeRows = rows.filter((row) => row.count > 0);
  const topAverageViews = [...activeRows].sort((a, b) => b.averageViews - a.averageViews).slice(0, 12);
  const topInteractionRates = [...activeRows].sort((a, b) => b.averageInteractionRate - a.averageInteractionRate).slice(0, 12);
  const videoCounts = [...activeRows].sort((a, b) => b.count - a.count).slice(0, 12);
  const bestGroup = topAverageViews[0];

  return (
    <div className="space-y-6">
      <section className="metric-grid">
        <Metric label="内容分组" value={summary.totalGroups.toString()} />
        <Metric label="已分组视频" value={summary.groupedVideos.toString()} />
        <Metric label="未分组视频" value={summary.ungroupedVideos.toString()} />
        <Metric label="最高均播分组" value={bestGroup ? `${bestGroup.name} · ${formatNumber(Math.round(bestGroup.averageViews))}` : "-"} />
      </section>

      {activeRows.length === 0 ? (
        <section className="rounded border border-line bg-white p-8 text-center text-sm text-muted">
          还没有带视频的内容分组。先在“内容分组管理”里创建分组并批量分配视频，这里就会显示对比图。
        </section>
      ) : (
        <>
          <section className="grid gap-5 xl:grid-cols-2">
            <ChartFrame title="各分组平均播放量">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topAverageViews} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
                  <CartesianGrid stroke="#e8edf3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 12 }} />
                  <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => formatNumber(Math.round(Number(value)))} />
                  <Bar dataKey="averageViews" name="平均播放量" radius={[0, 4, 4, 0]}>
                    {topAverageViews.map((row) => (
                      <Cell key={row.id} fill={row.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>

            <ChartFrame title="各分组平均互动率">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topInteractionRates} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
                  <CartesianGrid stroke="#e8edf3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(value) => formatPercent(Number(value))} tick={{ fontSize: 12 }} />
                  <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => formatPercent(Number(value))} />
                  <Bar dataKey="averageInteractionRate" name="平均互动率" radius={[0, 4, 4, 0]}>
                    {topInteractionRates.map((row) => (
                      <Cell key={row.id} fill={row.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>

            <ChartFrame title="各分组视频数量">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={videoCounts} margin={{ top: 8, right: 24, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke="#e8edf3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} tickFormatter={shortLabel} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => [`${value} 条`, "视频数量"]} />
                  <Legend />
                  <Bar dataKey="count" name="视频数量" radius={[4, 4, 0, 0]}>
                    {videoCounts.map((row) => (
                      <Cell key={row.id} fill={row.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>

            <ChartFrame title="爆款数量对比">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...activeRows].sort((a, b) => b.hotCount - a.hotCount).slice(0, 12)} margin={{ top: 8, right: 24, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke="#e8edf3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} tickFormatter={shortLabel} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => [`${value} 条`, "爆款数量"]} />
                  <Bar dataKey="hotCount" name="爆款数量" fill="#e45757" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>
          </section>

          <section className="overflow-hidden rounded border border-line bg-white">
            <div className="border-b border-line px-4 py-3">
              <h2 className="font-semibold">分组表现明细</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-sm">
                <thead className="bg-paper text-left text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">分组</th>
                    <th className="px-3 py-2 font-medium">视频数</th>
                    <th className="px-3 py-2 font-medium">总播放</th>
                    <th className="px-3 py-2 font-medium">平均播放</th>
                    <th className="px-3 py-2 font-medium">总互动</th>
                    <th className="px-3 py-2 font-medium">平均互动率</th>
                    <th className="px-3 py-2 font-medium">爆款</th>
                    <th className="px-3 py-2 font-medium">组内最高播放视频</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: row.color }} />
                          <div>
                            <p className="font-medium">{row.name}</p>
                            {row.description ? <p className="mt-0.5 max-w-xs truncate text-xs text-muted">{row.description}</p> : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">{row.count}</td>
                      <td className="px-3 py-3">{formatNumber(row.totalViews)}</td>
                      <td className="px-3 py-3">{formatNumber(Math.round(row.averageViews))}</td>
                      <td className="px-3 py-3">{formatNumber(row.totalInteractions)}</td>
                      <td className="px-3 py-3">{formatPercent(row.averageInteractionRate)}</td>
                      <td className="px-3 py-3">{row.hotCount}</td>
                      <td className="px-3 py-3">
                        <span className="font-medium">{row.topVideoTitle || "-"}</span>
                        {row.topVideoViews ? <span className="ml-2 text-muted">{formatNumber(row.topVideoViews)}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-xl font-semibold">{value}</p>
    </div>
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

function shortLabel(value: string) {
  return value.length > 8 ? `${value.slice(0, 8)}...` : value;
}
