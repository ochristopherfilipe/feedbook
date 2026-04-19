import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import { mkdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors({ origin: ["http://localhost:5173", "http://127.0.0.1:5173"] }));
app.use(express.json({ limit: "10mb" }));

const repoRoot = await findRepoRoot(__dirname);
dotenv.config({ path: path.join(repoRoot, ".env") });
const port = Number(process.env.CONTENT_PIPELINE_API_PORT || 8787);
const intakeDir = path.join(repoRoot, "storage-local/intake");
await mkdir(intakeDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => {
      mkdirSync(intakeDir, { recursive: true });
      callback(null, intakeDir);
    },
    filename: (_request, file, callback) => {
      const safeName = file.originalname
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      callback(null, `${Date.now()}-${safeName || "livro"}`);
    }
  }),
  limits: {
    fileSize: 200 * 1024 * 1024
  },
  fileFilter: (_request, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (![".pdf", ".txt", ".md"].includes(ext)) {
      callback(new Error("Envie um arquivo PDF, TXT ou MD."));
      return;
    }
    callback(null, true);
  }
});

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim())
  });
});

app.get("/api/review", async (_request, response) => {
  try {
    await runPipeline(["review-index"]);
    const review = await readFile(path.join(repoRoot, "apps/web/public/content-dev/review.json"), "utf8");
    response.type("json").send(review);
  } catch (error) {
    sendError(response, error);
  }
});

app.post("/api/books/build-ai", upload.single("book"), async (request, response) => {
  try {
    const body = request.body as Record<string, unknown>;
    const uploadedFile = request.file;
    if (!uploadedFile) {
      throw new Error("Selecione um arquivo PDF, TXT ou MD.");
    }

    const args = [
      "build-book-ai",
      "--slug",
      stringField(body, "slug"),
      "--title",
      stringField(body, "title"),
      "--author",
      stringField(body, "author"),
      "--source",
      uploadedFile.path,
      "--generateImages",
      String(toBoolean(body.generateImages)),
      "--generateAudio",
      String(toBoolean(body.generateAudio))
    ];

    appendOptional(args, body, "subtitle");
    appendOptional(args, body, "tags");
    appendOptional(args, body, "genres");

    const result = await runPipeline(args);
    response.json({ ok: true, output: result });
  } catch (error) {
    sendError(response, error);
  }
});

app.post("/api/books/:slug/publish", async (request, response) => {
  try {
    const result = await runPipeline(["publish-book", "--slug", request.params.slug]);
    response.json({ ok: true, output: result });
  } catch (error) {
    sendError(response, error);
  }
});

app.post("/api/books/:slug/unpublish", async (request, response) => {
  try {
    const result = await runPipeline(["unpublish-book", "--slug", request.params.slug]);
    response.json({ ok: true, output: result });
  } catch (error) {
    sendError(response, error);
  }
});

app.post("/api/books/:slug/regenerate", async (request, response) => {
  try {
    const target = typeof request.body?.target === "string" ? request.body.target : "all";
    const result = await runPipeline(["regenerate", "--slug", request.params.slug, "--target", target]);
    response.json({ ok: true, output: result });
  } catch (error) {
    sendError(response, error);
  }
});

app.post("/api/books/:slug/media", async (request, response) => {
  try {
    const target = typeof request.body?.target === "string" ? request.body.target : "all";
    const result = await runPipeline(["generate-media", "--slug", request.params.slug, "--target", target]);
    response.json({ ok: true, output: result });
  } catch (error) {
    sendError(response, error);
  }
});

app.get("/api/file", async (request, response) => {
  try {
    const filePath = typeof request.query.path === "string" ? request.query.path : "";
    if (!filePath.startsWith("storage-local/books/")) throw new Error("Acesso negado");
    const fullPath = path.join(repoRoot, filePath);
    const content = await readFile(fullPath, "utf8");
    response.json({ ok: true, content });
  } catch (error) {
    sendError(response, error);
  }
});

app.post("/api/file", async (request, response) => {
  try {
    const filePath = typeof request.body?.path === "string" ? request.body.path : "";
    const content = typeof request.body?.content === "string" ? request.body.content : "";
    if (!filePath.startsWith("storage-local/books/")) throw new Error("Acesso negado");
    
    const fullPath = path.join(repoRoot, filePath);
    await writeFile(fullPath, content);
    await runPipeline(["review-index"]);
    
    response.json({ ok: true });
  } catch (error) {
    sendError(response, error);
  }
});

app.listen(port, () => {
  console.log(`Feedbook content API running at http://localhost:${port}`);
});

function appendOptional(args: string[], body: Record<string, unknown>, key: string) {
  if (typeof body[key] === "string" && body[key]) {
    args.push(`--${key}`, body[key]);
  }
}

function stringField(body: Record<string, unknown>, key: string): string {
  if (typeof body[key] !== "string" || !body[key]) {
    throw new Error(`Campo obrigatorio ausente: ${key}`);
  }

  return body[key];
}

function toBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return false;
  return ["1", "true", "yes", "sim", "on"].includes(value.toLowerCase());
}

function runPipeline(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "pipeline", "--", ...args], {
      cwd: repoRoot,
      env: process.env
    });

    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(output);
      } else {
        reject(new Error(output || `Pipeline saiu com codigo ${code}`));
      }
    });
  });
}

async function findRepoRoot(start: string): Promise<string> {
  let current = start;

  while (current !== path.dirname(current)) {
    try {
      const packageJson = JSON.parse(await readFile(path.join(current, "package.json"), "utf8")) as { workspaces?: unknown };
      if (packageJson.workspaces) return current;
    } catch {
      // Keep walking.
    }
    current = path.dirname(current);
  }

  throw new Error("Nao consegui localizar a raiz do workspace.");
}

function sendError(response: express.Response, error: unknown) {
  response.status(500).json({
    ok: false,
    error: error instanceof Error ? error.message : String(error)
  });
}
