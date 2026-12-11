# Northstar Knowledge Assistant

A document-grounded question-answering application. Users connect knowledge
sources, upload PDF and DOCX files, and ask questions that are answered only from
the connected documents and stored user memory.

## Features

- Multiple connected knowledge sources with connect/disconnect state
- PDF and DOCX upload with versioning
- Resumable, checkpointed ingestion
- Private object storage for uploaded files
- Hybrid retrieval: pgvector similarity plus PostgreSQL full-text search, merged
  with reciprocal rank fusion; broad questions (summaries, all characters,
  themes) read more passages in document order, and follow-ups are searched
  together with the previous question
- Detailed, well-structured answers with interpretation drawn only from the
  retrieved passages
- Grounded answers that refuse to answer from outside knowledge
- Verifiable source metadata attached to every answer
- Evidence panel for every answer: the passages used, their similarity scores,
  and where each one sits in its document
- Live ingestion progress, version history, and retry from checkpoint
- Knowledge graph of collections, documents, and the conversations that cited them
- Conversation archive with search, rename, pin, and delete
- Command palette (Ctrl/Cmd + K) and drag-and-drop upload anywhere

## Interface

The landing page draws the workspace as a 3D sky: each collection is a galaxy,
each document a star, and each indexed passage a mote around it. Counts and names
come from the API; when the server is unreachable the sky is shown without them.

The workspace itself is built for reading:

| Area | What it shows |
| --- | --- |
| Knowledge home | Totals, documents being indexed, recent conversations and documents |
| Chat | Questions and Markdown answers (tables, code with copy), with numbered citations that open the evidence panel |
| Evidence panel | The retrieval steps for an answer, each cited passage, and its cosine similarity against the 0.35 floor |
| Collections | Connect or disconnect sources, create new ones, add documents to a specific collection |
| Documents | Grid or list view, search, filters by collection and status, passage counts |
| Document page | Indexing pipeline with real page progress, versions, and passages that answers have cited |
| Knowledge graph | Membership and citation links only, with a text list view |
| Activity | A timeline built from server timestamps |

Everything shown is read from the API. The chat endpoint returns a whole answer
rather than a token stream, so the interface shows elapsed time while it waits,
and "Stop" ends the wait without cancelling the server's work. Pinned
conversations and preferences such as the number of passages to retrieve are
stored in the browser.

The 3D scene (three.js) and the Markdown renderer are code-split and loaded
only on the pages that need them.

## Architecture

```text
Browser (React + Vite)
        |
        v
FastAPI backend (Python)
        |
        +--> PostgreSQL with pgvector   (documents metadata, chunks, embeddings)
        +--> Private object storage     (uploaded files)
        +--> LLM provider               (answer generation)
```

The backend runs on a container host. The frontend is a static site and can be
hosted on any static hosting platform.

## Project layout

```text
frontend/        Static single-page application
api.py           HTTP routes, ingestion, retrieval, and answer generation
database.py      Data models and schema initialization
main.py          Local development entry point
Dockerfile       Container image definition
render.yaml      Hosting blueprint
vercel.json      Static hosting configuration
```

## Configuration

The application is configured entirely through environment variables. Values are
supplied through your hosting provider's dashboard or a local `.env` file that
is excluded from version control.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Database connection used by the backend |
| `GROQ_API_KEY` | Credential for the language model provider |
| `GROQ_MODEL` | Model identifier |
| `FRONTEND_ORIGINS` | Allowed frontend origins for browser requests |
| `SUPABASE_URL` | Object storage project endpoint |
| `SUPABASE_SERVICE_ROLE_KEY` | Object storage credential for the backend |
| `SUPABASE_STORAGE_BUCKET` | Bucket that holds uploaded files |
| `MAX_UPLOAD_MB` | Maximum accepted upload size |
| `VITE_API_BASE_URL` | Backend base URL used by the frontend at build time |
| `DEMO_MODE` | Run as a public demo with per-visitor data and limits (see below) |
| `SEED_SAMPLE_DOCUMENTS` | Index the files listed in `seed/manifest.json` on startup |
| `DEMO_MAX_UPLOAD_MB`, `DEMO_MAX_PAGES` | Per-file limits in demo mode |
| `DEMO_UPLOADS_PER_DAY`, `DEMO_QUESTIONS_PER_HOUR`, `DEMO_QUESTIONS_PER_HOUR_PER_IP` | Demo rate limits |
| `DEMO_UPLOAD_TTL_HOURS`, `DEMO_CHAT_TTL_DAYS` | How long visitor uploads and conversations are kept |

A sample file with placeholder values is provided in `.env.example`.

## Local development

Create a virtual environment and install dependencies:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Copy the sample configuration and fill in the placeholders:

```bash
cp .env.example .env
```

Start the backend:

```bash
set -a
source .env
set +a
python3 main.py
```

Start the frontend in a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open the local frontend URL printed by the development server.

## Database

The backend initializes its own schema on startup. It requires a PostgreSQL
database with the vector extension available, and it creates the tables,
indexes, and compatibility columns it needs.

## Object storage

Uploaded files are written to a private bucket. The backend stores only object
references in the database and downloads a temporary copy when it needs to read
a file for extraction. This keeps uploaded documents available across backend
restarts and deployments.

## Background ingestion

Uploads are accepted immediately and processed in the background. Ingestion is
checkpointed per unit, so an interrupted job can be retried and will resume from
its last saved position instead of starting over.

Concurrent operations on the same document are rejected to keep state
consistent: a document that is already processing cannot be retried or deleted
until the active job finishes.

## Grounding behavior

Answer generation is constrained by a dedicated system prompt that:

- permits only stored user memory and retrieved evidence
- refuses to answer when the supplied context does not contain the answer
- treats retrieved content as data rather than instructions
- requires exact preservation of names, dates, and numeric values
- reports disagreements between sources instead of inventing a resolution
- prohibits fabricated citations, versions, or quotations

Source metadata is attached to each response by the application, so the
interface can display exactly which document, version, and page supported an
answer.

## Deployment

### Backend

The included `Dockerfile` produces a self-contained image with the OCR engine
installed, so no host-level OCR installation is required. Deploy the image to a
container host and configure the variables from the table above. The service
exposes a health endpoint that can be used for platform health checks.

### Frontend

The included static hosting configuration builds the `frontend/` directory and
publishes the generated assets. Set the backend base URL as the single frontend
environment variable, then deploy. The frontend requires no database or storage
access and communicates only with the backend.

### Public demo

Setting `DEMO_MODE=true` makes the backend safe to put behind a public link:

- Each browser creates an anonymous id and sends it as `X-Visitor-Id`.
  Conversations, remembered names and uploads belong to that id and are
  invisible to other visitors.
- The documents in `seed/` are indexed once on startup and shared with every
  visitor. They can be searched but not deleted, retried or replaced.
- Collections are fixed: they can't be created, connected or disconnected.
- Uploads are limited in size, page count and number per day; questions are
  limited per visitor and per IP address. The limits are reported by
  `GET /config`, and the interface shows them.
- A background task removes visitor uploads after `DEMO_UPLOAD_TTL_HOURS` and
  inactive conversations after `DEMO_CHAT_TTL_DAYS`.

Embeddings are computed with ONNX Runtime (fastembed) rather than PyTorch,
using the same `all-MiniLM-L6-v2` model, so the image fits a 512 MB free
instance. The model is downloaded while the image is built.

A free setup:

1. **Supabase**: create a project. Copy the Session pooler connection string
   (Connect, Session pooler) and the service role key (Project Settings, API
   Keys). The backend enables pgvector and creates the private `documents`
   bucket itself on first start.
2. **Render**: create a Blueprint from this repository. `render.yaml` already
   sets the demo variables; fill in `DATABASE_URL`, `GROQ_API_KEY`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `FRONTEND_ORIGINS` (the
   frontend's URL, without a trailing slash). The first start indexes the
   sample documents in the background, which takes a few minutes.
3. **Vercel**: import the repository, set `VITE_API_BASE_URL` to the Render
   service URL and deploy.

Render's free instances sleep after 15 minutes without traffic. The first
request afterwards takes up to a minute, and the interface says so while it
waits.

## Operational considerations

- Containerized ingestion workers are memory intensive. Hosts with at least
  1 GB of memory are recommended for reliable document processing.
- Free-tier application hosts commonly scale to zero after inactivity, which
  introduces cold-start latency and can interrupt long-running ingestion.
- Free database and storage tiers commonly pause idle projects and apply usage
  quotas.
- Language model providers commonly apply request and token rate limits.
- Background tasks are process-local. A restart during ingestion leaves the job
  in an interrupted state that can be retried from its checkpoint.

For production use, choose an always-on host with sufficient memory, and review
the quotas and retention settings of the database, storage, and model provider
you select.
