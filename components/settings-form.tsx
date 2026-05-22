"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { CustomMetricDefinition, DashboardConfig, MetricDefinition, MetricKey, StatusRules } from "@/lib/settings";

export default function SettingsForm({ config, metrics }: { config: DashboardConfig; metrics: MetricDefinition[] }) {
  const router = useRouter();
  const [listMetrics, setListMetrics] = useState<MetricKey[]>(config.listMetrics);
  const [detailMetrics, setDetailMetrics] = useState<MetricKey[]>(config.detailMetrics);
  const [customMetrics, setCustomMetrics] = useState<CustomMetricDefinition[]>(config.customMetrics);
  const [disabledMetricKeys, setDisabledMetricKeys] = useState<MetricKey[]>(config.disabledMetricKeys);
  const [customVisuals] = useState(config.customVisuals);
  const [statusRules, setStatusRules] = useState(config.statusRules);
  const [refreshConcurrency, setRefreshConcurrency] = useState(config.refreshConcurrency);
  const [refreshBatchDelayMs, setRefreshBatchDelayMs] = useState(config.refreshBatchDelayMs);
  const [followerMonitorSpaceUrl, setFollowerMonitorSpaceUrl] = useState(config.followerMonitorSpaceUrl ?? "");
  const [bilibiliCookie, setBilibiliCookie] = useState(config.bilibiliCookie ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const allMetrics = mergeMetrics(metrics, customMetrics, disabledMetricKeys);

  function updateRule<Key extends keyof StatusRules>(key: Key, values: Partial<StatusRules[Key]>) {
    setStatusRules((current) => ({
      ...current,
      [key]: { ...current[key], ...values }
    }));
  }

  function addCustomMetric() {
    const key = `custom_${Date.now()}`;
    const metric: CustomMetricDefinition = {
      key,
      label: "自定义变量",
      type: "number",
      description: "自定义计算变量。",
      formula: "likes + comments + favorites",
      expression: "likes + comments + favorites",
      custom: true
    };
    setCustomMetrics((current) => [...current, metric]);
    setDetailMetrics((current) => [...current, key]);
  }

  function updateCustomMetric(key: string, values: Partial<CustomMetricDefinition>) {
    setCustomMetrics((current) =>
      current.map((metric) =>
        metric.key === key
          ? {
              ...metric,
              ...values,
              expression: values.expression ?? values.formula ?? metric.expression,
              formula: values.formula ?? values.expression ?? metric.formula
            }
          : metric
      )
    );
  }

  function removeCustomMetric(key: string) {
    setCustomMetrics((current) => current.filter((metric) => metric.key !== key));
    setListMetrics((current) => current.filter((item) => item !== key));
    setDetailMetrics((current) => current.filter((item) => item !== key));
  }

  function removeMetric(metric: MetricDefinition) {
    if (metric.custom) {
      removeCustomMetric(metric.key);
      return;
    }
    setDisabledMetricKeys((current) => (current.includes(metric.key) ? current : [...current, metric.key]));
    setListMetrics((current) => current.filter((item) => item !== metric.key));
    setDetailMetrics((current) => current.filter((item) => item !== metric.key));
  }

  function restoreBuiltInMetrics() {
    setDisabledMetricKeys([]);
  }

  async function save() {
    setSaving(true);
    setMessage("");
    const response = await fetch("/api/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        listMetrics,
        detailMetrics,
        homepageVisuals: config.homepageVisuals,
        homepageCustomVisualIds: config.homepageCustomVisualIds,
        homepageVisualOrder: config.homepageVisualOrder,
        customMetrics,
        disabledMetricKeys,
        customVisuals,
        statusRules,
        refreshConcurrency,
        refreshBatchDelayMs,
        followerMonitorSpaceUrl,
        bilibiliCookie
      })
    });
    const payload = await response.json();
    setSaving(false);
    if (!response.ok) {
      setMessage(payload.error ?? "保存失败");
      return;
    }
    setMessage("设置已保存。总览、详情和状态判断会使用新的配置。");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">显示哪些数据变量</h2>
        <p className="mt-2 text-sm text-muted">左侧控制总览列表，右侧控制视频详情页的重点指标卡片。</p>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <MetricChecklist title="总览列表变量" selected={listMetrics} onChange={setListMetrics} metrics={allMetrics} />
          <MetricChecklist title="详情页重点变量" selected={detailMetrics} onChange={setDetailMetrics} metrics={allMetrics} />
        </div>
      </section>

      <section className="rounded border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">自定义变量和计算方法</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              公式支持变量名、数字、加减乘除和括号。例如：<code className="rounded bg-paper px-1">interactions / views</code>，
              或 <code className="rounded bg-paper px-1">(likes + favorites) / views</code>。除以 0 会自动返回 0。
            </p>
          </div>
          <button type="button" onClick={addCustomMetric} className="inline-flex h-9 items-center rounded bg-bilibili px-3 text-sm font-medium text-white">
            新增变量
          </button>
        </div>
        <div className="mt-4 space-y-4">
          {customMetrics.length === 0 ? <p className="rounded border border-dashed border-line p-4 text-sm text-muted">还没有自定义变量。</p> : null}
          {customMetrics.map((metric) => (
            <div key={metric.key} className="rounded border border-line p-4">
              <div className="grid gap-3 md:grid-cols-[1fr_1fr_130px_auto]">
                <TextField label="变量名称" value={metric.label} onChange={(value) => updateCustomMetric(metric.key, { label: value })} />
                <TextField
                  label="计算公式"
                  value={metric.expression}
                  onChange={(value) => updateCustomMetric(metric.key, { expression: value, formula: value })}
                  placeholder="例如 interactions / views"
                />
                <label className="block">
                  <span className="text-sm font-medium">显示格式</span>
                  <select
                    value={metric.type}
                    onChange={(event) => updateCustomMetric(metric.key, { type: event.target.value === "percent" ? "percent" : "number" })}
                    className="mt-2 h-10 w-full rounded border border-line bg-white px-3 outline-none focus:border-bilibili"
                  >
                    <option value="number">数字</option>
                    <option value="percent">百分比</option>
                  </select>
                </label>
                <button type="button" onClick={() => removeCustomMetric(metric.key)} className="mt-7 h-10 rounded border border-line px-3 text-sm text-muted hover:text-coral">
                  删除
                </button>
              </div>
              <TextField
                label="说明"
                value={metric.description}
                onChange={(value) => updateCustomMetric(metric.key, { description: value })}
                placeholder="这个变量用来衡量什么"
              />
              <p className="mt-2 text-xs text-muted">内部变量名：{metric.key}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">自定义每一种状态</h2>
        <p className="mt-2 text-sm text-muted">系统会按从上到下的优先级判断状态。关闭某个状态后，视频不会再自动命中它。</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <StatusRuleCard
            title="爆款"
            description="优先级最高。满足任意一个播放量条件就会标记为爆款。"
            enabled={statusRules.hot.enabled}
            onEnabledChange={(enabled) => updateRule("hot", { enabled })}
          >
            <NumberField label="绝对播放量达到" value={statusRules.hot.absoluteViews} onChange={(value) => updateRule("hot", { absoluteViews: value })} suffix="播放" />
            <NumberField
              label="播放量达到近30条均值"
              value={statusRules.hot.averageViewsMultiplier}
              onChange={(value) => updateRule("hot", { averageViewsMultiplier: value })}
              suffix="倍"
            />
            <NumberField
              label="24小时播放达到近30条均值"
              value={statusRules.hot.views24hMultiplier}
              onChange={(value) => updateRule("hot", { views24hMultiplier: value })}
              suffix="倍"
            />
          </StatusRuleCard>

          <StatusRuleCard
            title="快速增长"
            description="适合识别早期突然起量的视频。"
            enabled={statusRules.fastGrowth.enabled}
            onEnabledChange={(enabled) => updateRule("fastGrowth", { enabled })}
          >
            <NumberField label="发布后观察窗口" value={statusRules.fastGrowth.hours} onChange={(value) => updateRule("fastGrowth", { hours: value })} suffix="小时内" />
            <NumberField
              label="每小时增长达到近30条均值的 1 /"
              value={statusRules.fastGrowth.hourlyAverageDivisor}
              onChange={(value) => updateRule("fastGrowth", { hourlyAverageDivisor: value })}
              suffix="份"
            />
          </StatusRuleCard>

          <StatusRuleCard
            title="开局偏弱"
            description="用于提醒刚发布但播放低于账号常规水平的视频。"
            enabled={statusRules.weakStart.enabled}
            onEnabledChange={(enabled) => updateRule("weakStart", { enabled })}
          >
            <NumberField label="发布后观察窗口" value={statusRules.weakStart.hours} onChange={(value) => updateRule("weakStart", { hours: value })} suffix="小时内" />
            <NumberField
              label="播放低于账号中位数"
              value={statusRules.weakStart.medianRatio}
              onChange={(value) => updateRule("weakStart", { medianRatio: value })}
              suffix="比例"
            />
          </StatusRuleCard>

          <StatusRuleCard
            title="长尾增长"
            description="用于识别发布较久后仍有新增播放的视频。"
            enabled={statusRules.longTail.enabled}
            onEnabledChange={(enabled) => updateRule("longTail", { enabled })}
          >
            <NumberField label="发布超过" value={statusRules.longTail.afterHours} onChange={(value) => updateRule("longTail", { afterHours: value })} suffix="小时后" />
            <NumberField
              label="每小时至少增长"
              value={statusRules.longTail.minHourlyViewGrowth}
              onChange={(value) => updateRule("longTail", { minHourlyViewGrowth: value })}
              suffix="播放"
            />
          </StatusRuleCard>

          <StatusRuleCard
            title="潜力视频"
            description="用于识别播放未必爆，但互动质量明显较好的视频。"
            enabled={statusRules.potential.enabled}
            onEnabledChange={(enabled) => updateRule("potential", { enabled })}
          >
            <NumberField
              label="互动率达到"
              value={statusRules.potential.interactionRate}
              onChange={(value) => updateRule("potential", { interactionRate: value })}
              suffix="比例"
            />
            <NumberField
              label="或达到近30条互动率均值"
              value={statusRules.potential.averageInteractionMultiplier}
              onChange={(value) => updateRule("potential", { averageInteractionMultiplier: value })}
              suffix="倍"
            />
          </StatusRuleCard>

          <StatusRuleCard
            title="表现低于预期"
            description="用于识别发布一段时间后，播放仍明显低于账号均值的视频。"
            enabled={statusRules.lowPerformance.enabled}
            onEnabledChange={(enabled) => updateRule("lowPerformance", { enabled })}
          >
            <NumberField
              label="发布超过"
              value={statusRules.lowPerformance.afterHours}
              onChange={(value) => updateRule("lowPerformance", { afterHours: value })}
              suffix="小时后"
            />
            <NumberField
              label="播放低于近30条均值"
              value={statusRules.lowPerformance.averageViewsRatio}
              onChange={(value) => updateRule("lowPerformance", { averageViewsRatio: value })}
              suffix="比例"
            />
          </StatusRuleCard>

          <div className="rounded border border-line bg-paper p-4 text-sm text-muted">
            <h3 className="font-medium text-ink">正常</h3>
            <p className="mt-2 leading-6">当上面所有启用的规则都没有命中时，视频会自动保持“正常”状态。</p>
          </div>
        </div>
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">粉丝量监视账号</h2>
        <p className="mt-2 text-sm text-muted">填写要在首页顶部监视的 B站空间链接。保存后回到首页刷新粉丝数即可看到头像、昵称和粉丝变化。</p>
        <TextField
          label="B站空间链接"
          value={followerMonitorSpaceUrl}
          onChange={setFollowerMonitorSpaceUrl}
          placeholder="https://space.bilibili.com/1140672573"
        />
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">B站访问辅助 Cookie</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          如果空间导入出现 412 或请求过于频繁，可以运行项目里的“登录B站获取Cookie.command”，在专用浏览器窗口登录 B站后自动保存 Cookie。也可以手动粘贴 Cookie。它只保存在本机数据库，不会写进代码。
        </p>
        <textarea
          value={bilibiliCookie}
          onChange={(event) => setBilibiliCookie(event.target.value)}
          placeholder="SESSDATA=...; bili_jct=...; DedeUserID=...; buvid3=..."
          className="mt-4 min-h-28 w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-bilibili"
        />
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">一键更新速度</h2>
        <p className="mt-2 text-sm text-muted">并发越高越快，但越容易触发 B站限流。建议先用默认值，失败多时调低。</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <NumberField label="每批同时更新" value={refreshConcurrency} onChange={setRefreshConcurrency} suffix="条视频" />
          <NumberField label="每批之间等待" value={refreshBatchDelayMs} onChange={setRefreshBatchDelayMs} suffix="毫秒" />
        </div>
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">变量计算说明</h2>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">在这里可以删除变量。内置变量删除后只是隐藏，自定义变量删除后会移除。</p>
          {disabledMetricKeys.length ? (
            <button type="button" onClick={restoreBuiltInMetrics} className="h-9 rounded border border-line px-3 text-sm text-muted hover:text-ink">
              恢复内置变量
            </button>
          ) : null}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-paper text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">变量</th>
                <th className="px-3 py-2 font-medium">公式变量名</th>
                <th className="px-3 py-2 font-medium">含义</th>
                <th className="px-3 py-2 font-medium">计算方式</th>
                <th className="px-3 py-2 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {allMetrics.map((metric) => (
                <tr key={metric.key} className="border-t border-line">
                  <td className="px-3 py-2 font-medium">{metric.label}</td>
                  <td className="px-3 py-2 font-mono text-xs text-muted">{metric.key}</td>
                  <td className="px-3 py-2 text-muted">{metric.description}</td>
                  <td className="px-3 py-2">{metric.formula}</td>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => removeMetric(metric)} className="text-sm text-muted hover:text-coral">
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="inline-flex h-10 items-center rounded bg-bilibili px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "保存中..." : "保存设置"}
        </button>
        {message ? <span className="text-sm text-muted">{message}</span> : null}
      </div>
    </div>
  );
}

function MetricChecklist({
  title,
  selected,
  onChange,
  metrics
}: {
  title: string;
  selected: MetricKey[];
  onChange: (keys: MetricKey[]) => void;
  metrics: MetricDefinition[];
}) {
  function toggle(key: MetricKey) {
    onChange(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  }

  return (
    <div className="rounded border border-line p-4">
      <h3 className="font-medium">{title}</h3>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        {metrics.map((metric) => (
          <label key={metric.key} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-paper">
            <input type="checkbox" checked={selected.includes(metric.key)} onChange={() => toggle(metric.key)} />
            <span>{metric.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function mergeMetrics(metrics: MetricDefinition[], customMetrics: CustomMetricDefinition[], disabledMetricKeys: MetricKey[]) {
  const disabled = new Set(disabledMetricKeys);
  const merged = new Map<string, MetricDefinition>();
  for (const metric of metrics) {
    if (!metric.custom && !disabled.has(metric.key)) merged.set(metric.key, metric);
  }
  for (const metric of customMetrics) {
    merged.set(metric.key, metric);
  }
  return Array.from(merged.values());
}

function StatusRuleCard({
  title,
  description,
  enabled,
  onEnabledChange,
  children
}: {
  title: string;
  description: string;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={enabled} onChange={(event) => onEnabledChange(event.target.checked)} />
          启用
        </label>
      </div>
      <div className={`mt-4 grid gap-3 ${enabled ? "" : "opacity-45"}`}>{children}</div>
    </div>
  );
}

function TextField({
  label,
  value,
  placeholder,
  onChange
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="mt-3 block first:mt-0">
      <span className="text-sm font-medium">{label}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 h-10 w-full rounded border border-line px-3 outline-none focus:border-bilibili"
      />
    </label>
  );
}

function NumberField({ label, value, suffix, onChange }: { label: string; value: number; suffix: string; onChange: (value: number) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-2 flex items-center overflow-hidden rounded border border-line bg-white">
        <input
          type="number"
          step="0.01"
          min="0"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-10 min-w-0 flex-1 px-3 outline-none"
        />
        <span className="border-l border-line bg-paper px-3 py-2 text-sm text-muted">{suffix}</span>
      </div>
    </label>
  );
}
