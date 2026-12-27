# Enterprise Autonomous AI Analyst - Technical Documentation

## 1. Scope

This document describes the implementation through Phase 14.

The canonical architecture, security boundaries, configuration
guidance, and limitations are maintained in:

[System Architecture](../docs/architecture.md)

Local setup instructions are maintained in:

[Root README](../README.md)

## 2. AI Components

### SQL Agent

Generates analytical SQL from authorized schema context.
Queries are validated before restricted database execution.
Bounded correction handles recoverable SQL errors.

### Document Agent

Retrieves authorized document evidence using semantic retrieval,
BM25, Reciprocal Rank Fusion, and optional reranking.

### Dataset Analytics Agent

Uses structured tool selection and deterministic Pandas operations
to calculate analytical results.

### Supervisor Workflow

Coordinates agent selection, execution state, retries,
failure tracking, and evidence synthesis.

## 3. Prompt Engineering

Task-specific prompts provide instructions, schema or dataset
context, document evidence, user questions, and output constraints.

Prompt responsibilities include intent classification, SQL generation,
tool selection, interpretation, and evidence synthesis.

Prompt instructions do not replace deterministic security controls.

## 4. LangChain and LangGraph

LangChain connects the model to reusable analytical tools.

LangGraph coordinates SQL, document, analytics, and combined
workflows using explicit execution state.

Advanced implementation details:

[Phase 11 Implementation](../docs/PHASE_11_ADVANCED_AGENTIC_WORKFLOWS.md)

## 5. Retrieval-Augmented Generation

Document text is extracted, chunked, embedded, and indexed.

Semantic retrieval finds conceptually relevant content.
BM25 finds lexically relevant content.
RRF combines rankings.
Optional cross-encoder reranking improves candidate ordering.

Resource authorization restricts available document context.

[Phase 12 Implementation](../docs/PHASE_12_ADVANCED_RAG.md)

## 6. Authentication Modules

| Module | Responsibility |
|---|---|
| auth_db.py | Authentication database connectivity |
| models.py | User persistence |
| password.py | Password hashing and verification |
| jwt_service.py | JWT creation and validation |
| dependencies.py | Authentication dependencies |
| permissions.py | Role permissions |
| user_service.py | User operations |
| resource_models.py | Resource and grant persistence |
| resource_service.py | Resource access operations |
| resource_dependencies.py | Resource authorization |
| sql_access.py | Authorized SQL resource handling |
| sql_dependencies.py | SQL access dependencies |
| document_models.py | Document lifecycle persistence |

## 7. API Architecture

FastAPI exposes application endpoints under /api/v1.

Administrative endpoints include:

| Method | Endpoint |
|---|---|
| GET, POST | /api/v1/admin/users |
| PATCH | /api/v1/admin/users/{user_id} |
| GET | /api/v1/admin/resources |
| GET | /api/v1/admin/resources/{resource_id}/grants |
| PUT, DELETE | /api/v1/admin/resources/{resource_id}/grants/{user_id} |

The FastAPI OpenAPI schema is authoritative for complete API
contracts and request/response schemas.

Local API documentation: http://127.0.0.1:8000/docs

## 8. Analysis Request Lifecycle

1. User submits a question and optional dataset.
2. Frontend validates the request and session.
3. Server-side API forwards the request.
4. FastAPI authenticates and authorizes the user.
5. Workflow receives authorized resource context.
6. Appropriate analytical agents execute.
7. Deterministic computation or retrieval produces evidence.
8. The response returns the answer and available metadata.
9. The frontend renders the result.

## 9. Document Lifecycle

Document services coordinate upload, resource registration,
indexing, retrieval, deletion, and cleanup.

Resource metadata is managed separately from vector representations.

The document library does not imply unrestricted original
file downloads or document previews.

## 10. Testing Strategy

| Layer | Verified Tests |
|---|---:|
| Backend | 598 |
| Frontend | 922 |
| Browser E2E | 53 |
| Total | 1573 |

Backend tests include 211 dedicated security tests.

Browser E2E tests use isolated infrastructure, synthetic data,
disposable accounts, and deterministic LLM fixtures.

TypeScript, ESLint, and container build validation passed.

These tests do not establish universal LLM correctness
or complete security assurance.

## 11. Docker Engineering

The frontend and backend have independent Dockerfiles.

The frontend uses a standalone Next.js production build.

The backend uses a non-root runtime user and CPU-only PyTorch.

Verified image sizes:

- Backend: approximately 3.01 GB.
- Frontend: approximately 385 MB.

The earlier backend image was approximately 10.5 GB
before removal of unnecessary GPU dependencies.

## 12. Operational Boundaries

The current Compose architecture uses independently provisioned
PostgreSQL and persistent ChromaDB storage.

Redis remains disabled in the authenticated Compose configuration.

Public production deployment requires verified HTTPS, secret
management, database connectivity, backups, monitoring,
and deployment-specific validation.

See the architecture document for known limitations.

## 13. Development History

Phases 1-10 established Portfolio V1.
Phase 11 introduced advanced agentic orchestration.
Phase 12 introduced Hybrid RAG.
Phase 13 introduced authentication, authorization, PostgreSQL,
Next.js, administration, isolated testing, and containerization.

The legacy Streamlit frontend has been removed from the current
source tree.

Historical deployment information must not be confused with
the updated Phase 14 runtime.

## Author

Anoop Kumar Dwivedi

MCA - Data Science & Informatics, NIT Patna

[GitHub Repository](https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst)

## Phase 14 business databases

PostgreSQL remains the default business database. The SQL Agent also accepts
authorized external PostgreSQL and MySQL scopes. Configure the separate
encryption key and approved reader destinations before registration. See
[setup](../README.md#external-business-databases) and the
[API contract](../docs/architecture.md#business-source-contract).
