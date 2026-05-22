"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, formatNumber } from "@/lib/format";

type Snapshot = {
  id: string;
  recordedAt: Date | string;
  views: number | null;
  likes: number | null;
  comments: number | null;
};

export default function GrowthChart({ snapshots }: { snapshots: Snapshot[] }) {
  const data = snapshots.map((snapshot) => ({
    time: formatDate(snapshot.recordedAt),
    views: snapshot.views ?? 0,
    likes: snapshot.likes ?? 0,
    comments: snapshot.comments ?? 0
  }));

  if (data.length === 0) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">暂无快照数据</div>;
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
        <XAxis dataKey="time" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} tickFormatter={(value) => formatNumber(Number(value))} />
        <Tooltip formatter={(value) => formatNumber(Number(value))} />
        <Line type="monotone" dataKey="views" name="播放" stroke="#00a1d6" strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="likes" name="点赞" stroke="#18a058" strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="comments" name="评论" stroke="#e45757" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
