import { prisma } from "@/lib/prisma";

export type MetricKey = string;

export type HotRules = {
  absoluteViews: number;
  averageViewsMultiplier: number;
  views24hMultiplier: number;
  fastGrowthHours: number;
  weakStartHours: number;
  weakStartMedianRatio: number;
  potentialInteractionRate: number;
  longTailHours: number;
  lowPerformanceAverageRatio: number;
};

export type StatusRules = {
  hot: {
    enabled: boolean;
    absoluteViews: number;
    averageViewsMultiplier: number;
    views24hMultiplier: number;
  };
  fastGrowth: {
    enabled: boolean;
    hours: number;
    hourlyAverageDivisor: number;
  };
  weakStart: {
    enabled: boolean;
    hours: number;
    medianRatio: number;
  };
  longTail: {
    enabled: boolean;
    afterHours: number;
    minHourlyViewGrowth: number;
  };
  potential: {
    enabled: boolean;
    interactionRate: number;
    averageInteractionMultiplier: number;
  };
  lowPerformance: {
    enabled: boolean;
    afterHours: number;
    averageViewsRatio: number;
  };
};

export type DashboardConfig = {
  listMetrics: MetricKey[];
  detailMetrics: MetricKey[];
  homepageVisuals: HomepageVisualKey[];
  homepageCustomVisualIds: string[];
  homepageVisualOrder: HomepageVisualOrderItem[];
  customMetrics: CustomMetricDefinition[];
  disabledMetricKeys: MetricKey[];
  customVisuals: CustomVisualConfig[];
  hotRules: HotRules;
  statusRules: StatusRules;
  refreshConcurrency: number;
  refreshBatchDelayMs: number;
  followerMonitorSpaceUrl?: string;
  bilibiliCookie?: string;
};

export type MetricDefinition = {
  key: MetricKey;
  label: string;
  type: "number" | "percent";
  description: string;
  formula: string;
  custom?: boolean;
  expression?: string;
};

export type CustomMetricDefinition = MetricDefinition & {
  custom: true;
  expression: string;
};

export type HomepageVisualKey = "topViews" | "interactionRates" | "statusDistribution" | "playInteractionScatter" | "recentGrowth" | "metricMatrix";
export type HomepageVisualOrderItem = `preset:${HomepageVisualKey}` | `custom:${string}`;

export type HomepageVisualDefinition = {
  key: HomepageVisualKey;
  label: string;
  description: string;
};

export const HOMEPAGE_VISUAL_DEFINITIONS: HomepageVisualDefinition[] = [
  { key: "topViews", label: "播放量排行", description: "按最新播放量展示头部视频。" },
  { key: "interactionRates", label: "互动率排行", description: "找出播放转互动效率最高的视频。" },
  { key: "statusDistribution", label: "状态分布", description: "查看爆款、快速增长、正常等状态占比。" },
  { key: "playInteractionScatter", label: "播放与互动关系", description: "对比播放量和互动量是否匹配。" },
  { key: "recentGrowth", label: "最近一次播放增长", description: "追踪最新快照里的增长速度。" },
  { key: "metricMatrix", label: "数据变量矩阵", description: "用表格快速扫过多个核心变量。" }
];

export type CustomVisualConfig = {
  id: string;
  title: string;
  chartType: "bar" | "line" | "area" | "scatter" | "table";
  dataMode: "current" | "history";
  dimension: "video" | "status" | "contentGroup" | "publishedDate" | "filterMatch";
  metricKey: MetricKey;
  secondaryMetricKey: MetricKey;
  aggregation: "sum" | "average" | "max" | "count";
  filterField: "none" | "title" | "status" | "author" | "contentGroup" | "topicDirection" | "titleStyle" | "videoType";
  filterValue: string;
  daysBack: number;
  limit: number;
  sortDirection: "desc" | "asc" | "timeDesc" | "timeAsc";
};

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  { key: "views", label: "播放量", type: "number", description: "最新一次快照记录的播放量。", formula: "当前快照 views" },
  { key: "likes", label: "点赞", type: "number", description: "最新一次快照记录的点赞数。", formula: "当前快照 likes" },
  { key: "comments", label: "评论", type: "number", description: "最新一次快照记录的评论数。", formula: "当前快照 comments" },
  { key: "shares", label: "分享", type: "number", description: "最新一次快照记录的分享数。", formula: "当前快照 shares" },
  { key: "favorites", label: "收藏", type: "number", description: "最新一次快照记录的收藏数。", formula: "当前快照 favorites" },
  { key: "coins", label: "投币", type: "number", description: "最新一次快照记录的投币数。", formula: "当前快照 coins" },
  { key: "danmaku", label: "弹幕", type: "number", description: "最新一次快照记录的弹幕数。", formula: "当前快照 danmaku" },
  { key: "interactions", label: "互动量", type: "number", description: "公开视频互动行为总和。", formula: "点赞 + 评论 + 分享 + 收藏 + 投币 + 弹幕" },
  { key: "interactionRate", label: "互动率", type: "percent", description: "播放转化为互动的比例。", formula: "互动量 / 播放量" },
  { key: "likeRate", label: "点赞率", type: "percent", description: "播放转化为点赞的比例。", formula: "点赞 / 播放量" },
  { key: "commentRate", label: "评论率", type: "percent", description: "播放转化为评论的比例。", formula: "评论 / 播放量" },
  { key: "shareRate", label: "分享率", type: "percent", description: "播放转化为分享的比例。", formula: "分享 / 播放量" },
  { key: "favoriteRate", label: "收藏率", type: "percent", description: "播放转化为收藏的比例。", formula: "收藏 / 播放量" },
  { key: "coinRate", label: "投币率", type: "percent", description: "播放转化为投币的比例。", formula: "投币 / 播放量" },
  { key: "danmakuRate", label: "弹幕率", type: "percent", description: "播放转化为弹幕的比例。", formula: "弹幕 / 播放量" },
  { key: "followerRate", label: "转粉率", type: "percent", description: "播放转化为新增粉丝的比例。公开抓取通常为空。", formula: "新增粉丝 / 播放量" },
  { key: "viewGrowth", label: "播放增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增播放。", formula: "当前节点播放量 - 前一节点播放量" },
  { key: "likeGrowth", label: "点赞增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增点赞。", formula: "当前节点点赞 - 前一节点点赞" },
  { key: "commentGrowth", label: "评论增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增评论。", formula: "当前节点评论 - 前一节点评论" },
  { key: "shareGrowth", label: "分享增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增分享。", formula: "当前节点分享 - 前一节点分享" },
  { key: "favoriteGrowth", label: "收藏增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增收藏。", formula: "当前节点收藏 - 前一节点收藏" },
  { key: "coinGrowth", label: "投币增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增投币。", formula: "当前节点投币 - 前一节点投币" },
  { key: "danmakuGrowth", label: "弹幕增长", type: "number", description: "当前 15 分钟时间节点相对前一时间节点新增弹幕。", formula: "当前节点弹幕 - 前一节点弹幕" },
  { key: "hourlyViewGrowth", label: "每小时播放增长", type: "number", description: "按 15 分钟时间节点换算的平均每小时新增播放。", formula: "播放增长 / 两个时间节点间隔小时数" },
  { key: "hourlyInteractionGrowth", label: "每小时互动增长", type: "number", description: "按 15 分钟时间节点换算的平均每小时新增互动。", formula: "互动增长 / 两个时间节点间隔小时数" },
  { key: "views24h", label: "24小时播放", type: "number", description: "发布后 24 小时内最近快照播放。", formula: "发布时间 + 24h 之前最近一条快照 views" },
  { key: "views48h", label: "48小时播放", type: "number", description: "发布后 48 小时内最近快照播放。", formula: "发布时间 + 48h 之前最近一条快照 views" },
  { key: "views7d", label: "7天播放", type: "number", description: "发布后 7 天内最近快照播放。", formula: "发布时间 + 7天 之前最近一条快照 views" },
  { key: "views30d", label: "30天播放", type: "number", description: "发布后 30 天内最近快照播放。", formula: "发布时间 + 30天 之前最近一条快照 views" }
];

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  listMetrics: ["views", "likes", "comments", "favorites", "interactions", "interactionRate", "viewGrowth"],
  detailMetrics: [
    "views",
    "viewGrowth",
    "hourlyViewGrowth",
    "interactions",
    "interactionRate",
    "views24h",
    "views48h",
    "views7d",
    "views30d",
    "likeRate",
    "commentRate",
    "favoriteRate"
  ],
  homepageVisuals: HOMEPAGE_VISUAL_DEFINITIONS.map((visual) => visual.key),
  homepageCustomVisualIds: [],
  homepageVisualOrder: HOMEPAGE_VISUAL_DEFINITIONS.map((visual) => `preset:${visual.key}` as const),
  customMetrics: [],
  disabledMetricKeys: [],
  customVisuals: [],
  hotRules: {
    absoluteViews: 100000,
    averageViewsMultiplier: 3,
    views24hMultiplier: 3,
    fastGrowthHours: 6,
    weakStartHours: 3,
    weakStartMedianRatio: 0.3,
    potentialInteractionRate: 0.08,
    longTailHours: 168,
    lowPerformanceAverageRatio: 0.35
  },
  statusRules: {
    hot: {
      enabled: true,
      absoluteViews: 100000,
      averageViewsMultiplier: 3,
      views24hMultiplier: 3
    },
    fastGrowth: {
      enabled: true,
      hours: 6,
      hourlyAverageDivisor: 24
    },
    weakStart: {
      enabled: true,
      hours: 3,
      medianRatio: 0.3
    },
    longTail: {
      enabled: true,
      afterHours: 168,
      minHourlyViewGrowth: 1
    },
    potential: {
      enabled: true,
      interactionRate: 0.08,
      averageInteractionMultiplier: 2
    },
    lowPerformance: {
      enabled: true,
      afterHours: 24,
      averageViewsRatio: 0.35
    }
  },
  refreshConcurrency: 3,
  refreshBatchDelayMs: 2000,
  followerMonitorSpaceUrl: "",
  bilibiliCookie: ""
};

export function metricDefinitionMap() {
  return new Map(METRIC_DEFINITIONS.map((definition) => [definition.key, definition]));
}

export function getMetricDefinitions(config?: Pick<DashboardConfig, "customMetrics" | "disabledMetricKeys">) {
  const disabled = new Set(config?.disabledMetricKeys ?? []);
  return [...METRIC_DEFINITIONS.filter((definition) => !disabled.has(definition.key)), ...(config?.customMetrics ?? [])];
}

export function getMetricDefinitionMap(config?: Pick<DashboardConfig, "customMetrics" | "disabledMetricKeys">) {
  return new Map(getMetricDefinitions(config).map((definition) => [definition.key, definition]));
}

export async function getDashboardConfig(): Promise<DashboardConfig> {
  const setting = await prisma.dashboardSetting.findUnique({ where: { key: "dashboard_config" } });
  if (!setting) return DEFAULT_DASHBOARD_CONFIG;
  try {
    return normalizeDashboardConfig(JSON.parse(setting.value));
  } catch {
    return DEFAULT_DASHBOARD_CONFIG;
  }
}

export async function getBilibiliCookie() {
  const config = await getDashboardConfig();
  return config.bilibiliCookie?.trim() ?? "";
}

export async function saveDashboardConfig(config: DashboardConfig) {
  const normalized = normalizeDashboardConfig(config);
  await prisma.dashboardSetting.upsert({
    where: { key: "dashboard_config" },
    create: { key: "dashboard_config", value: JSON.stringify(normalized) },
    update: { value: JSON.stringify(normalized) }
  });
  return normalized;
}

export function normalizeDashboardConfig(input: Partial<DashboardConfig>): DashboardConfig {
  const customMetrics = normalizeCustomMetrics(input.customMetrics);
  const disabledMetricKeys = normalizeDisabledMetricKeys(input.disabledMetricKeys);
  const validKeys = new Set([
    ...METRIC_DEFINITIONS.filter((definition) => !disabledMetricKeys.includes(definition.key)).map((definition) => definition.key),
    ...customMetrics.map((definition) => definition.key)
  ]);
  const cleanKeys = (keys: unknown, fallback: MetricKey[]) => {
    const fallbackCleaned = fallback.filter((key) => validKeys.has(key));
    if (!Array.isArray(keys)) return fallbackCleaned;
    const cleaned = keys.filter((key): key is MetricKey => typeof key === "string" && validKeys.has(key as MetricKey));
    return cleaned.length ? cleaned : fallbackCleaned;
  };
  const rules = input.hotRules ?? DEFAULT_DASHBOARD_CONFIG.hotRules;
  const statusRules = normalizeStatusRules(input.statusRules, rules);
  const customVisuals = normalizeCustomVisuals(input.customVisuals, validKeys);
  const homepageVisuals = normalizeHomepageVisuals(input.homepageVisuals);
  const homepageCustomVisualIds = normalizeHomepageCustomVisualIds(input.homepageCustomVisualIds, customVisuals);
  return {
    listMetrics: cleanKeys(input.listMetrics, DEFAULT_DASHBOARD_CONFIG.listMetrics),
    detailMetrics: cleanKeys(input.detailMetrics, DEFAULT_DASHBOARD_CONFIG.detailMetrics),
    homepageVisuals,
    customMetrics,
    disabledMetricKeys,
    customVisuals,
    homepageCustomVisualIds,
    homepageVisualOrder: normalizeHomepageVisualOrder(input.homepageVisualOrder, homepageVisuals, homepageCustomVisualIds),
    hotRules: {
      absoluteViews: positiveNumber(rules.absoluteViews, DEFAULT_DASHBOARD_CONFIG.hotRules.absoluteViews),
      averageViewsMultiplier: positiveNumber(rules.averageViewsMultiplier, DEFAULT_DASHBOARD_CONFIG.hotRules.averageViewsMultiplier),
      views24hMultiplier: positiveNumber(rules.views24hMultiplier, DEFAULT_DASHBOARD_CONFIG.hotRules.views24hMultiplier),
      fastGrowthHours: positiveNumber(rules.fastGrowthHours, DEFAULT_DASHBOARD_CONFIG.hotRules.fastGrowthHours),
      weakStartHours: positiveNumber(rules.weakStartHours, DEFAULT_DASHBOARD_CONFIG.hotRules.weakStartHours),
      weakStartMedianRatio: positiveNumber(rules.weakStartMedianRatio, DEFAULT_DASHBOARD_CONFIG.hotRules.weakStartMedianRatio),
      potentialInteractionRate: positiveNumber(rules.potentialInteractionRate, DEFAULT_DASHBOARD_CONFIG.hotRules.potentialInteractionRate),
      longTailHours: positiveNumber(rules.longTailHours, DEFAULT_DASHBOARD_CONFIG.hotRules.longTailHours),
      lowPerformanceAverageRatio: positiveNumber(rules.lowPerformanceAverageRatio, DEFAULT_DASHBOARD_CONFIG.hotRules.lowPerformanceAverageRatio)
    },
    statusRules,
    refreshConcurrency: boundedNumber(input.refreshConcurrency, DEFAULT_DASHBOARD_CONFIG.refreshConcurrency, 1, 10),
    refreshBatchDelayMs: boundedNumber(input.refreshBatchDelayMs, DEFAULT_DASHBOARD_CONFIG.refreshBatchDelayMs, 0, 60000),
    followerMonitorSpaceUrl: typeof input.followerMonitorSpaceUrl === "string" ? input.followerMonitorSpaceUrl.trim() : DEFAULT_DASHBOARD_CONFIG.followerMonitorSpaceUrl,
    bilibiliCookie: typeof input.bilibiliCookie === "string" ? input.bilibiliCookie.trim() : DEFAULT_DASHBOARD_CONFIG.bilibiliCookie
  };
}

function normalizeHomepageCustomVisualIds(input: unknown, customVisuals: CustomVisualConfig[]) {
  const valid = new Set(customVisuals.map((visual) => visual.id));
  if (!Array.isArray(input)) return DEFAULT_DASHBOARD_CONFIG.homepageCustomVisualIds;
  return Array.from(new Set(input.filter((id): id is string => typeof id === "string" && valid.has(id))));
}

function normalizeHomepageVisuals(input: unknown): HomepageVisualKey[] {
  const valid = new Set(HOMEPAGE_VISUAL_DEFINITIONS.map((visual) => visual.key));
  if (!Array.isArray(input)) return DEFAULT_DASHBOARD_CONFIG.homepageVisuals;
  const cleaned = Array.from(new Set(input.filter((key): key is HomepageVisualKey => typeof key === "string" && valid.has(key as HomepageVisualKey))));
  return cleaned;
}

function normalizeHomepageVisualOrder(input: unknown, homepageVisuals: HomepageVisualKey[], homepageCustomVisualIds: string[]): HomepageVisualOrderItem[] {
  const validPresetItems = new Set(homepageVisuals.map((key) => `preset:${key}`));
  const validCustomItems = new Set(homepageCustomVisualIds.map((id) => `custom:${id}`));
  const validItems = new Set([...validPresetItems, ...validCustomItems]);
  const ordered = Array.isArray(input)
    ? Array.from(new Set(input.filter((item): item is HomepageVisualOrderItem => typeof item === "string" && validItems.has(item))))
    : [];
  const missing = [...validItems].filter((item) => !ordered.includes(item as HomepageVisualOrderItem)) as HomepageVisualOrderItem[];
  return [...ordered, ...missing];
}

function normalizeCustomVisuals(input: unknown, validKeys: Set<string>): CustomVisualConfig[] {
  if (!Array.isArray(input)) return DEFAULT_DASHBOARD_CONFIG.customVisuals;
  return input
    .map((item, index) => {
      const raw = item && typeof item === "object" ? (item as Partial<CustomVisualConfig>) : {};
      const metricKey = typeof raw.metricKey === "string" && validKeys.has(raw.metricKey) ? raw.metricKey : "views";
      const secondaryMetricKey = typeof raw.secondaryMetricKey === "string" && validKeys.has(raw.secondaryMetricKey) ? raw.secondaryMetricKey : "interactions";
      return {
        id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 80) : `visual_${Date.now()}_${index}`,
        title: cleanText(raw.title, `自定义图表 ${index + 1}`, 36),
        chartType: oneOf(raw.chartType, ["bar", "line", "area", "scatter", "table"], "bar"),
        dataMode: normalizeVisualDataMode(raw.dataMode, raw.chartType),
        dimension: normalizeVisualDimension(raw.dimension),
        metricKey,
        secondaryMetricKey,
        aggregation: oneOf(raw.aggregation, ["sum", "average", "max", "count"], "average"),
        filterField: oneOf(raw.filterField, ["none", "title", "status", "author", "contentGroup", "topicDirection", "titleStyle", "videoType"], "none"),
        filterValue: cleanText(raw.filterValue, "", 60),
        daysBack: boundedNumber(raw.daysBack, 0, 0, 3650),
        limit: boundedNumber(raw.limit, 10, 1, 50),
        sortDirection: oneOf(raw.sortDirection, ["desc", "asc", "timeDesc", "timeAsc"], "desc")
      } satisfies CustomVisualConfig;
    })
    .slice(0, 24);
}

function normalizeVisualDataMode(dataMode: unknown, chartType: unknown): CustomVisualConfig["dataMode"] {
  if ((chartType === "line" || chartType === "area") && dataMode === "history") return "history";
  return "current";
}

function normalizeVisualDimension(value: unknown): CustomVisualConfig["dimension"] {
  if (value === "video" || value === "status" || value === "contentGroup" || value === "publishedDate" || value === "filterMatch") return value;
  return "status";
}

function normalizeDisabledMetricKeys(input: unknown): MetricKey[] {
  if (!Array.isArray(input)) return DEFAULT_DASHBOARD_CONFIG.disabledMetricKeys;
  const builtInKeys = new Set(METRIC_DEFINITIONS.map((definition) => definition.key));
  return Array.from(new Set(input.filter((key): key is string => typeof key === "string" && builtInKeys.has(key))));
}

function normalizeCustomMetrics(input: unknown): CustomMetricDefinition[] {
  if (!Array.isArray(input)) return DEFAULT_DASHBOARD_CONFIG.customMetrics;
  const used = new Set(METRIC_DEFINITIONS.map((definition) => definition.key));
  return input
    .map((item, index) => {
      const raw = item && typeof item === "object" ? (item as Partial<CustomMetricDefinition>) : {};
      const label = cleanText(raw.label, `自定义变量 ${index + 1}`, 30);
      const key = normalizeMetricKey(raw.key, label, used, index);
      used.add(key);
      const expression = cleanFormula(raw.expression ?? raw.formula);
      if (!expression) return null;
      return {
        key,
        label,
        type: raw.type === "percent" ? "percent" : "number",
        description: cleanText(raw.description, "自定义计算变量。", 80),
        formula: expression,
        expression,
        custom: true
      } satisfies CustomMetricDefinition;
    })
    .filter((item): item is CustomMetricDefinition => Boolean(item));
}

function normalizeMetricKey(value: unknown, label: string, used: Set<string>, index: number) {
  const base =
    typeof value === "string" && /^custom_[a-zA-Z0-9_]{1,48}$/.test(value)
      ? value
      : `custom_${label
          .trim()
          .toLowerCase()
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "") || index + 1}`;
  let key = base;
  let suffix = 2;
  while (used.has(key)) {
    key = `${base}_${suffix}`;
    suffix += 1;
  }
  return key;
}

function cleanText(value: unknown, fallback: string, maxLength: number) {
  if (typeof value !== "string") return fallback;
  const text = value.trim();
  return text ? text.slice(0, maxLength) : fallback;
}

function cleanFormula(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 160);
}

function oneOf<const T extends string>(value: unknown, allowed: readonly T[], fallback: T) {
  return typeof value === "string" && allowed.includes(value as T) ? (value as T) : fallback;
}

function normalizeStatusRules(input: unknown, legacyRules: HotRules): StatusRules {
  const rules = input && typeof input === "object" ? (input as Partial<StatusRules>) : {};
  const defaults = DEFAULT_DASHBOARD_CONFIG.statusRules;

  return {
    hot: {
      enabled: booleanValue(rules.hot?.enabled, defaults.hot.enabled),
      absoluteViews: positiveNumber(rules.hot?.absoluteViews, legacyRules.absoluteViews),
      averageViewsMultiplier: positiveNumber(rules.hot?.averageViewsMultiplier, legacyRules.averageViewsMultiplier),
      views24hMultiplier: positiveNumber(rules.hot?.views24hMultiplier, legacyRules.views24hMultiplier)
    },
    fastGrowth: {
      enabled: booleanValue(rules.fastGrowth?.enabled, defaults.fastGrowth.enabled),
      hours: positiveNumber(rules.fastGrowth?.hours, legacyRules.fastGrowthHours),
      hourlyAverageDivisor: positiveNumber(rules.fastGrowth?.hourlyAverageDivisor, defaults.fastGrowth.hourlyAverageDivisor)
    },
    weakStart: {
      enabled: booleanValue(rules.weakStart?.enabled, defaults.weakStart.enabled),
      hours: positiveNumber(rules.weakStart?.hours, legacyRules.weakStartHours),
      medianRatio: positiveNumber(rules.weakStart?.medianRatio, legacyRules.weakStartMedianRatio)
    },
    longTail: {
      enabled: booleanValue(rules.longTail?.enabled, defaults.longTail.enabled),
      afterHours: positiveNumber(rules.longTail?.afterHours, legacyRules.longTailHours),
      minHourlyViewGrowth: positiveNumber(rules.longTail?.minHourlyViewGrowth, defaults.longTail.minHourlyViewGrowth)
    },
    potential: {
      enabled: booleanValue(rules.potential?.enabled, defaults.potential.enabled),
      interactionRate: positiveNumber(rules.potential?.interactionRate, legacyRules.potentialInteractionRate),
      averageInteractionMultiplier: positiveNumber(rules.potential?.averageInteractionMultiplier, defaults.potential.averageInteractionMultiplier)
    },
    lowPerformance: {
      enabled: booleanValue(rules.lowPerformance?.enabled, defaults.lowPerformance.enabled),
      afterHours: positiveNumber(rules.lowPerformance?.afterHours, defaults.lowPerformance.afterHours),
      averageViewsRatio: positiveNumber(rules.lowPerformance?.averageViewsRatio, legacyRules.lowPerformanceAverageRatio)
    }
  };
}

function positiveNumber(value: unknown, fallback: number) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function booleanValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function boundedNumber(value: unknown, fallback: number, min: number, max: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(Math.max(number, min), max);
}
