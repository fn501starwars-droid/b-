# B站视频数据追踪 MVP

本项目是一个本地版半自动内容数据追踪系统。用户输入 B站空间链接后，系统会扫描该账号投稿、批量抓取公开视频指标、创建视频档案、保存数据快照、计算增长趋势，并自动识别爆款或异常状态。也支持输入单条 BV 视频链接。

## 本地启动

可以直接双击项目里的 `LaunchDashboard.app` 或 `启动B站视频数据看板.command`。启动器使用生产模式运行，比 `next dev` 占用内存更低。

如果 B站空间导入提示 412 或请求过于频繁，双击 `登录B站获取Cookie.command`，在打开的专用浏览器窗口登录 B站，助手会自动把 Cookie 保存到本机看板设置。

如果想手动启动：

```bash
cp .env.example .env
npm install
npm run db:push
npm run dev
```

打开 `http://127.0.0.1:3000`。

后台定时刷新可单独运行：

```bash
npm run worker
```

## 使用方式

在 `/videos/new` 输入下面任意一种链接：

```text
https://space.bilibili.com/123456
https://www.bilibili.com/video/BVxxxxxxxxxx
```

空间链接会分页扫描账号投稿列表，并逐条抓取完整公开视频数据；单条视频链接只创建这一条视频档案。

为减少 B站风控，空间导入默认只处理最近 30 条视频，每条视频之间等待 3.5 秒，并跳过 12 小时内已经有快照的视频。可以在 `.env` 中调整：

```bash
BILIBILI_SPACE_IMPORT_MAX_VIDEOS="30"
BILIBILI_SPACE_IMPORT_DELAY_MS="3500"
BILIBILI_SPACE_IMPORT_RECENT_SNAPSHOT_HOURS="12"
```

## MVP 范围

- 只支持 B站空间链接和 B站公开视频链接。
- 不依赖登录态，不硬编码 Cookie。
- 只抓取公开指标：播放、点赞、评论、转发、收藏、投币、弹幕等。
- 完播率、点击率、曝光量、涨粉等创作者后台数据保留为字段，第一版不自动采集。

## 主要页面

- `/` 视频总览
- `/videos/new` 添加视频
- `/videos/[id]` 视频详情
- `/alerts` 提醒中心
