import { describe, expect, it } from "vitest";
import { analyzeSnapshots, getNextRefreshAt } from "@/lib/analytics";
import { DEFAULT_DASHBOARD_CONFIG, HOMEPAGE_VISUAL_DEFINITIONS, getMetricDefinitions, normalizeDashboardConfig } from "@/lib/settings";
import { getMetricValue } from "@/lib/metric-values";
import { titleMatchGroupIds } from "@/lib/groups";
import { getNextQuarterHourRunAt } from "@/lib/auto-update-service";
import { ATLAS_COUNTRY_PRESETS, matchAtlasCountryCodes } from "@/lib/atlas";
import { extractKeywords, normalizeBlockedWords, parseAnalyzerCsv, resolveCommentArtifactPath, summarizeComments } from "@/lib/comment-analysis";
import { BilibiliParser } from "@/lib/platforms/bilibili";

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
        customRules: DEFAULT_DASHBOARD_CONFIG.statusRules.customRules.map((rule) => (rule.id === "hot" ? { ...rule, enabled: false } : rule))
      }
    );
    expect(analysis.status).not.toBe("爆款");
  });

  it("uses custom status names from settings", () => {
    const config = normalizeDashboardConfig({
      statusRules: {
        ...DEFAULT_DASHBOARD_CONFIG.statusRules,
        customRules: DEFAULT_DASHBOARD_CONFIG.statusRules.customRules.map((rule) => (rule.id === "hot" ? { ...rule, label: "超级起飞" } : rule)),
        normal: { label: "平稳观察" }
      }
    });
    const analysis = analyzeSnapshots(
      { publishedAt: new Date() },
      [{ recordedAt: new Date(), views: 100000, likes: 1, comments: 0, shares: 0, favorites: 0, coins: 0, danmaku: 0 }],
      0,
      0,
      0,
      config.statusRules
    );
    expect(analysis.status).toBe("超级起飞");
    expect(analysis.statusKey).toBe("hot");
  });

  it("matches fully custom status rules", () => {
    const config = normalizeDashboardConfig({
      statusRules: {
        ...DEFAULT_DASHBOARD_CONFIG.statusRules,
        customRules: [
          {
            id: "status_deep_engagement",
            label: "深度互动",
            enabled: true,
            match: "all",
            conditions: [
              {
                id: "condition_interaction",
                metric: "interactionRate",
                operator: ">=",
                targetType: "number",
                value: 0.12,
                targetMetric: "views",
                multiplier: 1
              },
              {
                id: "condition_views",
                metric: "views",
                operator: ">=",
                targetType: "number",
                value: 1000,
                targetMetric: "views",
                multiplier: 1
              }
            ]
          }
        ]
      }
    });
    const analysis = analyzeSnapshots(
      { publishedAt: new Date() },
      [{ recordedAt: new Date(), views: 1000, likes: 100, comments: 20, shares: 0, favorites: 0, coins: 0, danmaku: 0 }],
      0,
      0,
      0,
      config.statusRules
    );
    expect(analysis.status).toBe("深度互动");
    expect(analysis.statusKey).toBe("status_deep_engagement");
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
      homepageVisuals: ["topViews", "unknown" as never, "topViews", "metricMatrix"],
      homepageCustomVisualIds: ["visual_keep", "missing", "visual_keep"]
    });
    expect(config.homepageVisuals).toEqual(["topViews", "metricMatrix"]);
    expect(config.homepageCustomVisualIds).toEqual(["visual_keep"]);
    expect(config.customVisuals.find((visual) => visual.id === "visual_legacy")?.dimension).toBe("status");
    expect(config.customVisuals.find((visual) => visual.id === "visual_legacy")?.dataMode).toBe("history");
    expect(normalizeDashboardConfig({}).homepageVisuals).toEqual(HOMEPAGE_VISUAL_DEFINITIONS.map((visual) => visual.key));
    expect(normalizeDashboardConfig({ homepageVisuals: [] }).homepageVisuals).toEqual([]);
  });

  it("parses Bilibili comment fields with safe defaults", () => {
    const comment = (BilibiliParser as unknown as { parseCommentItem: (item: unknown, bvid: string, oid: string) => unknown }).parseCommentItem(
      {
        rpid: 123,
        mid: 456,
        ctime: 1767225600,
        like: 9,
        member: { uname: "测试用户", sex: "未知", level_info: { current_level: 8 } },
        content: { message: "这条评论很有信息量" },
        reply_control: { location: "IP属地：上海" }
      },
      "BV1234567890",
      "987"
    ) as {
      rpid: string;
      oid: string;
      bvid: string;
      sex: string;
      level: number;
      location: string;
      ctime: string;
    };

    expect(comment.rpid).toBe("123");
    expect(comment.oid).toBe("987");
    expect(comment.bvid).toBe("BV1234567890");
    expect(comment.sex).toBe("保密");
    expect(comment.level).toBe(6);
    expect(comment.location).toBe("上海");
    expect(comment.ctime).toBe("2026-01-01T00:00:00.000Z");
  });

  it("skips empty Bilibili comments", () => {
    const comment = (BilibiliParser as unknown as { parseCommentItem: (item: unknown, bvid: string, oid: string) => unknown }).parseCommentItem(
      { rpid: 1, content: { message: "   " } },
      "BV1234567890",
      "987"
    );
    expect(comment).toBeNull();
  });

  it("extracts useful comment keywords", () => {
    const keywords = extractKeywords(["中国铁路真的很强，铁路合作继续推进", "AI 2026 数据分析很好用", "让我双休的人之前说是这样啊吧"]);
    expect(keywords).toEqual(expect.arrayContaining([{ word: "铁路", count: 2 }, { word: "ai", count: 1 }, { word: "2026", count: 1 }]));
    expect(keywords.some((item) => item.word === "真的")).toBe(false);
    expect(keywords.some((item) => ["让我", "双休", "的人", "之前", "说是", "啊吧"].includes(item.word))).toBe(false);
  });

  it("normalizes and applies blocked comment keywords", () => {
    expect(normalizeBlockedWords("AI，铁路\n铁路  2026")).toBe("ai\n铁路\n2026");
    const keywords = extractKeywords(["中国铁路继续推进", "AI 2026 数据分析很好用"], 30, ["铁路", "ai"]);
    expect(keywords.some((item) => item.word === "铁路" || item.word === "ai")).toBe(false);
    expect(keywords).toEqual(expect.arrayContaining([{ word: "2026", count: 1 }]));
  });

  it("summarizes comments by region, user profile, and likes", () => {
    const summary = summarizeComments([
      { content: "第一条", mid: "1", sex: "男", level: 5, location: "北京", likes: 3 },
      { content: "第二条", mid: "1", sex: "男", level: 5, location: "北京", likes: 2 },
      { content: "第三条", mid: "2", sex: "女", level: 3, location: "IP属地：上海", likes: 7 }
    ]);

    expect(summary.totalComments).toBe(3);
    expect(summary.uniqueUsers).toBe(2);
    expect(summary.totalLikes).toBe(12);
    expect(summary.locations[0]).toEqual({ location: "北京", comments: 2, users: 1, likes: 5 });
    expect(summary.locations[1]).toEqual({ location: "上海", comments: 1, users: 1, likes: 7 });
    expect(summary.sexes).toEqual([
      { sex: "男", count: 2 },
      { sex: "女", count: 1 },
      { sex: "保密", count: 0 }
    ]);
    expect(summary.levels.find((item) => item.level === 5)?.count).toBe(2);
  });

  it("parses original analyzer CSV fields", () => {
    const csv = [
      "bvid,upname,sex,content,pictures,rpid,oid,mid,parent,fans_grade,ctime,like,following,level,location",
      'BV1,用户A,未知,"带,逗号的评论",,123,456,789,0,0,1767225600,9,false,8,IP属地：上海',
      'BV1,用户B,女,回复内容,,124,456,790,123,0,1767225601,2,false,4,北京'
    ].join("\n");

    const comments = parseAnalyzerCsv(csv);
    expect(comments).toHaveLength(2);
    expect(comments[0]).toMatchObject({
      bvid: "BV1",
      username: "用户A",
      sex: "保密",
      content: "带,逗号的评论",
      rpid: "123",
      oid: "456",
      mid: "789",
      parentRpid: null,
      isReply: false,
      likes: 9,
      level: 6,
      location: "上海"
    });
    expect(comments[1].parentRpid).toBe("123");
    expect(comments[1].isReply).toBe(true);
  });

  it("keeps comment artifacts inside the run directory", () => {
    const root = "/tmp/comment-analysis/run";
    expect(resolveCommentArtifactPath(root, ["BV1.html"])).toBe("/tmp/comment-analysis/run/BV1.html");
    expect(resolveCommentArtifactPath(root, ["..", "secret.txt"])).toBeNull();
    expect(resolveCommentArtifactPath(root, ["nested/file.html"])).toBeNull();
  });
});
