export type Channel = "instagram" | "facebook" | "youtube_shorts" | "pinterest";

export interface Product {
  id: string;
  brandId: string;
  title: string;
  category: string;
  description: string;
  price: string;
  inStock: boolean;
  tags: string[];
  url: string;
  photos: string[]; // media paths relative to DATA_DIR/media
  createdAt: string;
}

export interface BrandSettings {
  autoPromoteNew: boolean;
  minPhotos: number;
  requireInStock: boolean;
  promoteTag: string;
  makeVideo: boolean;
  channels: Channel[];
  languages: string[];
  weeklyLimit: number;
  connections: {
    metaAccessToken?: string;
    igUserId?: string;
    fbPageId?: string;
  };
}

export type JobStatus =
  | "queued"
  | "planning"
  | "images"
  | "video"
  | "editing"
  | "awaiting_approval"
  | "publishing"
  | "published"
  | "rejected"
  | "failed";

export interface StillOutput {
  image: string; // final 4:5 jpg
  keyframe: string;
  headline: string;
  support: string;
  altText: string;
}

export interface VideoOutput {
  vertical: string; // 9:16 mp4
  feed: string; // 4:5 mp4
  poster: string;
  durationS: number;
  shots: { role: string; mode: string; source: "veo" | "code_motion"; clip: string; note?: string }[];
}

export interface JobLogEntry {
  at: string;
  step: string;
  message: string;
  level: "info" | "warn" | "error";
}

export interface Job {
  id: string;
  productId: string;
  brandId: string;
  parentJobId?: string;
  ownerNote?: string;
  status: JobStatus;
  trigger: "manual" | "auto_rule" | "regenerate";
  plan?: import("./plan").CreativePlan;
  planSource?: "claude" | "demo_template";
  stills: StillOutput[];
  video?: VideoOutput;
  caption?: string;
  checks: { name: string; passed: boolean; detail: string }[];
  log: JobLogEntry[];
  costUsd: number;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PostRecord {
  id: string;
  jobId: string;
  brandId: string;
  channel: Channel | "meta_ads_boost";
  mode: "live" | "simulated";
  status: "done" | "failed" | "paused_draft";
  externalId?: string;
  detail: string;
  payload: Record<string, unknown>;
  at: string;
}

export interface DB {
  products: Product[];
  jobs: Job[];
  posts: PostRecord[];
  settings: Record<string, BrandSettings>;
}
