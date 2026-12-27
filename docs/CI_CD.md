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
- Run the deterministic seven-case analyst benchmark and upload its JSON report.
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

On 2026-12-27 the GitHub branch API confirmed that main is protected and requires the `CI Quality Gate` status check for everyone. The branch protection response reported the required check as enabled. The integration could not read the detailed protection endpoint (HTTP 403), so additional controls such as required pull requests, force-push restrictions and deletion restrictions were not independently verified.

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
    python -m pytest -q -rs

Frontend:

    cd frontend
    npm run lint
    npm run typecheck
    npm test
    npm run build

Docker:

    docker build -t enterprise-analyst-backend:ci ./backend
    docker build -t enterprise-analyst-frontend:ci ./frontend

## Disposable CI databases

The backend job binds three containers to runner loopback. No production
data, repository secrets or persistent volumes are required.

| Port | Engine | Purpose |
| --- | --- | --- |
| 55432 | PostgreSQL 17 | analyst_auth and analyst_business |
| 55433 | PostgreSQL 17 | External source fixture |
| 53306 | MySQL 8.4 | External source fixture |

The workflow waits for readiness, runs scripts.setup_postgres_databases,
registers the resource models, calls init_auth_db and initialize_resource_tables,
and applies scripts.init_sources. The business owner creates public.sales
using define_sales_table and inserts 1,500 deterministic sales records.
The job checks that business_reader can count the rows and lacks table writes,
schema creation and access to analyst_auth.

The two external fixtures each expose sales with 42 and 58 units through a
SELECT-only reader. The job generates and masks temporary passwords, removes
the private setup file before pytest, and removes the containers and their
anonymous volumes on exit. Redis is disabled and model clients use test
placeholders and loopback endpoints. Tests still depend on mocks.

For local runs, use disposable databases following the
[business source contract](architecture.md#business-source-contract).
Without PHASE14_TEST_PASSWORD the existing test_external_sources.py
condition skips its two database cases. Use pytest -rs to review skip reasons.
Run Playwright separately because its PostgreSQL fixture also uses 55433.

## Verification history

[Run 48994202925](https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst/actions/runs/48994202925)
on 1e00c52 had 559 backend passes, 14 failures, 23 setup errors and two
skips. Credentials were configured without provisioning the databases.
The frontend passed 922 tests. The earlier local baseline of 1,518 passes
included 596 backend tests and excluded the two external database cases.

[Run 50268633153](https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst/actions/runs/50268633153)
on e0dc303 passed all six jobs on 2026-12-18. Both Docker builds,
Compose validation, frontend quality checks and production build,
backend tests and the final CI Quality Gate succeeded.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Backend including both external engines | 598 | 0 | 0 |
| Frontend across 43 files | 922 | 0 | 0 |
| Total | 1,520 | 0 | 0 |

Pytest reported one AnyIO plugin deprecation warning about CallSpec2.
The README's 1,585 total includes 53 separate Playwright cases. The Phase 15 CI run did not exercise browser E2E, live LLMs or production services.

## Manual release approval

Pushes, pull requests and blank manual inputs run the six CI checks only.
Once this workflow is on the default branch, select Enterprise AI Analyst CI
in Actions, choose Run workflow on main and enter the reviewed 40-character
commit SHA in approval_sha. A new CI run must pass before the request is
checked. A different ref or mismatched SHA fails before environment review.
A newer push to main can cancel the pending run.

Before using this for releases, configure Settings → Environments → production.
Restrict deployments to main, require an independent reviewer, prevent
self-review and disable administrator bypass where supported. Verify that a
valid request waits for review and rejection blocks the job. Without these
settings the manual request alone can pass. Never treat it as independent
approval. Review external host auto-deploy settings separately.

The approval job records the requester and commit in the run summary.
It creates no GitHub deployment and executes no application code. Phase 17
must use the exact approved SHA and require a successful release-approval
result in the same run. Never deploy on the overall CI conclusion alone
because approval jobs are skipped during ordinary CI.


## Phase 16 verification

[Run 50333602963](https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst/actions/runs/50333602963) on the integrated `main` branch passed all six required CI jobs. The backend suite passed 610 tests and the frontend suite passed 922 tests. The backend job also ran `python -m scripts.benchmark --output benchmark.json`: all seven scripted cases passed every applicable routing, SQL, retrieval, analytics and answer check (100% on this fixed fixture set). The `scripted-benchmark` JSON artifact was uploaded. This is a deterministic orchestration regression result, not a claim of 100% live LLM accuracy. The 53 browser E2E tests are a separate local verification result, not part of this CI run.


## Rewritten main verification

[Run 52106083784](https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst/actions/runs/52106083784)
on rewritten main commit `34d7eac7d7578cf97714fbfde38a0d34b1fb21da` completed
successfully. All six required CI jobs passed: backend tests (610), frontend
tests (922), both Docker builds, Docker Compose validation, and the final
`CI Quality Gate`. The backend job also completed all seven deterministic
Phase 16 benchmark cases. This does not measure live-provider answer accuracy
or constitute production deployment verification.
