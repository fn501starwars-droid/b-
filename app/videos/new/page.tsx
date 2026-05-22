import Link from "next/link";
import NewVideoForm from "@/components/new-video-form";

export default function NewVideoPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/" className="text-sm text-muted hover:text-ink">
        返回总览
      </Link>
      <section className="rounded border border-line bg-white p-5">
        <h1 className="text-xl font-semibold">导入 B站视频</h1>
        <p className="mt-2 text-sm text-muted">
          粘贴 B站空间链接会自动扫描该账号投稿并批量建档；粘贴单条 BV 链接则只导入这一条视频。
        </p>
        <NewVideoForm />
      </section>
    </div>
  );
}
