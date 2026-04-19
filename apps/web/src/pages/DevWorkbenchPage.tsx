import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, ImageIcon, RefreshCw, Rocket, Volume2, WandSparkles, Wrench } from "lucide-react";
import { FormEvent, useState } from "react";
import { useReviewQueue } from "../hooks/useContent";
import { pipelineApiUrl } from "../lib/content";

interface BuildFormState {
  slug: string;
  title: string;
  author: string;
  subtitle: string;
  tags: string;
  genres: string;
}

const initialForm: BuildFormState = {
  slug: "",
  title: "",
  author: "",
  subtitle: "",
  tags: "",
  genres: ""
};

export function DevWorkbenchPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useReviewQueue();
  const books = data?.books ?? [];
  const [form, setForm] = useState(initialForm);
  const [selectedFile, setSelectedFile] = useState<File>();
  const [message, setMessage] = useState<string>();
  const [editingFile, setEditingFile] = useState<{ path: string, content: string } | null>(null);

  const buildMutation = useMutation({
    mutationFn: async () => postBook(form, selectedFile),
    onSuccess: async (payload) => {
      setMessage(successMessage("Livro gerado com Gemini e enviado para revisao.", payload));
      setForm(initialForm);
      setSelectedFile(undefined);
      await refresh(queryClient, refetch);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  const publishMutation = useMutation({
    mutationFn: async (slug: string) => postJson(`/api/books/${slug}/publish`, {}),
    onSuccess: async () => {
      setMessage("Livro publicado no feed.");
      await refresh(queryClient, refetch);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  const unpublishMutation = useMutation({
    mutationFn: async (slug: string) => postJson(`/api/books/${slug}/unpublish`, {}),
    onSuccess: async () => {
      setMessage("Livro voltou para revisao.");
      await refresh(queryClient, refetch);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  const regenerateMutation = useMutation({
    mutationFn: async ({ slug, target }: { slug: string; target: string }) => postJson(`/api/books/${slug}/regenerate`, { target }),
    onSuccess: async () => {
      setMessage("Arquivos regenerados.");
      await refresh(queryClient, refetch);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  const mediaMutation = useMutation({
    mutationFn: async ({ slug, target }: { slug: string; target: string }) => postJson(`/api/books/${slug}/media`, { target }),
    onSuccess: async (payload) => {
      setMessage(successMessage("Midia processada. Confira o card e o debug antes de publicar.", payload));
      await refresh(queryClient, refetch);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  const readFileMutation = useMutation({
    mutationFn: async (path: string) => {
      const response = await fetch(`${pipelineApiUrl()}/api/file?path=${encodeURIComponent(path)}`);
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || "Erro ao ler arquivo.");
      return { path, content: payload.content };
    },
    onSuccess: (data) => setEditingFile(data),
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  const saveFileMutation = useMutation({
    mutationFn: async () => postJson(`/api/file`, { path: editingFile?.path, content: editingFile?.content }),
    onSuccess: async () => {
      setMessage("Arquivo salvo com sucesso.");
      setEditingFile(null);
      await refresh(queryClient, refetch);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : String(error))
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) {
      setMessage("Selecione um arquivo PDF, TXT ou MD para continuar.");
      return;
    }
    setMessage("Gerando textos, resumos, prompts e scripts com Gemini...");
    buildMutation.mutate();
  }

  return (
    <section className="dev-page">
      <div className="dev-intro">
        <p className="eyebrow">Pipeline editorial</p>
        <h1>Gerar com Gemini, revisar tudo e publicar manualmente.</h1>
        <p>
          Escolha o arquivo do livro no seu computador. O Gemini le o arquivo completo, gera resumos, capitulos, prompts
          de imagem e scripts de audio. Depois da revisao, gere a imagem principal e o audio geral em botoes separados.
        </p>
      </div>

      <form className="dev-build-form" onSubmit={handleSubmit}>
        <label className="file-picker">
          Arquivo do livro
          <input
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
            onChange={(event) => setSelectedFile(event.target.files?.[0])}
          />
          <span>{selectedFile ? selectedFile.name : "Buscar e inserir arquivo"}</span>
        </label>
        <label>
          Slug
          <input
            value={form.slug}
            onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
            placeholder="meu-livro"
            required
          />
        </label>
        <label>
          Titulo
          <input
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            placeholder="Titulo do livro"
            required
          />
        </label>
        <label>
          Autor
          <input
            value={form.author}
            onChange={(event) => setForm((current) => ({ ...current, author: event.target.value }))}
            placeholder="Nome do autor"
            required
          />
        </label>
        <label>
          Subtitulo
          <input
            value={form.subtitle}
            onChange={(event) => setForm((current) => ({ ...current, subtitle: event.target.value }))}
            placeholder="Opcional"
          />
        </label>
        <label>
          Tags
          <input
            value={form.tags}
            onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
            placeholder="financas, habitos, lideranca"
          />
        </label>
        <label>
          Generos
          <input
            value={form.genres}
            onChange={(event) => setForm((current) => ({ ...current, genres: event.target.value }))}
            placeholder="negocios, desenvolvimento"
          />
        </label>
        <button type="submit" disabled={buildMutation.isPending}>
          <WandSparkles size={18} />
          {buildMutation.isPending ? "Gerando..." : "Gerar pacote revisavel"}
        </button>
      </form>

      {message ? <div className="dev-message">{message}</div> : null}

      <div className="command-strip">
        <code>npm run pipeline:server</code>
        <code>npm run dev</code>
        <code>npm run pipeline -- publish-book --slug meu-livro</code>
      </div>

      {isLoading ? <div className="empty-state">Carregando bancada...</div> : null}

      {books.length === 0 && !isLoading ? (
        <div className="empty-state compact">
          <h2>Nenhum pacote em revisao.</h2>
          <p>Escolha um arquivo e gere o primeiro pacote com Gemini.</p>
        </div>
      ) : (
        <div className="review-list">
          {books.map((book) => (
            <article className="review-item" key={book.slug}>
              <img src={book.heroImageUrl} alt={book.title} />
              <div className="review-body">
                <div className="review-topline">
                  <span className={`status-pill ${book.status}`}>{book.status}</span>
                  <small>{book.chapterCount} blocos</small>
                </div>
                <h2>{book.title}</h2>
                <p>{book.shortSummary}</p>
                <div className="asset-status">
                  <span className={book.generatedAssets.image ? "ready" : ""}>
                    <ImageIcon size={14} /> {book.generatedAssets.image ? "imagem pronta" : "sem imagem gerada"}
                  </span>
                  <span className={book.generatedAssets.audio ? "ready" : ""}>
                    <Volume2 size={14} /> {book.generatedAssets.audio ? "audio pronto" : "sem audio gerado"}
                  </span>
                </div>

                <div className="review-button-row">
                  {book.status === "published" ? (
                    <button type="button" onClick={() => unpublishMutation.mutate(book.slug)}>
                      Voltar para revisao
                    </button>
                  ) : (
                    <button type="button" onClick={() => publishMutation.mutate(book.slug)}>
                      <Rocket size={16} /> Publicar no feed
                    </button>
                  )}
                  <button type="button" onClick={() => regenerateMutation.mutate({ slug: book.slug, target: "image-prompts" })}>
                    Refazer prompts
                  </button>
                  <button type="button" onClick={() => regenerateMutation.mutate({ slug: book.slug, target: "audio-scripts" })}>
                    Refazer scripts
                  </button>
                  <button
                    type="button"
                    disabled={mediaMutation.isPending}
                    onClick={() => mediaMutation.mutate({ slug: book.slug, target: "image" })}
                  >
                    <ImageIcon size={16} /> {book.generatedAssets.image ? "Refazer imagem" : "Gerar imagem"}
                  </button>
                  <button
                    type="button"
                    disabled={mediaMutation.isPending}
                    onClick={() => mediaMutation.mutate({ slug: book.slug, target: "audio" })}
                  >
                    <Volume2 size={16} /> {book.generatedAssets.audio ? "Refazer audio" : "Gerar audio"}
                  </button>
                </div>

                <div className="dev-grid">
                  <section>
                    <h3>
                      <FileText size={16} /> Arquivos editaveis
                    </h3>
                    {book.editableFiles.map((file) => (
                      <code
                        key={file.path}
                        className="editable-file"
                        onClick={() => readFileMutation.mutate(file.path)}
                      >
                        {file.path}
                      </code>
                    ))}
                  </section>
                  <section>
                    <h3>
                      <Wrench size={16} /> Ajustes rapidos
                    </h3>
                    {book.nextActions.slice(0, 4).map((action) => (
                      <code key={action}>{action}</code>
                    ))}
                  </section>
                </div>

                {(book.debugFiles ?? []).length > 0 ? (
                  <section className="debug-panel">
                    <h3>Debug do pipeline</h3>
                    {(book.debugFiles ?? []).map((debug) => (
                      <article key={debug.path}>
                        <strong>{debug.stage}</strong>
                        {debug.model ? <span>{debug.model}</span> : null}
                        <p>{debug.message}</p>
                        <code>{debug.path}</code>
                      </article>
                    ))}
                  </section>
                ) : null}

                <div className="review-actions">
                  <span>
                    <RefreshCw size={15} /> refazer prompts/audio/resumos
                  </span>
                  <span>
                    <CheckCircle2 size={15} /> revisar texto e metadados
                  </span>
                  <span>
                    <Rocket size={15} /> publicar manualmente
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editingFile ? (
        <div className="editor-modal">
          <div className="editor-modal-content">
            <div className="editor-modal-header">
              <h3>Editando: {editingFile.path}</h3>
              <button onClick={() => setEditingFile(null)}>Fechar</button>
            </div>
            <textarea
              className="editor-textarea"
              value={editingFile.content}
              onChange={(e) => setEditingFile({ ...editingFile, content: e.target.value })}
            />
            <div className="editor-modal-footer">
              <button disabled={saveFileMutation.isPending} onClick={() => saveFileMutation.mutate()}>
                {saveFileMutation.isPending ? "Salvando..." : "Salvar arquivo"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

async function postBook(form: BuildFormState, file: File | undefined) {
  if (!file) throw new Error("Selecione um arquivo PDF, TXT ou MD.");

  const formData = new FormData();
  formData.set("book", file);
  formData.set("slug", form.slug);
  formData.set("title", form.title);
  formData.set("author", form.author);
  formData.set("subtitle", form.subtitle);
  formData.set("tags", form.tags);
  formData.set("genres", form.genres);
  formData.set("generateImages", "false");
  formData.set("generateAudio", "false");

  const response = await fetch(`${pipelineApiUrl()}/api/books/build-ai`, {
    method: "POST",
    body: formData
  });

  const payload = (await response.json()) as { ok?: boolean; error?: string };
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || "A API local da bancada recusou a operacao.");
  }

  return payload;
}

function successMessage(prefix: string, payload: unknown) {
  const output = typeof (payload as { output?: unknown }).output === "string" ? (payload as { output: string }).output : "";
  const warningLines = output
    .split("\n")
    .filter((line) => /Aviso:|nao pode ser usado|debug/i.test(line))
    .slice(-6);

  if (warningLines.length === 0) return prefix;
  return `${prefix}\n\n${warningLines.join("\n")}`;
}

async function postJson(pathname: string, body: unknown) {
  const response = await fetch(`${pipelineApiUrl()}${pathname}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as { ok?: boolean; error?: string };
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || "A API local da bancada recusou a operacao.");
  }

  return payload;
}

async function refresh(queryClient: ReturnType<typeof useQueryClient>, refetch: () => Promise<unknown>) {
  await queryClient.invalidateQueries({ queryKey: ["feed"] });
  await queryClient.invalidateQueries({ queryKey: ["review-queue"] });
  await refetch();
}
