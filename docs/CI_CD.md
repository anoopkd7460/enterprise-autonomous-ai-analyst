# Enterprise Autonomous AI Analyst - CI/CD

## Overview

Phase 15 introduces automated continuous integration using
GitHub Actions.

The pipeline validates application changes without deploying
them to production.

## Workflow

Location: `.github/workflows/ci.yml`

Triggers:

- Pushes to main, develop and feature branches.
- Pull requests targeting supported branches.
- Manual workflow execution.

## Runtime Environment

- Ubuntu GitHub-hosted runners
- Python 3.12
- Node.js 24
- CPU-only PyTorch
- Docker Buildx

## Pipeline Jobs

### Backend Tests

- Install existing backend dependencies.
- Validate dependency compatibility.
- Verify CPU-only PyTorch.
- Compile Python source and test files.
- Execute the existing Pytest suite.
- Upload JUnit test reports.

### Frontend Quality and Tests

- Install dependencies using npm ci.
- Run ESLint.
- Run TypeScript validation.
- Execute Vitest tests.
- Build the Next.js production application.

### Docker Build

- Build backend and frontend images independently.
- Use separate GitHub Actions build caches.
- Do not publish images to a container registry.

### Docker Compose Validation

Validate the production, PostgreSQL and isolated E2E
Compose configuration files.

Configuration validation does not start containers.

### CI Quality Gate

The final quality gate succeeds only when all required
CI jobs succeed.

## Security

- Repository permissions are read-only.
- Checkout credentials are not persisted.
- Production credentials are not required by the workflow.
- Docker images are not published.
- No production deployment is triggered.
- Dummy database passwords are used for configuration
  validation only.

## Branch Protection

After the first successful workflow execution, configure
the main branch to require:

- Pull requests before merging.
- Successful CI Quality Gate status.
- Prevention of force pushes.
- Prevention of branch deletion.

Availability depends on repository settings and GitHub plan.

## Deployment Strategy

Production deployment is intentionally deferred to Phase 17.

The planned deployment process will require successful CI
validation and explicit manual authorization.

No AWS credentials or production deployment commands are
introduced in Phase 15.

## Local Verification

Backend:

    cd backend
    python -m pip check
    python -m compileall -q app tests
    python -m pytest -q

Frontend:

    cd frontend
    npm run lint
    npm run typecheck
    npm test
    npm run build

Docker:

    docker build -t enterprise-analyst-backend:ci ./backend
    docker build -t enterprise-analyst-frontend:ci ./frontend

## Current Limitations

- Browser-based Playwright E2E execution is not yet automated
  by this workflow.
- Live database integration requirements must be verified
  against the existing test fixtures.
- Python linting and static type checking are not configured.
  Python compilation is a syntax check, not a full linter.
- Production deployment approval is not enforced by an
  active deployment workflow.
- GitHub Actions execution must be verified before declaring
  the pipeline operational.
- Existing unpinned dependencies may affect reproducibility.

## Roadmap Boundary

Phase 16: AI Evaluation and Benchmarking.

Phase 17: AWS EC2 Deployment.

No Kubernetes, Jenkins or additional infrastructure is
introduced by this phase.


## Isolated Backend CI Environment

The first GitHub Actions execution failed during Pytest
initialization because AUTH_OWNER_PASSWORD was missing.

The workflow now generates temporary test-only credentials
for each backend CI execution:

- AUTH_OWNER_PASSWORD
- BUSINESS_READER_PASSWORD
- JWT_SECRET_KEY
- SOURCE_KEY

Sensitive generated values are masked in GitHub Actions logs.

APP_ENV is set to test, database hosts point to loopback,
and Redis is disabled.

No production credentials or local environment files are
uploaded to GitHub.

The existing authentication and database validation logic
remains unchanged.

### Local Verification Baseline

- Backend: 596 passed, 2 skipped.
- Frontend: 922 passed across 43 test files.
- Total: 1518 passing tests.
- Frontend lint: passed.
- Frontend typecheck: passed.
- Frontend production build: passed.

### First Remote CI Execution

Commit: 998db32

- Frontend quality and tests: passed.
- Backend Docker build: passed.
- Frontend Docker build: passed.
- Docker Compose validation: passed.
- Backend tests: failed during configuration initialization.
- CI Quality Gate: correctly rejected the failed backend job.

### External Database Integration Tests

Two tests in tests/integration/test_external_sources.py
require an isolated database pair.

PHASE14_TEST_PASSWORD is intentionally not configured in
the standard CI environment.

These tests retain their existing conditional skip behavior.
Live database integration and browser E2E verification are
not covered by the standard CI workflow.

The temporary CI credentials initialize application settings;
they do not provision actual PostgreSQL or MySQL accounts.

Remote verification of the corrected workflow is pending.


### LLM Client Initialization in CI

The second CI execution progressed beyond authentication
initialization but failed because the OpenAI client
required an API key during application import.

The CI environment now supplies non-functional test-only
OpenAI and Groq API key placeholders.

Loopback API endpoints and offline model settings are
configured to reduce unintended external requests.

Actual network isolation depends on whether application
clients honor these settings. Existing test mocks remain
necessary.

No production LLM credentials are used.

Remote verification remains pending.
