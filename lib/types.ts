export type Platform = "bilibili";

export type SnapshotSource = "auto_scrape" | "api" | "manual_import" | "manual_edit";

export type PlatformVideoMetrics = {
  platform: Platform;
  videoId: string;
  url: string;
  title?: string;
  author?: string;
  publishedAt?: string;
  durationSeconds?: number;
  coverUrl?: string;
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  favorites?: number;
  coins?: number;
  danmaku?: number;
  collectedAt: string;
  rawData?: unknown;
};

export type SnapshotInput = {
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  favorites?: number | null;
  coins?: number | null;
  danmaku?: number | null;
  newFollowers?: number | null;
  completionRate?: number | null;
  averageWatchTime?: number | null;
  ctr?: number | null;
  impressions?: number | null;
  profileVisits?: number | null;
  recordedAt: Date;
};

export type VideoStatus = "正常" | "潜力视频" | "快速增长" | "爆款" | "长尾增长" | "表现低于预期" | "开局偏弱";

export type GrowthAnalysis = {
  status: VideoStatus;
  interactions: number;
  interactionRate: number;
  likeRate: number;
  commentRate: number;
  shareRate: number;
  favoriteRate: number;
  coinRate: number;
  danmakuRate: number;
  followerRate: number;
  viewGrowth: number;
  likeGrowth: number;
  commentGrowth: number;
  shareGrowth: number;
  favoriteGrowth: number;
  coinGrowth: number;
  danmakuGrowth: number;
  followerGrowth: number;
  hourlyViewGrowth: number;
  hourlyLikeGrowth: number;
  hourlyInteractionGrowth: number;
  views24h: number | null;
  views48h: number | null;
  views7d: number | null;
  views30d: number | null;
  review: string[];
  strengths: string[];
  weaknesses: string[];
};
