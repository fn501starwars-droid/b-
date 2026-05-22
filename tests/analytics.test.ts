import { describe, expect, it } from "vitest";
import { analyzeSnapshots, getNextRefreshAt } from "@/lib/analytics";
import { DEFAULT_DASHBOARD_CONFIG, HOMEPAGE_VISUAL_DEFINITIONS, getMetricDefinitions, normalizeDashboardConfig } from "@/lib/settings";
import { getMetricValue } from "@/lib/metric-values";
import { titleMatchGroupIds } from "@/lib/groups";
import { getNextQuarterHourRunAt } from "@/lib/auto-update-service";
import { ATLAS_COUNTRY_PRESETS, matchAtlasCountryCodes } from "@/lib/atlas";

describe("analytics", () => {
  it("handles empty snapshots safely", () => {
    const analysis = analyzeSnapshots({ publishedAt: null }, []);
    expect(analysis.interactionRate).toBe(0);
    expect(analysis.viewGrowth).toBe(0);
    expect(analysis.status).toBe("正常");
  });

  it("calculates growth and interaction rates", () => {
    const analysis = analyzeSnapshots(
      { publishedAt: new Date(Date.now() - 2 * 3600000) },
      [
        { recordedAt: new Date("2026-01-01T00:00:00Z"), views: 100, likes: 5, comments: 1, shares: 1, favorites: 1, coins: 1, danmaku: 1 },
        { recordedAt: new Date("2026-01-01T01:00:00Z"), views: 200, likes: 10, comments: 2, shares: 2, favorites: 2, coins: 2, danmaku: 2 }
      ]
    );
    expect(analysis.viewGrowth).toBe(100);
    expect(analysis.hourlyViewGrowth).toBe(100);
    expect(analysis.interactions).toBe(20);
    expect(analysis.interactionRate).toBe(0.1);
  });

  it("compares growth with the previous quarter-hour time node", () => {
    const analysis = analyzeSnapshots(
      { publishedAt: null },
      [
        { recordedAt: new Date("2026-01-01T00:01:00Z"), views: 100, likes: 5, comments: 1, shares: 0, favorites: 0, coins: 0, danmaku: 1 },
        { recordedAt: new Date("2026-01-01T00:10:00Z"), views: 130, likes: 7, comments: 1, shares: 0, favorites: 0, coins: 0, danmaku: 2 },
        { recordedAt: new Date("2026-01-01T00:16:00Z"), views: 180, likes: 10, comments: 2, shares: 0, favorites: 0, coins: 0, danmaku: 4 }
      ]
    );
    expect(analysis.viewGrowth).toBe(50);
    expect(analysis.likeGrowth).toBe(3);
    expect(analysis.danmakuGrowth).toBe(2);
    expect(analysis.hourlyViewGrowth).toBe(200);
  });

  it("marks 100k views as hot", () => {
    const analysis = analyzeSnapshots(
      { publishedAt: new Date() },
      [{ recordedAt: new Date(), views: 100000, likes: 1, comments: 0, shares: 0, favorites: 0, coins: 0, danmaku: 0 }]
    );
    expect(analysis.status).toBe("爆款");
  });

  it("respects disabled custom status rules", () => {
    const analysis = analyzeSnapshots(
      { publishedAt: new Date() },
      [{ recordedAt: new Date(), views: 100000, likes: 1, comments: 0, shares: 0, favorites: 0, coins: 0, danmaku: 0 }],
      0,
      0,
      0,
      {
        ...DEFAULT_DASHBOARD_CONFIG.statusRules,
        hot: { ...DEFAULT_DASHBOARD_CONFIG.statusRules.hot, enabled: false }
      }
    );
    expect(analysis.status).not.toBe("爆款");
  });

  it("calculates custom metric formulas safely", () => {
    const analysis = analyzeSnapshots(
      { publishedAt: null },
      [{ recordedAt: new Date(), views: 100, likes: 10, comments: 5, shares: 0, favorites: 5, coins: 0, danmaku: 0 }]
    );
    const value = getMetricValue(
      "custom_save_comment_rate",
      { latest: { views: 100, likes: 10, comments: 5, shares: 0, favorites: 5, coins: 0, danmaku: 0 }, analysis },
      [
        {
          key: "custom_save_comment_rate",
          label: "收藏评论率",
          type: "percent",
          description: "收藏和评论占播放比例。",
          formula: "(favorites + comments) / views",
          expression: "(favorites + comments) / views",
          custom: true
        }
      ]
    );
    expect(value).toBe(0.1);
  });

  it("removes disabled built-in metrics from available metrics and displays", () => {
    const config = normalizeDashboardConfig({
      ...DEFAULT_DASHBOARD_CONFIG,
      disabledMetricKeys: ["likes"],
      listMetrics: ["views", "likes"],
      detailMetrics: ["likes", "comments"]
    });
    expect(getMetricDefinitions(config).some((metric) => metric.key === "likes")).toBe(false);
    expect(config.listMetrics).toEqual(["views"]);
    expect(config.detailMetrics).toEqual(["comments"]);
  });

  it("matches video titles to group names and description keywords", () => {
    const groupIds = titleMatchGroupIds("一条中国修好的铁路，怎么成了美国重返非洲的入口？", [
      { id: "africa", name: "非洲", description: "基础设施, 铁路" },
      { id: "daily", name: "日常商品", description: "啤酒" }
    ]);
    expect(groupIds).toEqual(["africa"]);
  });

  it("does not infer non-geography groups from generic titles", () => {
    const groupIds = titleMatchGroupIds("为什么啤酒价格越来越贵？", [{ id: "africa", name: "非洲", description: "肯尼亚, 铁路" }]);
    expect(groupIds).toEqual([]);
  });

  it("uses lifecycle refresh intervals", () => {
    const now = new Date("2026-01-10T00:00:00Z");
    expect(getNextRefreshAt(new Date("2026-01-09T12:00:00Z"), now).getTime()).toBe(new Date("2026-01-10T01:00:00Z").getTime());
    expect(getNextRefreshAt(new Date("2026-01-08T00:00:00Z"), now).getTime()).toBe(new Date("2026-01-10T03:00:00Z").getTime());
    expect(getNextRefreshAt(new Date("2025-12-01T00:00:00Z"), now).getTime()).toBe(new Date("2026-01-17T00:00:00Z").getTime());
  });

  it("aligns auto update runs to wall-clock quarter hours", () => {
    expect(getNextQuarterHourRunAt(new Date("2026-05-21T15:01:30+08:00")).getTime()).toBe(new Date("2026-05-21T15:15:00+08:00").getTime());
    expect(getNextQuarterHourRunAt(new Date("2026-05-21T15:15:00+08:00")).getTime()).toBe(new Date("2026-05-21T15:30:00+08:00").getTime());
    expect(getNextQuarterHourRunAt(new Date("2026-05-21T15:59:59+08:00")).getTime()).toBe(new Date("2026-05-21T16:00:00+08:00").getTime());
  });

  it("matches electronic atlas videos to multiple countries", () => {
    const countries = ATLAS_COUNTRY_PRESETS.map((country) => ({
      code: country.code,
      name: country.name,
      aliases: JSON.stringify(country.aliases)
    }));
    expect(matchAtlasCountryCodes("中国与埃及铁路合作为什么重要？", countries)).toEqual(expect.arrayContaining(["CN", "EG"]));
    expect(matchAtlasCountryCodes("这一期没有地理元素", countries)).toEqual([]);
  });

  it("normalizes homepage visualization choices", () => {
    const config = normalizeDashboardConfig({
      ...DEFAULT_DASHBOARD_CONFIG,
      customVisuals: [
        {
          id: "visual_keep",
          title: "保留图表",
          chartType: "bar",
          dataMode: "current",
          dimension: "status",
          metricKey: "views",
          secondaryMetricKey: "interactions",
          aggregation: "average",
          filterField: "none",
          filterValue: "",
          daysBack: 0,
          limit: 10,
          sortDirection: "desc"
        },
        {
          id: "visual_legacy",
          title: "旧维度图表",
          chartType: "line",
          dataMode: "history",
          dimension: "author" as never,
          metricKey: "views",
          secondaryMetricKey: "interactions",
          aggregation: "average",
          filterField: "none",
          filterValue: "",
          daysBack: 0,
          limit: 10,
          sortDirection: "desc"
        }
      ],
      homepageVisuals: ["topViews", "unknown", "topViews", "metricMatrix"],
      homepageCustomVisualIds: ["visual_keep", "missing", "visual_keep"]
    });
    expect(config.homepageVisuals).toEqual(["topViews", "metricMatrix"]);
    expect(config.homepageCustomVisualIds).toEqual(["visual_keep"]);
    expect(config.customVisuals.find((visual) => visual.id === "visual_legacy")?.dimension).toBe("status");
    expect(config.customVisuals.find((visual) => visual.id === "visual_legacy")?.dataMode).toBe("history");
    expect(normalizeDashboardConfig({}).homepageVisuals).toEqual(HOMEPAGE_VISUAL_DEFINITIONS.map((visual) => visual.key));
    expect(normalizeDashboardConfig({ homepageVisuals: [] }).homepageVisuals).toEqual([]);
  });
});
