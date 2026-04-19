import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  BookPackageMetadata,
  BookStatus,
  ChapterSummary,
  ContentManifest,
  FeedBook,
  FeedPayload,
  ReviewBook,
  ReviewPayload
} from "@feedbook/shared-types";
import { buildBookWithGemini, generateBookMedia, type GeminiBuildOptions, type GeminiMediaOptions } from "./gemini.js";

type CliArgs = Record<string, string | boolean>;
type SummaryLevelArg = "short" | "medium" | "long" | "chapter";
type RegenerateTarget = "all" | "summaries" | "image-prompts" | "audio-scripts";
type MediaTarget = "image" | "audio" | "all";

interface BuildOptions {
  slug: string;
  title: string;
  author: string;
  source: string;
  subtitle?: string;
  tags: string[];
  genres: string[];
  coverImageUrl: string;
  heroImageUrl: string;
}

interface ChapterBlock {
  title: string;
  text: string;
}

interface DerivedContent {
  shortSummary: string;
  mediumSummary: string;
  longSummary: string;
  takeaways: string[];
  chapters: ChapterSummary[];
}

const DEFAULT_IMAGES = [
  "https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=900&q=85"
];

const STOP_WORDS = new Set([
  "a", "o", "os", "as", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
  "para", "por", "com", "sem", "que", "se", "e", "ou", "mas", "como", "mais", "menos", "muito", "muita", "muitos",
  "muitas", "esse", "essa", "isso", "este", "esta", "ele", "ela", "eles", "elas", "voce", "você", "sua", "seu", "suas",
  "seus", "ao", "aos", "entre", "sobre", "quando", "onde", "tambem", "também", "ser", "ter", "foi", "sao", "são",
  "the", "and", "of", "to", "in", "is", "it", "that", "for", "with", "as", "on", "you", "your"
]);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const [command = "help", ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  const repoRoot = await findRepoRoot(__dirname);

  if (command === "build-book") {
    await buildBook(repoRoot, normalizeBuildOptions(args));
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "build-book-ai") {
    await buildBookWithGemini(repoRoot, normalizeGeminiBuildOptions(args));
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    console.log(`Livro gerado com Gemini para revisao: ${requireArg(args, "slug")}`);
    return;
  }

  if (command === "generate-media") {
    await generateBookMedia(repoRoot, normalizeMediaOptions(args));
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "review-index") {
    await writeReviewIndex(repoRoot);
    return;
  }

  if (command === "publish-feed") {
    await publishFeed(repoRoot);
    return;
  }

  if (command === "publish-book") {
    await setBookStatus(repoRoot, requireArg(args, "slug"), "published");
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "unpublish-book") {
    await setBookStatus(repoRoot, requireArg(args, "slug"), "review");
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "set-metadata") {
    await setMetadata(repoRoot, requireArg(args, "slug"), requireArg(args, "field"), requireArg(args, "value"));
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "set-summary") {
    await setSummary(repoRoot, args);
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "set-image") {
    await setImage(repoRoot, args);
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  if (command === "regenerate") {
    await regenerate(repoRoot, args);
    await writeReviewIndex(repoRoot);
    await publishFeed(repoRoot);
    return;
  }

  printHelp();
}

function parseArgs(args: string[]): CliArgs {
  const parsed: CliArgs = {};

  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!token.startsWith("--")) continue;

    const key = token.slice(2);
    const next = args[index + 1];
    if (!next || next.startsWith("--")) {
      parsed[key] = true;
      continue;
    }

    parsed[key] = next;
    index += 1;
  }

  return parsed;
}

function requireArg(args: CliArgs, key: string): string {
  if (typeof args[key] !== "string" || !args[key]) {
    throw new Error(`Parametro obrigatorio ausente: --${key}`);
  }

  return String(args[key]);
}

function normalizeBuildOptions(args: CliArgs): BuildOptions {
  return {
    slug: requireArg(args, "slug"),
    title: requireArg(args, "title"),
    author: requireArg(args, "author"),
    source: requireArg(args, "source"),
    subtitle: typeof args.subtitle === "string" ? args.subtitle : undefined,
    tags: splitList(args.tags, ["livros", "resumo"]),
    genres: splitList(args.genres, ["geral"]),
    coverImageUrl: typeof args.coverImageUrl === "string" ? args.coverImageUrl : DEFAULT_IMAGES[4],
    heroImageUrl: typeof args.heroImageUrl === "string" ? args.heroImageUrl : DEFAULT_IMAGES[0]
  };
}

function normalizeGeminiBuildOptions(args: CliArgs): GeminiBuildOptions {
  return {
    slug: requireArg(args, "slug"),
    title: requireArg(args, "title"),
    author: requireArg(args, "author"),
    source: requireArg(args, "source"),
    subtitle: typeof args.subtitle === "string" ? args.subtitle : undefined,
    tags: splitList(args.tags, ["livros", "resumo"]),
    genres: splitList(args.genres, ["geral"]),
    generateImages: toBoolean(args.generateImages),
    generateAudio: toBoolean(args.generateAudio)
  };
}

function normalizeMediaOptions(args: CliArgs): GeminiMediaOptions {
  const target = (typeof args.target === "string" ? args.target : "all") as MediaTarget;
  const validTargets = new Set<MediaTarget>(["image", "audio", "all"]);
  if (!validTargets.has(target)) {
    throw new Error("--target deve ser image, audio ou all.");
  }

  return {
    slug: requireArg(args, "slug"),
    target
  };
}

function toBoolean(value: string | boolean | undefined): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return false;
  return ["1", "true", "yes", "sim"].includes(value.toLowerCase());
}

function splitList(value: string | boolean | undefined, fallback: string[]): string[] {
  if (typeof value !== "string") return fallback;
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

async function findRepoRoot(start: string): Promise<string> {
  let current = start;

  while (current !== path.dirname(current)) {
    const packagePath = path.join(current, "package.json");
    try {
      const packageJson = JSON.parse(await readFile(packagePath, "utf8")) as { workspaces?: unknown };
      if (packageJson.workspaces) return current;
    } catch {
      // Keep walking.
    }
    current = path.dirname(current);
  }

  throw new Error("Nao consegui localizar a raiz do workspace.");
}

async function buildBook(repoRoot: string, options: BuildOptions) {
  const sourcePath = path.resolve(repoRoot, options.source);
  const raw = await readFile(sourcePath, "utf8");
  const cleaned = normalizeText(raw);
  const derived = deriveContent(cleaned);

  const baseDir = bookDir(repoRoot, options.slug);
  await ensurePackageDirs(baseDir);

  const now = new Date().toISOString();
  const metadata: BookPackageMetadata = {
    slug: options.slug,
    title: options.title,
    subtitle: options.subtitle,
    author: options.author,
    language: "pt-BR",
    genres: options.genres,
    tags: options.tags,
    sourceType: sourcePath.endsWith(".md") ? "md" : "txt",
    status: "review",
    coverImageUrl: options.coverImageUrl,
    heroImageUrl: options.heroImageUrl,
    createdAt: now,
    updatedAt: now
  };

  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);
  await writeFile(path.join(baseDir, "source/original.txt"), cleaned);
  await writeDerivedFiles(baseDir, metadata, derived, "all");
  await writeManifestAndPublishFile(baseDir, metadata, derived.chapters, false);

  console.log(`Livro gerado para revisao: ${options.slug}`);
}

async function setBookStatus(repoRoot: string, slug: string, status: BookStatus) {
  const baseDir = bookDir(repoRoot, slug);
  const metadata = await readMetadata(baseDir);
  metadata.status = status;
  metadata.updatedAt = new Date().toISOString();
  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);

  const manifest = await readJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));
  manifest.publish.ready = status === "published";
  await writeJson(path.join(baseDir, "metadata/content-manifest.json"), manifest);

  await writeJson(path.join(baseDir, "publish/publish.json"), {
    feedCard: {
      title: metadata.title,
      subtitle: metadata.subtitle,
      summaryVariant: "short",
      imageVariant: "feed-cover",
      audioVariant: "short",
      hasCarousel: true,
      hasChapterSummaries: manifest.summary.chapters.length > 0,
      hasChapterAudio: Boolean(manifest.audio.chapterAudio?.length)
    },
    publishStatus: status
  });

  console.log(status === "published" ? `Publicado no feed: ${slug}` : `Removido do feed e voltou para revisao: ${slug}`);
}

async function setMetadata(repoRoot: string, slug: string, field: string, value: string) {
  const baseDir = bookDir(repoRoot, slug);
  const metadata = await readMetadata(baseDir);
  const allowed = new Set(["title", "subtitle", "author", "language", "coverImageUrl", "heroImageUrl", "tags", "genres"]);

  if (!allowed.has(field)) {
    throw new Error(`Campo nao editavel por comando: ${field}. Edite o JSON direto ou use: ${[...allowed].join(", ")}`);
  }

  switch (field) {
    case "title":
      metadata.title = value;
      break;
    case "subtitle":
      metadata.subtitle = value;
      break;
    case "author":
      metadata.author = value;
      break;
    case "language":
      metadata.language = value;
      break;
    case "coverImageUrl":
      metadata.coverImageUrl = value;
      break;
    case "heroImageUrl":
      metadata.heroImageUrl = value;
      break;
    case "tags":
      metadata.tags = splitList(value, []);
      break;
    case "genres":
      metadata.genres = splitList(value, []);
      break;
  }

  metadata.updatedAt = new Date().toISOString();
  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);

  const derived = await readDerivedContent(baseDir);
  await writeManifestAndPublishFile(baseDir, metadata, derived.chapters, metadata.status === "published");

  console.log(`Metadado atualizado: ${slug}.${field}`);
}

async function setSummary(repoRoot: string, args: CliArgs) {
  const slug = requireArg(args, "slug");
  const level = requireArg(args, "level") as SummaryLevelArg;
  const text = requireArg(args, "text");
  const baseDir = bookDir(repoRoot, slug);

  if (level === "chapter") {
    const chapter = Number(requireArg(args, "chapter"));
    if (!Number.isInteger(chapter) || chapter < 1) throw new Error("--chapter precisa ser um numero inteiro.");
    await writeFile(path.join(baseDir, `summaries/chapters/${pad(chapter)}.md`), text.trim());
  } else {
    await writeFile(path.join(baseDir, `summaries/general/${level}.md`), text.trim());
  }

  await touchMetadata(baseDir);
  console.log(`Resumo atualizado: ${slug}/${level}`);
}

async function setImage(repoRoot: string, args: CliArgs) {
  const slug = requireArg(args, "slug");
  const target = requireArg(args, "target");
  const url = requireArg(args, "url");
  const baseDir = bookDir(repoRoot, slug);
  const metadata = await readMetadata(baseDir);
  const manifest = await readJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));

  if (target === "cover") {
    metadata.coverImageUrl = url;
    manifest.images.feedCover = url;
  } else if (target === "hero") {
    metadata.heroImageUrl = url;
    manifest.images.hero = url;
    manifest.images.carousel[0].imageUrl = url;
    manifest.publish.primaryImage = url;
  } else if (target === "carousel") {
    const index = Number(requireArg(args, "index"));
    if (!Number.isInteger(index) || index < 0 || index >= manifest.images.carousel.length) {
      throw new Error("--index precisa apontar para um item existente do carrossel.");
    }
    manifest.images.carousel[index].imageUrl = url;
  } else {
    throw new Error("--target deve ser cover, hero ou carousel.");
  }

  metadata.updatedAt = new Date().toISOString();
  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);
  await writeJson(path.join(baseDir, "metadata/content-manifest.json"), manifest);
  console.log(`Imagem atualizada: ${slug}/${target}`);
}

async function regenerate(repoRoot: string, args: CliArgs) {
  const slug = requireArg(args, "slug");
  const target = (typeof args.target === "string" ? args.target : "all") as RegenerateTarget;
  const validTargets = new Set<RegenerateTarget>(["all", "summaries", "image-prompts", "audio-scripts"]);

  if (!validTargets.has(target)) {
    throw new Error("--target deve ser all, summaries, image-prompts ou audio-scripts.");
  }

  const baseDir = bookDir(repoRoot, slug);
  const metadata = await readMetadata(baseDir);
  const source = await readFile(path.join(baseDir, "source/original.txt"), "utf8");
  const derived = target === "image-prompts" || target === "audio-scripts" ? await readDerivedContent(baseDir) : deriveContent(source);

  await writeDerivedFiles(baseDir, metadata, derived, target);
  await writeManifestAndPublishFile(baseDir, metadata, derived.chapters, metadata.status === "published");
  await touchMetadata(baseDir);
  console.log(`Regenerado: ${slug}/${target}`);
}

async function writeReviewIndex(repoRoot: string) {
  const storageDir = path.join(repoRoot, "storage-local/books");
  const publicDir = path.join(repoRoot, "apps/web/public/content-dev");
  await mkdir(path.join(publicDir, "books"), { recursive: true });

  const slugs = await listBookSlugs(storageDir);
  const books: ReviewBook[] = [];

  for (const slug of slugs) {
    const baseDir = path.join(storageDir, slug);
    try {
      const metadata = await readMetadata(baseDir);
      const manifest = await readJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));
      await copyLocalAssets(repoRoot, slug, manifest, "content-dev");
      const shortSummary = await readFile(path.join(baseDir, manifest.summary.short), "utf8");
      const mediumSummary = await readFile(path.join(baseDir, manifest.summary.medium), "utf8");
      const takeaways = await readJson<string[]>(path.join(baseDir, "summaries/general/highlights.json"));
      const debugFiles = await readDebugFiles(repoRoot, slug);
      const publicBookDir = path.join(publicDir, "books", slug);

      await mkdir(publicBookDir, { recursive: true });
      await writeJson(path.join(publicBookDir, "manifest.json"), manifest);
      await writeJson(path.join(publicBookDir, "book.json"), metadata);

      books.push({
        slug,
        title: metadata.title,
        subtitle: metadata.subtitle,
        author: metadata.author,
        status: metadata.status,
        coverImageUrl: resolveAssetUrl("content-dev", slug, metadata.coverImageUrl),
        heroImageUrl: resolveAssetUrl("content-dev", slug, metadata.heroImageUrl),
        tags: metadata.tags,
        genres: metadata.genres,
        shortSummary,
        mediumSummary,
        takeaways,
        chapterCount: manifest.summary.chapters.length,
        manifestUrl: `/content-dev/books/${slug}/manifest.json`,
        packagePath: path.relative(repoRoot, baseDir),
        editableFiles: buildEditableFiles(slug, manifest),
        debugFiles,
        generatedAssets: {
          image: isLocalAsset(metadata.heroImageUrl),
          audio: Boolean(manifest.audio.shortAudio)
        },
        nextActions: buildNextActions(slug, metadata.status),
        updatedAt: metadata.updatedAt
      });
    } catch (error) {
      console.warn(`Ignorando revisao ${slug}: ${(error as Error).message}`);
    }
  }

  const payload: ReviewPayload = {
    generatedAt: new Date().toISOString(),
    books: books.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  };

  await writeJson(path.join(publicDir, "review.json"), payload);
  console.log(`Bancada dev atualizada com ${books.length} livro(s).`);
}

async function publishFeed(repoRoot: string) {
  const storageDir = path.join(repoRoot, "storage-local/books");
  const publicDir = path.join(repoRoot, "apps/web/public/content");
  await mkdir(path.join(publicDir, "books"), { recursive: true });

  const slugs = await listBookSlugs(storageDir);
  const books: FeedBook[] = [];

  for (const slug of slugs) {
    const baseDir = path.join(storageDir, slug);
    try {
      const metadata = await readMetadata(baseDir);
      if (metadata.status !== "published") continue;

      const manifest = await readJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));
      if (!manifest.publish.ready) continue;
      await copyLocalAssets(repoRoot, slug, manifest, "content");

      const shortSummary = await readFile(path.join(baseDir, manifest.summary.short), "utf8");
      const mediumSummary = await readFile(path.join(baseDir, manifest.summary.medium), "utf8");
      const longSummary = await readFile(path.join(baseDir, manifest.summary.long), "utf8");
      const takeaways = await readJson<string[]>(path.join(baseDir, "summaries/general/highlights.json"));
      const chapters = await readChapters(baseDir, manifest);

      const publicBookDir = path.join(publicDir, "books", slug);
      await mkdir(publicBookDir, { recursive: true });
      await writeJson(path.join(publicBookDir, "manifest.json"), manifest);
      await writeJson(path.join(publicBookDir, "book.json"), metadata);

      books.push({
        slug,
        title: metadata.title,
        subtitle: metadata.subtitle,
        author: metadata.author,
        summary: shortSummary,
        mediumSummary,
        longSummary,
        coverImageUrl: resolveAssetUrl("content", slug, metadata.coverImageUrl),
        heroImageUrl: resolveAssetUrl("content", slug, metadata.heroImageUrl),
        audioDurationSeconds: estimateAudioDuration(shortSummary),
        audioUrl: resolveOptionalAssetUrl("content", slug, manifest.audio.shortAudio),
        chapterCount: chapters.length,
        tags: metadata.tags,
        genres: metadata.genres,
        likes: 0,
        comments: 0,
        saves: 0,
        rating: Number((4 + stableMetric(`${slug}-rating`, 1, 9) / 10).toFixed(1)),
        manifestUrl: `/content/books/${slug}/manifest.json`,
        carousel: manifest.images.carousel.map((item, index) => ({
          kind: item.kind,
          title: item.title,
          caption: index === 0 ? shortSummary : chapters[index - 1]?.summary ?? shortSummary,
          imageUrl: resolveAssetUrl("content", slug, item.imageUrl)
        })),
        takeaways,
        chapters,
        publishedAt: metadata.updatedAt
      });
    } catch (error) {
      console.warn(`Ignorando feed ${slug}: ${(error as Error).message}`);
    }
  }

  const payload: FeedPayload = {
    generatedAt: new Date().toISOString(),
    books: books.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  };

  await writeJson(path.join(publicDir, "feed.json"), payload);
  console.log(`Feed publico atualizado com ${books.length} livro(s) publicado(s).`);
}

async function writeDerivedFiles(baseDir: string, metadata: BookPackageMetadata, derived: DerivedContent, target: RegenerateTarget) {
  if (target === "all" || target === "summaries") {
    await writeFile(path.join(baseDir, "summaries/general/short.md"), derived.shortSummary);
    await writeFile(path.join(baseDir, "summaries/general/medium.md"), derived.mediumSummary);
    await writeFile(path.join(baseDir, "summaries/general/long.md"), derived.longSummary);
    await writeJson(path.join(baseDir, "summaries/general/highlights.json"), derived.takeaways);

    for (const chapter of derived.chapters) {
      await writeFile(path.join(baseDir, `summaries/chapters/${pad(chapter.chapterNumber)}.md`), chapter.summary);
    }
  }

  if (target === "all" || target === "image-prompts") {
    await writeFile(path.join(baseDir, "images/prompts/general-summary.txt"), buildImagePrompt(metadata, derived.mediumSummary, "general_summary"));
    await writeFile(path.join(baseDir, "images/prompts/feed-cover.txt"), buildImagePrompt(metadata, derived.shortSummary, "feed_cover"));

    for (const chapter of derived.chapters) {
      await writeFile(path.join(baseDir, chapter.imagePromptPath), buildImagePrompt(metadata, chapter.summary, "chapter_summary", chapter.title));
    }
  }

  if (target === "all" || target === "audio-scripts") {
    await writeFile(path.join(baseDir, "audio/scripts/short.txt"), buildAudioScript(metadata, derived.shortSummary));
    await writeFile(path.join(baseDir, "audio/scripts/medium.txt"), buildAudioScript(metadata, derived.mediumSummary));
    await writeFile(path.join(baseDir, "audio/scripts/long.txt"), buildAudioScript(metadata, derived.longSummary));

    for (const chapter of derived.chapters) {
      await writeFile(path.join(baseDir, chapter.audioScriptPath), buildAudioScript(metadata, chapter.summary, chapter.title));
    }
  }
}

async function writeManifestAndPublishFile(baseDir: string, metadata: BookPackageMetadata, chapters: ChapterSummary[], ready: boolean) {
  const existingManifest = await maybeReadJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));

  const manifest: ContentManifest = {
    bookSlug: metadata.slug,
    summary: {
      short: "summaries/general/short.md",
      medium: "summaries/general/medium.md",
      long: "summaries/general/long.md",
      chapters: chapters.map((chapter) => `summaries/chapters/${pad(chapter.chapterNumber)}.md`)
    },
    images: {
      feedCover: metadata.coverImageUrl,
      hero: metadata.heroImageUrl,
      prompts: ["images/prompts/general-summary.txt", "images/prompts/feed-cover.txt", ...chapters.map((chapter) => chapter.imagePromptPath)],
      carousel: existingManifest?.images.carousel.length
        ? existingManifest.images.carousel
        : [
            {
              kind: "general_summary",
              title: "Ideia central",
              imageUrl: metadata.heroImageUrl,
              promptPath: "images/prompts/general-summary.txt"
            },
            ...chapters.slice(0, 4).map((chapter, index) => ({
              kind: "chapter_summary" as const,
              title: chapter.title,
              imageUrl: DEFAULT_IMAGES[(index + 1) % DEFAULT_IMAGES.length],
              promptPath: chapter.imagePromptPath
            }))
          ]
    },
    audio: {
      shortScript: "audio/scripts/short.txt",
      mediumScript: "audio/scripts/medium.txt",
      longScript: "audio/scripts/long.txt",
      shortAudio: existingManifest?.audio.shortAudio,
      mediumAudio: existingManifest?.audio.mediumAudio,
      longAudio: existingManifest?.audio.longAudio,
      chapters: chapters.map((chapter) => chapter.audioScriptPath)
      ,
      chapterAudio: existingManifest?.audio.chapterAudio
    },
    publish: {
      ready,
      primaryImage: metadata.heroImageUrl,
      primaryAudioScript: "audio/scripts/short.txt",
      primarySummary: "summaries/general/short.md",
      carouselStartsWithGeneralSummary: true
    }
  };

  manifest.images.feedCover = metadata.coverImageUrl;
  manifest.images.hero = metadata.heroImageUrl;
  manifest.images.carousel[0] = {
    ...manifest.images.carousel[0],
    imageUrl: metadata.heroImageUrl
  };

  await writeJson(path.join(baseDir, "metadata/content-manifest.json"), manifest);
  await writeJson(path.join(baseDir, "publish/publish.json"), {
    feedCard: {
      title: metadata.title,
      subtitle: metadata.subtitle,
      summaryVariant: "short",
      imageVariant: "feed-cover",
      audioVariant: "short",
      hasCarousel: true,
      hasChapterSummaries: chapters.length > 0,
      hasChapterAudio: Boolean(manifest.audio.chapterAudio?.length)
    },
    publishStatus: metadata.status
  });
}

async function readDerivedContent(baseDir: string): Promise<DerivedContent> {
  const manifest = await readJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));
  const shortSummary = await readFile(path.join(baseDir, manifest.summary.short), "utf8");
  const mediumSummary = await readFile(path.join(baseDir, manifest.summary.medium), "utf8");
  const longSummary = await readFile(path.join(baseDir, manifest.summary.long), "utf8");
  const takeaways = await readJson<string[]>(path.join(baseDir, "summaries/general/highlights.json"));
  const chapters = await readChapters(baseDir, manifest);

  return { shortSummary, mediumSummary, longSummary, takeaways, chapters };
}

async function readChapters(baseDir: string, manifest: ContentManifest): Promise<ChapterSummary[]> {
  return Promise.all(
    manifest.summary.chapters.map(async (summaryPath, index): Promise<ChapterSummary> => ({
      chapterNumber: index + 1,
      title: manifest.images.carousel[index + 1]?.title ?? `Bloco ${index + 1}`,
      summary: await readFile(path.join(baseDir, summaryPath), "utf8"),
      audioScriptPath: manifest.audio.chapters[index] ?? "",
      imagePromptPath: manifest.images.prompts[index + 2] ?? ""
    }))
  );
}

async function ensurePackageDirs(baseDir: string) {
  const dirs = [
    "source",
    "debug",
    "metadata",
    "summaries/general",
    "summaries/chapters",
    "images/prompts",
    "images/generated",
    "images/selected",
    "audio/scripts",
    "audio/generated",
    "audio/manifests",
    "publish"
  ];

  await rm(baseDir, { recursive: true, force: true });
  await Promise.all(dirs.map((dir) => mkdir(path.join(baseDir, dir), { recursive: true })));
}

function deriveContent(source: string): DerivedContent {
  const cleaned = normalizeText(source);
  const chapters = splitIntoChapters(cleaned);
  const allSentences = splitSentences(cleaned);
  const chapterSummaries = chapters.map((chapter, index) => ({
    chapterNumber: index + 1,
    title: chapter.title,
    summary: summarize(splitSentences(chapter.text), 3),
    audioScriptPath: `audio/scripts/chapter-${pad(index + 1)}.txt`,
    imagePromptPath: `images/prompts/chapter-${pad(index + 1)}.txt`
  }));

  return {
    shortSummary: summarize(allSentences, 2),
    mediumSummary: summarize(allSentences, 5),
    longSummary: summarize(allSentences, 9),
    takeaways: extractTakeaways(allSentences, 4),
    chapters: chapterSummaries
  };
}

function normalizeText(input: string): string {
  return input
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitIntoChapters(text: string): ChapterBlock[] {
  const lines = text.split("\n");
  const chapters: ChapterBlock[] = [];
  let current: ChapterBlock | undefined;

  for (const line of lines) {
    const trimmed = line.trim();
    const heading = /^(#\s+|cap[ií]tulo\s+\d+|parte\s+\d+|li[cç][aã]o\s+\d+|lesson\s+\d+)/i.test(trimmed);

    if (heading) {
      if (current?.text.trim()) chapters.push(current);
      current = { title: trimmed.replace(/^#\s+/, ""), text: "" };
      continue;
    }

    if (!current) current = { title: "Ideias principais", text: "" };
    current.text += `${line}\n`;
  }

  if (current?.text.trim()) chapters.push(current);
  if (chapters.length > 1) return chapters;

  const paragraphs = text.split(/\n{2,}/).filter((paragraph) => paragraph.trim().length > 0);
  const blocks: ChapterBlock[] = [];
  let buffer = "";
  let count = 1;

  for (const paragraph of paragraphs) {
    if ((buffer + paragraph).length > 1800 && buffer.length > 0) {
      blocks.push({ title: `Bloco ${count}`, text: buffer.trim() });
      buffer = "";
      count += 1;
    }
    buffer += `${paragraph}\n\n`;
  }

  if (buffer.trim()) blocks.push({ title: `Bloco ${count}`, text: buffer.trim() });
  return blocks.slice(0, 8);
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 40);
}

function summarize(sentences: string[], count: number): string {
  if (sentences.length <= count) return sentences.join(" ");

  const frequencies = buildFrequencies(sentences);
  return sentences
    .map((sentence, index) => ({ sentence, index, score: scoreSentence(sentence, frequencies) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence)
    .join(" ");
}

function extractTakeaways(sentences: string[], count: number): string[] {
  return splitSentences(summarize(sentences, count + 2))
    .slice(0, count)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim());
}

function buildFrequencies(sentences: string[]): Map<string, number> {
  const frequencies = new Map<string, number>();

  for (const sentence of sentences) {
    for (const word of tokenize(sentence)) {
      frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
    }
  }

  return frequencies;
}

function scoreSentence(sentence: string, frequencies: Map<string, number>): number {
  const words = tokenize(sentence);
  if (words.length === 0) return 0;
  const total = words.reduce((sum, word) => sum + (frequencies.get(word) ?? 0), 0);
  const positionBoost = sentence.length < 220 ? 1.15 : 1;
  return (total / words.length) * positionBoost;
}

function tokenize(text: string): string[] {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .match(/[a-z0-9]+/g)
      ?.filter((word) => word.length > 2 && !STOP_WORDS.has(word)) ?? []
  );
}

function buildImagePrompt(metadata: BookPackageMetadata, summary: string, kind: string, chapterTitle?: string): string {
  return [
    `Tipo: ${kind}`,
    `Livro: ${metadata.title}`,
    `Autor: ${metadata.author}`,
    chapterTitle ? `Bloco: ${chapterTitle}` : "Bloco: resumo geral",
    "Tom: editorial, premium, escuro, com acentos verde floresta e teal luminoso",
    "Composicao: imagem vertical para feed mobile, foco claro no conceito central, profundidade cinematografica",
    `Ideia principal: ${summary}`,
    "Direcao visual: simples mas completo, poucos elementos, foco visual claro, leitura rapida no celular.",
    "Texto na imagem: se houver, usar no maximo 3 a 5 palavras grandes e legiveis; se possivel, comunicar sem texto.",
    "Sem poluicao visual. Sem capa de livro copiada. Sem logotipos."
  ].join("\n");
}

function buildAudioScript(metadata: BookPackageMetadata, summary: string, chapterTitle?: string): string {
  return [
    `Titulo: ${metadata.title}`,
    `Autor: ${metadata.author}`,
    chapterTitle ? `Parte: ${chapterTitle}` : "Parte: resumo geral",
    "Tom: calmo, claro e confiante",
    "Ritmo: natural, com pausas leves entre ideias",
    "",
    "Texto:",
    `Neste resumo, a ideia principal e simples: ${summary}`,
    "Guarde uma pergunta para aplicar agora: qual pequena decisao de hoje pode criar mais liberdade amanha?"
  ].join("\n");
}

function buildEditableFiles(slug: string, manifest: ContentManifest): ReviewBook["editableFiles"] {
  return [
    { label: "Metadados", path: `storage-local/books/${slug}/metadata/book.json` },
    { label: "Resumo curto", path: `storage-local/books/${slug}/${manifest.summary.short}` },
    { label: "Resumo medio", path: `storage-local/books/${slug}/${manifest.summary.medium}` },
    { label: "Resumo longo", path: `storage-local/books/${slug}/${manifest.summary.long}` },
    { label: "Prompt geral", path: `storage-local/books/${slug}/images/prompts/general-summary.txt` },
    { label: "Script de audio", path: `storage-local/books/${slug}/${manifest.audio.shortScript}` },
    { label: "Manifest", path: `storage-local/books/${slug}/metadata/content-manifest.json` }
  ];
}

async function readDebugFiles(repoRoot: string, slug: string): Promise<ReviewBook["debugFiles"]> {
  const debugDir = path.join(bookDir(repoRoot, slug), "debug");

  try {
    const filenames = (await readdir(debugDir)).filter((filename) => filename.endsWith(".json")).sort();
    const debugFiles = await Promise.all(
      filenames.map(async (filename) => {
        const relativePath = `storage-local/books/${slug}/debug/${filename}`;
        const content = await readJson<{
          stage?: string;
          model?: string;
          message?: string;
        }>(path.join(debugDir, filename));

        return {
          label: filename,
          path: relativePath,
          stage: content.stage ?? "debug",
          model: content.model,
          message: content.message ?? "Debug gerado pelo pipeline."
        };
      })
    );

    return debugFiles;
  } catch {
    return [];
  }
}

function buildNextActions(slug: string, status: BookStatus): string[] {
  const actions = [
    `npm run pipeline -- set-metadata --slug ${slug} --field title --value "Novo titulo"`,
    `npm run pipeline -- set-summary --slug ${slug} --level short --text "Resumo revisado..."`,
    `npm run pipeline -- regenerate --slug ${slug} --target image-prompts`,
    `npm run pipeline -- regenerate --slug ${slug} --target audio-scripts`,
    `npm run pipeline -- generate-media --slug ${slug} --target image`,
    `npm run pipeline -- generate-media --slug ${slug} --target audio`,
    `npm run pipeline -- set-image --slug ${slug} --target hero --url "https://..."`,
    `npm run pipeline -- publish-book --slug ${slug}`
  ];

  if (status === "published") {
    return [`npm run pipeline -- unpublish-book --slug ${slug}`, ...actions.slice(0, -1)];
  }

  return actions;
}

async function copyLocalAssets(repoRoot: string, slug: string, manifest: ContentManifest, target: "content" | "content-dev") {
  const baseDir = bookDir(repoRoot, slug);
  const publicRoot = path.join(repoRoot, "apps/web/public", target, "assets", slug);
  const candidates = [
    manifest.images.feedCover,
    manifest.images.hero,
    ...manifest.images.carousel.map((item) => item.imageUrl),
    manifest.audio.shortAudio,
    manifest.audio.mediumAudio,
    manifest.audio.longAudio,
    ...(manifest.audio.chapterAudio ?? [])
  ].filter((value): value is string => typeof value === "string" && isLocalAsset(value));

  for (const candidate of new Set(candidates)) {
    const source = path.join(baseDir, candidate);
    const destination = path.join(publicRoot, candidate);

    try {
      await mkdir(path.dirname(destination), { recursive: true });
      await copyFile(source, destination);
    } catch {
      // Missing generated assets should not block text-only review.
    }
  }
}

function resolveOptionalAssetUrl(target: "content" | "content-dev", slug: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  return resolveAssetUrl(target, slug, value);
}

function resolveAssetUrl(target: "content" | "content-dev", slug: string, value: string): string {
  if (!isLocalAsset(value)) return value;
  const encodedPath = value
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/${target}/assets/${slug}/${encodedPath}`;
}

function isLocalAsset(value: string): boolean {
  return !/^(https?:|data:|blob:|\/)/i.test(value);
}

async function listBookSlugs(storageDir: string): Promise<string[]> {
  try {
    return (await readdir(storageDir)).sort();
  } catch {
    return [];
  }
}

async function readMetadata(baseDir: string): Promise<BookPackageMetadata> {
  return readJson<BookPackageMetadata>(path.join(baseDir, "metadata/book.json"));
}

async function touchMetadata(baseDir: string) {
  const metadata = await readMetadata(baseDir);
  metadata.updatedAt = new Date().toISOString();
  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);
}

function bookDir(repoRoot: string, slug: string): string {
  return path.join(repoRoot, "storage-local/books", slug);
}

function estimateAudioDuration(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(60, Math.round((words / 145) * 60));
}

function stableMetric(seed: string, min: number, max: number): number {
  const hash = [...seed].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) >>> 0, 7);
  return min + (hash % (max - min + 1));
}

function pad(value: number): string {
  return String(value).padStart(3, "0");
}

async function writeJson(filePath: string, value: unknown) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function maybeReadJson<T>(filePath: string): Promise<T | undefined> {
  try {
    return await readJson<T>(filePath);
  } catch {
    return undefined;
  }
}

function printHelp() {
  console.log(`Feedbook content pipeline

Fluxo:
  1. build-book gera pacote em revisao
  2. review-index atualiza a bancada dev
  3. set-metadata, set-summary, set-image e regenerate ajustam o pacote
  4. publish-book envia explicitamente para o feed publico

Comandos:
  build-book --slug <slug> --title <titulo> --author <autor> --source <arquivo>
  build-book-ai --slug <slug> --title <titulo> --author <autor> --source <arquivo>
  review-index
  publish-book --slug <slug>
  unpublish-book --slug <slug>
  set-metadata --slug <slug> --field <campo> --value <valor>
  set-summary --slug <slug> --level short|medium|long|chapter --text <texto> [--chapter 1]
  set-image --slug <slug> --target cover|hero|carousel --url <url> [--index 0]
  regenerate --slug <slug> --target all|summaries|image-prompts|audio-scripts
  generate-media --slug <slug> --target image|audio|all
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
