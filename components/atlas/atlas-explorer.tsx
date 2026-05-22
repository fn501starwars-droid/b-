"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, PointerEvent, WheelEvent } from "react";
import { formatDate, formatNumber } from "@/lib/format";

export type AtlasVideo = {
  id: string;
  title: string;
  url: string;
  author: string;
  publishedAt: string | null;
  coverUrl: string | null;
  views: number;
  interactions: number;
  source?: string;
  isPrimary?: boolean;
};

export type AtlasCountry = {
  code: string;
  name: string;
  aliases: string[];
  svgElementId: string;
  position: [number, number];
  videos: AtlasVideo[];
};

type MapCountry = AtlasCountry & {
  bindable: boolean;
  displayName: string;
};

export type AtlasGeoFeature = {
  type: "Feature";
  id?: string;
  properties?: {
    name?: string;
    [key: string]: unknown;
  };
  geometry?: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
};

type AtlasGeoPath = {
  code: string;
  name: string;
  d: string;
};

export type AtlasPayload = {
  atlasGroupExists: boolean;
  atlasGroupName: string;
  countries: AtlasCountry[];
  videos: AtlasVideo[];
  unboundVideos: AtlasVideo[];
  stats: {
    coveredCountryCount: number;
    boundVideoCount: number;
    missingPrimaryCount: number;
    atlasVideoCount: number;
  };
};

export default function AtlasExplorer({
  initialData,
  mapSvg,
  geoFeatures
}: {
  initialData: AtlasPayload;
  mapSvg: string | null;
  geoFeatures: AtlasGeoFeature[];
}) {
  const [data, setData] = useState(initialData);
  const [selectedCode, setSelectedCode] = useState(() => initialData.countries.find((country) => country.videos.length)?.code ?? initialData.countries[0]?.code ?? "");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "covered" | "uncovered" | "missingPrimary">("all");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedCountry = data.countries.find((country) => country.code === selectedCode) ?? data.countries[0];
  const selectedVideoIds = selectedCountry?.videos.map((video) => video.id) ?? [];
  const primaryVideo = selectedCountry?.videos.find((video) => video.isPrimary);
  const moreVideos = selectedCountry?.videos.filter((video) => !video.isPrimary) ?? [];

  const visibleCountries = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return data.countries.filter((country) => {
      const matchesQuery =
        !keyword ||
        country.name.toLowerCase().includes(keyword) ||
        country.code.toLowerCase().includes(keyword) ||
        country.aliases.some((alias) => alias.toLowerCase().includes(keyword));
      const hasVideos = country.videos.length > 0;
      const hasPrimary = country.videos.some((video) => video.isPrimary);
      const matchesFilter =
        filter === "all" ||
        (filter === "covered" && hasVideos) ||
        (filter === "uncovered" && !hasVideos) ||
        (filter === "missingPrimary" && hasVideos && !hasPrimary);
      return matchesQuery && matchesFilter;
    });
  }, [data.countries, filter, query]);

  async function refreshAtlas(nextSelectedCode = selectedCode) {
    const response = await fetch("/api/atlas", { cache: "no-store" });
    const payload = await response.json();
    if (response.ok) {
      setData(payload);
      setSelectedCode(payload.countries.some((country: AtlasCountry) => country.code === nextSelectedCode) ? nextSelectedCode : payload.countries[0]?.code ?? "");
    }
  }

  async function saveCountryVideos(videoIds: string[]) {
    if (!selectedCountry) return;
    setBusy(true);
    setMessage("");
    const response = await fetch(`/api/atlas/countries/${selectedCountry.code}/videos`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ videoIds })
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(payload.error ?? "更新绑定失败");
      return;
    }
    setData(payload);
    setSelectedCode(selectedCountry.code);
    setMessage("国家视频绑定已更新。");
  }

  async function setPrimary(videoId: string | null) {
    if (!selectedCountry) return;
    setBusy(true);
    setMessage("");
    const response = await fetch(`/api/atlas/countries/${selectedCountry.code}/primary`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ videoId })
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(payload.error ?? "设置主视频失败");
      return;
    }
    setData(payload);
    setSelectedCode(selectedCountry.code);
    setMessage(videoId ? "主视频已设置。" : "主视频已清空。");
  }

  return (
    <div className="space-y-6">
      <section className="rounded border border-line bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <Link href="/" className="text-sm text-muted hover:text-ink">
              返回总览
            </Link>
            <h1 className="mt-3 text-2xl font-semibold">电子地图册</h1>
          </div>
        </div>

        {!data.atlasGroupExists ? (
          <div className="mt-4 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            还没有“电子地图册”内容分组。请先在分组管理里创建这个分组，并把相关视频加入分组。
          </div>
        ) : null}

        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <MetricCard label="覆盖国家" value={String(data.stats.coveredCountryCount)} />
          <MetricCard label="已绑定视频" value={String(data.stats.boundVideoCount)} />
          <MetricCard label="待指定主视频" value={String(data.stats.missingPrimaryCount)} />
          <MetricCard label="系列视频总数" value={String(data.stats.atlasVideoCount)} />
        </div>
        {message ? <p className="mt-4 text-sm text-muted">{message}</p> : null}
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.65fr)]">
        <div className="space-y-4">
          <AtlasMap countries={data.countries} selectedCode={selectedCode} onSelect={setSelectedCode} mapSvg={mapSvg} geoFeatures={geoFeatures} />
          <CountryBrowser
            countries={visibleCountries}
            selectedCode={selectedCode}
            query={query}
            filter={filter}
            onQuery={setQuery}
            onFilter={setFilter}
            onSelect={setSelectedCode}
          />
        </div>

        <CountryPanel
          country={selectedCountry}
          atlasVideos={data.videos}
          selectedVideoIds={selectedVideoIds}
          primaryVideo={primaryVideo}
          moreVideos={moreVideos}
          busy={busy}
          onSave={saveCountryVideos}
          onSetPrimary={setPrimary}
        />
      </section>
    </div>
  );
}

export function AtlasMap({
  countries,
  selectedCode,
  onSelect,
  mapSvg,
  geoFeatures,
  compact = false,
  title = "世界地图"
}: {
  countries: AtlasCountry[];
  selectedCode: string;
  onSelect: (code: string) => void;
  mapSvg: string | null;
  geoFeatures: AtlasGeoFeature[];
  compact?: boolean;
  title?: string;
}) {
  void mapSvg;
  const missingMap = geoFeatures.length === 0;
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, width: 1000, height: 520 });
  const [mapMessage, setMapMessage] = useState("");
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; viewBox: typeof viewBox; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const mapCountries = useMemo(() => countries.map((country) => ({ ...country, bindable: true, displayName: country.name })), [countries]);
  const countriesByCode = useMemo(() => new Map(mapCountries.map((country) => [country.code, country])), [mapCountries]);
  const geoPaths = useMemo(() => buildAtlasGeoPaths(geoFeatures, mapCountries), [geoFeatures, mapCountries]);
  const heatScale = useMemo(() => buildHeatScale(mapCountries), [mapCountries]);
  const zoom = 1000 / viewBox.width;

  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(document.fullscreenElement === wrapperRef.current);
    }
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  async function toggleFullscreen() {
    if (!wrapperRef.current) return;
    if (document.fullscreenElement === wrapperRef.current) {
      await document.exitFullscreen();
      return;
    }
    await wrapperRef.current.requestFullscreen();
  }

  function handleMapClick(event: MouseEvent<HTMLDivElement>) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    selectMapElement(event.target as Element | null);
  }

  function selectMapElement(target: Element | null) {
    const countryElement = target?.closest("[data-atlas-country], [data-atlas-name]");
    const code = countryElement?.getAttribute("data-atlas-country");
    const name = countryElement?.getAttribute("data-atlas-name");
    const bindable = countryElement?.getAttribute("data-atlas-bindable") === "true";
    if (code && bindable) {
      const country = countriesByCode.get(code);
      setMapMessage(country?.videos.length ? `${country.displayName} 已绑定 ${country.videos.length} 条视频。` : `${country?.displayName ?? name ?? code} 暂未绑定视频。`);
      onSelect(code);
      return;
    }
    if (name) setMapMessage(`${name} 暂无本地绑定记录。`);
  }

  function changeZoom(nextZoom: number) {
    setViewBox((current) => zoomViewBox(current, Math.min(8, Math.max(0.8, nextZoom))));
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    changeZoom(zoom + (event.deltaY > 0 ? -0.18 : 0.18));
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, viewBox, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragMap(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.startX) > 3 || Math.abs(event.clientY - drag.startY) > 3) {
      drag.moved = true;
      suppressClickRef.current = true;
    }
    const bounds = mapRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const dx = ((event.clientX - drag.startX) / bounds.width) * drag.viewBox.width;
    const dy = ((event.clientY - drag.startY) / bounds.height) * drag.viewBox.height;
    setViewBox(clampViewBox({ ...drag.viewBox, x: drag.viewBox.x - dx, y: drag.viewBox.y - dy }));
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) {
      const element = document.elementFromPoint(event.clientX, event.clientY);
      selectMapElement(element);
    }
  }

  if (missingMap) {
    return (
      <div className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">{title}</h2>
        <div className="mt-4 rounded border border-dashed border-line bg-paper p-6 text-sm text-muted">
          尚未找到地图文件。请把自然资源部标准地图服务系统导出的世界地图 SVG 放到
          <span className="mx-1 font-mono text-ink">public/maps/electronic-atlas-world.svg</span>
          ，或把标准地图图片放到
          <span className="mx-1 font-mono text-ink">public/maps/electronic-atlas-world.png</span>
          。当前仍可通过下方国家列表完成绑定。
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="rounded border border-line bg-white p-5 shadow-sm fullscreen:bg-white fullscreen:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-semibold">{title}</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-muted">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#58a9d6]" />
            已覆盖
          </span>
          {heatmapEnabled ? (
            <span className="inline-flex items-center gap-2 text-muted">
              <span className="h-2.5 w-14 rounded-sm bg-gradient-to-r from-[#fff2a8] via-[#f97316] to-[#b91c1c]" />
              主视频播放量热力
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-muted">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#f4b458]" />
            当前选中
          </span>
          <button
            type="button"
            onClick={() => setHeatmapEnabled((current) => !current)}
            className={`h-8 rounded border px-3 font-medium ${heatmapEnabled ? "border-bilibili bg-bilibili text-white" : "border-line text-ink hover:border-bilibili"}`}
          >
            热力图
          </button>
          <button type="button" onClick={() => changeZoom(zoom - 0.25)} className="h-8 rounded border border-line px-3 font-medium text-ink hover:border-bilibili">
            缩小
          </button>
          <button type="button" onClick={() => changeZoom(zoom + 0.25)} className="h-8 rounded border border-line px-3 font-medium text-ink hover:border-bilibili">
            放大
          </button>
          <button
            type="button"
            onClick={() => {
              setViewBox({ x: 0, y: 0, width: 1000, height: 520 });
            }}
            className="h-8 rounded border border-line px-3 font-medium text-ink hover:border-bilibili"
          >
            重置
          </button>
          <button type="button" onClick={toggleFullscreen} className="h-8 rounded border border-line px-3 font-medium text-ink hover:border-bilibili">
            {fullscreen ? "退出全屏" : "全屏"}
          </button>
          <span className="text-muted">{Math.round(zoom * 100)}%</span>
        </div>
      </div>
      <div
        className={`atlas-map mt-4 ${fullscreen ? "h-[calc(100vh-170px)]" : compact ? "h-[360px]" : "h-[560px]"} cursor-grab overflow-hidden rounded border border-line bg-[#f7fbff] active:cursor-grabbing`}
        onClick={handleMapClick}
        onWheel={handleWheel}
        onPointerDown={startDrag}
        onPointerMove={dragMap}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        ref={mapRef}
      >
        <div className="relative h-full w-full">
          <svg className="absolute inset-0 h-full w-full" viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} preserveAspectRatio="xMidYMid meet" aria-label="电子地图册世界地图" shapeRendering="geometricPrecision" textRendering="geometricPrecision">
            <defs>
              <linearGradient id="atlas-ocean" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f8fcff" />
                <stop offset="100%" stopColor="#eef7fd" />
              </linearGradient>
              <filter id="atlas-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#164e63" floodOpacity="0.16" />
              </filter>
            </defs>
            <rect x="0" y="0" width="1000" height="520" fill="url(#atlas-ocean)" />
            {geoPaths.map((path) => {
              const country = countriesByCode.get(path.code);
              const covered = Boolean(country?.videos.length);
              const selected = path.code === selectedCode;
              const softenStroke = path.code === "RU";
              const primaryViews = country ? getCountryPrimaryViews(country) : 0;
              const heatColor = primaryViews ? heatColorForViews(primaryViews, heatScale) : "#d8dee6";
              return (
                <path
                  key={`${path.code}-${path.d.slice(0, 28)}`}
                  d={path.d}
                  data-atlas-country={path.code}
                  data-atlas-name={country?.displayName ?? path.name}
                  data-atlas-bindable="true"
                  aria-label={country?.displayName ?? path.name}
                  className="cursor-pointer transition hover:brightness-95"
                  fill={heatmapEnabled ? heatColor : selected ? "#f4b458" : covered ? "#71bce2" : "#d8dee6"}
                  fillOpacity={heatmapEnabled ? (primaryViews ? 0.96 : 1) : selected ? 0.9 : covered ? 0.82 : 1}
                  stroke={softenStroke ? "transparent" : selected ? "#9a5a12" : heatmapEnabled && primaryViews ? "#2b6f96" : covered ? "#3b88aa" : "#eef4f8"}
                  strokeOpacity={softenStroke ? 0 : selected ? 0.95 : 0.86}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeWidth={softenStroke ? 0 : selected ? 1 : 0.42}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        </div>
      </div>
      {heatmapEnabled ? <HeatLegend scale={heatScale} /> : null}
      <p className="mt-3 text-xs text-muted">{mapMessage || "滚轮可缩放，按住地图可拖拽。点击地图上的国家区域可查看绑定情况。"}</p>
    </div>
  );
}

function CountryBrowser({
  countries,
  selectedCode,
  query,
  filter,
  onQuery,
  onFilter,
  onSelect
}: {
  countries: AtlasCountry[];
  selectedCode: string;
  query: string;
  filter: "all" | "covered" | "uncovered" | "missingPrimary";
  onQuery: (value: string) => void;
  onFilter: (value: "all" | "covered" | "uncovered" | "missingPrimary") => void;
  onSelect: (code: string) => void;
}) {
  return (
    <div className="rounded border border-line bg-white p-5">
      <div className="flex flex-wrap gap-3">
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="搜索国家或别名" className="h-9 rounded border border-line px-3 text-sm outline-none focus:border-bilibili" />
        <select value={filter} onChange={(event) => onFilter(event.target.value as "all" | "covered" | "uncovered" | "missingPrimary")} className="h-9 rounded border border-line bg-white px-2 text-sm">
          <option value="all">全部国家</option>
          <option value="covered">已覆盖</option>
          <option value="uncovered">未覆盖</option>
          <option value="missingPrimary">未指定主视频</option>
        </select>
      </div>
      <div className="mt-4 grid max-h-[360px] gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        {countries.map((country) => {
          const covered = country.videos.length > 0;
          const missingPrimary = covered && !country.videos.some((video) => video.isPrimary);
          return (
            <button
              key={country.code}
              type="button"
              onClick={() => onSelect(country.code)}
              className={`rounded border px-3 py-2 text-left text-sm transition ${
                selectedCode === country.code ? "border-bilibili bg-sky-50" : "border-line bg-white hover:border-bilibili"
              }`}
            >
              <span className="font-medium">{country.name}</span>
              <span className="ml-2 text-xs text-muted">{country.code}</span>
              <span className={`mt-1 block text-xs ${covered ? "text-bilibili" : "text-muted"}`}>
                {covered ? `${country.videos.length} 条视频${missingPrimary ? " · 待选主视频" : ""}` : "未覆盖"}
              </span>
            </button>
          );
        })}
        {countries.length === 0 ? <p className="text-sm text-muted">没有符合条件的国家。</p> : null}
      </div>
    </div>
  );
}

function CountryPanel({
  country,
  atlasVideos,
  selectedVideoIds,
  primaryVideo,
  moreVideos,
  busy,
  onSave,
  onSetPrimary
}: {
  country?: AtlasCountry;
  atlasVideos: AtlasVideo[];
  selectedVideoIds: string[];
  primaryVideo?: AtlasVideo;
  moreVideos: AtlasVideo[];
  busy: boolean;
  onSave: (videoIds: string[]) => void;
  onSetPrimary: (videoId: string | null) => void;
}) {
  const [draftIds, setDraftIds] = useState(selectedVideoIds);
  const sortedAtlasVideos = useMemo(() => {
    const selected = new Set(draftIds);
    return [...atlasVideos].sort((left, right) => {
      const leftSelected = selected.has(left.id);
      const rightSelected = selected.has(right.id);
      if (leftSelected !== rightSelected) return leftSelected ? -1 : 1;
      return 0;
    });
  }, [atlasVideos, draftIds]);

  useEffect(() => {
    setDraftIds(selectedVideoIds);
  }, [country?.code, selectedVideoIds.join("|")]);

  if (!country) {
    return (
      <div className="rounded border border-line bg-white p-5">
        <p className="text-sm text-muted">暂无国家数据。</p>
      </div>
    );
  }

  function toggleVideo(videoId: string) {
    setDraftIds((current) => (current.includes(videoId) ? current.filter((id) => id !== videoId) : [...current, videoId]));
  }

  return (
    <aside className="rounded border border-line bg-white p-5">
      <div>
        <p className="text-sm text-muted">当前国家</p>
        <h2 className="mt-1 text-xl font-semibold">
          {country.name}
          <span className="ml-2 text-sm text-muted">{country.code}</span>
        </h2>
      </div>

      <div className="mt-5 rounded border border-line bg-paper p-4">
        <p className="text-sm font-medium">主视频</p>
        {primaryVideo ? <VideoCard video={primaryVideo} /> : <p className="mt-2 text-sm text-muted">待指定主视频。</p>}
        <select value={primaryVideo?.id ?? ""} onChange={(event) => onSetPrimary(event.target.value || null)} disabled={busy || country.videos.length === 0} className="mt-3 h-9 w-full rounded border border-line bg-white px-2 text-sm">
          <option value="">不指定主视频</option>
          {country.videos.map((video) => (
            <option key={video.id} value={video.id}>
              {video.title}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-5">
        <p className="text-sm font-medium">更多相关视频</p>
        <div className="mt-2 space-y-2">
          {moreVideos.map((video) => (
            <VideoCard key={video.id} video={video} compact />
          ))}
          {moreVideos.length === 0 ? <p className="text-sm text-muted">暂无更多视频。</p> : null}
        </div>
      </div>

      <div className="mt-5 border-t border-line pt-5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">绑定视频</p>
          <button type="button" onClick={() => onSave(draftIds)} disabled={busy} className="h-8 rounded bg-bilibili px-3 text-sm text-white disabled:opacity-50">
            保存绑定
          </button>
        </div>
        <div className="mt-3 max-h-[360px] space-y-2 overflow-y-auto">
          {sortedAtlasVideos.map((video) => (
            <label key={video.id} className="flex gap-3 rounded border border-line p-3 text-sm">
              <input type="checkbox" checked={draftIds.includes(video.id)} onChange={() => toggleVideo(video.id)} className="mt-1" />
              <span>
                <span className="block font-medium">
                  {video.title}
                  {draftIds.includes(video.id) ? <span className="ml-2 text-xs font-normal text-bilibili">已绑定</span> : null}
                </span>
                <span className="mt-1 block text-xs text-muted">
                  {video.author} · {formatDate(video.publishedAt)}
                </span>
                <span className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
                  <span className="rounded bg-paper px-2 py-1">播放 {formatNumber(video.views)}</span>
                  <span className="rounded bg-paper px-2 py-1">互动 {formatNumber(video.interactions)}</span>
                </span>
              </span>
            </label>
          ))}
          {atlasVideos.length === 0 ? <p className="text-sm text-muted">“电子地图册”分组里还没有视频。</p> : null}
        </div>
      </div>
    </aside>
  );
}

function VideoCard({ video, compact }: { video: AtlasVideo; compact?: boolean }) {
  return (
    <Link href={`/videos/${video.id}`} className={`mt-3 block rounded border border-line bg-white p-3 hover:border-bilibili ${compact ? "text-sm" : ""}`}>
      <span className="font-medium">{video.title}</span>
      <span className="mt-1 block text-xs text-muted">
        {video.author} · {formatDate(video.publishedAt)}
        {video.source === "auto" ? " · 自动绑定" : video.source === "manual" ? " · 手动绑定" : ""}
      </span>
      <span className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
        <span className="rounded bg-paper px-2 py-1">播放 {formatNumber(video.views)}</span>
        <span className="rounded bg-paper px-2 py-1">互动 {formatNumber(video.interactions)}</span>
      </span>
    </Link>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-paper p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}

function getCountryPrimaryViews(country: MapCountry) {
  const primaryVideo = country.videos.find((video) => video.isPrimary);
  return primaryVideo?.views ?? 0;
}

function buildHeatScale(countries: MapCountry[]) {
  const values = countries
    .map(getCountryPrimaryViews)
    .filter((views) => views > 0)
    .sort((a, b) => a - b);
  const maxViews = Math.max(1_000_000, ...values);
  const breaks = [0.2, 0.4, 0.6, 0.8].map((ratio) => Math.max(1_000_000, percentile(values, ratio)));
  return {
    minViews: 1_000_000,
    midViews: breaks[2] ?? Math.round(Math.sqrt(1_000_000 * maxViews)),
    maxViews,
    breaks
  };
}

function heatColorForViews(views: number, scale: { breaks: number[] }) {
  const colors = ["#fff7bc", "#fec44f", "#fe9929", "#ec7014", "#b91c1c"];
  const level = scale.breaks.findIndex((breakpoint) => views <= breakpoint);
  return colors[level === -1 ? colors.length - 1 : level];
}

function percentile(values: number[], ratio: number) {
  if (!values.length) return 1_000_000;
  const index = Math.min(values.length - 1, Math.max(0, Math.round((values.length - 1) * ratio)));
  return values[index];
}

function HeatLegend({ scale }: { scale: { minViews: number; midViews: number; maxViews: number } }) {
  return (
    <div className="mt-3 rounded border border-line bg-paper px-3 py-2">
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <span>主视频播放量色度尺</span>
        <span>黄色低，红色高</span>
      </div>
      <div className="mt-2 grid h-3 grid-cols-5 overflow-hidden rounded">
        {["#fff7bc", "#fec44f", "#fe9929", "#ec7014", "#b91c1c"].map((color) => (
          <span key={color} style={{ backgroundColor: color }} />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-3 text-xs text-muted">
        <span>{formatNumber(scale.minViews)}</span>
        <span className="text-center">{formatNumber(scale.midViews)}</span>
        <span className="text-right">{formatNumber(scale.maxViews)}</span>
      </div>
    </div>
  );
}

function buildAtlasGeoPaths(features: AtlasGeoFeature[], countries: MapCountry[]) {
  const countryLookup = buildCountryLookup(countries);
  const paths: AtlasGeoPath[] = [];
  for (const feature of features) {
    const country = findGeoFeatureCountry(feature, countryLookup);
    if (!country || !feature.geometry) continue;
    const d = geoGeometryToPath(feature.geometry);
    if (!d) continue;
    paths.push({ code: country.code, name: country.displayName, d });
  }
  return paths;
}

function buildCountryLookup(countries: MapCountry[]) {
  const lookup = new Map<string, MapCountry>();
  for (const country of countries) {
    for (const token of [country.code, country.name, country.displayName, ...country.aliases]) {
      const normalized = normalizeCountryToken(token);
      if (normalized) lookup.set(normalized, country);
    }
  }
  return lookup;
}

function findGeoFeatureCountry(feature: AtlasGeoFeature, lookup: Map<string, MapCountry>) {
  const overrideCode = findGeoFeatureCountryOverride(feature);
  if (overrideCode) return lookup.get(normalizeCountryToken(overrideCode)) ?? null;
  const candidates = [
    feature.id,
    feature.properties?.name,
    feature.properties?.["ISO3166-1-Alpha-2"],
    feature.properties?.["ISO3166-1-Alpha-3"],
    feature.properties?.ISO_A2,
    feature.properties?.ISO_A3
  ];
  for (const candidate of candidates) {
    const normalized = normalizeCountryToken(String(candidate ?? ""));
    const country = lookup.get(normalized);
    if (country) return country;
  }
  return null;
}

function findGeoFeatureCountryOverride(feature: AtlasGeoFeature) {
  const tokens = [
    feature.id,
    feature.properties?.name,
    feature.properties?.["ISO3166-1-Alpha-2"],
    feature.properties?.["ISO3166-1-Alpha-3"],
    feature.properties?.ISO_A2,
    feature.properties?.ISO_A3
  ].map((value) => normalizeCountryToken(String(value ?? "")));
  if (tokens.some((token) => ["tw", "twn", "taiwan", "taiwanprovinceofchina", "taiwanprovince", "taiwanregion"].includes(token))) return "CN";
  if (tokens.some((token) => ["hk", "hkg", "hongkong", "hongkongsar", "hongkongspecialadministrativeregion"].includes(token))) return "CN";
  if (tokens.some((token) => ["mo", "mac", "macao", "macau", "macaosar", "macausar", "macaospecialadministrativeregion", "macauspecialadministrativeregion"].includes(token))) return "CN";
  for (const token of tokens) {
    const code = GEO_FEATURE_NAME_OVERRIDES[token];
    if (code) return code;
  }
  return null;
}

function normalizeCountryToken(value: string) {
  return value.trim().toLowerCase().replace(/[\s'’().,，。-]/g, "");
}

const GEO_FEATURE_NAME_OVERRIDES: Record<string, string> = {
  antiguaandbarb: "AG",
  bosniaandherz: "BA",
  brindianoceanter: "IO",
  caboverde: "CV",
  centralafricanrep: "CF",
  cookis: "CK",
  caymanis: "KY",
  demrepcongo: "CD",
  dominicanrep: "DO",
  eqguinea: "GQ",
  faeroeis: "FO",
  falklandis: "FK",
  frpolynesia: "PF",
  frsantarcticlands: "TF",
  heardiandmcdonaldis: "HM",
  marshallis: "MH",
  macedonia: "MK",
  nmarianais: "MP",
  pitcairnis: "PN",
  saotomeandprincipe: "ST",
  sãotomeandprincipe: "ST",
  sãotoméandprincipe: "ST",
  sainthelena: "SH",
  sgeoandtheis: "GS",
  solomonis: "SB",
  ssudan: "SS",
  stbarthélemy: "BL",
  stbarthelemy: "BL",
  stkittsandnevis: "KN",
  stmartin: "MF",
  stpierreandmiquelon: "PM",
  stvinandgren: "VC",
  turksandcaicosis: "TC",
  usvirginis: "VI",
  britishvirginis: "VG",
  vatican: "VA",
  wallisandfutunais: "WF",
  wsahara: "EH"
};

function geoGeometryToPath(geometry: NonNullable<AtlasGeoFeature["geometry"]>) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates as number[][][]] : (geometry.coordinates as number[][][][]);
  return polygons.map((polygon) => polygon.map(geoRingToPath).join(" ")).join(" ");
}

function geoRingToPath(ring: number[][]) {
  const segments: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [];
  let splitByDateline = false;

  for (const point of ring) {
    const [x, y] = projectLonLat(point[0], point[1]);
    const previous = current[current.length - 1];
    if (previous && Math.abs(x - previous[0]) > 500) {
      splitByDateline = true;
      if (current.length > 1) segments.push(current);
      current = [];
    }
    current.push([x, y]);
  }
  if (current.length > 1) segments.push(current);

  const normalizedSegments = splitByDateline ? mergeWrappedRingSegments(segments) : segments;

  return normalizedSegments.map((segment) => segmentToSvgPath(segment, splitByDateline)).join(" ");
}

function projectLonLat(lon: number, lat: number) {
  return [((lon + 180) / 360) * 1000, ((90 - lat) / 180) * 520];
}

function mergeWrappedRingSegments(segments: Array<Array<[number, number]>>) {
  if (segments.length < 2) return segments;
  const first = segments[0];
  const last = segments[segments.length - 1];
  const firstStartsInside = first[0] && !isDatelinePoint(first[0]);
  const lastEndsInside = last[last.length - 1] && !isDatelinePoint(last[last.length - 1]);
  if (!firstStartsInside || !lastEndsInside) return segments;
  return [[...last, ...first.slice(1)], ...segments.slice(1, -1)];
}

function segmentToSvgPath(segment: Array<[number, number]>, splitByDateline: boolean) {
  const path = segment.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(3)} ${y.toFixed(3)}`).join(" ");
  if (!splitByDateline) return `${path} Z`;

  const first = segment[0];
  const last = segment[segment.length - 1];
  if (!first || !last) return path;
  const firstEdge = nearestDatelineEdge(first);
  const lastEdge = nearestDatelineEdge(last);
  if (firstEdge === null || lastEdge === null || firstEdge !== lastEdge) return path;

  return `${path} L${firstEdge.toFixed(3)} ${last[1].toFixed(3)} L${firstEdge.toFixed(3)} ${first[1].toFixed(3)} Z`;
}

function isDatelinePoint(point: [number, number]) {
  return point[0] <= 5 || point[0] >= 995;
}

function nearestDatelineEdge(point: [number, number]) {
  if (point[0] <= 5) return 0;
  if (point[0] >= 995) return 1000;
  return null;
}

function zoomViewBox(current: { x: number; y: number; width: number; height: number }, zoom: number) {
  const width = 1000 / zoom;
  const height = 520 / zoom;
  const centerX = current.x + current.width / 2;
  const centerY = current.y + current.height / 2;
  return clampViewBox({
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height
  });
}

function clampViewBox(viewBox: { x: number; y: number; width: number; height: number }) {
  const marginX = viewBox.width * 0.12;
  const marginY = viewBox.height * 0.12;
  const minX = -marginX;
  const minY = -marginY;
  const maxX = 1000 - viewBox.width + marginX;
  const maxY = 520 - viewBox.height + marginY;
  return {
    ...viewBox,
    x: Math.min(maxX, Math.max(minX, viewBox.x)),
    y: Math.min(maxY, Math.max(minY, viewBox.y))
  };
}

function prepareMapSvg(content: string) {
  const parser = new DOMParser();
  const document = parser.parseFromString(content, "image/svg+xml");
  const svg = document.querySelector("svg");
  if (!svg) return content;
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  if (!svg.getAttribute("viewBox")) {
    const width = Number(svg.getAttribute("width")) || 1000;
    const height = Number(svg.getAttribute("height")) || 800;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }

  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `
    [data-atlas-country] { cursor: pointer; transition: opacity 160ms ease, filter 160ms ease; }
    [data-atlas-country]:hover { filter: brightness(0.94); }
    svg { user-select: none; }
  `;
  svg.prepend(style);

  return new XMLSerializer().serializeToString(svg);
}

function applyCountryHighlights(
  container: HTMLDivElement,
  countries: MapCountry[],
  selectedCode: string,
  onSelect: (code: string) => void,
  setMapMessage: (message: string) => void
) {
  const svg = container.querySelector("svg");
  if (!svg) return;
  const viewBox = svg.viewBox.baseVal;
  const width = viewBox?.width || Number(svg.getAttribute("width")) || 1000;
  const height = viewBox?.height || Number(svg.getAttribute("height")) || 800;
  const minX = viewBox?.x || 0;
  const minY = viewBox?.y || 0;
  const mapBodyHeight = height * 0.65;
  const paths = Array.from(svg.querySelectorAll("path, polygon, rect, circle, ellipse")) as SVGGraphicsElement[];
  for (const path of paths) {
    const originalFill = path.dataset.atlasOriginalFill ?? path.getAttribute("fill") ?? "";
    const originalStroke = path.dataset.atlasOriginalStroke ?? path.getAttribute("stroke") ?? "";
    path.dataset.atlasOriginalFill = originalFill;
    path.dataset.atlasOriginalStroke = originalStroke;
    delete path.dataset.atlasCountry;
    path.removeAttribute("data-atlas-country");
    path.removeAttribute("data-atlas-region");
    path.removeAttribute("data-atlas-name");
    path.removeAttribute("data-atlas-bindable");
    path.style.fill = originalFill;
    path.style.fillOpacity = "";
    path.style.stroke = originalStroke;
    path.style.strokeWidth = "";
    path.style.cursor = "";
    path.onclick = null;
    path.onclick = () => {
      const code = path.dataset.atlasCountry;
      const name = path.dataset.atlasName;
      const country = code ? countries.find((item) => item.code === code) : null;
      if (country) {
        setMapMessage(country.videos.length ? `${country.displayName} 已绑定 ${country.videos.length} 条视频。` : `${country.displayName} 暂未绑定视频。`);
        onSelect(country.code);
      } else if (name) {
        setMapMessage(`${name} 暂无本地绑定记录。`);
      } else {
        setMapMessage("这个地图区域暂时没有匹配到国家名。");
      }
    };
    path.setAttribute("data-atlas-region", "true");
  }

  for (const path of paths) {
    if (!isLikelyCountryShape(path)) continue;
    const country = inferNearestCountryForElement(path, countries, minX, minY, width, mapBodyHeight);
    if (!country) continue;
    path.setAttribute("data-atlas-country", country.code);
    path.setAttribute("data-atlas-name", country.displayName);
    path.setAttribute("data-atlas-bindable", "true");
    path.dataset.atlasCountry = country.code;
    path.dataset.atlasName = country.displayName;
    path.dataset.atlasBindable = "true";
    path.setAttribute("aria-label", country.displayName);
    path.style.cursor = "pointer";
    const covered = country.videos.length > 0;
    const selected = country.code === selectedCode;
    if (covered || selected) {
      paintElement(path, selected ? "#f59e0b" : "#0ea5e9", selected ? "#92400e" : "#0369a1");
    }
  }
}

function isLikelyCountryShape(element: SVGGraphicsElement) {
  let box: DOMRect;
  try {
    box = element.getBBox();
  } catch {
    return false;
  }
  if (box.width < 2 || box.height < 2) return false;
  if (box.width > 850 && box.height < 90) return false;
  if (box.width > 900 && box.height > 120) return false;
  return true;
}

function inferNearestCountryForElement(
  element: SVGGraphicsElement,
  countries: MapCountry[],
  minX: number,
  minY: number,
  width: number,
  height: number
) {
  let box: DOMRect;
  try {
    box = element.getBBox();
  } catch {
    return null;
  }
  if (box.width < 1 || box.height < 1) return null;
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  let best: { country: MapCountry; score: number } | null = null;
  for (const country of countries) {
    const point = { x: minX + (country.position[0] / 100) * width, y: minY + (country.position[1] / 100) * height };
    const score = Math.hypot(center.x - point.x, center.y - point.y);
    if (!best || score < best.score) best = { country, score };
  }
  return best?.country ?? null;
}

function paintElement(element: Element, fill: string, stroke: string) {
  const targets = [element, ...Array.from(element.querySelectorAll("path, polygon, polyline, rect, circle, ellipse"))];
  for (const target of targets) {
    const svgTarget = target as SVGElement;
    svgTarget.style.fill = fill;
    svgTarget.style.fillOpacity = "0.68";
    svgTarget.style.stroke = stroke;
    svgTarget.style.strokeWidth = "1";
  }
}
