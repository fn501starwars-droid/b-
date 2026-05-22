"use client";

import Link from "next/link";
import { useState } from "react";
import { AtlasMap, type AtlasGeoFeature, type AtlasPayload } from "@/components/atlas/atlas-explorer";
import { formatNumber } from "@/lib/format";

export default function AtlasHomeCard({ data, geoFeatures }: { data: AtlasPayload; geoFeatures: AtlasGeoFeature[] }) {
  const [selectedCode, setSelectedCode] = useState(() => data.countries.find((country) => country.videos.length)?.code ?? data.countries[0]?.code ?? "");
  const selectedCountry = data.countries.find((country) => country.code === selectedCode);

  return (
    <section className="rounded border border-line bg-white p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm text-bilibili">电子地图册</p>
          <h2 className="mt-1 text-xl font-semibold">国家覆盖地图</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            首页同步展示“{data.atlasGroupName}”系列的国家覆盖情况。点击国家可以查看当前绑定数量，完整绑定和主视频设置在电子地图册页面完成。
          </p>
        </div>
        <Link href="/atlas" className="inline-flex h-10 items-center justify-center rounded bg-bilibili px-4 text-sm font-medium text-white">
          打开电子地图册
        </Link>
      </div>

      {!data.atlasGroupExists ? (
        <div className="mt-4 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          还没有“电子地图册”内容分组。创建分组并加入视频后，这里会显示国家覆盖情况。
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 md:grid-cols-4">
        <AtlasStat label="覆盖国家" value={String(data.stats.coveredCountryCount)} />
        <AtlasStat label="已绑定视频" value={String(data.stats.boundVideoCount)} />
        <AtlasStat label="待指定主视频" value={String(data.stats.missingPrimaryCount)} />
        <AtlasStat label="系列视频总数" value={String(data.stats.atlasVideoCount)} />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <AtlasMap countries={data.countries} selectedCode={selectedCode} onSelect={setSelectedCode} mapSvg={null} geoFeatures={geoFeatures} compact title="首页地图预览" />
        <div className="rounded border border-line bg-paper p-4">
          <p className="text-sm text-muted">当前选中</p>
          <h3 className="mt-1 text-lg font-semibold">
            {selectedCountry?.name ?? "暂无国家"}
            {selectedCountry ? <span className="ml-2 text-sm text-muted">{selectedCountry.code}</span> : null}
          </h3>
          <p className="mt-3 text-sm text-muted">
            {selectedCountry?.videos.length ? `已绑定 ${selectedCountry.videos.length} 条视频。` : selectedCountry ? "暂未绑定视频。" : "暂无地图数据。"}
          </p>
          {selectedCountry?.videos.slice(0, 3).map((video) => (
            <Link key={video.id} href={`/videos/${video.id}`} className="mt-3 block rounded border border-line bg-white p-3 text-sm hover:border-bilibili">
              <span className="line-clamp-2 font-medium">{video.title}</span>
              {video.isPrimary ? <span className="mt-1 block text-xs text-bilibili">主视频</span> : null}
              <span className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
                <span className="rounded bg-paper px-2 py-1">播放 {formatNumber(video.views)}</span>
                <span className="rounded bg-paper px-2 py-1">互动 {formatNumber(video.interactions)}</span>
              </span>
            </Link>
          ))}
          {selectedCountry && selectedCountry.videos.length > 3 ? <p className="mt-3 text-xs text-muted">还有 {selectedCountry.videos.length - 3} 条，进入电子地图册查看。</p> : null}
        </div>
      </div>
    </section>
  );
}

function AtlasStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-paper p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}
