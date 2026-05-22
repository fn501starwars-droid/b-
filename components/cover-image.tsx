"use client";

import { useState } from "react";
import { proxiedImageUrl } from "@/lib/format";

export default function CoverImage({ url, title }: { url?: string | null; title: string }) {
  const [failed, setFailed] = useState(false);

  if (!url || failed) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded bg-paper text-sm text-muted md:aspect-[4/3]">
        封面暂无可用图片
      </div>
    );
  }

  return (
    <img
      src={proxiedImageUrl(url)}
      alt={title}
      onError={() => setFailed(true)}
      className="aspect-video w-full rounded object-cover md:aspect-[4/3]"
    />
  );
}
