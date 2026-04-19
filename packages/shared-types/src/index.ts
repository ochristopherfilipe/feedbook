export type BookStatus = "draft" | "processing" | "review" | "ready" | "published" | "hidden";

export type SummaryLevel =
  | "general_short"
  | "general_medium"
  | "general_long"
  | "chapter_short"
  | "chapter_medium";

export type ImageKind = "general_summary" | "chapter_summary" | "scene" | "symbolic" | "feed_cover";

export type AudioVariant = "general_short" | "general_medium" | "general_long" | "chapter_short" | "chapter_medium";

export interface ChapterSummary {
  chapterNumber: number;
  title: string;
  summary: string;
  audioScriptPath: string;
  imagePromptPath: string;
}

export interface BookPackageMetadata {
  slug: string;
  title: string;
  subtitle?: string;
  author: string;
  language: string;
  genres: string[];
  tags: string[];
  sourceType: "txt" | "md" | "pdf" | "epub";
  status: BookStatus;
  coverImageUrl: string;
  heroImageUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContentManifest {
  bookSlug: string;
  summary: {
    short: string;
    medium: string;
    long: string;
    chapters: string[];
  };
  images: {
    feedCover: string;
    hero: string;
    prompts: string[];
    carousel: Array<{
      kind: ImageKind;
      title: string;
      imageUrl: string;
      promptPath: string;
    }>;
  };
  audio: {
    shortScript: string;
    mediumScript: string;
    longScript: string;
    shortAudio?: string;
    mediumAudio?: string;
    longAudio?: string;
    chapters: string[];
    chapterAudio?: string[];
  };
  publish: {
    ready: boolean;
    primaryImage: string;
    primaryAudioScript: string;
    primarySummary: string;
    carouselStartsWithGeneralSummary: boolean;
  };
}

export interface FeedBook {
  slug: string;
  title: string;
  subtitle?: string;
  author: string;
  summary: string;
  mediumSummary: string;
  longSummary: string;
  coverImageUrl: string;
  heroImageUrl: string;
  audioDurationSeconds: number;
  audioUrl?: string;
  chapterCount: number;
  tags: string[];
  genres: string[];
  likes: number;
  comments: number;
  saves: number;
  rating: number;
  manifestUrl: string;
  carousel: Array<{
    kind: ImageKind;
    title: string;
    caption: string;
    imageUrl: string;
  }>;
  takeaways: string[];
  chapters: ChapterSummary[];
  publishedAt: string;
}

export interface FeedPayload {
  generatedAt: string;
  books: FeedBook[];
}

export interface ReviewBook {
  slug: string;
  title: string;
  subtitle?: string;
  author: string;
  status: BookStatus;
  coverImageUrl: string;
  heroImageUrl: string;
  tags: string[];
  genres: string[];
  shortSummary: string;
  mediumSummary: string;
  takeaways: string[];
  chapterCount: number;
  manifestUrl: string;
  packagePath: string;
  editableFiles: Array<{
    label: string;
    path: string;
  }>;
  generatedAssets: {
    image: boolean;
    audio: boolean;
  };
  debugFiles: Array<{
    label: string;
    path: string;
    stage: string;
    model?: string;
    message: string;
  }>;
  nextActions: string[];
  updatedAt: string;
}

export interface ReviewPayload {
  generatedAt: string;
  books: ReviewBook[];
}
