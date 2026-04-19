# Feedbook

Primeira base funcional do prototipo web/PWA de feed de livros com resumos, imagens conceituais e audio.

## Rodar agora

```bash
npm install
npm run dev
```

O app web consome o feed publico em `apps/web/public/content` e a bancada de revisao em `apps/web/public/content-dev`.

Para usar Gemini, coloque sua chave em `.env`:

```bash
GEMINI_API_KEY=sua_chave_aqui
```

Para testes sem billing do Gemini Pro, use `GEMINI_TEXT_MODEL=gemini-3-flash-preview`. Ele tambem tem janela grande de contexto e costuma estar disponivel no free tier. Se sua conta tiver quota/billing para Pro, troque para `gemini-3.1-pro-preview`.

Em outro terminal, suba a API local da bancada dev:

```bash
npm run pipeline:server
```

## Estrutura

```text
apps/web/                 React + Vite + PWA
packages/shared-types/    Contratos usados pelo app e pelo pipeline
tools/content-pipeline/   CLI local para gerar pacotes de conteudo
storage-local/books/      Saida local completa dos livros processados
design-ideia/             Referencia visual original
```

## Pipeline editorial

O comando abaixo processa um texto/PDF e cria um pacote em revisao. Ele nao entra no feed automaticamente:

```bash
npm run pipeline -- build-book \
  --slug meu-livro \
  --title "Meu Livro" \
  --author "Autora Exemplo" \
  --source /caminho/para/seu-livro.txt
```

Para processar com Gemini, lendo o livro inteiro e gerando resumos, capitulos, prompts, scripts e opcionalmente imagens/audio:

```bash
npm run pipeline -- build-book-ai \
  --slug meu-livro \
  --title "Meu Livro" \
  --author "Autora Exemplo" \
  --source /caminho/para/seu-livro.pdf \
  --generateImages false \
  --generateAudio false
```

Para manter o primeiro processamento rapido, `--generateImages true` gera somente a imagem principal do resumo geral com Nano Banana 2, e `--generateAudio true` gera somente o audio geral com Gemini Flash TTS. As imagens e audios por capitulo ficam com prompts/scripts prontos para uma etapa posterior.

Ele gera:

- metadados do livro;
- resumos curto, medio e longo;
- resumos por capitulos/blocos;
- prompts de imagem;
- scripts de audio;
- manifest tecnico;
- fila de revisao em `apps/web/public/content-dev/review.json`.

Para ajustar o pacote antes de publicar:

```bash
npm run pipeline -- set-metadata --slug meu-livro --field title --value "Novo titulo"
npm run pipeline -- set-summary --slug meu-livro --level short --text "Resumo revisado..."
npm run pipeline -- set-image --slug meu-livro --target hero --url "https://..."
npm run pipeline -- regenerate --slug meu-livro --target image-prompts
npm run pipeline -- regenerate --slug meu-livro --target audio-scripts
```

So depois da revisao:

```bash
npm run pipeline -- publish-book --slug meu-livro
```

Para remover do feed e voltar para revisao:

```bash
npm run pipeline -- unpublish-book --slug meu-livro
```
