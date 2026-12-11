# Enterprise Autonomous AI Analyst - System Architecture

## 1. Architecture Overview

The Phase 14 implementation follows a modular architecture with
separate presentation, application, security, AI, and data layers.

    Browser
      |
    Next.js UI and Backend for Frontend
      |
    FastAPI
      |
    JWT Authentication and RBAC
      |
    Resource Authorization
      |
    LangGraph Orchestration
      |
      +-- SQL Agent
      +-- Document Agent
      +-- Dataset Analytics Agent
      |
    Evidence Synthesis

## 2. Presentation Layer

Next.js App Router provides public and protected application pages.
React components are organized into reusable feature workspaces.

The server-side API layer handles session management, validation,
backend communication, and response projection.

Browser requests use same-origin frontend API routes.

## 3. Backend Layer

FastAPI provides authentication, analysis, dataset profiling,
deterministic analytics, document management, and administrative APIs.

Business logic is delegated to reusable services, agents,
security modules, and analytical tools.

Request identifiers and timing information support diagnostics.

## 4. Authentication

- PostgreSQL-backed user accounts.
- Argon2 password hashing through pwdlib.
- HS256 JWT signing.
- JWT issuer, audience, expiration, and token-type validation.
- Thirty-minute access token lifetime.
- Active-user verification for protected requests.
- HttpOnly session cookies.
- SameSite restrictions and production Secure cookies.

The JWT signing secret must contain at least 32 characters.

Frontend authentication does not replace backend authentication.

## 5. Authorization

| Role | Permissions |
|---|---|
| Admin | view_results, run_analysis, manage_users, manage_resources |
| Analyst | view_results, run_analysis |
| Viewer | view_results |

Resource access depends on ownership and explicit grants.

Administrative operations include account creation, role changes,
activation, deactivation, and resource grant management.

Administrative self-lockout and last-active-admin protections
are implemented.

## 6. Database Architecture

PostgreSQL remains the default. External sources support PostgreSQL and MySQL.

Authentication and business data use separate logical databases.

Authentication persistence includes users, resources,
resource grants, and document cleanup jobs.

Business SQL executes through a restricted reader account.

The sample SQLite database remains a historical migration source.

## 7. SQL Agent

    Question
      |
    Authorized Schema Context
      |
    LLM SQL Generation
      |
    SQL Policy Validation
      |
    Read-only PostgreSQL or MySQL execution
      |
    Result Explanation

SQL security combines AST validation, authorized table restrictions,
function restrictions, database privileges, and execution limits.

Reviewed execution controls include:

- Read-only transactions.
- Ten-second statement timeout.
- Three-second PostgreSQL lock timeout or MySQL metadata lock timeout.
- Maximum 10,000 returned rows.
- PostgreSQL physical table validation.
- Bounded correction and fail-closed authorization.

## 8. Dataset Analytics

CSV and Excel datasets are validated and loaded for profiling
and deterministic analytical computation.

Supported operations include summary statistics, group-by analysis,
top-N analysis, trends, and correlation.

The LLM can select analytical tools, but actual numerical results
are computed using Python and Pandas.

Explicitly configured analytics can execute without LLM tool selection.

Temporary files are managed within the request lifecycle.

## 9. Hybrid RAG

    Authorized Documents
      |
    Text Extraction and Chunking
      |
    Embeddings and ChromaDB
      |
    Semantic Retrieval + BM25
      |
    Reciprocal Rank Fusion
      |
    Optional Cross-encoder Reranking
      |
    Context-grounded Generation

PDF and Excel documents are supported.

ChromaDB provides persistent vector storage.
BM25 provides lexical retrieval.
RRF combines retrieval rankings.
Sentence Transformers provides optional reranking.

Resource authorization restricts retrieval to permitted documents.

Document lifecycle services coordinate indexing, deletion,
metadata, and cleanup.

## 10. Agentic Workflow

LangGraph supports SQL, document, analytics, and combined workflows.

Advanced orchestration includes:

- Explicit execution state.
- Supervisor-based planning.
- Agent adapters.
- Bounded retries and backoff.
- Completed and failed execution tracking.
- Evidence preservation and synthesis.

Advanced workflow and retrieval implementations retain their
existing feature flags.

## 11. LLM Integration

Groq is accessed through an OpenAI-compatible client and
LangChain integration.

The model performs routing, SQL generation, analytical tool
selection, interpretation, and evidence synthesis.

Model instructions are not trusted as a security boundary.

## 12. Caching

Redis is an optional supporting service.

Authenticated cache behavior must preserve resource isolation.

Redis is disabled in the current authenticated Compose configuration.

## 13. Container Architecture

    Browser
      |
    Next.js Container :3000
      |
    FastAPI Container :8000
      |
      +-- External PostgreSQL
      +-- Persistent ChromaDB Volume

The frontend uses a standalone Next.js production build.

The backend uses Python 3.12 slim, a non-root runtime user,
and CPU-only PyTorch for local reranking.

Verified local image sizes:

| Image | Disk Usage |
|---|---:|
| Backend | 3.01 GB |
| Frontend | 385 MB |

The backend health check gates frontend startup.

PostgreSQL is provisioned separately using compose.postgres.yml.

## 14. Configuration

Configuration includes the Groq API credential, model settings,
authentication and business database credentials, JWT signing secret,
Redis settings, and frontend backend-origin settings.

The frontend uses BACKEND_API_URL and APP_ORIGIN.

Inspect backend/app/core/config.py and the database setup utilities
for exact configuration requirements.

Private environment files must not be committed.

## 15. Testing Architecture

The isolated browser E2E environment uses:

- PostgreSQL on port 55433.
- FastAPI on port 8100.
- Next.js on port 3100.
- Disposable accounts and synthetic business data.
- Independent document storage.
- Deterministic LLM fixtures.
- Isolated environment cleanup.

Verified baseline:

- 598 backend tests.
- 922 frontend tests.
- 53 Playwright tests.
- 1573 total automated tests.

TypeScript and ESLint validation also passed.

## 16. Deployment Boundary and Known Limitations

The updated architecture is locally verified.

The historical Portfolio V1 deployment does not establish
deployment of the Phase 14 architecture.

Remaining verification boundaries include:

- Public HTTPS deployment.
- Complete authenticated Docker workflow coverage, including RAG.
- Live LLM answer quality and model-driven tool selection.
- Production-safe authenticated caching.
- SQL result byte-size and function overload edge cases.
- Database concurrency and large-scale operational performance.
- Explicit version pinning of CPU-only PyTorch.
- Fresh database provisioning documentation.

Automated security tests do not constitute a formal penetration test.

These limitations are recorded for transparency and do not
expand the Phase 14 implementation scope.

## Business source contract

The auth database stores a source resource and its encrypted configuration.
The Fernet payload includes the resource UUID to detect swapped ciphertext.
An owner with manage_resources can rotate the password or disable the source.
Disabling removes the ciphertext and rejects subsequent requests. In-flight
requests may finish. A name remains reserved after disabling.

Each grant covers exactly the registered set of 1–32 tables at one destination.
Register separate named resources for different subsets. Changing the table
set, username or destination requires a new grant scope. No existing default
SQL table grant carries over. Admin status alone does not confer read access.

| FastAPI method and path | Input and result |
|---|---|
| GET /api/v1/sources | run_analysis and ownership/grant. Returns enabled id, name and owned flag only |
| POST /api/v1/sources/test | manage_resources. Checks reader, connection and physical schema without storing credentials |
| POST /api/v1/sources | manage_resources. Validates and stores a named scope owned by the caller |
| PUT /api/v1/sources/{id} | Owner with manage_resources submits full configuration with a replacement password |
| DELETE /api/v1/sources/{id} | Owner with manage_resources disables the source |
| POST /api/v1/analyze | Multipart question, optional file and optional source_id UUID. Omission retains default behavior |

Test, create and update accept JSON with name and nested config. Config requires
engine (postgresql or mysql), host (IPv4), integer port, database, username,
password and tables (array of bare table names). Source mutations return only
an ok flag on success. Unknown fields and arbitrary driver parameters are rejected.
The BFF uses /api/sources, POST ?test and PUT/DELETE ?id=UUID.

The backend selects a request-local configuration before graph execution and
resets it in a finally block. Both workflows pass only the table scope through
graph state. The model receives schema, dialect, question and result evidence,
never connection credentials. Schema discovery permits simple lower-case
identifiers and PostgreSQL public or the selected MySQL database only.
The dialect is also applied during correction and SQLGlot validation.
Dynamic engines use NullPool and explicit disposal. Connection timeout is five
seconds. MySQL uses a read-only transaction, direct SELECT grants, a 10-second
SELECT timeout, network timeouts and the shared 10,000-row cap. Provision
dedicated least-privilege readers independently of application checks.

External addresses are exact public IPv4 literals on 5432 or 3306. Hostnames,
private networks and custom options are unsupported. Explicit local development
permits 127.0.0.1 and also ports 55433 or 53306 respectively. Use TLS with
identity verification externally. The local fixture exception is unsuitable for
remote traffic. Keep SOURCE_KEY and reader credentials out of Git.

For tests/integration/test_external_sources.py provision disposable PostgreSQL
on 55433 and MySQL on 53306, both with database fixture and a non-admin reader
named reader. As the isolated fixture owner, create sales (units INTEGER) and
insert two rows of 42 and 58. Grant reader only SELECT on that table and set
PHASE14_TEST_PASSWORD to its temporary password for the test process.
Run separately from Playwright, which uses the same PostgreSQL port.
The original regression tests also require separate auth and sample business
databases, including 1,500 synthetic sales records with positive revenue.
