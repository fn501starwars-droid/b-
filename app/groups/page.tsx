import Link from "next/link";
import AutoGroupButton from "@/components/auto-group-button";
import GroupBulkAssigner from "@/components/group-bulk-assigner";
import GroupManager from "@/components/group-manager";
import { listGroups } from "@/lib/groups";
import { listVideos } from "@/lib/video-service";

export const dynamic = "force-dynamic";

export default async function GroupsPage() {
  const groups = await listGroups();
  const videos = await listVideos();
  const videoRows = videos.map((video) => ({
    id: video.id,
    title: video.title ?? video.platformVideoId,
    author: video.author ?? "未知作者",
    publishedAt: video.publishedAt?.toISOString() ?? null,
    groups: video.groupMemberships.map((membership) => membership.group)
  }));

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded border border-line bg-white p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-ink">
            返回总览
          </Link>
          <h1 className="mt-3 text-2xl font-semibold">内容分组管理</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">
            维护内容分组名称、颜色和描述。一键地理分区只识别标题里的国家、地区、大洲和海域，没有地理元素的视频会保持未分组。
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/groups/performance" className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium text-ink hover:border-bilibili">
            分组表现
          </Link>
          <AutoGroupButton />
        </div>
      </section>
      <GroupManager initialGroups={groups} />
      <GroupBulkAssigner videos={videoRows} groups={groups} />
    </div>
  );
}
