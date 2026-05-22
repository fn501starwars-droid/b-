"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, formatNumber } from "@/lib/format";

type AnalysisRun = {
  id: string;
  status: string;
  phase: string;
  sortOrder: string;
  limit: number;
  blockedWords: string | null;
  totalCount: number;
  fetchedCount: number;
  errorMessage: string | null;
  progressMessage: string | null;
  logs: string | null;
  artifactDir: string | null;
  csvPath: string | null;
  mapHtmlPath: string | null;
  wordcloudHtmlPath: string | null;
  contentInfoPath: string | null;
  pythonVersion: string | null;
  analyzerPath: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

type VideoComment = {
  id: string;
  rpid: string;
  parentRpid: string | null;
  isReply: boolean;
  content: string;
  username: string | null;
  mid: string | null;
  sex: string | null;
  level: number;
  location: string | null;
  likes: number;
  ctime: string | null;
};

type CommentSummary = {
  totalComments: number;
  uniqueUsers: number;
  totalLikes: number;
  locations: Array<{ location: string; comments: number; users: number; likes: number }>;
  sexes: Array<{ sex: string; count: number }>;
  levels: Array<{ level: number; count: number }>;
  keywords: Array<{ word: string; count: number }>;
  topComments: Array<{ id: string; content: string; username: string; likes: number; location: string; ctime: string | null }>;
};

type ArtifactUrls = {
  csv: string | null;
  mapHtml: string | null;
  wordcloudHtml: string | null;
  contentInfo: string | null;
};

type AnalysisResponse = {
  run: AnalysisRun | null;
  artifactUrls: ArtifactUrls | null;
  comments: VideoComment[];
  summary: CommentSummary;
};

type TabKey = "overview" | "map" | "wordcloud" | "data";

const PIE_COLORS = ["#00a1d6", "#f97373", "#7fc8a9"];

export default function CommentAnalysisPanel({ videoId }: { videoId: string }) {
  const [limit, setLimit] = useState(1000);
  const [sortOrder, setSortOrder] = useState("like");
  const [blockedWords, setBlockedWords] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const loadingRef = useRef(false);
  const loadedRunIdRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const response = await fetch(`/api/videos/${videoId}/comments?t=${Date.now()}`, {
        cache: "no-store",
        headers: { "cache-control": "no-cache" }
      });
      const payload = (await response.json()) as AnalysisResponse | { error?: string };
      if (!response.ok) {
        setMessage("读取评论分析状态失败：" + ((payload as { error?: string }).error ?? response.status));
        return;
      }
      setAnalysis(payload as AnalysisResponse);
      setLoading(false);
    } catch (error) {
      setMessage(error instanceof Error ? `读取评论分析状态失败：${error.message}` : "读取评论分析状态失败");
    } finally {
      loadingRef.current = false;
    }
  }, [videoId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (analysis?.run?.status !== "running") return undefined;
    const timer = window.setInterval(() => void load(), 1000);
    return () => window.clearInterval(timer);
  }, [analysis?.run?.status, load]);

  useEffect(() => {
    if (!analysis?.run || loadedRunIdRef.current === analysis.run.id) return;
    setBlockedWords(analysis.run.blockedWords ?? "");
    loadedRunIdRef.current = analysis.run.id;
  }, [analysis?.run]);

  async function startAnalysis() {
    setStarting(true);
    setMessage("");
    setActiveTab("overview");
    const response = await fetch(`/api/videos/${videoId}/comments/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit, sortOrder, blockedWords })
    });
    const payload = await response.json();
    setStarting(false);
    if (!response.ok) {
      setMessage(payload.error ?? "评论分析启动失败");
      return;
    }
    setAnalysis((current) =>
      current
        ? { ...current, run: payload.run }
        : {
            run: payload.run,
            artifactUrls: null,
            comments: [],
            summary: emptySummary()
          }
    );
    window.setTimeout(() => void load(), 500);
  }

  async function clearComments() {
    if (!window.confirm("清除这个视频已保存的评论数据、分析记录和原项目产物？")) return;
    setClearing(true);
    setMessage("");
    const response = await fetch(`/api/videos/${videoId}/comments`, { method: "DELETE" });
    const payload = await response.json();
    setClearing(false);
    if (!response.ok) {
      setMessage(payload.error ?? "清除失败");
      return;
    }
    setQuery("");
    setBlockedWords("");
    loadedRunIdRef.current = null;
    setActiveTab("overview");
    setAnalysis({ run: null, artifactUrls: null, comments: [], summary: emptySummary() });
    setMessage(`已清除 ${formatNumber(payload.deletedComments ?? 0)} 条评论缓存和 ${formatNumber(payload.deletedArtifactDirs ?? 0)} 个产物目录。`);
  }

  const filteredComments = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return analysis?.comments ?? [];
    return (analysis?.comments ?? []).filter((comment) => {
      return (
        comment.content.toLowerCase().includes(keyword) ||
        (comment.username ?? "").toLowerCase().includes(keyword) ||
        (comment.location ?? "未知").toLowerCase().includes(keyword)
      );
    });
  }, [analysis?.comments, query]);

  const run = analysis?.run;
  const artifacts = analysis?.artifactUrls;
  const running = run?.status === "running";
  const succeeded = run?.status === "success";
  const progressTarget = run ? Math.max(1, running ? Math.min(run.totalCount || run.limit, run.limit) : Math.max(run.fetchedCount, 1)) : 1;
  const displayedTarget = run ? (running ? progressTarget : run.fetchedCount) : 0;
  const percent = run ? progressPercent(run, progressTarget) : 0;
  const progressWidth = `${percent}%`;
  const blockedWordCount = countBlockedWords(blockedWords);
  const tabs: Array<{ key: TabKey; label: string; disabled?: boolean }> = [
    { key: "overview", label: "概览" },
    { key: "map", label: "地区地图", disabled: !artifacts?.mapHtml },
    { key: "wordcloud", label: "词云分析", disabled: !artifacts?.wordcloudHtml },
    { key: "data", label: "评论数据", disabled: (analysis?.comments.length ?? 0) === 0 }
  ];

  return (
    <section className="rounded border border-line bg-white p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="font-semibold">评论区分析</h2>
          <p className="mt-2 text-sm text-muted">使用本机保存的 B站登录 Cookie 只抓主评论，并调用原项目生成 CSV、地区地图和词云页面。</p>
        </div>
        <div className="flex flex-wrap items-end gap-3 lg:justify-end">
          <label className="block">
            <span className="text-xs text-muted">抓取上限</span>
            <input
              type="number"
              min={1}
              max={10000}
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
              className="mt-1 h-10 w-28 rounded border border-line px-3 text-sm outline-none focus:border-bilibili"
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted">排序方式</span>
            <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="mt-1 h-10 rounded border border-line bg-white px-3 text-sm outline-none focus:border-bilibili">
              <option value="time">按时间</option>
              <option value="like">按点赞</option>
              <option value="reply">按回复</option>
            </select>
          </label>
          <button type="button" onClick={startAnalysis} disabled={starting || running} className="inline-flex h-10 items-center justify-center rounded bg-bilibili px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">
            {running ? "分析中..." : starting ? "启动中..." : "分析评论"}
          </button>
          {artifacts?.csv ? (
            <a href={`/api/videos/${videoId}/comments/export`} className="inline-flex h-10 items-center justify-center rounded border border-line px-4 text-sm font-medium hover:border-bilibili hover:text-bilibili">
              导出 CSV
            </a>
          ) : null}
          {analysis && (analysis.comments.length > 0 || analysis.run) ? (
            <button type="button" onClick={clearComments} disabled={running || clearing} className="inline-flex h-10 items-center justify-center rounded border border-line px-4 text-sm font-medium text-muted hover:border-coral hover:text-coral disabled:cursor-not-allowed disabled:opacity-50">
              {clearing ? "清除中..." : "清除评论数据"}
            </button>
          ) : null}
        </div>
      </div>

      <label className="mt-4 block">
        <span className="text-xs text-muted">词云屏蔽词</span>
        <textarea
          value={blockedWords}
          onChange={(event) => setBlockedWords(event.target.value)}
          disabled={running}
          placeholder="每行一个，也可以用逗号、空格分隔。例如：vinsight、ai、哈哈"
          className="mt-1 min-h-20 w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-bilibili disabled:bg-paper disabled:text-muted"
        />
        <span className="mt-1 block text-xs text-muted">
          当前 {formatNumber(blockedWordCount)} 个；重新分析后会从词云和上方关键词摘要中过滤。
        </span>
      </label>

      {message ? <p className="mt-4 rounded border border-coral/30 bg-coral/5 px-3 py-2 text-sm text-coral">{message}</p> : null}

      {run ? (
        <div className="mt-5 rounded border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-medium">{statusLabel(run.status)}</span>
            <span className="text-muted">
              {formatNumber(run.fetchedCount)} / {formatNumber(displayedTarget)}
            </span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded bg-paper">
            <div className={`h-full bg-bilibili transition-all ${running && run.fetchedCount === 0 ? "animate-pulse" : ""}`} style={{ width: progressWidth }} />
          </div>
          <p className="mt-3 text-sm text-muted">
            {run.errorMessage ??
              `${run.progressMessage ?? "正在处理评论数据..."} · 阶段：${phaseLabel(run.phase)} · 排序：${sortLabel(run.sortOrder)} · 上限：${formatNumber(run.limit)} · 开始：${formatDate(run.startedAt)}`}
          </p>
        </div>
      ) : null}

      {loading ? <div className="mt-5 rounded border border-dashed border-line p-6 text-center text-sm text-muted">正在读取评论分析状态...</div> : null}
      {!loading && !run ? <div className="mt-5 rounded border border-dashed border-line p-6 text-center text-sm text-muted">还没有评论分析。设置上限后点击“分析评论”。</div> : null}

      {analysis && run ? (
        <div className="mt-5">
          <div className="flex flex-wrap gap-2 border-b border-line">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => !tab.disabled && setActiveTab(tab.key)}
                disabled={tab.disabled}
                className={`border-b-2 px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                  activeTab === tab.key ? "border-bilibili text-bilibili" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="pt-5">
            {activeTab === "overview" ? <Overview analysis={analysis} /> : null}
            {activeTab === "map" ? <ArtifactFrame title="地区热力地图" src={artifacts?.mapHtml} /> : null}
            {activeTab === "wordcloud" ? <ArtifactFrame title="词云分析" src={artifacts?.wordcloudHtml} /> : null}
            {activeTab === "data" ? <CommentTable comments={filteredComments} query={query} onQuery={setQuery} /> : null}
          </div>

          <div className="mt-5 rounded border border-line bg-paper p-4">
            <div className="grid gap-3 text-sm lg:grid-cols-2">
              <InfoLine label="Python" value={run.pythonVersion ?? "未记录"} />
              <InfoLine label="原项目路径" value={run.analyzerPath ?? "未记录"} />
              <InfoLine label="CSV" value={run.csvPath ?? "未生成"} />
              <InfoLine label="地图" value={run.mapHtmlPath ?? "未生成"} />
              <InfoLine label="词云" value={run.wordcloudHtmlPath ?? "未生成"} />
              <InfoLine label="产物目录" value={run.artifactDir ?? "未生成"} />
            </div>
            {run.logs ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium">查看任务日志</summary>
                <pre className="mt-3 max-h-64 overflow-auto rounded bg-white p-3 text-xs leading-5 text-muted">{run.logs}</pre>
              </details>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Overview({ analysis }: { analysis: AnalysisResponse }) {
  const hasRegionData = analysis.summary.locations.some((item) => item.location !== "未知");
  return (
    <div className="space-y-5">
      <div className="metric-grid">
        <Metric label="已保存评论" value={formatNumber(analysis.summary.totalComments)} />
        <Metric label="独立用户" value={formatNumber(analysis.summary.uniqueUsers)} />
        <Metric label="评论获赞" value={formatNumber(analysis.summary.totalLikes)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <ChartPanel title="地区 Top">
          {hasRegionData ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analysis.summary.locations.filter((item) => item.location !== "未知").slice(0, 8)} layout="vertical" margin={{ left: 8, right: 12 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="location" width={56} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="comments" fill="#00a1d6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm leading-6 text-muted">
              B站本次响应没有返回 IP 属地，地区统计暂时无法生成。
            </div>
          )}
        </ChartPanel>
        <ChartPanel title="性别分布">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={analysis.summary.sexes} dataKey="count" nameKey="sex" innerRadius={44} outerRadius={76} paddingAngle={2}>
                {analysis.summary.sexes.map((entry, index) => (
                  <Cell key={entry.sex} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="等级分布">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analysis.summary.levels}>
              <XAxis dataKey="level" tick={{ fontSize: 12 }} />
              <YAxis hide />
              <Tooltip />
              <Bar dataKey="count" fill="#7fc8a9" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded border border-line p-4">
          <h3 className="font-medium">原项目关键词摘要</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {analysis.summary.keywords.slice(0, 24).map((item) => (
              <span key={item.word} className="rounded bg-paper px-2 py-1 text-sm">
                {item.word} {item.count}
              </span>
            ))}
          </div>
        </div>
        <div className="rounded border border-line p-4">
          <h3 className="font-medium">点赞最高评论</h3>
          <div className="mt-3 space-y-3">
            {analysis.summary.topComments.slice(0, 3).map((comment) => (
              <div key={comment.id} className="rounded bg-paper p-3 text-sm">
                <div className="flex items-center justify-between gap-3 text-xs text-muted">
                  <span>{comment.username} · {comment.location}</span>
                  <span>{formatNumber(comment.likes)} 赞</span>
                </div>
                <p className="mt-2 line-clamp-3">{comment.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ArtifactFrame({ title, src }: { title: string; src?: string | null }) {
  if (!src) {
    return <div className="rounded border border-dashed border-line p-8 text-center text-sm text-muted">这个产物还没有生成。</div>;
  }
  return (
    <div className="overflow-hidden rounded border border-line">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="font-medium">{title}</h3>
        <a href={src} target="_blank" rel="noreferrer" className="text-sm text-bilibili">
          新标签打开
        </a>
      </div>
      <iframe title={title} src={src} className="h-[720px] w-full bg-white" sandbox="allow-scripts allow-same-origin allow-popups" />
    </div>
  );
}

function CommentTable({ comments, query, onQuery }: { comments: VideoComment[]; query: string; onQuery: (value: string) => void }) {
  return (
    <div className="overflow-hidden rounded border border-line">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 text-sm">
        <label className="flex min-w-[240px] flex-1 items-center gap-2">
          <span className="text-muted">搜索</span>
          <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="评论、用户或地区" className="h-9 w-full rounded border border-line px-3 outline-none focus:border-bilibili" />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead className="bg-paper text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">评论</th>
              <th className="px-4 py-3 font-medium">类型</th>
              <th className="px-4 py-3 font-medium">用户</th>
              <th className="px-4 py-3 font-medium">地区</th>
              <th className="px-4 py-3 font-medium">等级</th>
              <th className="px-4 py-3 font-medium">点赞</th>
              <th className="px-4 py-3 font-medium">时间</th>
            </tr>
          </thead>
          <tbody>
            {comments.slice(0, 100).map((comment) => (
              <tr key={comment.id} className="border-t border-line align-top">
                <td className="max-w-xl px-4 py-3 leading-6">{comment.content}</td>
                <td className="px-4 py-3">{comment.isReply ? "回复" : "主评论"}</td>
                <td className="px-4 py-3">{comment.username ?? "未知用户"}</td>
                <td className="px-4 py-3">{comment.location ?? "未知"}</td>
                <td className="px-4 py-3">Lv{comment.level}</td>
                <td className="px-4 py-3">{formatNumber(comment.likes)}</td>
                <td className="px-4 py-3">{formatDate(comment.ctime)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t border-line px-4 py-3 text-sm text-muted">当前预览 {formatNumber(Math.min(comments.length, 100))} / {formatNumber(comments.length)} 条匹配评论。完整数据请导出原项目 CSV。</div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function ChartPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded border border-line p-4">
      <h3 className="font-medium">{title}</h3>
      <div className="mt-3 h-56">{children}</div>
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <span className="text-muted">{label}：</span>
      <span className="break-all">{value}</span>
    </div>
  );
}

function statusLabel(status: string) {
  if (status === "success") return "分析完成";
  if (status === "failed") return "分析失败";
  if (status === "running") return "正在分析";
  return status;
}

function sortLabel(sortOrder: string) {
  if (sortOrder === "like") return "按点赞";
  if (sortOrder === "reply") return "按回复";
  return "按时间";
}

function phaseLabel(phase: string) {
  const labels: Record<string, string> = {
    queued: "排队中",
    environment: "环境检查",
    identify: "识别视频",
    fetch_count: "读取评论数",
    fetching: "抓取评论",
    saving_csv: "保存 CSV",
    generating_map: "生成地图",
    generating_wordcloud: "生成词云",
    saving_cache: "同步缓存",
    completed: "完成",
    failed: "失败"
  };
  return labels[phase] ?? phase;
}

function progressPercent(run: AnalysisRun, target: number) {
  if (run.status === "success" || run.phase === "completed") return 100;
  if (run.status === "failed" || run.phase === "failed") return Math.max(4, Math.min(100, Math.round((run.fetchedCount / target) * 100)));
  const phaseFloors: Record<string, number> = {
    queued: 4,
    environment: 10,
    identify: 18,
    fetch_count: 26,
    fetching: 30,
    saving_csv: 82,
    generating_map: 88,
    generating_wordcloud: 94,
    saving_cache: 98
  };
  if (run.phase === "fetching") {
    const ratio = Math.min(1, run.fetchedCount / target);
    return Math.max(30, Math.min(80, Math.ceil(30 + ratio * 50)));
  }
  return phaseFloors[run.phase] ?? 4;
}

function countBlockedWords(value: string) {
  return new Set(
    value
      .split(/[\s,，、;；|]+/u)
      .map((word) => word.trim().toLowerCase())
      .filter(Boolean)
  ).size;
}

function emptySummary(): CommentSummary {
  return {
    totalComments: 0,
    uniqueUsers: 0,
    totalLikes: 0,
    locations: [],
    sexes: [],
    levels: [],
    keywords: [],
    topComments: []
  };
}
