# Enterprise GPT — AI Knowledge Assistant

<p align="center">
  <strong>An enterprise knowledge assistant for searching company documents and asking questions in natural language.</strong>
</p>

<p align="center">
  <a href="https://enterprise-gpt-self.vercel.app"><strong>Live application</strong></a>
  ·
  <a href="https://github.com/chandraAkiran/Enterprise-GPT"><strong>Source code</strong></a>
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs">
  <img alt="React" src="https://img.shields.io/badge/React-19-149eca?logo=react">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase">
  <img alt="ChromaDB" src="https://img.shields.io/badge/Vector%20Store-ChromaDB-f0a35e">
</p>

---

## Overview

**Enterprise GPT** is a full-stack AI knowledge assistant designed to make internal company information easier to find and understand. Employees can upload PDF documents, search the organization’s knowledge base, and ask questions in natural language. Responses are generated using a Retrieval-Augmented Generation (RAG) workflow that retrieves relevant document passages and supplies them as context to an AI model.

The application combines a Next.js frontend, a FastAPI backend, Supabase services, ChromaDB vector search, and support for Google Gemini and OpenAI response generation.

## Live deployment

| Component | URL |
|---|---|
| Application | [https://enterprise-gpt-self.vercel.app](https://enterprise-gpt-self.vercel.app) |
| GitHub repository | [https://github.com/chandraAkiran/Enterprise-GPT](https://github.com/chandraAkiran/Enterprise-GPT) |
| Frontend hosting | Vercel |
| Backend hosting | Render |
| Database, authentication and file storage | Supabase |

> The deployed application requires a configured backend, Supabase project and AI provider credentials. Availability and feature access depend on those services and their configuration.

## Features

### Employee workspace
- **Authentication:** Sign in and access protected application features through Supabase Auth.
- **PDF document management:** Upload PDFs and view document metadata and processing status.
- **Department-aware knowledge:** Classify documents by department and narrow searches by department.
- **AI Knowledge Assistant:** Ask questions about uploaded company documents.
- **Source references:** View the document and page references associated with retrieved context.
- **Streaming responses:** Receive generated answers progressively.
- **Conversation history:** Create, revisit, rename and delete chat sessions.
- **Profile settings:** View and update personal profile information.

### Administration
- **Admin access controls:** Protected administrative endpoints verify the user's profile role.
- **Document management:** Review organization documents and delete documents when authorized.
- **Department analytics:** Review document and knowledge-base statistics.
- **Employee administration:** Review registered accounts and manage account roles.
- **Activity and governance:** Review employee activity and administrative audit events.
- **AI usage and feedback analytics:** Inspect usage trends and answer feedback.
- **System monitoring:** Check backend and Supabase connectivity, document-index status and AI provider configuration.
- **Provider connection tests:** Run an administrator-triggered test request for Gemini or OpenAI.
- **Index recovery:** Rebuild missing or incomplete vectors from source PDFs retained in Supabase Storage.

## How it works

### Document ingestion

1. An authenticated user uploads a PDF.
2. The backend validates the file and stores the original in Supabase Storage.
3. PDF text is extracted page by page.
4. Extracted text is split into overlapping chunks.
5. The configured Gemini embedding model generates vectors for the chunks.
6. Chunks, embeddings and document metadata are stored in ChromaDB.
7. Document status and processing metadata are recorded in Supabase.

### Question answering (RAG)

1. The user submits a question and optional department filter.
2. The backend creates an embedding for the query.
3. ChromaDB retrieves semantically relevant document chunks.
4. The retrieved passages are supplied to the selected language model as context.
5. The model generates a response.
6. The frontend displays the answer and available document/page references.

### Architecture

The diagrams below show the main application components and the two stages of the RAG workflow: document ingestion and question answering.

#### 4. Overall application system flow

This diagram combines authentication, employee workflows, document ingestion, RAG question answering and administrator operations.

```mermaid
flowchart TB
    PERSON[Employee or Administrator] --> UI[Next.js web application on Vercel]
    UI --> AUTH[Supabase Auth sign-in]
    AUTH -->|Access token| API[FastAPI API on Render]
    API --> VERIFY[Validate token and load profile role]
    VERIFY -->|Employee| EMP[Employee permissions]
    VERIFY -->|Admin role| ADMIN[Admin-only permissions]

    EMP --> DOC[Upload and browse documents]
    EMP --> ASK[Ask questions in AI Chat]
    DOC --> INGEST[PDF validation and text extraction]
    INGEST --> SPLIT[Chunk text and create Gemini embeddings]
    SPLIT --> VECTOR[(ChromaDB vector index)]
    INGEST --> FILES[(Supabase Storage: original PDFs)]
    INGEST --> META[(Supabase PostgreSQL: document metadata)]

    ASK --> QEMB[Create query embedding]
    QEMB --> RETRIEVE[Retrieve relevant chunks from ChromaDB]
    VECTOR --> RETRIEVE
    RETRIEVE --> PROMPT[Build grounded prompt with source context]
    PROMPT --> MODEL[Gemini or OpenAI response model]
    MODEL --> ANSWER[Answer and source references]
    ANSWER --> UI

    ADMIN --> MGMT[Manage employees and documents]
    ADMIN --> ANALYTICS[Analytics, activity, AI usage and audit logs]
    MGMT --> META
    ANALYTICS --> DBMETRICS[(Supabase operational tables)]
    API --> DBMETRICS
```

#### 1. Overall application system flow

#### 2. High-level system architecture

```mermaid
flowchart TB
    U[Employee / Administrator] --> FE[Next.js + React + TypeScript<br/>Frontend on Vercel]
    FE -->|HTTPS REST API + access token| API[FastAPI Backend on Render]

    API --> AUTH[Supabase Auth<br/>Token validation]
    API --> DB[(Supabase PostgreSQL<br/>Profiles, documents, chat and activity)]
    API --> STORE[(Supabase Storage<br/>Original PDF files)]
    API --> VDB[(ChromaDB<br/>Document embeddings and metadata)]
    API --> EMB[Gemini Embedding Model]
    API --> LLM[Response LLM<br/>Gemini or OpenAI]

    VDB -->|Relevant document chunks| API
    API -->|Context-grounded answer| FE
    FE --> U
```

#### 3. RAG document ingestion pipeline

```mermaid
flowchart TD
    A[Employee uploads PDF] --> B[FastAPI validates upload]
    B --> C[Store original PDF in Supabase Storage]
    C --> D[Extract text page by page]
    D --> E[Split text into overlapping chunks]
    E --> F[Generate chunk embeddings with Gemini]
    F --> G[(Store vectors and metadata in ChromaDB)]
    B --> H[(Save document metadata and status in Supabase)]
    G --> I[Document is available for semantic retrieval]
```

#### 4. RAG question-answering pipeline

```mermaid
flowchart TD
    A[Employee asks a question] --> B[FastAPI receives question and filters]
    B --> C[Generate query embedding with Gemini]
    C --> D[Search ChromaDB by vector similarity]
    D --> E[Retrieve top 5 relevant chunks]
    E --> F[Build prompt with retrieved context]
    F --> G[Selected LLM generates an answer]
    G --> H[Return answer and available source references]
    H --> I[Frontend displays response]
```

#### 5. Database entity-relationship overview

The ER overview below reflects the tables and columns referenced by the application and the checked-in Supabase migrations. Supabase Auth owns the identity records; `profiles` stores employee details and role information. Some links are application-level relationships inferred from the backend queries, so confirm the live Supabase constraints before treating this as a migration diagram.

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "profile for"
    AUTH_USERS ||--o{ DOCUMENTS : "uploads"
    AUTH_USERS ||--o{ CHAT_SESSIONS : "creates"
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : "contains"
    AUTH_USERS ||--o{ CHAT_MESSAGES : "authors"
    AUTH_USERS ||--o{ AI_USAGE_EVENTS : "generates"
    AUTH_USERS o|--o{ ADMIN_AUDIT_LOGS : "performs"

    AUTH_USERS {
        uuid id PK
    }
    PROFILES {
        uuid id PK,FK
        text name
        text department
        text job_title
        text role
    }
    DOCUMENTS {
        uuid id PK
        uuid user_id FK
        text document_name
        text document_type
        text access_level
        text department
        text status
        uuid document_group_id
        int version_number
        boolean is_current
        text file_hash
        text processing_error
    }
    CHAT_SESSIONS {
        uuid id PK
        uuid user_id FK
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid user_id FK
        uuid session_id FK
        text role
        text feedback
    }
    AI_USAGE_EVENTS {
        bigint id PK
        uuid user_id FK
        text route
        text provider
        text model
        text status
        int latency_ms
        int total_tokens
        timestamptz created_at
    }
    ADMIN_AUDIT_LOGS {
        bigint id PK
        uuid actor_id FK
        text action
        text target_type
        text target_id
        jsonb details
        timestamptz created_at
    }
```

**Entity notes**
- `profiles.id` corresponds to the authenticated Supabase user ID; the backend reads the profile role to authorize administrator routes.
- `documents` stores document ownership, department/classification metadata, processing status and version information. The original PDF is stored separately in Supabase Storage.
- `chat_sessions` and `chat_messages` support conversation history; assistant messages can store optional helpful/not-helpful feedback.
- `ai_usage_events` stores request telemetry such as provider, model, latency, status and token counts—not prompts, answers or document contents.
- `admin_audit_logs` records administrator actions and their targets without storing document contents.

#### 6. Production deployment architecture

```mermaid
flowchart TB
    DEV[Developer] --> GIT[GitHub repository: main branch]
    GIT --> VERCEL[Vercel deployment<br/>Next.js frontend]
    GIT --> RENDER[Render deployment<br/>FastAPI backend]

    BROWSER[Employee or Admin browser] -->|HTTPS| VERCEL
    VERCEL -->|API requests + Supabase access token| RENDER

    RENDER -->|Auth validation and database queries| SUPABASE[(Supabase<br/>Auth + PostgreSQL)]
    RENDER -->|Upload and download source PDFs| STORAGE[(Supabase Storage)]
    RENDER -->|Read/write vectors| DISK[(ChromaDB on Render Persistent Disk)]
    RENDER --> GEMINI[Google Gemini<br/>Embeddings and optional responses]
    RENDER --> OPENAI[OpenAI<br/>Optional response generation]

    VERCEL -. frontend hosting .-> BROWSER
```

**Deployment notes**
- Vercel hosts the frontend; Render runs the FastAPI service.
- Supabase provides authentication, PostgreSQL data and original PDF storage.
- ChromaDB is a local vector store on the backend service. Its data survives Render restarts/redeployments only when `CHROMA_DB_PATH` points to an attached Persistent Disk mount.
- Gemini is used for embeddings in the current configuration. OpenAI is an optional response-generation provider.
- GitHub is the source repository; deployments are configured in the respective hosting services.

**How to read the flow:** Ingestion prepares and indexes company documents before a question is asked. At query time, the application retrieves relevant chunks from that index and supplies them to the language model as context. This is Retrieval-Augmented Generation (RAG).

**Important distinction:** Document embeddings and retrieval currently use the Gemini embedding configuration. Selecting OpenAI changes the response-generation provider; it does not automatically switch the embedding model.

## Technology stack

| Area | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript | Application UI and client-side interactions |
| Styling | Tailwind CSS 4 | Responsive interface styling |
| Backend | Python, FastAPI, Uvicorn | API endpoints and application logic |
| AI orchestration | LangChain | RAG and agent workflows |
| Response generation | Google Gemini, OpenAI | Natural-language answers |
| Embeddings | Gemini embedding model | Document and query vectorization |
| Vector database | ChromaDB | Semantic retrieval |
| Database | Supabase PostgreSQL | Profiles, documents, sessions, messages and analytics |
| Authentication | Supabase Auth | User authentication and access tokens |
| File storage | Supabase Storage | Original PDF files |
| Frontend hosting | Vercel | Web application deployment |
| Backend hosting | Render | API deployment |
| Source control | GitHub | Code repository and version history |

## Repository structure

```text
Enterprise-GPT/
├── backend/
│   ├── ingestion/          # PDF extraction and text chunking
│   ├── llm/                 # LLM provider integrations
│   ├── rag/                 # Embeddings, vector search, RAG and agents
│   ├── tests/               # Backend tests
│   ├── auth.py              # Supabase authentication and admin checks
│   ├── config.py            # Backend configuration
│   ├── main.py              # FastAPI application and API routes
│   ├── telemetry.py         # AI usage telemetry
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── admin/            # Administration and system monitoring
│   │   ├── chat/             # AI Knowledge Assistant
│   │   ├── dashboard/        # Employee dashboard
│   │   ├── documents/        # Document library and upload
│   │   ├── login/
│   │   ├── settings/         # Profile settings
│   │   └── signup/
│   ├── components/           # Shared UI components
│   ├── lib/                  # API, Supabase and chat helpers
│   └── package.json
├── docs/                     # Project documentation and sample data
├── .github/workflows/        # GitHub Actions workflows
└── README.md
```

## Getting started

### Prerequisites

Install the following before running the project locally:

- Git
- Python 3.10 or newer
- Node.js and npm
- A Supabase project
- A Google Gemini API key
- An OpenAI API key (optional, for OpenAI response generation)

### 1. Clone the repository

```bash
git clone https://github.com/chandraAkiran/Enterprise-GPT.git
cd Enterprise-GPT
```

### 2. Configure the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

On Windows PowerShell, activate the environment with:

```powershell
.venv\Scripts\Activate.ps1
```

Create `backend/.env` with the following variables:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SECRET_KEY=YOUR_SUPABASE_SECRET_KEY
GEMINI_API_KEY=YOUR_GEMINI_API_KEY

# Optional: required only when selecting OpenAI for responses
OPENAI_API_KEY=YOUR_OPENAI_API_KEY

# Optional: defaults to backend/vector_db
CHROMA_DB_PATH=./vector_db
```

Use the Supabase server-side secret appropriate to your project. Never expose the Supabase secret key or AI provider keys in frontend code, commit them to Git, or use a `NEXT_PUBLIC_` prefix for secrets.

Start the backend from the `backend` directory:

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API base URL is `http://127.0.0.1:8000`. FastAPI's interactive API documentation is available at `http://127.0.0.1:8000/docs`.

### 3. Configure the frontend

Open a second terminal:

```bash
cd Enterprise-GPT/frontend
npm install
```

Create `frontend/.env.local`:

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Only public client-side Supabase configuration belongs in frontend variables. Do not put service-role or secret keys in `NEXT_PUBLIC_` variables.

Start the frontend:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Location | Required | Description |
|---|---|---:|---|
| `SUPABASE_URL` | Backend | Yes | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Backend | Yes | Server-side Supabase secret used by the API |
| `GEMINI_API_KEY` | Backend | Yes for current embeddings and Gemini responses | Google AI API key |
| `OPENAI_API_KEY` | Backend | Optional | OpenAI response generation when selected |
| `CHROMA_DB_PATH` | Backend | No | ChromaDB persistence directory; defaults to `backend/vector_db` |
| `NEXT_PUBLIC_API_URL` | Frontend | Yes | Public URL of the FastAPI backend |
| `NEXT_PUBLIC_SUPABASE_URL` | Frontend | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Frontend | Yes | Supabase publishable/anon client key |

The application expects the Supabase database schema and Storage bucket used by the backend to be configured. Database migrations or schema setup instructions should be maintained alongside the project if the schema changes.

## Production deployment

### Frontend — Vercel

1. Import the GitHub repository into Vercel.
2. Set the project root directory to `frontend`.
3. Configure the frontend environment variables listed above with production values.
4. Deploy the `main` branch.

### Backend — Render

Configure the Render web service with:

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |

Add backend environment variables in the Render dashboard. Configure CORS for the production frontend origin.

### ChromaDB persistence

ChromaDB uses a local persistent directory configured through `CHROMA_DB_PATH`. For durable storage on Render, attach a Persistent Disk and set `CHROMA_DB_PATH` to the disk's mount path. The path must match the mount path exactly.

The System Monitoring page reports index counts and identifies ready documents whose vectors are missing. The administrator index-recovery operation can reconstruct vectors from the original PDFs in Supabase Storage. Re-indexing uses the configured Gemini embedding API and may consume quota.

## Testing and quality checks

Backend tests are located in `backend/tests`. Run them from the backend directory:

```bash
pytest
```

Frontend scripts are defined in `frontend/package.json`:

```bash
npm run lint
npm run build
```

Run these checks before promoting changes to production. External services and API credentials may be required for integration-level tests.

## Security notes

- Keep Supabase server-side credentials and AI API keys on the backend only.
- Do not commit `.env`, `.env.local`, service-role keys, access tokens or other credentials.
- Protect administrative endpoints with the server-side role check.
- Configure Supabase Row Level Security and Storage policies to match the intended access model.
- Restrict CORS to trusted application origins in production.
- Review document access metadata and organizational policies before uploading confidential information.
- Treat AI responses as decision support; verify important answers against the cited source document.

## Current implementation notes

- PDF upload and indexing are handled by the backend.
- The application supports department filtering for document retrieval.
- Gemini is used for document embeddings; Gemini and OpenAI are supported for answer generation.
- ChromaDB durability in production depends on a correctly mounted persistent disk.
- The index recovery workflow requires the original PDF to remain available in Supabase Storage.
- A green configuration status for an AI provider does not by itself guarantee API quota or a successful live model request; use the System Monitoring connection test.

## Author

**Chandra Akash Kiran**  
*Project Author & Developer*

Chandra Akash Kiran is the creator of Enterprise GPT, an AI-powered company knowledge assistant built to make organizational information easier to access, search and understand.

**Project focus**
- Full-stack application development using Next.js, TypeScript and FastAPI.
- AI-powered document search and Retrieval-Augmented Generation (RAG).
- Integration of Supabase, ChromaDB, Gemini and OpenAI.
- Building practical tools for enterprise knowledge management.

**Project links**
- [Live application](https://enterprise-gpt-self.vercel.app)
- [GitHub profile](https://github.com/chandraAkiran)
- [Enterprise GPT repository](https://github.com/chandraAkiran/Enterprise-GPT)

## Contributing

Contributions, bug reports and improvement suggestions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes and add or update tests.
4. Run the relevant backend and frontend checks.
5. Open a pull request describing the change and its validation.

## License

No license is currently declared in this repository. Unless a license is added, the source code is not granted an open-source reuse license. Contact the repository owner for permission before redistributing or reusing the code.

---

<p align="center">
  <strong>Enterprise GPT — Making company knowledge easier to discover, understand and use.</strong>
</p>
