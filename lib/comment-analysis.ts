import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import type { BilibiliCommentSortOrder } from "@/lib/platforms/bilibili";
import { getBilibiliCookie } from "@/lib/settings";

export type CommentSortOrder = BilibiliCommentSortOrder;

export type CommentAnalysisOptions = {
  limit?: number;
  sortOrder?: CommentSortOrder;
  blockedWords?: unknown;
};

export type CommentRecord = {
  id?: string;
  content: string;
  username?: string | null;
  mid?: string | null;
  sex?: string | null;
  level: number;
  location?: string | null;
  likes: number;
  ctime?: Date | string | null;
  rpid?: string;
  parentRpid?: string | null;
  isReply?: boolean;
};

export type CommentAnalysisSummary = ReturnType<typeof summarizeComments>;

export type ParsedAnalyzerComment = {
  bvid: string;
  username: string;
  sex: string;
  content: string;
  rpid: string;
  oid: string;
  mid: string;
  parentRpid: string | null;
  isReply: boolean;
  ctime: string | null;
  likes: number;
  level: number;
  location: string;
};

type BridgeResult = {
  totalCount: number;
  fetchedCount: number;
  contentInfoPath?: string;
  csvPath?: string;
  mapHtmlPath?: string;
  wordcloudHtmlPath?: string;
  geojsonPath?: string;
  wordcloudDataPath?: string;
  pythonVersion?: string;
  analyzerPath?: string;
  message?: string;
};

type BridgeEvent = Partial<BridgeResult> & {
  type?: string;
  phase?: string;
  message?: string;
  logs?: string[];
  error?: string;
};

const DEFAULT_COMMENT_LIMIT = 1000;
const MAX_COMMENT_LIMIT = 10000;
const DEFAULT_ANALYZER_PATH = "/Users/centaurus/Downloads/bilibili-comment-analyzer-1.1.0";
const MAX_LOG_LINES = 300;
const MAX_BLOCKED_WORDS = 500;

const STOP_WORDS = new Set([
  "啊吧",
  "不是",
  "不能",
  "不要",
  "不过",
  "不管",
  "不会",
  "这么",
  "那么",
  "这个",
  "那个",
  "这些",
  "那些",
  "这里",
  "那里",
  "这样",
  "那样",
  "怎么",
  "为什么",
  "什么",
  "多少",
  "的话",
  "的人",
  "的时候",
  "时候",
  "之前",
  "之后",
  "这期",
  "那期",
  "一期",
  "一下",
  "一点",
  "一些",
  "一个",
  "两个",
  "几个",
  "还是",
  "或者",
  "而且",
  "但是",
  "因为",
  "所以",
  "如果",
  "虽然",
  "已经",
  "然后",
  "其实",
  "可能",
  "应该",
  "就是",
  "也是",
  "都是",
  "都要",
  "还要",
  "还有",
  "只有",
  "没有",
  "可以",
  "让我",
  "让你",
  "让他",
  "让人",
  "说是",
  "是这",
  "的是",
  "的时",
  "国还",
  "国人",
  "个人",
  "原来",
  "真的",
  "感觉",
  "觉得",
  "认为",
  "看到",
  "知道",
  "看看",
  "大家",
  "我们",
  "你们",
  "他们",
  "自己",
  "别人",
  "有人",
  "没人",
  "哈哈",
  "哈哈哈",
  "双休",
  "期视",
  "视频",
  "评论",
  "现在"
]);

const NOUN_HINTS = [
  "中国",
  "美国",
  "日本",
  "欧洲",
  "国家",
  "政府",
  "公司",
  "经济",
  "市场",
  "产业",
  "体系",
  "制度",
  "技术",
  "数据",
  "铁路",
  "高铁",
  "基建",
  "能源",
  "金融",
  "贸易",
  "关税",
  "芯片",
  "汽车",
  "工厂",
  "企业",
  "供应链",
  "消费者",
  "劳动",
  "工资",
  "价格",
  "成本",
  "原因",
  "问题",
  "方案",
  "政策",
  "世界",
  "社会",
  "历史",
  "文化",
  "人口",
  "城市",
  "农村",
  "观众",
  "博主",
  "内容",
  "观点",
  "逻辑",
  "分析",
  "新闻",
  "媒体",
  "巴拉圭",
  "阿根廷",
  "俄罗斯",
  "印度",
  "东盟",
  "非洲",
  "中东",
  "拉美"
];

const NOUN_SUFFIXES = ["国", "人", "方", "商", "厂", "业", "学", "论", "法", "税", "费", "率", "价", "钱", "货", "车", "房", "地", "城", "市", "省", "州", "党", "军", "权", "制", "线", "路", "网", "链", "力", "量", "感", "性", "化", "度", "品", "员", "者", "民", "族", "家", "体", "系", "题", "策", "案", "因", "理"];

export function normalizeCommentLimit(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_COMMENT_LIMIT;
  return Math.max(1, Math.min(Math.floor(parsed), MAX_COMMENT_LIMIT));
}

export function normalizeCommentSortOrder(value: unknown): CommentSortOrder {
  return value === "like" || value === "reply" || value === "time" ? value : "time";
}

export function normalizeBlockedWords(value: unknown) {
  const raw = Array.isArray(value) ? value.join("\n") : typeof value === "string" ? value : "";
  const words = raw
    .split(/[\s,，、;；|]+/u)
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(words)].slice(0, MAX_BLOCKED_WORDS).join("\n");
}

export function parseBlockedWords(value?: string | null) {
  return normalizeBlockedWords(value).split("\n").filter(Boolean);
}

export function getCommentAnalyzerPath() {
  return process.env.BILIBILI_COMMENT_ANALYZER_PATH ?? DEFAULT_ANALYZER_PATH;
}

export function getCommentAnalyzerPython() {
  return process.env.BILIBILI_COMMENT_ANALYZER_PYTHON ?? path.join(process.cwd(), ".venv-comment-analyzer", "bin", "python");
}

export function getCommentArtifactRoot() {
  return path.resolve(process.env.COMMENT_ANALYSIS_ARTIFACT_DIR ?? path.join(process.cwd(), "comment-analysis-artifacts"));
}

export async function validateBilibiliLoginCookie(cookie: string) {
  const trimmed = cookie.trim();
  if (!trimmed) throw new Error("评论分析需要使用你的 B站登录 Cookie。请先在设置页保存 Cookie，或双击项目里的“登录B站获取Cookie.command”后再试。");

  const response = await fetch("https://api.bilibili.com/x/web-interface/nav", {
    headers: {
      "user-agent": process.env.BILIBILI_USER_AGENT ?? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      accept: "application/json, text/plain, */*",
      "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
      origin: "https://www.bilibili.com",
      referer: "https://www.bilibili.com/",
      cookie: trimmed
    },
    cache: "no-store"
  });

  if (!response.ok) throw new Error(`B站登录态检查失败：HTTP ${response.status}`);
  const payload = (await response.json()) as { code?: number; message?: string; data?: { isLogin?: boolean; uname?: string; mid?: number | string } };
  if (payload.code !== 0) throw new Error(payload.message || "B站登录态检查失败");
  if (!payload.data?.isLogin) {
    throw new Error("当前保存的 B站 Cookie 不是已登录账号。请双击项目里的“登录B站获取Cookie.command”，在专用浏览器窗口登录后重新分析。");
  }
  return {
    name: payload.data.uname,
    mid: payload.data.mid ? String(payload.data.mid) : undefined
  };
}

export async function startCommentAnalysis(videoId: string, options: CommentAnalysisOptions) {
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video) throw new Error("视频不存在");
  if (video.platform !== "bilibili") throw new Error("当前只支持 B站视频评论分析");

  const running = await prisma.commentAnalysisRun.findFirst({
    where: { videoId, status: "running" },
    orderBy: { createdAt: "desc" }
  });
  if (running) return running;

  const cookie = await getBilibiliCookie();
  await validateBilibiliLoginCookie(cookie);
  const blockedWords = normalizeBlockedWords(options.blockedWords);

  const run = await prisma.commentAnalysisRun.create({
    data: {
      videoId,
      status: "running",
      phase: "queued",
      sortOrder: normalizeCommentSortOrder(options.sortOrder),
      limit: normalizeCommentLimit(options.limit),
      blockedWords,
      analyzerPath: getCommentAnalyzerPath(),
      progressMessage: "已创建任务，正在启动后台分析 worker...",
      startedAt: new Date()
    }
  });
  const artifactDir = path.join(getCommentArtifactRoot(), videoId, run.id);
  const updatedRun = await prisma.commentAnalysisRun.update({
    where: { id: run.id },
    data: { artifactDir }
  });

  await mkdir(artifactDir, { recursive: true });
  startWorkerProcess(run.id);
  return updatedRun;
}

export async function executeCommentAnalysis(runId: string) {
  const run = await prisma.commentAnalysisRun.findUnique({
    where: { id: runId },
    include: { video: true }
  });
  if (!run) throw new Error("评论分析任务不存在");

  const artifactDir = run.artifactDir ?? path.join(getCommentArtifactRoot(), run.videoId, run.id);
  const analyzerPath = getCommentAnalyzerPath();
  const pythonBin = getCommentAnalyzerPython();

  try {
    await rm(artifactDir, { recursive: true, force: true });
    await mkdir(artifactDir, { recursive: true });
    await updateRun(run.id, {
      status: "running",
      phase: "environment",
      artifactDir,
      analyzerPath,
      logs: "",
      errorMessage: null,
      progressMessage: "正在检查 Python 环境和原项目依赖..."
    });

    const cookie = await getBilibiliCookie();
    const account = await validateBilibiliLoginCookie(cookie);
    await appendRunLog(run.id, `已确认 B站登录态有效${account.name ? `：${account.name}` : ""}`);
    if (!existsSync(analyzerPath)) throw new Error(`评论分析项目不存在：${analyzerPath}`);
    if (!existsSync(pythonBin)) throw new Error(`Python 解释器不存在：${pythonBin}`);

    const result = await runArtifactBridge({
      runId: run.id,
      cookie,
      source: run.video.url || run.video.platformVideoId,
      limit: run.limit,
      sortOrder: normalizeCommentSortOrder(run.sortOrder),
      blockedWords: parseBlockedWords(run.blockedWords),
      analyzerPath,
      artifactDir,
      pythonBin
    });

    await updateRun(run.id, {
      phase: "saving_cache",
      progressMessage: "正在把原项目 CSV 同步到本地检索缓存..."
    });
    const parsedComments = result.csvPath ? parseAnalyzerCsv(await readFile(result.csvPath, "utf-8")) : [];
    await replaceVideoCommentsFromCsv(run.videoId, run.id, parsedComments);

    return updateRun(run.id, {
      status: "success",
      phase: "completed",
      totalCount: result.totalCount,
      fetchedCount: parsedComments.length || result.fetchedCount,
      contentInfoPath: result.contentInfoPath,
      csvPath: result.csvPath,
      mapHtmlPath: result.mapHtmlPath,
      wordcloudHtmlPath: result.wordcloudHtmlPath,
      pythonVersion: result.pythonVersion,
      analyzerPath: result.analyzerPath ?? analyzerPath,
      progressMessage: result.message ?? `分析完成：已生成原项目 CSV、地图和词云产物，共保存 ${parsedComments.length || result.fetchedCount} 条主评论。`,
      finishedAt: new Date()
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "评论分析失败";
    await updateRun(run.id, {
      status: "failed",
      phase: "failed",
      errorMessage: message,
      progressMessage: message,
      finishedAt: new Date()
    });
    await appendRunLog(run.id, `ERROR ${message}`);
    throw error;
  }
}

export async function getVideoCommentAnalysis(videoId: string) {
  let run = await prisma.commentAnalysisRun.findFirst({
    where: { videoId },
    orderBy: { createdAt: "desc" }
  });
  if (run?.status === "running" && Date.now() - run.updatedAt.getTime() > 30 * 60 * 1000) {
    run = await updateRun(run.id, {
      status: "failed",
      phase: "failed",
      errorMessage: "任务长时间没有进展，已自动停止。请稍后重新分析。",
      progressMessage: "任务长时间没有进展，已自动停止。",
      finishedAt: new Date()
    });
  }

  const resultWhere = run?.status === "success" ? { videoId, runId: run.id } : null;
  const comments = resultWhere
    ? await prisma.videoComment.findMany({
        where: resultWhere,
        orderBy: [{ likes: "desc" }, { ctime: "desc" }],
        take: 300
      })
    : [];
  const summaryComments = resultWhere ? await prisma.videoComment.findMany({ where: resultWhere }) : [];
  const blockedWords = parseBlockedWords(run?.blockedWords);

  return {
    run,
    artifactUrls: run ? buildArtifactUrls(videoId, run) : null,
    comments,
    summary: summarizeComments(summaryComments, blockedWords)
  };
}

export async function clearVideoCommentAnalysis(videoId: string) {
  const video = await prisma.video.findUnique({ where: { id: videoId }, select: { id: true } });
  if (!video) throw new Error("视频不存在");

  const runs = await prisma.commentAnalysisRun.findMany({
    where: { videoId },
    select: { artifactDir: true }
  });
  let deletedArtifactDirs = 0;
  for (const run of runs) {
    if (!run.artifactDir) continue;
    await rm(run.artifactDir, { recursive: true, force: true });
    deletedArtifactDirs += 1;
  }

  const result = await prisma.$transaction(async (tx) => {
    const comments = await tx.videoComment.deleteMany({ where: { videoId } });
    const deletedRuns = await tx.commentAnalysisRun.deleteMany({ where: { videoId } });
    return {
      deletedComments: comments.count,
      deletedRuns: deletedRuns.count
    };
  });
  return { ...result, deletedArtifactDirs };
}

export async function buildVideoCommentsCsv(videoId: string) {
  const run = await prisma.commentAnalysisRun.findFirst({
    where: { videoId, status: "success", csvPath: { not: null } },
    orderBy: { createdAt: "desc" }
  });
  if (run?.csvPath && existsSync(run.csvPath)) {
    return readFile(run.csvPath, "utf-8");
  }

  const comments = await prisma.videoComment.findMany({
    where: { videoId },
    orderBy: { ctime: "desc" }
  });
  const header = ["bvid", "upname", "sex", "content", "pictures", "rpid", "oid", "mid", "parent", "fans_grade", "ctime", "like", "following", "level", "location"];
  const rows = comments.map((comment) => [
    comment.bvid,
    comment.username ?? "",
    comment.sex ?? "保密",
    comment.content,
    "",
    comment.rpid,
    comment.oid,
    comment.mid ?? "",
    comment.parentRpid ?? "0",
    "0",
    comment.ctime ? String(Math.floor(comment.ctime.getTime() / 1000)) : "",
    String(comment.likes),
    "false",
    String(comment.level),
    comment.location ?? "未知"
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function buildArtifactUrls(videoId: string, run: { id: string; csvPath?: string | null; mapHtmlPath?: string | null; wordcloudHtmlPath?: string | null; contentInfoPath?: string | null }) {
  const base = `/api/videos/${videoId}/comments/artifacts/${run.id}`;
  return {
    csv: run.csvPath ? `${base}/${encodeURIComponent(path.basename(run.csvPath))}` : null,
    mapHtml: run.mapHtmlPath ? `${base}/${encodeURIComponent(path.basename(run.mapHtmlPath))}` : null,
    wordcloudHtml: run.wordcloudHtmlPath ? `${base}/${encodeURIComponent(path.basename(run.wordcloudHtmlPath))}` : null,
    contentInfo: run.contentInfoPath ? `${base}/${encodeURIComponent(path.basename(run.contentInfoPath))}` : null
  };
}

export function resolveCommentArtifactPath(artifactDir: string, segments: string[]) {
  if (segments.length === 0) return null;
  if (segments.some((segment) => !segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\"))) return null;
  const root = path.resolve(artifactDir);
  const target = path.resolve(root, ...segments);
  const relative = path.relative(root, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return target;
}

export function parseAnalyzerCsv(csv: string): ParsedAnalyzerComment[] {
  const rows = parseCsvRows(csv);
  if (rows.length < 2) return [];
  const headers = rows[0].map((header) => header.trim());
  const index = new Map(headers.map((header, position) => [header, position]));
  const value = (row: string[], key: string) => row[index.get(key) ?? -1]?.trim() ?? "";

  return rows
    .slice(1)
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => {
      const parent = value(row, "parent");
      const timestamp = Number(value(row, "ctime"));
      const level = Number(value(row, "level"));
      const likes = Number(value(row, "like"));
      const sex = value(row, "sex");
      const location = normalizeLocation(value(row, "location"));
      return {
        bvid: value(row, "bvid"),
        username: value(row, "upname"),
        sex: sex === "男" || sex === "女" ? sex : "保密",
        content: value(row, "content"),
        rpid: value(row, "rpid"),
        oid: value(row, "oid"),
        mid: value(row, "mid"),
        parentRpid: parent && parent !== "0" ? parent : null,
        isReply: Boolean(parent && parent !== "0"),
        ctime: Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp * 1000).toISOString() : null,
        likes: Number.isFinite(likes) ? Math.max(0, Math.floor(likes)) : 0,
        level: Number.isFinite(level) ? Math.max(0, Math.min(Math.floor(level), 6)) : 0,
        location
      };
    })
    .filter((comment) => comment.rpid && comment.content);
}

export function summarizeComments(comments: CommentRecord[], blockedWords: string[] = []) {
  const uniqueUsers = new Set(comments.map((comment) => comment.mid).filter(Boolean));
  const locationMap = new Map<string, { location: string; comments: number; users: Set<string>; likes: number }>();
  const sexMap = new Map<string, number>();
  const levelMap = new Map<number, number>();

  for (const comment of comments) {
    const location = normalizeLocation(comment.location);
    const locationStat = locationMap.get(location) ?? { location, comments: 0, users: new Set<string>(), likes: 0 };
    locationStat.comments += 1;
    locationStat.likes += comment.likes ?? 0;
    if (comment.mid) locationStat.users.add(comment.mid);
    locationMap.set(location, locationStat);

    const sex = comment.sex && ["男", "女", "保密"].includes(comment.sex) ? comment.sex : "保密";
    sexMap.set(sex, (sexMap.get(sex) ?? 0) + 1);
    const level = Math.max(0, Math.min(comment.level ?? 0, 6));
    levelMap.set(level, (levelMap.get(level) ?? 0) + 1);
  }

  return {
    totalComments: comments.length,
    uniqueUsers: uniqueUsers.size,
    totalLikes: comments.reduce((sum, comment) => sum + (comment.likes ?? 0), 0),
    locations: [...locationMap.values()]
      .map((item) => ({ location: item.location, comments: item.comments, users: item.users.size, likes: item.likes }))
      .sort((a, b) => b.comments - a.comments)
      .slice(0, 20),
    sexes: ["男", "女", "保密"].map((sex) => ({ sex, count: sexMap.get(sex) ?? 0 })),
    levels: [0, 1, 2, 3, 4, 5, 6].map((level) => ({ level, count: levelMap.get(level) ?? 0 })),
    keywords: extractKeywords(comments.map((comment) => comment.content), 30, blockedWords),
    topComments: [...comments]
      .sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0))
      .slice(0, 10)
      .map((comment) => ({
        id: comment.id ?? comment.rpid ?? comment.content,
        content: comment.content,
        username: comment.username ?? "未知用户",
        likes: comment.likes ?? 0,
        location: normalizeLocation(comment.location),
        ctime: comment.ctime instanceof Date ? comment.ctime.toISOString() : comment.ctime ?? null
      }))
  };
}

export function extractKeywords(texts: string[], limit = 30, blockedWords: string[] = []) {
  const counts = new Map<string, number>();
  const blocked = new Set(blockedWords.map((word) => word.toLowerCase()).filter(Boolean));
  for (const text of texts) {
    for (const token of tokenizeComment(text)) {
      if (blocked.has(token.toLowerCase())) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "zh-CN"))
    .slice(0, limit);
}

export function tokenizeComment(text: string) {
  const normalized = text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{Script=Han}A-Za-z0-9]+/gu, " ")
    .trim()
    .toLowerCase();
  const tokens: string[] = [];
  for (const segment of normalized.split(/\s+/).filter(Boolean)) {
    if (/^[a-z0-9]{2,}$/i.test(segment)) {
      if (isMeaningfulKeyword(segment)) tokens.push(segment);
      continue;
    }
    const chineseMatches = segment.match(/\p{Script=Han}{2,}/gu) ?? [];
    for (const match of chineseMatches) {
      for (const token of segmentChineseNounPhrases(match)) {
        if (isMeaningfulKeyword(token)) tokens.push(token);
      }
    }
  }
  return tokens;
}

function startWorkerProcess(runId: string) {
  const tsxPath = path.join(process.cwd(), "node_modules", ".bin", "tsx");
  if (!existsSync(tsxPath)) throw new Error(`无法启动评论分析 worker：缺少 ${tsxPath}`);
  const child = spawn(tsxPath, ["-r", "tsconfig-paths/register", path.join(process.cwd(), "scripts", "comment-analysis-worker.ts"), runId], {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore"
  });
  child.unref();
}

async function runArtifactBridge({
  runId,
  cookie,
  source,
  limit,
  sortOrder,
  analyzerPath,
  artifactDir,
  pythonBin,
  blockedWords
}: {
  runId: string;
  cookie: string;
  source: string;
  limit: number;
  sortOrder: CommentSortOrder;
  analyzerPath: string;
  artifactDir: string;
  pythonBin: string;
  blockedWords: string[];
}): Promise<BridgeResult> {
  const bridgePath = path.join(process.cwd(), "scripts", "comment_analyzer_bridge.py");
  const child = spawn(pythonBin, [bridgePath], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"]
  });

  child.stdin.write(
    JSON.stringify({
      analyzerPath,
      cookie,
      source,
      limit,
      sortOrder,
      blockedWords,
      outputDir: artifactDir
    })
  );
  child.stdin.end();

  let stdoutBuffer = "";
  let stderrBuffer = "";
  let result: BridgeResult | null = null;
  let updateQueue = Promise.resolve();

  const queue = (work: () => Promise<void>) => {
    updateQueue = updateQueue.then(work).catch((error) => {
      stderrBuffer += (error instanceof Error ? error.message : String(error)) + "\n";
    });
  };

  child.stderr.on("data", (chunk) => {
    stderrBuffer += chunk.toString();
  });

  child.stdout.on("data", (chunk) => {
    stdoutBuffer += chunk.toString();
    const lines = stdoutBuffer.split(/\r?\n/);
    stdoutBuffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      handleBridgeLine(line, runId, queue, (payload) => {
        result = payload;
      }, (errorLine) => {
        stderrBuffer += errorLine + "\n";
      });
    }
  });

  const exitCode = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });

  if (stdoutBuffer.trim()) {
    handleBridgeLine(stdoutBuffer, runId, queue, (payload) => {
      result = payload;
    }, (errorLine) => {
      stderrBuffer += errorLine + "\n";
    });
  }
  await updateQueue;

  if (exitCode !== 0 || !result) {
    const detail = stderrBuffer.trim() || `退出码 ${exitCode}`;
    throw new Error(`评论分析项目执行失败：${detail}`);
  }

  return result;
}

function handleBridgeLine(line: string, runId: string, queue: (work: () => Promise<void>) => void, setResult: (payload: BridgeResult) => void, onParseError: (line: string) => void) {
  try {
    const payload = JSON.parse(line) as BridgeEvent;
    if (payload.type === "result") {
      setResult({
        totalCount: payload.totalCount ?? 0,
        fetchedCount: payload.fetchedCount ?? 0,
        contentInfoPath: payload.contentInfoPath,
        csvPath: payload.csvPath,
        mapHtmlPath: payload.mapHtmlPath,
        wordcloudHtmlPath: payload.wordcloudHtmlPath,
        geojsonPath: payload.geojsonPath,
        wordcloudDataPath: payload.wordcloudDataPath,
        pythonVersion: payload.pythonVersion,
        analyzerPath: payload.analyzerPath,
        message: payload.message
      });
    }

    if (payload.type === "log" && payload.message) {
      queue(() => appendRunLog(runId, payload.message ?? ""));
      return;
    }

    if (payload.type === "phase" || payload.type === "progress" || payload.type === "artifact" || payload.type === "environment") {
      queue(async () => {
        if (payload.message) await appendRunLog(runId, payload.message);
        await updateRun(runId, {
          phase: payload.phase,
          progressMessage: payload.message,
          fetchedCount: payload.fetchedCount,
          totalCount: payload.totalCount,
          pythonVersion: payload.pythonVersion,
          analyzerPath: payload.analyzerPath,
          contentInfoPath: payload.contentInfoPath,
          csvPath: payload.csvPath,
          mapHtmlPath: payload.mapHtmlPath,
          wordcloudHtmlPath: payload.wordcloudHtmlPath
        });
      });
      return;
    }

    if (payload.type === "error") {
      const message = payload.message || payload.error || "评论分析项目执行失败";
      queue(() => appendRunLog(runId, `ERROR ${message}`));
      onParseError(message);
    }
  } catch {
    onParseError(line);
  }
}

async function updateRun(id: string, data: Record<string, unknown>) {
  const cleaned = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  return prisma.commentAnalysisRun.update({
    where: { id },
    data: cleaned
  });
}

async function appendRunLog(runId: string, line: string) {
  const run = await prisma.commentAnalysisRun.findUnique({
    where: { id: runId },
    select: { logs: true }
  });
  if (!run) return;
  const lines = [...(run.logs ? run.logs.split("\n") : []), `[${new Date().toISOString()}] ${line}`].slice(-MAX_LOG_LINES);
  await prisma.commentAnalysisRun.update({
    where: { id: runId },
    data: { logs: lines.join("\n") }
  });
}

async function replaceVideoCommentsFromCsv(videoId: string, runId: string, comments: ParsedAnalyzerComment[]) {
  await prisma.$transaction(async (tx) => {
    await tx.videoComment.deleteMany({ where: { videoId } });
    for (const comment of comments) {
      await tx.videoComment.create({
        data: {
          videoId,
          runId,
          rpid: comment.rpid,
          parentRpid: comment.parentRpid,
          isReply: comment.isReply,
          oid: comment.oid,
          bvid: comment.bvid,
          content: comment.content,
          username: comment.username || null,
          mid: comment.mid || null,
          sex: comment.sex,
          level: comment.level,
          location: comment.location,
          likes: comment.likes,
          ctime: comment.ctime ? new Date(comment.ctime) : null
        }
      });
    }
  });
}

function parseCsvRows(csv: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    const next = csv[index + 1];
    if (quoted) {
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function segmentChineseNounPhrases(text: string) {
  const hints = NOUN_HINTS.filter((word) => text.includes(word));
  if (hints.length > 0) return hints;
  if (text.length <= 4) return [text];

  const terms: string[] = [];
  for (let size = Math.min(4, text.length); size >= 2; size -= 1) {
    for (let index = 0; index <= text.length - size; index += 1) {
      const token = text.slice(index, index + size);
      if (looksLikeNounPhrase(token)) terms.push(token);
    }
    if (terms.length > 0) break;
  }
  return terms;
}

function looksLikeNounPhrase(token: string) {
  if (STOP_WORDS.has(token)) return false;
  if (/^[这那的了是不有在和也都就还要让说为]/.test(token)) return false;
  if (/[的是了吧吗呢啊呀哦嘛么]$/.test(token)) return false;
  return NOUN_SUFFIXES.some((suffix) => token.endsWith(suffix)) || NOUN_HINTS.some((hint) => token === hint || token.includes(hint));
}

function isMeaningfulKeyword(token: string) {
  if (token.length < 2) return false;
  if (STOP_WORDS.has(token)) return false;
  if (/^\d+$/.test(token) && token.length < 4) return false;
  if (/^[这那的了是不有在和也都就还要让说为]/.test(token)) return false;
  if (/^[\p{Script=Han}]+$/u.test(token)) return looksLikeNounPhrase(token) || NOUN_HINTS.includes(token);
  return true;
}

function normalizeLocation(value?: string | null) {
  const location = value?.trim().replace(/^IP属地[:：]\s*/, "");
  return location || "未知";
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}
