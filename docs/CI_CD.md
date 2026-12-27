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
