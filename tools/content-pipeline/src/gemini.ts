import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, createPartFromUri, createUserContent } from "@google/genai";
import dotenv from "dotenv";
import type { BookPackageMetadata, ChapterSummary, ContentManifest } from "@feedbook/shared-types";

export interface GeminiBuildOptions {
  slug: string;
  title: string;
  author: string;
  source: string;
  subtitle?: string;
  tags: string[];
  genres: string[];
  generateImages: boolean;
  generateAudio: boolean;
}

export interface GeminiMediaOptions {
  slug: string;
  target: "image" | "audio" | "all";
}

interface GeminiBookPlan {
  title: string;
  subtitle?: string;
  author: string;
  language: string;
  genres: string[];
  tags: string[];
  generalSummary: {
    short: string;
    medium: string;
    long: string;
  };
  takeaways: string[];
  generalImagePrompt: string;
  feedCoverPrompt: string;
  audioScriptGeneral: string;
  chapters: Array<{
    chapterNumber: number;
    title: string;
    summaryShort: string;
    summaryMedium: string;
    imagePrompt: string;
    audioScript: string;
  }>;
}

interface GeneratedImages {
  general?: string;
  cover?: string;
  chapters?: string[];
}

interface GeneratedAudio {
  short?: string;
  chapters?: string[];
}

const FALLBACK_IMAGES = [
  "https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1516979187457-637abb4f9353?auto=format&fit=crop&w=800&q=85"
];

const IMAGE_TIMEOUT_MS = 90_000;
const AUDIO_TIMEOUT_MS = 90_000;

const bookPlanSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    subtitle: { type: "string" },
    author: { type: "string" },
    language: { type: "string" },
    genres: { type: "array", items: { type: "string" } },
    tags: { type: "array", items: { type: "string" } },
    generalSummary: {
      type: "object",
      properties: {
        short: { type: "string" },
        medium: { type: "string" },
        long: { type: "string" }
      },
      required: ["short", "medium", "long"]
    },
    takeaways: { type: "array", items: { type: "string" } },
    generalImagePrompt: { type: "string" },
    feedCoverPrompt: { type: "string" },
    audioScriptGeneral: { type: "string" },
    chapters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          chapterNumber: { type: "integer" },
          title: { type: "string" },
          summaryShort: { type: "string" },
          summaryMedium: { type: "string" },
          imagePrompt: { type: "string" },
          audioScript: { type: "string" }
        },
        required: ["chapterNumber", "title", "summaryShort", "summaryMedium", "imagePrompt", "audioScript"]
      }
    }
  },
  required: [
    "title",
    "author",
    "language",
    "genres",
    "tags",
    "generalSummary",
    "takeaways",
    "generalImagePrompt",
    "feedCoverPrompt",
    "audioScriptGeneral",
    "chapters"
  ]
};

export async function buildBookWithGemini(repoRoot: string, options: GeminiBuildOptions) {
  dotenv.config({ path: path.join(repoRoot, ".env") });
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Defina GEMINI_API_KEY no .env antes de rodar build-book-ai.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const sourcePath = path.resolve(repoRoot, options.source);
  const baseDir = path.join(repoRoot, "storage-local/books", options.slug);
  await rm(baseDir, { recursive: true, force: true });
  await ensurePackageDirs(baseDir);

  let plan: GeminiBookPlan;
  try {
    plan = await generateBookPlan(ai, sourcePath, options, baseDir);
  } catch (error) {
    await writeDebug(baseDir, "text-generation-error.json", {
      stage: "text-generation",
      model: process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3-flash-preview",
      message: readableGeminiError(error),
      error: serializeError(error)
    });
    throw error;
  }
  const now = new Date().toISOString();
  const metadata: BookPackageMetadata = {
    slug: options.slug,
    title: plan.title || options.title,
    subtitle: plan.subtitle || options.subtitle,
    author: plan.author || options.author,
    language: plan.language || "pt-BR",
    genres: normalizeList(plan.genres, options.genres),
    tags: normalizeList(plan.tags, options.tags),
    sourceType: sourcePath.endsWith(".pdf") ? "pdf" : sourcePath.endsWith(".md") ? "md" : "txt",
    status: "review",
    coverImageUrl: FALLBACK_IMAGES[4],
    heroImageUrl: FALLBACK_IMAGES[0],
    createdAt: now,
    updatedAt: now
  };

  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);
  await writeFile(path.join(baseDir, "source/original.txt"), await sourceToTextFallback(sourcePath));
  await writeTextPackage(baseDir, plan);

  const chapters = plan.chapters.map((chapter, index): ChapterSummary => ({
    chapterNumber: chapter.chapterNumber || index + 1,
    title: chapter.title,
    summary: chapter.summaryMedium || chapter.summaryShort,
    audioScriptPath: `audio/scripts/chapter-${pad(index + 1)}.txt`,
    imagePromptPath: `images/prompts/chapter-${pad(index + 1)}.txt`
  }));

  await writeManifestAndPublish(baseDir, metadata, chapters, {}, {});

  const generatedImages: GeneratedImages = options.generateImages ? await tryGenerateImages(ai, baseDir, plan) : {};
  const generatedAudio: GeneratedAudio = options.generateAudio ? await tryGenerateAudio(ai, baseDir, plan) : {};

  if (generatedImages.cover) metadata.coverImageUrl = generatedImages.cover;
  if (generatedImages.general) metadata.heroImageUrl = generatedImages.general;
  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);
  await writeManifestAndPublish(baseDir, metadata, chapters, generatedImages, generatedAudio);
}

export async function generateBookMedia(repoRoot: string, options: GeminiMediaOptions) {
  dotenv.config({ path: path.join(repoRoot, ".env") });
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Defina GEMINI_API_KEY no .env antes de gerar midia.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const baseDir = path.join(repoRoot, "storage-local/books", options.slug);
  const metadata = await readJson<BookPackageMetadata>(path.join(baseDir, "metadata/book.json"));
  const manifest = await readJson<ContentManifest>(path.join(baseDir, "metadata/content-manifest.json"));

  if (options.target === "image" || options.target === "all") {
    const prompt = await readFile(path.join(baseDir, "images/prompts/general-summary.txt"), "utf8");
    const generatedImage = await tryGeneratePrimaryImage(ai, baseDir, prompt);
    const image = generatedImage.general;
    if (image) {
      metadata.coverImageUrl = image;
      metadata.heroImageUrl = image;
      manifest.images.feedCover = image;
      manifest.images.hero = image;
      manifest.images.carousel[0] = {
        ...manifest.images.carousel[0],
        imageUrl: image
      };
      manifest.publish.primaryImage = image;
    }
  }

  if (options.target === "audio" || options.target === "all") {
    const script = await readFile(path.join(baseDir, manifest.audio.shortScript), "utf8");
    const audio = await tryGenerateAudioFromScript(ai, baseDir, script, "short", path.join(baseDir, "audio/generated/short.wav"));
    if (audio) {
      manifest.audio.shortAudio = audio;
    }
  }

  metadata.updatedAt = new Date().toISOString();
  await writeJson(path.join(baseDir, "metadata/book.json"), metadata);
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
    publishStatus: metadata.status
  });

  console.log(`Midia processada: ${options.slug}/${options.target}`);
}

async function writeManifestAndPublish(
  baseDir: string,
  metadata: BookPackageMetadata,
  chapters: ChapterSummary[],
  generatedImages: GeneratedImages,
  generatedAudio: GeneratedAudio
) {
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
      carousel: [
        {
          kind: "general_summary",
          title: "Ideia central",
          imageUrl: generatedImages.general ?? metadata.heroImageUrl,
          promptPath: "images/prompts/general-summary.txt"
        },
        ...chapters.slice(0, 8).map((chapter, index) => ({
          kind: "chapter_summary" as const,
          title: chapter.title,
          imageUrl: generatedImages.chapters?.[index] ?? FALLBACK_IMAGES[(index + 1) % FALLBACK_IMAGES.length],
          promptPath: chapter.imagePromptPath
        }))
      ]
    },
    audio: {
      shortScript: "audio/scripts/short.txt",
      mediumScript: "audio/scripts/medium.txt",
      longScript: "audio/scripts/long.txt",
      shortAudio: generatedAudio.short,
      chapters: chapters.map((chapter) => chapter.audioScriptPath),
      chapterAudio: generatedAudio.chapters
    },
    publish: {
      ready: false,
      primaryImage: generatedImages.general ?? metadata.heroImageUrl,
      primaryAudioScript: "audio/scripts/short.txt",
      primarySummary: "summaries/general/short.md",
      carouselStartsWithGeneralSummary: true
    }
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
      hasChapterAudio: Boolean(generatedAudio.chapters?.length)
    },
    publishStatus: "review"
  });
}

async function generateBookPlan(ai: GoogleGenAI, sourcePath: string, options: GeminiBuildOptions, baseDir: string): Promise<GeminiBookPlan> {
  const models = textModelCandidates();
  const prompt = buildPlannerPrompt(options);
  const ext = path.extname(sourcePath).toLowerCase();
  const config = {
    responseMimeType: "application/json",
    responseJsonSchema: bookPlanSchema,
    thinkingConfig: { thinkingLevel: "high" }
  };

  if (ext === ".pdf") {
    const uploaded = await ai.files.upload({ file: sourcePath });
    const contents = [createUserContent([prompt, createPartFromUri(uploaded.uri ?? "", uploaded.mimeType ?? "application/pdf")])];
    return generatePlanWithFallback(ai, models, contents, config, baseDir);
  }

  const source = await readFile(sourcePath, "utf8");
  return generatePlanWithFallback(ai, models, `${prompt}\n\n===== LIVRO COMPLETO =====\n${source}`, config, baseDir);
}

async function generatePlanWithFallback(
  ai: GoogleGenAI,
  models: string[],
  contents: unknown,
  config: unknown,
  baseDir: string
): Promise<GeminiBookPlan> {
  const failures: string[] = [];

  for (const [index, model] of models.entries()) {
    try {
      console.log(`Gerando textos com ${model}...`);
      const response = await ai.models.generateContent({
        model,
        contents,
        config
      } as never);
      return parsePlan(response.text ?? "");
    } catch (error) {
      const message = readableGeminiError(error);
      failures.push(`${model}: ${message}`);
      await writeDebug(baseDir, `text-generation-${safeName(model)}-error.json`, {
        stage: "text-generation",
        model,
        message,
        willRetryWith: index < models.length - 1 && isQuotaOrModelError(error) ? models[index + 1] : undefined,
        error: serializeError(error)
      });

      if (index < models.length - 1 && isQuotaOrModelError(error)) {
        console.warn(`Modelo ${model} indisponivel/sem quota. Tentando ${models[index + 1]}...`);
        continue;
      }

      throw new Error(`Gemini nao conseguiu gerar o pacote de texto.\n${failures.join("\n")}`);
    }
  }

  throw new Error(`Gemini nao conseguiu gerar o pacote de texto.\n${failures.join("\n")}`);
}

function textModelCandidates() {
  const preferred = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3-flash-preview";
  return [...new Set([preferred, "gemini-3-flash-preview"])];
}

function buildPlannerPrompt(options: GeminiBuildOptions) {
  return `
Voce e o pipeline editorial do Feedbook.
Leia o livro inteiro recebido e gere um pacote revisavel para desenvolvedores.

Dados informados:
- slug: ${options.slug}
- titulo esperado: ${options.title}
- autor esperado: ${options.author}
- subtitulo: ${options.subtitle ?? ""}
- generos iniciais: ${options.genres.join(", ")}
- tags iniciais: ${options.tags.join(", ")}

Regras:
- Responda somente JSON valido no schema solicitado.
- Escreva em pt-BR.
- Nao copie longos trechos do livro; produza resumos autorais.
- Se o livro tiver capitulos, preserve a estrutura. Se nao tiver, divida em blocos logicos.
- O resumo curto deve caber em um card de feed.
- O resumo medio deve ser bom para a tela de detalhe.
- O resumo longo deve orientar uma leitura aprofundada.
- Cada capitulo/bloco precisa ter resumo curto, resumo medio, prompt de imagem e script de audio.
- Prompts de imagem devem ser editoriais, verticais/mobile, simples mas completos, sem poluicao visual, sem copiar capa.
- Se a imagem tiver texto, limite a no maximo 3 a 5 palavras grandes e legiveis.
- Scripts de audio devem ser formatados no padrao profissional Gemini TTS.
- Todo script de audio DEVE conter a seguinte estrutura markdown:
  '# AUDIO PROFILE: [Nome da Persona]' com uma persona (ex: O Narrador Empatico).
  '## THE SCENE' descrevendo o ambiente e estado de espirito.
  '### DIRECTOR\\'S NOTES' detalhando estilo, ritmo e sotaque (sempre portugues do brasil).
  '### SAMPLE CONTEXT' com o contexto da narrativa.
  '#### TRANSCRIPT' com o texto exato a ser lido.
- O TRANSCRIPT deve ser recheado de tags emocionais/direcionais (ex: [excitedly], [pauses], [calmly], [emphasizes]).
- Importante: as tags de emocao devem ser em ingles dentro de colchetes, mas o texto falado deve ser 100% em portugues do brasil.
`.trim();
}

function parsePlan(text: string): GeminiBookPlan {
  try {
    return JSON.parse(text) as GeminiBookPlan;
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Gemini nao retornou JSON estruturado.");
    return JSON.parse(match[0]) as GeminiBookPlan;
  }
}

async function writeTextPackage(baseDir: string, plan: GeminiBookPlan) {
  await writeFile(path.join(baseDir, "summaries/general/short.md"), plan.generalSummary.short.trim());
  await writeFile(path.join(baseDir, "summaries/general/medium.md"), plan.generalSummary.medium.trim());
  await writeFile(path.join(baseDir, "summaries/general/long.md"), plan.generalSummary.long.trim());
  await writeJson(path.join(baseDir, "summaries/general/highlights.json"), plan.takeaways.slice(0, 8));
  await writeFile(path.join(baseDir, "images/prompts/general-summary.txt"), normalizeImagePrompt(plan.generalImagePrompt));
  await writeFile(path.join(baseDir, "images/prompts/feed-cover.txt"), normalizeImagePrompt(plan.feedCoverPrompt));
  await writeFile(path.join(baseDir, "audio/scripts/short.txt"), plan.audioScriptGeneral.trim());
  await writeFile(path.join(baseDir, "audio/scripts/medium.txt"), plan.audioScriptGeneral.trim());
  await writeFile(path.join(baseDir, "audio/scripts/long.txt"), plan.generalSummary.long.trim());

  for (const [index, chapter] of plan.chapters.entries()) {
    const chapterId = pad(index + 1);
    await writeFile(path.join(baseDir, `summaries/chapters/${chapterId}.md`), chapter.summaryMedium.trim());
    await writeFile(path.join(baseDir, `images/prompts/chapter-${chapterId}.txt`), normalizeImagePrompt(chapter.imagePrompt));
    await writeFile(path.join(baseDir, `audio/scripts/chapter-${chapterId}.txt`), chapter.audioScript.trim());
  }
}

function normalizeImagePrompt(prompt: string) {
  return `${prompt.trim()}

Direcao visual obrigatoria:
- Simples mas completo.
- Poucos elementos, foco visual claro e leitura rapida no celular.
- Sem poluicao visual.
- Se houver texto na imagem, usar no maximo 3 a 5 palavras, grandes e legiveis.
- Preferir sem texto quando a ideia puder ser comunicada visualmente.
- Formato vertical 9:16, editorial premium, alto contraste, sem logotipos e sem copiar capa existente.
`.trim();
}

async function generateImages(ai: GoogleGenAI, baseDir: string, plan: GeminiBookPlan) {
  return generatePrimaryImage(ai, baseDir, normalizeImagePrompt(plan.generalImagePrompt));
}

async function generatePrimaryImage(ai: GoogleGenAI, baseDir: string, prompt: string) {
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-image-preview";
  console.log(`Gerando imagem principal com ${model}...`);
  const general = await generateOneImage(ai, model, prompt, baseDir, path.join(baseDir, "images/generated/general-summary.png"));
  return { general, cover: general, chapters: [] };
}

async function tryGenerateImages(ai: GoogleGenAI, baseDir: string, plan: GeminiBookPlan): Promise<GeneratedImages> {
  return tryGeneratePrimaryImage(ai, baseDir, normalizeImagePrompt(plan.generalImagePrompt));
}

async function tryGeneratePrimaryImage(ai: GoogleGenAI, baseDir: string, prompt: string): Promise<GeneratedImages> {
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-image-preview";
  try {
    return await generatePrimaryImage(ai, baseDir, prompt);
  } catch (error) {
    const message = `O modelo de imagem ${model} nao pode ser usado agora: ${readableGeminiError(error)}`;
    await writeDebug(baseDir, "image-generation-error.json", {
      stage: "image-generation",
      model,
      message,
      error: serializeError(error)
    });
    console.warn(`Aviso: ${message}`);
    return {};
  }
}

async function generateOneImage(
  ai: GoogleGenAI,
  model: string,
  prompt: string,
  baseDir: string,
  outputPath: string
): Promise<string | undefined> {
  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        imageConfig: {
          aspectRatio: "9:16",
          imageSize: "2K"
        }
      }
    } as never),
    IMAGE_TIMEOUT_MS,
    `Imagem demorou mais de ${IMAGE_TIMEOUT_MS / 1000}s usando ${model}.`
  );

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      await writeFile(outputPath, Buffer.from(part.inlineData.data, "base64"));
      return path.relative(baseDir, outputPath).replaceAll(path.sep, "/");
    }
  }

  throw new Error(`O modelo ${model} nao retornou dados de imagem.`);
}

async function generateAudio(ai: GoogleGenAI, baseDir: string, plan: GeminiBookPlan) {
  const short = await tryGenerateAudioFromScript(ai, baseDir, plan.audioScriptGeneral, "short", path.join(baseDir, "audio/generated/short.wav"));
  return { short, chapters: [] };
}

async function tryGenerateAudio(ai: GoogleGenAI, baseDir: string, plan: GeminiBookPlan): Promise<GeneratedAudio> {
  const model = process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.1-flash-tts-preview";
  try {
    return await generateAudio(ai, baseDir, plan);
  } catch (error) {
    const message = `O modelo de voz ${model} nao pode ser usado agora: ${readableGeminiError(error)}`;
    await writeDebug(baseDir, "audio-generation-error.json", {
      stage: "audio-generation",
      model,
      message,
      error: serializeError(error)
    });
    console.warn(`Aviso: ${message}`);
    return {};
  }
}

async function tryGenerateAudioFromScript(
  ai: GoogleGenAI,
  baseDir: string,
  script: string,
  label: string,
  outputPath: string
): Promise<string | undefined> {
  const model = process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.1-flash-tts-preview";
  const voiceName = process.env.GEMINI_TTS_VOICE?.trim() || "Kore";
  return tryGenerateOneAudio(ai, model, voiceName, script, baseDir, label, outputPath);
}

async function generateOneAudio(
  ai: GoogleGenAI,
  model: string,
  voiceName: string,
  text: string,
  baseDir: string,
  outputPath: string
): Promise<string | undefined> {
  const prompt = buildTtsPrompt(text);
  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    } as never),
    AUDIO_TIMEOUT_MS,
    `Audio demorou mais de ${AUDIO_TIMEOUT_MS / 1000}s usando ${model}.`
  );

  const part = response.candidates?.[0]?.content?.parts?.find((candidatePart) => candidatePart.inlineData?.data);
  if (!part?.inlineData?.data) {
    throw new Error(`O modelo ${model} nao retornou dados de audio.`);
  }

  const raw = Buffer.from(part.inlineData.data, "base64");
  const mimeType = part.inlineData.mimeType ?? "";
  const output = mimeType.includes("wav") ? raw : wrapPcmAsWav(raw);
  await writeFile(outputPath, output);
  return path.relative(baseDir, outputPath).replaceAll(path.sep, "/");
}

function buildTtsPrompt(text: string) {
  return compactTtsText(text.trim());
}

function compactTtsText(text: string) {
  const maxChars = ttsMaxChars();
  if (text.length <= maxChars) return text;

  const slice = text.slice(0, maxChars);
  const sentenceEnd = Math.max(slice.lastIndexOf("."), slice.lastIndexOf("!"), slice.lastIndexOf("?"), slice.lastIndexOf("]"));
  const cutAt = sentenceEnd > maxChars * 0.65 ? sentenceEnd + 1 : maxChars;
  return slice.slice(0, cutAt).trim();
}

function ttsMaxChars() {
  const configured = Number(process.env.GEMINI_TTS_MAX_CHARS || 2400);
  return Number.isFinite(configured) && configured > 300 ? configured : 2400;
}

async function tryGenerateOneAudio(
  ai: GoogleGenAI,
  model: string,
  voiceName: string,
  text: string,
  baseDir: string,
  label: string,
  outputPath: string
): Promise<string | undefined> {
  try {
    console.log(`Gerando audio ${label} com ${model}...`);
    return await generateOneAudio(ai, model, voiceName, text, baseDir, outputPath);
  } catch (error) {
    const message = `O modelo de voz ${model} nao pode gerar ${label} agora: ${readableGeminiError(error)}`;
    await writeDebug(baseDir, `audio-${safeName(label)}-error.json`, {
      stage: "audio-generation",
      model,
      label,
      message,
      error: serializeError(error)
    });
    console.warn(`Aviso: ${message}`);
    return undefined;
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeout: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function isQuotaOrModelError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /429|RESOURCE_EXHAUSTED|quota|not found|not supported|unsupported|invalid model/i.test(message);
}

function readableGeminiError(error: unknown) {
  const raw = error instanceof Error ? error.message : String(error);
  const parsed = parseGeminiError(raw);

  if (parsed?.status === "RESOURCE_EXHAUSTED" || parsed?.code === 429) {
    const model = raw.match(/model:\s*([a-z0-9.\-]+)/i)?.[1];
    const retry = raw.match(/retryDelay":"([^"]+)"/)?.[1];
    return `quota esgotada${model ? ` para ${model}` : ""}${retry ? `; tente novamente em ${retry}` : ""}.`;
  }

  if (parsed?.message) return parsed.message;
  return raw.length > 500 ? `${raw.slice(0, 500)}...` : raw;
}

function parseGeminiError(raw: string): { code?: number; message?: string; status?: string } | undefined {
  try {
    const json = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    return json.error;
  } catch {
    return undefined;
  }
}

async function sourceToTextFallback(sourcePath: string) {
  if (sourcePath.endsWith(".pdf")) {
    return `Fonte PDF original: ${sourcePath}\nTexto lido diretamente pelo Gemini via Files API.`;
  }

  return readFile(sourcePath, "utf8");
}

async function ensurePackageDirs(baseDir: string) {
  const dirs = [
    "debug",
    "source",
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

  await Promise.all(dirs.map((dir) => mkdir(path.join(baseDir, dir), { recursive: true })));
}

function normalizeList(value: string[] | undefined, fallback: string[]) {
  const list = value?.map((item) => item.trim()).filter(Boolean) ?? [];
  return list.length ? list : fallback;
}

async function writeJson(filePath: string, value: unknown) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function writeDebug(baseDir: string, filename: string, value: unknown) {
  await mkdir(path.join(baseDir, "debug"), { recursive: true });
  await writeJson(path.join(baseDir, "debug", filename), {
    createdAt: new Date().toISOString(),
    ...((value && typeof value === "object") ? value : { value })
  });
}

function serializeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack
    };
  }

  return error;
}

function safeName(value: string) {
  return value.replace(/[^a-z0-9._-]+/gi, "-");
}

function pad(value: number): string {
  return String(value).padStart(3, "0");
}
