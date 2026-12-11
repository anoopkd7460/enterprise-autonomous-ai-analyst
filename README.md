# Enterprise Autonomous AI Analyst

A multi-agent AI analytics platform that converts natural-language business questions into SQL insights, document-grounded answers, deterministic dataset analysis, and interactive visualizations.

## Key Features

- Natural-language Text-to-SQL with query validation and bounded correction.
- LangChain and LangGraph agent orchestration.
- Supervisor-based workflows and evidence synthesis.
- Hybrid RAG using ChromaDB, BM25, RRF, and optional reranking.
- Pandas-based deterministic analytics.
- PostgreSQL-backed authentication and business data.
- JWT authentication and Argon2 password hashing.
- Role-based and resource-level authorization.
- Next.js frontend with interactive visualizations.
- Administrative user and resource management.
- Independent frontend and backend Docker containers.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| UI | Tailwind CSS, shadcn, Recharts |
| Backend | Python 3.12, FastAPI |
| AI | Groq, LangChain, LangGraph |
| Analytics | Pandas, NumPy |
| Database | PostgreSQL, SQLAlchemy |
| Retrieval | ChromaDB, BM25, Sentence Transformers |
| Security | JWT, Argon2, RBAC |
| Optional Cache | Redis |
| Testing | Pytest, Vitest, Playwright |
| Infrastructure | Docker, Docker Compose |

## Architecture

    Browser
      |
    Next.js Frontend
      |
    Server-side API Layer
      |
    FastAPI Backend
      |
    Authentication and Authorization
      |
    LangGraph Workflow
      |
      +-- SQL Agent --> PostgreSQL
      +-- Document Agent --> Hybrid RAG --> ChromaDB
      +-- Analytics Agent --> Pandas
      |
    Evidence Synthesis and Response

The LLM performs reasoning and explanation.
SQL and Pandas perform actual numerical computation.

## Application Workspaces

- Dashboard
- Natural-language Analysis
- Datasets
- Analytics
- Documents
- User Management
- Resource Management
- Administrative Architecture Overview

## Access Control

| Permission | Admin | Analyst | Viewer |
|---|---|---|---|
| View permitted results | Yes | Yes | Yes |
| Run analysis | Yes | Yes | No |
| Manage users | Yes | No | No |
| Manage resources | Yes | No | No |

Resource ownership and explicit grants determine content access.
Administrative privileges do not automatically grant access to every resource.

## Local Development

Prerequisites: Python 3.12, Node.js, npm, Docker, Git, Groq credentials,
and provisioned PostgreSQL databases.

For a fresh checkout of the Phase 13 feature branch:

    git clone --branch feature/phase-13-auth-authorization https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst.git
    cd enterprise-autonomous-ai-analyst
    python -m venv .venv
    .\.venv\Scripts\Activate.ps1
    python -m pip install -r backend/requirements.txt

Install frontend dependencies from the frontend directory:

    npm ci

Use the project virtual environment for Python dependencies.

Configure private .env and .env.postgres files.
Never commit credentials or JWT secrets.

The existing environment example contains historical SQLite configuration.
The current business database uses PostgreSQL.

Review backend/scripts for database provisioning and migration utilities.
Database roles, tables, and initial users must exist before authentication.

Start the configured PostgreSQL environment from the repository root:

    docker compose --env-file .env.postgres -f compose.postgres.yml up -d --wait

Start the backend from the backend directory:

    ..\.venv\Scripts\python.exe -m uvicorn app.api.main:app --host 127.0.0.1 --port 8000 --reload

Start the frontend from the frontend directory:

    $env:BACKEND_API_URL = "http://127.0.0.1:8000"
    $env:APP_ORIGIN = "http://localhost:3000"
    npm run dev

Application: http://localhost:3000

Backend health: http://127.0.0.1:8000/api/v1/health

API documentation: http://127.0.0.1:8000/docs

## Docker Runtime

With the required databases and environment files configured,
run from the repository root:

    docker compose config --quiet
    docker compose up -d --build --wait api frontend

The frontend is exposed locally on port 3000.
The backend is accessed internally through the Compose network.
PostgreSQL is provisioned separately.
Redis is disabled in the current authenticated Compose configuration.

## Testing

From the backend directory:

    ..\.venv\Scripts\python.exe -m pytest tests -q

From the frontend directory:

    npm test
    npm run typecheck
    npm run lint
    npm run build

From the repository root, after installing Playwright Chromium:

    .\scripts\e2e\run-e2e.ps1

## Verified Regression Results

| Test Suite | Passing Tests |
|---|---:|
| Backend | 576 |
| Frontend | 922 |
| Browser E2E | 52 |
| Total | 1550 |

The backend count includes 191 dedicated security tests.

## Development Status

- Phases 1-10: Portfolio V1.
- Phase 11: Advanced agentic workflows.
- Phase 12: Hybrid RAG.
- Phase 13: Authentication, authorization, Next.js frontend,
  administrative workflows, testing, and containerization.

The Phase 13 architecture has been verified locally.
Public cloud deployment of the updated architecture remains unverified.

## Documentation

- [Architecture](docs/architecture.md)
- [Frontend Guide](frontend/README.md)
- [Project Overview](Project%20Documentation.md)
- [Technical Documentation](Documentation/Enterprise_Autonomous_AI_Analyst_Project_Documentation.md)
- [Phase 11](docs/PHASE_11_ADVANCED_AGENTIC_WORKFLOWS.md)
- [Phase 12](docs/PHASE_12_ADVANCED_RAG.md)

## Author

**Anoop Kumar Dwivedi**

MCA - Data Science & Informatics, NIT Patna

- [GitHub](https://github.com/anoopkd7460)
- [LinkedIn](https://www.linkedin.com/in/anoop-dwivedi/)
