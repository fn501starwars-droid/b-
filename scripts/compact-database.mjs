import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";

const dbPath = path.join(process.cwd(), "prisma", "dev.db");

if (!existsSync(dbPath)) {
  console.log("没有找到本地数据库 prisma/dev.db。");
  process.exit(0);
}

const before = statSync(dbPath).size;

execFileSync(
  "sqlite3",
  [
    dbPath,
    [
      "update VideoSnapshot set rawData = null where rawData is not null;",
      "update FollowerSnapshot set rawData = null where rawData is not null;",
      "delete from CrawlerJob where status in ('success', 'failed') and createdAt < datetime('now', '-30 days');",
      "delete from Alert where isRead = 1 and createdAt < datetime('now', '-30 days');",
      "vacuum;"
    ].join(" ")
  ],
  { stdio: "inherit" }
);

const after = statSync(dbPath).size;
const saved = Math.max(0, before - after);

console.log(`数据库压缩完成：${formatBytes(before)} -> ${formatBytes(after)}，节省 ${formatBytes(saved)}。`);

function formatBytes(value) {
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)}MB`;
  if (value >= 1024) return `${(value / 1024).toFixed(1)}KB`;
  return `${value}B`;
}
