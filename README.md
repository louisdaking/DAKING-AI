# DAKING AI

DAKING AI is a responsive chat application with server-side Gemini chat and Cloudflare Workers AI image generation, file attachments, and project/document analysis.

## Run locally

Requirements: Node.js 18 or newer.

```sh
npm install
cp .env.example .env
```

Set `GEMINI_API_KEY` in `.env`, then run:

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000). Do not put API keys in browser code or commit `.env`.

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Google AI Studio API key. Required for chat and image generation. |
| `GEMINI_API_KEYS` | No | — | Extra keys, comma separated (other Google projects or a key with billing). A key out of quota is skipped for 1 minute. |
| `GEMINI_FALLBACK_MODELS` | No | — | Extra models tried after `GEMINI_CHAT_MODEL` (every model has its own free quota). |
| `GEMINI_CHAT_MODEL` | No | `gemini-3.6-flash` | Gemini model used for chat and project analysis. |
| `CLOUDFLARE_ACCOUNT_ID` | For images | — | Cloudflare account ID. |
| `CLOUDFLARE_API_TOKEN` | For images | — | API token with Workers AI permission. |
| `CLOUDFLARE_EDIT_MODEL` | No | `@cf/black-forest-labs/flux-2-dev` | Model used when `/api/images` also receives `image` (photo editing). |
| `CLOUDFLARE_IMAGE_MODEL` | No | `@cf/black-forest-labs/flux-1-schnell` | Workers AI text-to-image model. |
| `PORT` | No | `3000` | HTTP port. |

Image generation uses Cloudflare Workers AI (FLUX.1 schnell, free up to 10,000 neurons/day, roughly 200+ images); chat and project analysis use the Gemini generateContent API. Both require an active Gemini API key and a Google AI Studio project with the relevant API enabled. Requests are made only from the server; missing configuration and provider errors are reported in the chat.

## Attachments and privacy

The chat accepts up to 10 files per message, 8 MB per file and 20 MB combined. ZIP project files are inspected without extracting them to disk, and decompressed content is bounded even when archive metadata is misleading. Common source/configuration files are included as project context, while dependency/build folders and environment/private-key files are excluded. PDF, DOCX and text/source files are extracted for analysis. PNG, JPEG and WebP image contents can be included in the model request. Likely secrets in extracted text are redacted before sending it to Gemini.

Upload processing is in memory. Project/document context remains in the current browser conversation and is sent to the configured Gemini service for answers. Starting a new chat clears that context. The image button in the composer explicitly toggles image-generation mode; natural-language image requests are also detected. API routes are limited to 30 requests per client IP per minute and return security headers. This in-memory limit is per server process, so deployments with multiple instances should additionally enforce limits at their edge/proxy. Do not upload confidential material unless you are comfortable sending it to your configured AI provider.

## Tests

```sh
npm test
```

Tests exercise upload parsing and server request validation without requiring an API key. Live AI tests require configured provider keys.
