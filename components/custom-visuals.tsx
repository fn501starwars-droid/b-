"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { HOMEPAGE_VISUAL_DEFINITIONS } from "@/lib/settings";
import type { CustomVisualConfig, HomepageVisualKey, HomepageVisualOrderItem, MetricDefinition, MetricKey } from "@/lib/settings";

export type VisualVideo = {
  id: string;
  title: string;
  author: string;
  status: string;
  platform: string;
  publishedAt: string | null;
  topicDirection: string | null;
  titleStyle: string | null;
  videoType: string | null;
  groups: Array<{ id: string; name: string; color: string }>;
  metrics: Record<string, number | null>;
  snapshots: Array<{
    recordedAt: string;
    metrics: Record<string, number | null>;
  }>;
};

const DIMENSIONS = [
  { key: "video", label: "单条视频" },
  { key: "status", label: "状态" },
  { key: "contentGroup", label: "内容分组" },
  { key: "publishedDate", label: "发布日期" },
  { key: "filterMatch", label: "筛选结果" }
] as const;

const CHART_TYPES = [
  { key: "bar", label: "柱状图" },
  { key: "line", label: "折线图" },
  { key: "area", label: "面积图" },
  { key: "scatter", label: "散点图" },
  { key: "table", label: "表格" }
] as const;

const FILTERS = [
  { key: "none", label: "不筛选" },
  { key: "title", label: "标题包含" },
  { key: "status", label: "状态包含" },
  { key: "author", label: "作者包含" },
  { key: "contentGroup", label: "属于内容分组" },
  { key: "topicDirection", label: "选题方向包含" },
  { key: "titleStyle", label: "标题风格包含" },
  { key: "videoType", label: "视频类型包含" }
] as const;

const SERIES_COLORS = ["#00a1d6", "#18a058", "#e45757", "#b7791f", "#7c3aed", "#0f766e", "#db2777", "#667085"];

export default function CustomVisuals({
  videos,
  metricDefinitions,
  initialVisuals,
  initialHomepageVisuals,
  initialHomepageCustomVisualIds,
  initialHomepageVisualOrder
}: {
  videos: VisualVideo[];
  metricDefinitions: MetricDefinition[];
  initialVisuals: CustomVisualConfig[];
  initialHomepageVisuals: HomepageVisualKey[];
  initialHomepageCustomVisualIds: string[];
  initialHomepageVisualOrder: HomepageVisualOrderItem[];
}) {
  const [visuals, setVisuals] = useState(initialVisuals);
  const [homepageVisuals, setHomepageVisuals] = useState(initialHomepageVisuals);
  const [homepageCustomVisualIds, setHomepageCustomVisualIds] = useState(initialHomepageCustomVisualIds);
  const [homepageVisualOrder, setHomepageVisualOrder] = useState(initialHomepageVisualOrder);
  const [draft, setDraft] = useState<CustomVisualConfig>(() => createDefaultVisual(metricDefinitions));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [homepageSaving, setHomepageSaving] = useState(false);
  const [homepageMessage, setHomepageMessage] = useState("");
  const [message, setMessage] = useState("");

  const metricMap = useMemo(() => new Map(metricDefinitions.map((metric) => [metric.key, metric])), [metricDefinitions]);
  const draftSupportsHistory = draft.chartType === "line" || draft.chartType === "area";

  async function saveVisuals(nextVisuals: CustomVisualConfig[]) {
    setSaving(true);
    setMessage("");
    const response = await fetch("/api/visualizations", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customVisuals: nextVisuals })
    });
    const payload = await response.json();
    setSaving(false);
    if (!response.ok) {
      setMessage(payload.error ?? "保存失败");
      return;
    }
    setVisuals(payload.customVisuals);
    setMessage("自定义图表已保存。");
  }

  async function saveHomepageVisuals() {
    setHomepageSaving(true);
    setHomepageMessage("");
    const nextOrder = normalizeHomepageOrder(homepageVisualOrder, homepageVisuals, homepageCustomVisualIds);
    const response = await fetch("/api/visualizations", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ homepageVisuals, homepageCustomVisualIds, homepageVisualOrder: nextOrder })
    });
    const payload = await response.json();
    setHomepageSaving(false);
    if (!response.ok) {
      setHomepageMessage(payload.error ?? "保存失败");
      return;
    }
    setHomepageVisuals(payload.homepageVisuals);
    setHomepageCustomVisualIds(payload.homepageCustomVisualIds);
    setHomepageVisualOrder(payload.homepageVisualOrder);
    setHomepageMessage("首页展示设置已保存。");
  }

  function toggleHomepagePreset(key: HomepageVisualKey) {
    const item = `preset:${key}` as HomepageVisualOrderItem;
    if (homepageVisuals.includes(key)) {
      setHomepageVisuals((current) => current.filter((value) => value !== key));
      setHomepageVisualOrder((current) => current.filter((value) => value !== item));
      return;
    }
    setHomepageVisuals((current) => [...current, key]);
    setHomepageVisualOrder((current) => [...current, item]);
  }

  function toggleHomepageCustom(id: string) {
    const item = `custom:${id}` as HomepageVisualOrderItem;
    if (homepageCustomVisualIds.includes(id)) {
      setHomepageCustomVisualIds((current) => current.filter((value) => value !== id));
      setHomepageVisualOrder((current) => current.filter((value) => value !== item));
      return;
    }
    setHomepageCustomVisualIds((current) => [...current, id]);
    setHomepageVisualOrder((current) => [...current, item]);
  }

  function changeHomepageOrder(item: HomepageVisualOrderItem, order: number) {
    const current = normalizeHomepageOrder(homepageVisualOrder, homepageVisuals, homepageCustomVisualIds);
    const from = current.indexOf(item);
    if (from < 0) return;
    const to = Math.max(0, Math.min(order - 1, current.length - 1));
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setHomepageVisualOrder(next);
  }

  function submitDraft() {
    const next = editingId ? visuals.map((visual) => (visual.id === editingId ? draft : visual)) : [...visuals, { ...draft, id: `visual_${Date.now()}` }];
    setEditingId(null);
    setDraft(createDefaultVisual(metricDefinitions));
    void saveVisuals(next);
  }

  function editVisual(visual: CustomVisualConfig) {
    setEditingId(visual.id);
    setDraft(visual);
  }

  function deleteVisual(id: string) {
    if (editingId === id) {
      setEditingId(null);
      setDraft(createDefaultVisual(metricDefinitions));
    }
    setHomepageCustomVisualIds((current) => current.filter((item) => item !== id));
    setHomepageVisualOrder((current) => current.filter((item) => item !== (`custom:${id}` as HomepageVisualOrderItem)));
    void saveVisuals(visuals.filter((visual) => visual.id !== id));
  }

  function moveVisual(id: string, offset: -1 | 1) {
    const currentIndex = visuals.findIndex((visual) => visual.id === id);
    const nextIndex = currentIndex + offset;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= visuals.length) return;
    const next = [...visuals];
    const [item] = next.splice(currentIndex, 1);
    next.splice(nextIndex, 0, item);
    void saveVisuals(next);
  }

  return (
    <section className="space-y-5">
      <section className="rounded border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">首页展示哪些可视化</h2>
            <p className="mt-2 text-sm text-muted">控制总览首页显示哪些预设图表。想做更复杂的分析，可以在下面继续添加自定义图表。</p>
          </div>
          {homepageMessage ? <span className="text-sm text-muted">{homepageMessage}</span> : null}
        </div>
        <h3 className="mt-4 text-sm font-medium">预设图表</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {HOMEPAGE_VISUAL_DEFINITIONS.map((visual) => (
            <label key={visual.key} className="flex cursor-pointer items-start gap-3 rounded border border-line p-3 hover:bg-paper">
              <input
                type="checkbox"
                checked={homepageVisuals.includes(visual.key)}
                  onChange={() => toggleHomepagePreset(visual.key)}
                  className="mt-1"
                />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <HomepageOrderBadge
                    order={homepageOrderNumber(homepageVisualOrder, `preset:${visual.key}` as HomepageVisualOrderItem)}
                    total={normalizeHomepageOrder(homepageVisualOrder, homepageVisuals, homepageCustomVisualIds).length}
                    onChange={(order) => changeHomepageOrder(`preset:${visual.key}` as HomepageVisualOrderItem, order)}
                  />
                  <span className="block font-medium">{visual.label}</span>
                </span>
                <span className="mt-1 block text-sm leading-6 text-muted">{visual.description}</span>
              </span>
            </label>
          ))}
        </div>

        <h3 className="mt-5 text-sm font-medium">自定义图表</h3>
        {visuals.length === 0 ? (
          <p className="mt-3 rounded border border-dashed border-line p-4 text-sm text-muted">还没有自定义图表。先在下面创建图表，再勾选放到首页。</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {visuals.map((visual) => (
              <label key={visual.id} className="flex cursor-pointer items-start gap-3 rounded border border-line p-3 hover:bg-paper">
                <input
                  type="checkbox"
                  checked={homepageCustomVisualIds.includes(visual.id)}
                  onChange={() => toggleHomepageCustom(visual.id)}
                  className="mt-1"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <HomepageOrderBadge
                      order={homepageOrderNumber(homepageVisualOrder, `custom:${visual.id}` as HomepageVisualOrderItem)}
                      total={normalizeHomepageOrder(homepageVisualOrder, homepageVisuals, homepageCustomVisualIds).length}
                      onChange={(order) => changeHomepageOrder(`custom:${visual.id}` as HomepageVisualOrderItem, order)}
                    />
                    <span className="block font-medium">{visual.title}</span>
                  </span>
                  <span className="mt-1 block text-sm leading-6 text-muted">{describeVisual(visual, metricMap)}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={saveHomepageVisuals}
          disabled={homepageSaving}
          className="mt-4 h-10 rounded bg-bilibili px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {homepageSaving ? "保存中..." : "保存首页展示设置"}
        </button>
      </section>

      <section className="rounded border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">自定义可视化</h2>
            <p className="mt-2 text-sm text-muted">像搭积木一样组合图表：选择图表类型、指标、分组、筛选和时间范围。</p>
          </div>
          {message ? <span className="text-sm text-muted">{message}</span> : null}
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-4">
          <TextField label="图表标题" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} />
          <SelectField
            label="图表类型"
            value={draft.chartType}
            onChange={(chartType) =>
              setDraft({
                ...draft,
                chartType: chartType as CustomVisualConfig["chartType"],
                dataMode: chartType === "line" || chartType === "area" ? draft.dataMode : "current"
              })
            }
            options={CHART_TYPES.map((item) => [item.key, item.label])}
          />
          {draftSupportsHistory ? (
            <SelectField
              label="数据模式"
              value={draft.dataMode}
              onChange={(dataMode) => setDraft({ ...draft, dataMode: dataMode as CustomVisualConfig["dataMode"] })}
              options={[
                ["current", "当前数据聚合"],
                ["history", "历史快照趋势"]
              ]}
            />
          ) : null}
          <SelectField
            label="分组方式"
            value={draft.dimension}
            onChange={(dimension) => setDraft({ ...draft, dimension: dimension as CustomVisualConfig["dimension"] })}
            options={DIMENSIONS.map((item) => [item.key, item.label])}
          />
          <SelectField
            label="聚合方式"
            value={draft.aggregation}
            onChange={(aggregation) => setDraft({ ...draft, aggregation: aggregation as CustomVisualConfig["aggregation"] })}
            options={[
              ["average", "平均值"],
              ["sum", "总和"],
              ["max", "最大值"],
              ["count", "视频数量"]
            ]}
          />
          <SelectField
            label={draft.chartType === "scatter" ? "横轴指标" : "主指标"}
            value={draft.metricKey}
            onChange={(metricKey) => setDraft({ ...draft, metricKey })}
            options={metricDefinitions.map((metric) => [metric.key, metric.label])}
          />
          <SelectField
            label="纵轴指标"
            value={draft.secondaryMetricKey}
            onChange={(secondaryMetricKey) => setDraft({ ...draft, secondaryMetricKey })}
            options={metricDefinitions.map((metric) => [metric.key, metric.label])}
          />
          <SelectField
            label="筛选"
            value={draft.filterField}
            onChange={(filterField) => setDraft({ ...draft, filterField: filterField as CustomVisualConfig["filterField"] })}
            options={FILTERS.map((item) => [item.key, item.label])}
          />
          <TextField label="筛选关键词" value={draft.filterValue} onChange={(filterValue) => setDraft({ ...draft, filterValue })} />
          <NumberField label="最近 N 天" value={draft.daysBack} onChange={(daysBack) => setDraft({ ...draft, daysBack })} placeholder="0 表示全部" />
          <NumberField label="最多显示" value={draft.limit} onChange={(limit) => setDraft({ ...draft, limit })} />
          <SelectField
            label="排序"
            value={draft.sortDirection}
            onChange={(sortDirection) => setDraft({ ...draft, sortDirection: sortDirection as CustomVisualConfig["sortDirection"] })}
            options={[
              ["desc", "从高到低"],
              ["asc", "从低到高"],
              ["timeDesc", "时间从新到旧"],
              ["timeAsc", "时间从旧到新"]
            ]}
          />
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={submitDraft}
              disabled={saving}
              className="h-10 rounded bg-bilibili px-4 text-sm font-medium text-white disabled:opacity-50"
            >
              {editingId ? "保存图表" : "添加图表"}
            </button>
            {editingId ? (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft(createDefaultVisual(metricDefinitions));
                }}
                className="h-10 rounded border border-line px-3 text-sm text-muted"
              >
                取消
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {visuals.length === 0 ? null : (
        <section className="grid gap-5 xl:grid-cols-2">
          {visuals.map((visual, index) => (
            <section key={visual.id} className="rounded border border-line bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{visual.title}</h2>
                  <p className="mt-1 text-xs text-muted">{describeVisual(visual, metricMap)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => moveVisual(visual.id, -1)}
                    disabled={saving || index === 0}
                    className="text-sm text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    上移
                  </button>
                  <button
                    type="button"
                    onClick={() => moveVisual(visual.id, 1)}
                    disabled={saving || index === visuals.length - 1}
                    className="text-sm text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    下移
                  </button>
                  <button type="button" onClick={() => editVisual(visual)} className="text-sm text-muted hover:text-ink">
                    编辑
                  </button>
                  <button type="button" onClick={() => deleteVisual(visual.id)} className="text-sm text-muted hover:text-coral">
                    删除
                  </button>
                </div>
              </div>
              <div className="mt-4 h-80">
                <CustomVisualChart visual={visual} videos={videos} metricMap={metricMap} />
              </div>
            </section>
          ))}
        </section>
      )}
    </section>
  );
}

export function CustomVisualGrid({
  visuals,
  videos,
  metricDefinitions
}: {
  visuals: CustomVisualConfig[];
  videos: VisualVideo[];
  metricDefinitions: MetricDefinition[];
}) {
  const metricMap = useMemo(() => new Map(metricDefinitions.map((metric) => [metric.key, metric])), [metricDefinitions]);
  if (visuals.length === 0) return null;

  return (
    <section className="grid gap-5 xl:grid-cols-2">
      {visuals.map((visual) => (
        <CustomVisualCard key={visual.id} visual={visual} videos={videos} metricMap={metricMap} />
      ))}
    </section>
  );
}

export function CustomVisualCard({
  visual,
  videos,
  metricMap
}: {
  visual: CustomVisualConfig;
  videos: VisualVideo[];
  metricMap: Map<string, MetricDefinition>;
}) {
  return (
    <section className="rounded border border-line bg-white p-5">
      <h2 className="font-semibold">{visual.title}</h2>
      <p className="mt-1 text-xs text-muted">{describeVisual(visual, metricMap)}</p>
      <div className="mt-4 h-80">
        <CustomVisualChart visual={visual} videos={videos} metricMap={metricMap} />
      </div>
    </section>
  );
}

export function CustomVisualHomeCard({
  visual,
  videos,
  metricDefinitions
}: {
  visual: CustomVisualConfig;
  videos: VisualVideo[];
  metricDefinitions: MetricDefinition[];
}) {
  const metricMap = useMemo(() => new Map(metricDefinitions.map((metric) => [metric.key, metric])), [metricDefinitions]);
  return <CustomVisualCard visual={visual} videos={videos} metricMap={metricMap} />;
}

export function CustomVisualChart({
  visual,
  videos,
  metricMap
}: {
  visual: CustomVisualConfig;
  videos: VisualVideo[];
  metricMap: Map<string, MetricDefinition>;
}) {
  const metric = metricMap.get(visual.metricKey);
  const secondaryMetric = metricMap.get(visual.secondaryMetricKey);

  if (visual.dataMode === "history" && (visual.chartType === "line" || visual.chartType === "area")) {
    const historyData = buildHistoryVisualData(visual, videos);
    if (historyData.rows.length === 0 || historyData.series.length === 0) {
      return <div className="flex h-full items-center justify-center text-sm text-muted">没有符合条件的历史快照。</div>;
    }
    return <HistoryTrendChart chartType={visual.chartType} data={historyData.rows} series={historyData.series} metric={metric} />;
  }

  const data = buildVisualData(visual, videos);

  if (data.length === 0) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">没有符合条件的数据。</div>;
  }

  if (visual.chartType === "table") {
    return (
      <div className="h-full overflow-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead className="bg-paper text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">分组</th>
              <th className="px-3 py-2 font-medium">{visual.aggregation === "count" ? "视频数量" : metric?.label}</th>
              <th className="px-3 py-2 font-medium">样本</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.name} className="border-t border-line">
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2">{formatMetric(row.value, metric)}</td>
                <td className="px-3 py-2">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (visual.chartType === "scatter") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 24, bottom: 20, left: 20 }}>
          <CartesianGrid stroke="#e8edf3" />
          <XAxis type="number" dataKey="x" name={metric?.label} tickFormatter={(value) => formatMetric(Number(value), metric)} tick={{ fontSize: 12 }} />
          <YAxis type="number" dataKey="y" name={secondaryMetric?.label} tickFormatter={(value) => formatMetric(Number(value), secondaryMetric)} tick={{ fontSize: 12 }} />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0]?.payload as { name?: string; x?: number; y?: number };
              return (
                <div className="max-w-xs rounded border border-line bg-white px-3 py-2 text-sm shadow-sm">
                  <p className="mb-2 font-medium text-ink">{row.name ?? "未命名视频"}</p>
                  <p className="text-muted">
                    {metric?.label ?? "横轴"}：<span className="font-medium text-ink">{formatMetric(Number(row.x ?? 0), metric)}</span>
                  </p>
                  <p className="mt-1 text-muted">
                    {secondaryMetric?.label ?? "纵轴"}：<span className="font-medium text-ink">{formatMetric(Number(row.y ?? 0), secondaryMetric)}</span>
                  </p>
                </div>
              );
            }}
          />
          <Scatter data={data} fill="#00a1d6" name="视频" />
        </ScatterChart>
      </ResponsiveContainer>
    );
  }

  if (visual.chartType === "line" || visual.chartType === "area") {
    return <CurrentTrendChart chartType={visual.chartType} data={data} metric={metric} />;
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 20 }}>
        <CartesianGrid stroke="#e8edf3" horizontal={false} />
        <XAxis type="number" tickFormatter={(value) => formatMetric(Number(value), metric)} tick={{ fontSize: 12 }} />
        <YAxis dataKey="name" type="category" width={104} tickFormatter={(value) => shortText(String(value))} tick={{ fontSize: 12 }} />
        <Tooltip formatter={(value) => formatMetric(Number(value), metric)} labelFormatter={(label) => String(label)} />
        <Bar dataKey="value" name={metric?.label ?? "指标"} fill="#00a1d6" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function CurrentTrendChart({ chartType, data, metric }: { chartType: "line" | "area"; data: Array<{ name: string; value: number; count: number }>; metric?: MetricDefinition }) {
  const Chart = chartType === "area" ? AreaChart : LineChart;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <Chart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
        <CartesianGrid stroke="#e8edf3" vertical={false} />
        <XAxis dataKey="name" tickFormatter={(value) => shortText(String(value))} tick={{ fontSize: 12 }} />
        <YAxis tickFormatter={(value) => formatMetric(Number(value), metric)} tick={{ fontSize: 12 }} width={56} />
        <Tooltip formatter={(value) => formatMetric(Number(value), metric)} labelFormatter={(label) => String(label)} />
        {chartType === "area" ? (
          <Area type="monotone" dataKey="value" name={metric?.label ?? "指标"} stroke="#00a1d6" fill="#00a1d6" fillOpacity={0.16} strokeWidth={2} />
        ) : (
          <Line type="monotone" dataKey="value" name={metric?.label ?? "指标"} stroke="#00a1d6" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        )}
      </Chart>
    </ResponsiveContainer>
  );
}

function HistoryTrendChart({
  chartType,
  data,
  series,
  metric
}: {
  chartType: "line" | "area";
  data: Array<Record<string, number | string | null>>;
  series: Array<{ key: string; name: string }>;
  metric?: MetricDefinition;
}) {
  const Chart = chartType === "area" ? AreaChart : LineChart;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <Chart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
        <CartesianGrid stroke="#e8edf3" vertical={false} />
        <XAxis dataKey="time" minTickGap={28} tick={{ fontSize: 12 }} />
        <YAxis tickFormatter={(value) => formatMetric(Number(value), metric)} tick={{ fontSize: 12 }} width={56} />
        <Tooltip content={<HistoryTooltip series={series} metric={metric} />} />
        <Legend formatter={(value) => series.find((item) => item.key === value)?.name ?? value} />
        {series.map((item, index) =>
          chartType === "area" ? (
            <Area
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.name}
              stroke={SERIES_COLORS[index % SERIES_COLORS.length]}
              fill={SERIES_COLORS[index % SERIES_COLORS.length]}
              fillOpacity={0.12}
              strokeWidth={2}
              connectNulls
            />
          ) : (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.name}
              stroke={SERIES_COLORS[index % SERIES_COLORS.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
            />
          )
        )}
      </Chart>
    </ResponsiveContainer>
  );
}

function HistoryTooltip({
  active,
  payload,
  label,
  series,
  metric
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; value?: number }>;
  label?: string;
  series: Array<{ key: string; name: string }>;
  metric?: MetricDefinition;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="max-w-xs rounded border border-line bg-white px-3 py-2 text-sm shadow-sm">
      <p className="mb-2 font-medium text-ink">{label}</p>
      <div className="space-y-1">
        {payload
          .filter((item) => item.value !== null && item.value !== undefined)
          .map((item) => (
            <p key={String(item.dataKey)} className="text-muted">
              {series.find((seriesItem) => seriesItem.key === item.dataKey)?.name ?? item.dataKey}：
              <span className="font-medium text-ink">{formatMetric(Number(item.value), metric)}</span>
            </p>
          ))}
      </div>
    </div>
  );
}

function buildVisualData(visual: CustomVisualConfig, videos: VisualVideo[]) {
  const filtered = filterVideos(visual, videos);
  if (visual.chartType === "scatter") {
    return filtered
      .map((video) => ({
        name: video.title,
        x: safeMetric(video, visual.metricKey),
        y: safeMetric(video, visual.secondaryMetricKey),
        value: safeMetric(video, visual.secondaryMetricKey),
        count: 1,
        timestamp: publishedTimestamp(video)
      }))
      .filter((row) => Number.isFinite(row.x) && Number.isFinite(row.y))
      .sort((a, b) => compareVisualRows(a, b, visual, "y"))
      .slice(0, visual.limit);
  }

  const groups = new Map<string, { values: number[]; timestamps: number[] }>();
  for (const video of filtered) {
    const entries = dimensionEntries(video, visual);
    const value = visual.aggregation === "count" ? 1 : safeMetric(video, visual.metricKey);
    for (const entry of entries) {
      const bucket = groups.get(entry.name) ?? { values: [], timestamps: [] };
      bucket.values.push(value);
      bucket.timestamps.push(entry.timestamp);
      groups.set(entry.name, bucket);
    }
  }

  return Array.from(groups.entries())
    .map(([name, bucket]) => ({
      name,
      value: aggregate(bucket.values, visual.aggregation),
      count: bucket.values.length,
      timestamp: Math.max(...bucket.timestamps)
    }))
    .sort((a, b) => compareVisualRows(a, b, visual))
    .slice(0, visual.limit);
}

function buildHistoryVisualData(visual: CustomVisualConfig, videos: VisualVideo[]) {
  const filtered = filterVideos(visual, videos, { ignoreDaysBack: true });
  const cutoff = visual.daysBack > 0 ? Date.now() - visual.daysBack * 24 * 3600000 : null;
  const bucketValues = new Map<number, Map<string, number[]>>();
  const seriesTotals = new Map<string, number>();

  for (const video of filtered) {
    const seriesNames = dimensionValues(video, visual, { fullVideoTitle: true });
    for (const snapshot of video.snapshots) {
      const snapshotTime = new Date(snapshot.recordedAt).getTime();
      if (cutoff && snapshotTime < cutoff) continue;
      const bucket = Math.floor(snapshotTime / 3600000) * 3600000;
      const value = visual.aggregation === "count" ? 1 : safeSnapshotMetric(snapshot, visual.metricKey);
      const bucketMap = bucketValues.get(bucket) ?? new Map<string, number[]>();
      for (const seriesName of seriesNames) {
        bucketMap.set(seriesName, [...(bucketMap.get(seriesName) ?? []), value]);
        seriesTotals.set(seriesName, (seriesTotals.get(seriesName) ?? 0) + value);
      }
      bucketValues.set(bucket, bucketMap);
    }
  }

  const selectedSeries = Array.from(seriesTotals.entries())
    .sort((a, b) => (visual.sortDirection === "asc" ? a[1] - b[1] : b[1] - a[1]))
    .slice(0, visual.limit)
    .map(([name], index) => ({ key: `series_${index}`, name }));
  const seriesKeyMap = new Map(selectedSeries.map((item) => [item.name, item.key]));

  const rows = Array.from(bucketValues.entries())
    .sort(([a], [b]) => (visual.sortDirection === "timeDesc" ? b - a : a - b))
    .map(([bucket, values]) => {
      const row: Record<string, number | string | null> = {
        time: formatHistoryTime(bucket),
        timestamp: bucket
      };
      for (const series of selectedSeries) {
        const rawValues = values.get(series.name) ?? [];
        row[series.key] = rawValues.length ? aggregate(rawValues, visual.aggregation) : null;
      }
      return row;
    })
    .filter((row) => selectedSeries.some((series) => row[series.key] !== null));

  return { rows, series: selectedSeries.filter((series) => seriesKeyMap.has(series.name)) };
}

function filterVideos(visual: CustomVisualConfig, videos: VisualVideo[], options?: { ignoreDaysBack?: boolean }) {
  const keyword = visual.filterValue.trim().toLowerCase();
  const cutoff = !options?.ignoreDaysBack && visual.daysBack > 0 ? Date.now() - visual.daysBack * 24 * 3600000 : null;
  return videos.filter((video) => {
    if (cutoff && (!video.publishedAt || new Date(video.publishedAt).getTime() < cutoff)) return false;
    if (visual.dimension === "filterMatch") return true;
    if (visual.filterField === "none" || !keyword) return true;
    return videoMatchesFilter(video, visual);
  });
}

function fieldValue(video: VisualVideo, field: CustomVisualConfig["filterField"]) {
  if (field === "none") return "";
  if (field === "contentGroup") return video.groups.map((group) => group.name).join(" ");
  return String(video[field] ?? "");
}

function dimensionValues(video: VisualVideo, visual: CustomVisualConfig, options?: { fullVideoTitle?: boolean }) {
  return dimensionEntries(video, visual, options).map((entry) => entry.name);
}

function dimensionEntries(video: VisualVideo, visual: CustomVisualConfig, options?: { fullVideoTitle?: boolean }) {
  const timestamp = publishedTimestamp(video);
  const dimension = visual.dimension;
  if (dimension === "video") return [{ name: options?.fullVideoTitle ? video.title : shortText(video.title), timestamp }];
  if (dimension === "filterMatch") {
    if (visual.filterField === "none" || !visual.filterValue.trim()) return [{ name: "全部视频", timestamp }];
    return [{ name: videoMatchesFilter(video, visual) ? "符合筛选" : "不符合筛选", timestamp }];
  }
  if (dimension === "publishedDate") {
    const date = video.publishedAt ? new Date(video.publishedAt) : null;
    const dayTimestamp = date ? new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() : Number.NEGATIVE_INFINITY;
    return [{ name: video.publishedAt ? formatDate(video.publishedAt).slice(0, 5) : "未填写", timestamp: dayTimestamp }];
  }
  if (dimension === "contentGroup") {
    return video.groups.length ? video.groups.map((group) => ({ name: group.name, timestamp })) : [{ name: "未分组", timestamp }];
  }
  return [{ name: String(video[dimension] ?? "未填写") || "未填写", timestamp }];
}

function videoMatchesFilter(video: VisualVideo, visual: CustomVisualConfig) {
  const keyword = visual.filterValue.trim().toLowerCase();
  if (visual.filterField === "none" || !keyword) return true;
  if (visual.filterField === "contentGroup") return video.groups.some((group) => group.name.toLowerCase().includes(keyword));
  return fieldValue(video, visual.filterField).toLowerCase().includes(keyword);
}

function publishedTimestamp(video: VisualVideo) {
  return video.publishedAt ? new Date(video.publishedAt).getTime() : Number.NEGATIVE_INFINITY;
}

function compareVisualRows(
  a: { value?: number; y?: number; timestamp?: number },
  b: { value?: number; y?: number; timestamp?: number },
  visual: CustomVisualConfig,
  metricKey: "value" | "y" = "value"
) {
  if (visual.sortDirection === "timeAsc") return (a.timestamp ?? Number.NEGATIVE_INFINITY) - (b.timestamp ?? Number.NEGATIVE_INFINITY);
  if (visual.sortDirection === "timeDesc") return (b.timestamp ?? Number.NEGATIVE_INFINITY) - (a.timestamp ?? Number.NEGATIVE_INFINITY);
  const left = metricKey === "y" ? (a.y ?? 0) : (a.value ?? 0);
  const right = metricKey === "y" ? (b.y ?? 0) : (b.value ?? 0);
  return visual.sortDirection === "asc" ? left - right : right - left;
}

function safeMetric(video: VisualVideo, key: MetricKey) {
  const value = video.metrics[key];
  return Number.isFinite(value) ? Number(value) : 0;
}

function safeSnapshotMetric(snapshot: VisualVideo["snapshots"][number], key: MetricKey) {
  const value = snapshot.metrics[key];
  return Number.isFinite(value) ? Number(value) : 0;
}

function aggregate(values: number[], aggregation: CustomVisualConfig["aggregation"]) {
  if (aggregation === "count") return values.length;
  if (values.length === 0) return 0;
  if (aggregation === "sum") return values.reduce((sum, value) => sum + value, 0);
  if (aggregation === "max") return Math.max(...values);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatMetric(value: number | null, metric?: MetricDefinition) {
  return metric?.type === "percent" ? formatPercent(value) : formatNumber(value === null ? null : Math.round(value * 100) / 100);
}

function describeVisual(visual: CustomVisualConfig, metricMap: Map<string, MetricDefinition>) {
  const metric = metricMap.get(visual.metricKey)?.label ?? visual.metricKey;
  const dimension = DIMENSIONS.find((item) => item.key === visual.dimension)?.label ?? visual.dimension;
  const range = visual.daysBack > 0 ? `最近 ${visual.daysBack} 天` : "全部时间";
  const mode = visual.dataMode === "history" ? "历史快照趋势" : "当前数据聚合";
  return `${mode} · ${range} · 按${dimension} · ${visual.aggregation === "count" ? "视频数量" : metric}`;
}

function createDefaultVisual(metrics: MetricDefinition[]): CustomVisualConfig {
  return {
    id: "draft",
    title: "自定义图表",
    chartType: "bar",
    dataMode: "current",
    dimension: "status",
    metricKey: metrics[0]?.key ?? "views",
    secondaryMetricKey: metrics[1]?.key ?? "interactions",
    aggregation: "average",
    filterField: "none",
    filterValue: "",
    daysBack: 0,
    limit: 10,
    sortDirection: "desc"
  };
}

function normalizeHomepageOrder(order: HomepageVisualOrderItem[], homepageVisuals: HomepageVisualKey[], homepageCustomVisualIds: string[]) {
  const valid = new Set<HomepageVisualOrderItem>([
    ...homepageVisuals.map((key) => `preset:${key}` as HomepageVisualOrderItem),
    ...homepageCustomVisualIds.map((id) => `custom:${id}` as HomepageVisualOrderItem)
  ]);
  const cleaned = order.filter((item) => valid.has(item));
  const missing = [...valid].filter((item) => !cleaned.includes(item));
  return [...cleaned, ...missing];
}

function homepageOrderNumber(order: HomepageVisualOrderItem[], item: HomepageVisualOrderItem) {
  const index = order.indexOf(item);
  return index >= 0 ? index + 1 : null;
}

function HomepageOrderBadge({ order, total, onChange }: { order: number | null; total: number; onChange: (order: number) => void }) {
  if (!order) {
    return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-xs text-muted">-</span>;
  }
  return (
    <label className="flex shrink-0 items-center gap-1 text-xs text-muted" onClick={(event) => event.stopPropagation()}>
      <span className="sr-only">首页顺序</span>
      <input
        type="number"
        min="1"
        max={Math.max(1, total)}
        value={order}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 w-12 rounded border border-bilibili bg-bilibili/10 text-center text-sm font-semibold text-bilibili outline-none focus:border-bilibili"
      />
    </label>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-10 w-full rounded border border-line px-3 outline-none focus:border-bilibili" />
    </label>
  );
}

function NumberField({ label, value, placeholder, onChange }: { label: string; value: number; placeholder?: string; onChange: (value: number) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        type="number"
        min="0"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 h-10 w-full rounded border border-line px-3 outline-none focus:border-bilibili"
      />
    </label>
  );
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: Array<readonly [string, string]>; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-10 w-full rounded border border-line bg-white px-3 outline-none focus:border-bilibili">
        {options.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function shortText(value: string) {
  return value.length > 14 ? `${value.slice(0, 14)}...` : value;
}

function formatHistoryTime(timestamp: number) {
  const date = new Date(timestamp);
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:00`;
}
