import Link from "next/link";
import { notFound } from "next/navigation";
import { getVideoDetail } from "@/lib/video-service";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import GrowthChart from "@/components/growth-chart";
import RefreshButton from "@/components/refresh-button";
import DeleteVideoButton from "@/components/delete-video-button";
import { getMetricValue } from "@/lib/metric-values";
import { getDashboardConfig, getMetricDefinitionMap, getMetricDefinitions } from "@/lib/settings";
import { listGroups } from "@/lib/groups";
import CoverImage from "@/components/cover-image";
import GroupBadges from "@/components/group-badges";
import VideoGroupEditor from "@/components/video-group-editor";
import CommentAnalysisPanel from "@/components/comment-analysis-panel";

export const dynamic = "force-dynamic";

export default async function VideoDetailPage({ params }: { params: { id: string } }) {
  const detail = await getVideoDetail(params.id);
  if (!detail) notFound();

  const { video, analysis, nextRefreshAt } = detail;
  const config = await getDashboardConfig();
  const groups = await listGroups();
  const metricDefinitions = getMetricDefinitions(config);
  const definitions = getMetricDefinitionMap(config);
  const latest = video.snapshots.at(-1);
  const videoGroups = video.groupMemberships.map((membership) => membership.group);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="text-sm text-muted hover:text-ink">
          返回总览
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <RefreshButton videoId={video.id} />
          <DeleteVideoButton videoId={video.id} title={video.title ?? video.platformVideoId} />
        </div>
      </div>

      <section className="grid gap-5 rounded border border-line bg-white p-5 md:grid-cols-[180px_1fr]">
        <CoverImage url={video.coverUrl} title={video.title ?? video.platformVideoId} />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-bilibili/10 px-2 py-1 text-xs font-medium text-bilibili">B站</span>
            <span className="rounded bg-paper px-2 py-1 text-xs text-muted">{analysis.status}</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold">{video.title ?? video.platformVideoId}</h1>
          <div className="mt-3">
            <GroupBadges groups={videoGroups} videoId={video.id} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {video.author ?? "未知作者"} · 发布 {formatDate(video.publishedAt)} · 下次建议刷新 {formatDate(nextRefreshAt)}
          </p>
          <a className="mt-3 inline-block text-sm text-bilibili" href={video.url} target="_blank" rel="noreferrer">
            打开原视频
          </a>
        </div>
      </section>

      <VideoGroupEditor videoId={video.id} groups={groups} selectedGroups={videoGroups} />

      <section className="metric-grid">
        {config.detailMetrics.map((key) => {
          const definition = definitions.get(key);
          const value = getMetricValue(key, { latest, analysis }, metricDefinitions);
          return (
            <Metric
              key={key}
              label={definition?.label ?? key}
              value={definition?.type === "percent" ? formatPercent(value) : formatNumber(value)}
            />
          );
        })}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <MetricPanel
          title="最新公开数据"
          items={[
            ["点赞", formatNumber(latest?.likes)],
            ["评论", formatNumber(latest?.comments)],
            ["分享", formatNumber(latest?.shares)],
            ["收藏", formatNumber(latest?.favorites)],
            ["投币", formatNumber(latest?.coins)],
            ["弹幕", formatNumber(latest?.danmaku)],
            ["时长", video.durationSeconds ? `${Math.floor(video.durationSeconds / 60)}分${video.durationSeconds % 60}秒` : "-"]
          ]}
        />
        <MetricPanel
          title="增长与转化变量"
          items={[
            ["点赞增长", formatNumber(analysis.likeGrowth)],
            ["评论增长", formatNumber(analysis.commentGrowth)],
            ["分享增长", formatNumber(analysis.shareGrowth)],
            ["收藏增长", formatNumber(analysis.favoriteGrowth)],
            ["投币增长", formatNumber(analysis.coinGrowth)],
            ["弹幕增长", formatNumber(analysis.danmakuGrowth)],
            ["每小时互动增长", formatNumber(Math.round(analysis.hourlyInteractionGrowth))],
            ["投币率", formatPercent(analysis.coinRate)],
            ["弹幕率", formatPercent(analysis.danmakuRate)],
            ["转粉率", formatPercent(analysis.followerRate)]
          ]}
        />
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">播放增长曲线</h2>
        <div className="mt-4 h-72">
          <GrowthChart
            snapshots={video.snapshots.map((snapshot) => ({
              id: snapshot.id,
              recordedAt: snapshot.recordedAt.toISOString(),
              views: snapshot.views,
              likes: snapshot.likes,
              comments: snapshot.comments
            }))}
          />
        </div>
      </section>

      <CommentAnalysisPanel videoId={video.id} />

      <section className="grid gap-5 md:grid-cols-[1fr_1fr]">
        <div className="rounded border border-line bg-white p-5">
          <h2 className="font-semibold">自动复盘</h2>
          <div className="mt-4 space-y-3 text-sm leading-6 text-ink">
            {analysis.review.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
        <div className="rounded border border-line bg-white p-5">
          <h2 className="font-semibold">最近任务与提醒</h2>
          <div className="mt-4 space-y-3 text-sm">
            {video.alerts.length === 0 ? <p className="text-muted">暂无提醒</p> : null}
            {video.alerts.map((alert) => (
              <div key={alert.id} className="rounded border border-line p-3">
                <p className="font-medium">{alert.title}</p>
                <p className="mt-1 whitespace-pre-line text-muted">{alert.message}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-semibold">快照历史</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-paper text-left text-xs text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">时间</th>
                <th className="px-4 py-3 font-medium">播放</th>
                <th className="px-4 py-3 font-medium">点赞</th>
                <th className="px-4 py-3 font-medium">评论</th>
                <th className="px-4 py-3 font-medium">收藏</th>
                <th className="px-4 py-3 font-medium">投币</th>
                <th className="px-4 py-3 font-medium">弹幕</th>
                <th className="px-4 py-3 font-medium">来源</th>
              </tr>
            </thead>
            <tbody>
              {video.snapshots
                .slice()
                .reverse()
                .map((snapshot) => (
                  <tr key={snapshot.id} className="border-t border-line">
                    <td className="px-4 py-3">{formatDate(snapshot.recordedAt)}</td>
                    <td className="px-4 py-3">{formatNumber(snapshot.views)}</td>
                    <td className="px-4 py-3">{formatNumber(snapshot.likes)}</td>
                    <td className="px-4 py-3">{formatNumber(snapshot.comments)}</td>
                    <td className="px-4 py-3">{formatNumber(snapshot.favorites)}</td>
                    <td className="px-4 py-3">{formatNumber(snapshot.coins)}</td>
                    <td className="px-4 py-3">{formatNumber(snapshot.danmaku)}</td>
                    <td className="px-4 py-3">{snapshot.source}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function MetricPanel({ title, items }: { title: string; items: Array<[string, string]> }) {
  return (
    <section className="rounded border border-line bg-white p-5">
      <h2 className="font-semibold">{title}</h2>
      <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 text-sm md:grid-cols-3">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="mt-1 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
