"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  STATUS_CONDITION_METRICS,
  type CustomMetricDefinition,
  type CustomStatusRule,
  type DashboardConfig,
  type MetricDefinition,
  type MetricKey,
  type StatusCondition,
  type StatusConditionOperator,
  type StatusRules
} from "@/lib/settings";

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

  function addStatusRule() {
    const id = `status_${Date.now()}`;
    setStatusRules((current) => ({
      ...current,
      customRules: [
        ...current.customRules,
        {
          id,
          label: "新视频状态",
          enabled: true,
          match: "all",
          conditions: [newStatusCondition()]
        }
      ]
    }));
  }

  function updateStatusRule(id: string, values: Partial<CustomStatusRule>) {
    setStatusRules((current) => ({
      ...current,
      customRules: current.customRules.map((rule) => (rule.id === id ? { ...rule, ...values } : rule))
    }));
  }

  function removeStatusRule(id: string) {
    setStatusRules((current) => ({
      ...current,
      customRules: current.customRules.filter((rule) => rule.id !== id)
    }));
  }

  function moveStatusRule(id: string, direction: -1 | 1) {
    setStatusRules((current) => {
      const index = current.customRules.findIndex((rule) => rule.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.customRules.length) return current;
      const next = [...current.customRules];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, customRules: next };
    });
  }

  function addStatusCondition(ruleId: string) {
    setStatusRules((current) => ({
      ...current,
      customRules: current.customRules.map((rule) =>
        rule.id === ruleId ? { ...rule, conditions: [...rule.conditions, newStatusCondition()] } : rule
      )
    }));
  }

  function updateStatusCondition(ruleId: string, conditionId: string, values: Partial<StatusCondition>) {
    setStatusRules((current) => ({
      ...current,
      customRules: current.customRules.map((rule) =>
        rule.id === ruleId
          ? {
              ...rule,
              conditions: rule.conditions.map((condition) => (condition.id === conditionId ? { ...condition, ...values } : condition))
            }
          : rule
      )
    }));
  }

  function removeStatusCondition(ruleId: string, conditionId: string) {
    setStatusRules((current) => ({
      ...current,
      customRules: current.customRules.map((rule) =>
        rule.id === ruleId
          ? {
              ...rule,
              conditions: rule.conditions.filter((condition) => condition.id !== conditionId)
            }
          : rule
      )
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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">视频状态判断工具</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              从上到下依次判断，先命中的状态会生效。你可以新增任意状态，并用多个条件组合出自己的判断标准。
            </p>
          </div>
          <button type="button" onClick={addStatusRule} className="inline-flex h-9 items-center rounded bg-bilibili px-3 text-sm font-medium text-white">
            新增状态
          </button>
        </div>
        <div className="mt-5 space-y-4">
          {statusRules.customRules.map((rule, index) => (
            <StatusRuleBuilder
              key={rule.id}
              rule={rule}
              index={index}
              isFirst={index === 0}
              isLast={index === statusRules.customRules.length - 1}
              onUpdate={(values) => updateStatusRule(rule.id, values)}
              onRemove={() => removeStatusRule(rule.id)}
              onMove={(direction) => moveStatusRule(rule.id, direction)}
              onAddCondition={() => addStatusCondition(rule.id)}
              onUpdateCondition={(conditionId, values) => updateStatusCondition(rule.id, conditionId, values)}
              onRemoveCondition={(conditionId) => removeStatusCondition(rule.id, conditionId)}
            />
          ))}
          {statusRules.customRules.length === 0 ? <p className="rounded border border-dashed border-line p-4 text-sm text-muted">还没有自定义状态。新增一个状态后就可以配置判断条件。</p> : null}
          <div className="rounded border border-line bg-paper p-4 text-sm text-muted">
            <h3 className="font-medium text-ink">{statusRules.normal.label}</h3>
            <p className="mt-2 leading-6">当上面所有启用的状态都没有命中时，视频会自动保持这个兜底状态。</p>
            <TextField
              label="兜底状态名称"
              value={statusRules.normal.label}
              onChange={(value) => setStatusRules((current) => ({ ...current, normal: { ...current.normal, label: value } }))}
            />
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
          如果空间导入或评论分析提示登录态无效，可以运行项目里的“登录B站获取Cookie.command”，在专用浏览器窗口登录 B站后自动保存 Cookie。也可以手动粘贴 Cookie。它只保存在本机数据库，不会写进代码。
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

function StatusRuleBuilder({
  rule,
  index,
  isFirst,
  isLast,
  onUpdate,
  onRemove,
  onMove,
  onAddCondition,
  onUpdateCondition,
  onRemoveCondition
}: {
  rule: CustomStatusRule;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  onUpdate: (values: Partial<CustomStatusRule>) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
  onAddCondition: () => void;
  onUpdateCondition: (conditionId: string, values: Partial<StatusCondition>) => void;
  onRemoveCondition: (conditionId: string) => void;
}) {
  return (
    <div className="rounded border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs text-muted">优先级 {index + 1}</div>
          <h3 className="mt-1 font-medium">{rule.label}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2 text-muted">
            <input type="checkbox" checked={rule.enabled} onChange={(event) => onUpdate({ enabled: event.target.checked })} />
            启用
          </label>
          <button type="button" disabled={isFirst} onClick={() => onMove(-1)} className="h-8 rounded border border-line px-2 text-muted disabled:opacity-40">
            上移
          </button>
          <button type="button" disabled={isLast} onClick={() => onMove(1)} className="h-8 rounded border border-line px-2 text-muted disabled:opacity-40">
            下移
          </button>
          <button type="button" onClick={onRemove} className="h-8 rounded border border-line px-2 text-muted hover:text-coral">
            删除
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_180px]">
        <TextField label="状态名称" value={rule.label} onChange={(label) => onUpdate({ label })} />
        <label className="mt-3 block first:mt-0">
          <span className="text-sm font-medium">条件关系</span>
          <select
            value={rule.match}
            onChange={(event) => onUpdate({ match: event.target.value === "any" ? "any" : "all" })}
            className="mt-2 h-10 w-full rounded border border-line bg-white px-3 outline-none focus:border-bilibili"
          >
            <option value="all">全部条件满足</option>
            <option value="any">任一条件满足</option>
          </select>
        </label>
      </div>

      <div className={`mt-4 space-y-3 ${rule.enabled ? "" : "opacity-45"}`}>
        {rule.conditions.map((condition) => (
          <StatusConditionRow
            key={condition.id}
            condition={condition}
            canRemove={rule.conditions.length > 1}
            onUpdate={(values) => onUpdateCondition(condition.id, values)}
            onRemove={() => onRemoveCondition(condition.id)}
          />
        ))}
      </div>
      <button type="button" onClick={onAddCondition} className="mt-3 h-9 rounded border border-line px-3 text-sm text-muted hover:text-ink">
        添加条件
      </button>
    </div>
  );
}

function StatusConditionRow({
  condition,
  canRemove,
  onUpdate,
  onRemove
}: {
  condition: StatusCondition;
  canRemove: boolean;
  onUpdate: (values: Partial<StatusCondition>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="grid gap-2 rounded border border-line bg-white p-3 md:grid-cols-[1fr_96px_128px_1fr_120px_auto]">
      <SelectField label="指标" value={condition.metric} onChange={(metric) => onUpdate({ metric })} options={STATUS_CONDITION_METRICS} />
      <SelectField
        label="关系"
        value={condition.operator}
        onChange={(operator) => onUpdate({ operator: operator as StatusConditionOperator })}
        options={STATUS_OPERATOR_OPTIONS}
      />
      <SelectField
        label="比较对象"
        value={condition.targetType}
        onChange={(targetType) => onUpdate({ targetType: targetType === "metric" ? "metric" : "number" })}
        options={[
          { key: "number", label: "固定数值" },
          { key: "metric", label: "另一指标" }
        ]}
      />
      {condition.targetType === "metric" ? (
        <SelectField label="目标指标" value={condition.targetMetric} onChange={(targetMetric) => onUpdate({ targetMetric })} options={STATUS_CONDITION_METRICS} />
      ) : (
        <NumberField label="目标数值" value={condition.value} onChange={(value) => onUpdate({ value })} suffix="" />
      )}
      {condition.targetType === "metric" ? <NumberField label="倍率" value={condition.multiplier} onChange={(multiplier) => onUpdate({ multiplier })} suffix="倍" /> : <div />}
      <button type="button" disabled={!canRemove} onClick={onRemove} className="mt-7 h-10 rounded border border-line px-3 text-sm text-muted hover:text-coral disabled:opacity-40">
        删除
      </button>
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: string;
  options: Array<{ key: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-10 w-full rounded border border-line bg-white px-3 outline-none focus:border-bilibili">
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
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

function newStatusCondition(): StatusCondition {
  return {
    id: `condition_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    metric: "views",
    operator: ">=",
    targetType: "number",
    value: 10000,
    targetMetric: "accountRecentAverageViews",
    multiplier: 1
  };
}

const STATUS_OPERATOR_OPTIONS: Array<{ key: StatusConditionOperator; label: string }> = [
  { key: ">=", label: ">=" },
  { key: ">", label: ">" },
  { key: "<=", label: "<=" },
  { key: "<", label: "<" },
  { key: "=", label: "=" },
  { key: "!=", label: "!=" }
];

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
