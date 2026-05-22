import SettingsForm from "@/components/settings-form";
import { getDashboardConfig, METRIC_DEFINITIONS } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const config = await getDashboardConfig();

  return (
    <div className="space-y-6">
      <section className="rounded border border-line bg-white p-5">
        <p className="text-sm text-bilibili">自定义规则</p>
        <h1 className="mt-1 text-2xl font-semibold">看板设置</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          在这里决定页面显示哪些变量、理解每个变量的计算方式，并调整爆款、快速增长、开局偏弱等判断标准。可视化相关设置已统一放到“自定义可视化”页面。
        </p>
      </section>
      <SettingsForm config={config} metrics={METRIC_DEFINITIONS} />
    </div>
  );
}
