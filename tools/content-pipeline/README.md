# Content Pipeline

CLI local para transformar um texto de livro em um pacote estruturado para revisao editorial. O pacote so alimenta o feed depois de `publish-book`.

Use `.env` na raiz do projeto para configurar:

```bash
GEMINI_API_KEY=
GEMINI_TEXT_MODEL=gemini-3-flash-preview
GEMINI_IMAGE_MODEL=gemini-3.1-flash-image-preview
GEMINI_TTS_MODEL=gemini-3.1-flash-tts-preview
```

## Comandos

```bash
npm run pipeline -- build-book \
  --slug meu-livro \
  --title "Meu Livro" \
  --author "Autora Exemplo" \
  --source /caminho/para/seu-livro.txt \
  --tags "financas,decisoes" \
  --genres "negocios"
```

## Saidas

- `storage-local/books/<slug>`: pacote completo do livro.
- `apps/web/public/content-dev/review.json`: fila da bancada dev.
- `apps/web/public/content/feed.json`: lista publica consumida pelo app, apenas com livros publicados.
- `apps/web/public/content/books/<slug>/manifest.json`: manifest publicado, apenas depois de `publish-book`.

No primeiro processamento, a geracao de midia e propositalmente curta:

- `generateImages=true`: gera somente a imagem principal do resumo geral com Nano Banana 2.
- `generateAudio=true`: gera somente o audio geral com Gemini Flash TTS.
- Prompts e scripts por capitulo sempre ficam prontos para revisao/geracao posterior.

## Edicao e regeneracao

```bash
npm run pipeline -- set-metadata --slug meu-livro --field title --value "Titulo revisado"
npm run pipeline -- set-summary --slug meu-livro --level medium --text "Resumo revisado..."
npm run pipeline -- set-image --slug meu-livro --target hero --url "https://..."
npm run pipeline -- regenerate --slug meu-livro --target summaries
npm run pipeline -- regenerate --slug meu-livro --target image-prompts
npm run pipeline -- regenerate --slug meu-livro --target audio-scripts
npm run pipeline -- publish-book --slug meu-livro
```
