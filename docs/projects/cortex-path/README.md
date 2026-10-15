# CortexPath

**AI codebase-intelligence platform.** Point it at a local code project and it ingests every
file, writes plain-English logic summaries, maps how the files depend on each other, and lets you
chat with the whole codebase.

|        |                                                                  |
| ------ | ---------------------------------------------------------------- |
| Live   | https://cortex-path.up.railway.app                               |
| Type   | AI product (web + mobile), 2026                                  |
| Role   | Team & developer lead                                            |
| Source | `C:\Users\JAY\cortex-path` (npm workspaces monorepo, 83 commits) |

## The problem

Joining an unfamiliar codebase means hours of reading files to learn what talks to what.
General AI chat tools have no memory of the project, invent file names, and give no picture of
how a change ripples through the system.

## What it does

1. **Ingest a project.** Pick a local folder in the browser. Files are sent in batches with a
   live progress bar. Each file is parsed with `ts-morph` for its imports and exports.
2. **Logic Summaries.** Click any file for an AI breakdown: what it does, its imports/exports,
   security notes and its role in the architecture. Results are cached after the first run.
3. **Enhancement Studio.** Generate a ready-to-paste prompt for one of five goals: security fix,
   optimization, system design, blast radius or mentor challenge. Prompts are saved per file.
4. **Architecture Map.** An interactive dependency graph (React Flow with a dagre layout).
   Clicking a node animates every file that depends on it in red: the blast radius of a change.
5. **Chat with the codebase.** A floating assistant answers questions with retrieval-augmented
   generation over the ingested files, with multiple saved sessions.
6. **Mobile app.** An Expo / React Native companion app.

## Tech stack

| Layer         | Technology                                                                | Why                                                             |
| ------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Web app       | Next.js 16 (App Router), React 19, TypeScript                             | One deployable for UI and API routes                            |
| UI            | Tailwind CSS 4, shadcn/ui (Radix), Framer Motion, next-themes             | Accessible components, light and dark themes                    |
| Graph         | React Flow (`@xyflow/react`), dagre                                       | Interactive, auto-laid-out dependency map                       |
| Data fetching | TanStack Query, React Hook Form, Zod                                      | Cached server state, validated forms                            |
| Code analysis | ts-morph                                                                  | Real AST parsing for imports and exports instead of regex       |
| LLM           | Vercel AI SDK with Groq                                                   | Fast inference on a free tier                                   |
| Models        | Qwen 3.8 27B, falling back to GPT-OSS 120B and GPT-OSS 20B                | Keeps working when one model hits its limit                     |
| Embeddings    | Transformers.js running `Xenova/all-MiniLM-L6-v2` (384-dim) on the server | No paid embedding API; the model loads once per process         |
| Database      | PostgreSQL with pgvector, Prisma                                          | Files, summaries, prompts, usage and vector search in one store |
| Auth          | Better Auth                                                               | Email/password accounts and sessions                            |
| Mobile        | Expo 54, Expo Router, React Native 0.81, NativeWind                       | Shares the product on phones                                    |
| Hosting       | Railway                                                                   | Long-running Node process (the embedding model stays in memory) |
| Telemetry     | Vercel Analytics, Speed Insights                                          | Usage and real-user performance                                 |

## How it is built

```
Browser (Next.js UI) --> /api/ingest/batch --> ts-morph parse --> LLM summary (Groq)
                                                              \-> embedding (Transformers.js) --> Postgres + pgvector
Browser chat --> /api/chat --> vector search (pgvector) --> context + question --> Groq (fallback chain) --> streamed answer
Browser map --> /api/graph --> files + imports --> React Flow graph (blast radius on click)
```

- **Data model (Prisma):** `User`, `Session`, `Account`, `Verification` (Better Auth), `File`
  (path, imports, exports, content, summaries, `vector` embedding), `SavedPrompt`, and `Usage`
  (requests and tokens per user, model and day).
- **Quotas:** chat is limited to 20 messages a day and 3 a minute per user; ingestion and
  interpretation are capped per day. A warning banner appears near the limit.
- **Resilience:** if the primary model is unavailable or rate-limited, requests fall through to
  the next model in the chain.

## Notes and limitations

- Runs on the Groq free tier, so daily AI quotas are shared; best results come from projects of
  20 to 50 files.
- The landing page still says "Llama 3.3 70B"; the code now uses Qwen 3.8 27B with GPT-OSS
  fallbacks, because Groq retired the earlier models.

## Screenshots

Captured from the live site with Playwright (`apps/web/scripts/capture-projects.mjs`).
Signed-in screens need an account, so only public pages are shown.

| Desktop                                                                        | Phone                                                                                        |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| ![Landing page](../../../apps/web/public/projects/cortex-path/landing.jpg)     | ![Landing page on a phone](../../../apps/web/public/projects/cortex-path/landing-mobile.jpg) |
| ![Sign-in and sign-up](../../../apps/web/public/projects/cortex-path/auth.jpg) | ![Sign-in on a phone](../../../apps/web/public/projects/cortex-path/auth-mobile.jpg)         |

Full-page captures: [landing](landing-full.jpg), [auth](auth-full.jpg).
