import type { Metadata } from "next";
import Link from "next/link";
import { ensureAutoUpdateScheduler } from "@/lib/auto-update-service";
import "./globals.css";

export const metadata: Metadata = {
  title: "B站视频数据追踪",
  description: "半自动 B站视频数据追踪 MVP"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  ensureAutoUpdateScheduler();

  return (
    <html lang="zh-CN">
      <body>
        <header className="border-b border-line bg-white/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link href="/" className="text-lg font-semibold tracking-normal">
              小王Albert 视频数据追踪
            </Link>
            <nav className="flex items-center gap-2 text-sm">
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/">
                总览
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/videos/new">
                添加视频
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/videos">
                视频列表
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/alerts">
                提醒
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/groups">
                分组
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/visualizations">
                可视化
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/atlas">
                电子地图册
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/auto-update">
                自动更新
              </Link>
              <Link className="rounded px-3 py-2 text-muted hover:bg-paper hover:text-ink" href="/settings">
                设置
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-6">{children}</main>
      </body>
    </html>
  );
}
