import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { DEFAULT_DASHBOARD_CONFIG, normalizeDashboardConfig } from "@/lib/settings";

const projectDir = "/Users/centaurus/Documents/数据看板";
const userDataDir = path.join(projectDir, ".auth", "bilibili-browser");
const debugPort = 9333;
const chromeCandidates = ["Google Chrome", "Microsoft Edge", "Chromium"];

type DevtoolsTarget = {
  type?: string;
  url?: string;
  webSocketDebuggerUrl?: string;
};

type Cookie = {
  name: string;
  value: string;
  domain: string;
};

async function main() {
  await mkdir(userDataDir, { recursive: true });
  const browserName = await openBrowser();
  console.log(`已打开 ${browserName} 专用登录窗口。`);
  console.log("请在新窗口里登录 B站。登录成功后保持窗口打开，我会自动保存 Cookie。");

  const cookies = await waitForBilibiliCookies();
  const cookieHeader = cookies
    .filter((cookie) => cookie.domain.includes("bilibili.com") || cookie.domain.includes("biliapi.net"))
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");

  await saveCookie(cookieHeader);
  console.log("B站 Cookie 已保存到看板设置。现在可以回到看板重新导入空间。");
  process.exit(0);
}

async function openBrowser() {
  for (const name of chromeCandidates) {
    const ok = await runOpen(name);
    if (ok) return name;
  }
  throw new Error("没有找到 Google Chrome、Microsoft Edge 或 Chromium。请先安装其中一个浏览器。");
}

function runOpen(browserName: string) {
  return new Promise<boolean>((resolve) => {
    const child = spawn("open", [
      "-na",
      browserName,
      "--args",
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${debugPort}`,
      "--no-first-run",
      "--new-window",
      "https://www.bilibili.com"
    ]);
    child.on("exit", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

async function waitForBilibiliCookies() {
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    try {
      const cookies = await readCookiesFromBrowser();
      const hasLoginCookie = cookies.some((cookie) => cookie.name === "SESSDATA" || cookie.name === "DedeUserID");
      if (hasLoginCookie) return cookies;
    } catch {
      // The browser can take a moment to expose the devtools endpoint.
    }
    await sleep(3000);
    console.log("等待 B站登录中...");
  }
  throw new Error("10 分钟内没有检测到 B站登录 Cookie。请重新运行登录助手。");
}

async function readCookiesFromBrowser() {
  const targets = (await fetchJson(`http://127.0.0.1:${debugPort}/json/list`)) as DevtoolsTarget[];
  const target = targets.find((item) => item.type === "page" && item.webSocketDebuggerUrl) ?? targets.find((item) => item.webSocketDebuggerUrl);
  if (!target?.webSocketDebuggerUrl) throw new Error("没有找到浏览器调试页面");
  return callCdpForCookies(target.webSocketDebuggerUrl);
}

function callCdpForCookies(wsUrl: string) {
  return new Promise<Cookie[]>((resolve, reject) => {
    const socket = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("读取 Cookie 超时"));
    }, 10000);

    socket.addEventListener("open", () => {
      socket.send(JSON.stringify({ id: 1, method: "Network.getAllCookies" }));
    });
    socket.addEventListener("message", (event) => {
      const payload = JSON.parse(String(event.data));
      if (payload.id !== 1) return;
      clearTimeout(timer);
      socket.close();
      resolve(payload.result?.cookies ?? []);
    });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("连接浏览器调试端口失败"));
    });
  });
}

async function fetchJson(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`请求失败：${response.status}`);
  return response.json();
}

async function saveCookie(cookieHeader: string) {
  const setting = await prisma.dashboardSetting.findUnique({ where: { key: "dashboard_config" } });
  const current = setting ? normalizeDashboardConfig(JSON.parse(setting.value)) : DEFAULT_DASHBOARD_CONFIG;
  const next = normalizeDashboardConfig({ ...current, bilibiliCookie: cookieHeader });
  await prisma.dashboardSetting.upsert({
    where: { key: "dashboard_config" },
    create: { key: "dashboard_config", value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) }
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await prisma.$disconnect();
  process.exit(1);
});
