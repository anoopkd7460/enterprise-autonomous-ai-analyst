# Enterprise Autonomous AI Analyst - Project Overview

## Problem Statement

Business users often depend on technical analysts to query databases,
inspect spreadsheets, retrieve document information, calculate metrics,
and prepare visualizations.

This platform provides a unified natural-language interface
for these analytical tasks.

## Objectives

- Make structured and unstructured business data accessible.
- Route questions to appropriate analytical capabilities.
- Compute numerical results deterministically.
- Generate evidence-grounded explanations.
- Enforce authentication and resource authorization.
- Maintain independently testable software modules.

## Implemented Capabilities

| Capability | Implementation |
|---|---|
| Database analysis | Validated Text-to-SQL |
| Dataset analysis | Pandas analytical tools |
| Document intelligence | Authorized Hybrid RAG |
| AI orchestration | LangGraph supervisor workflows |
| Visualization | Interactive frontend charts |
| Authentication | JWT and Argon2 |
| Authorization | RBAC and resource grants |
| Administration | User and resource management |
| Frontend | Next.js and TypeScript |
| Infrastructure | Independent Docker containers |

## Example Workflow

A business analyst asks: What are the total units sold?

The platform authenticates the analyst, determines accessible
database resources, selects the SQL workflow, validates and
executes the generated query, and explains the actual result.

Document questions use authorized retrieval.
Dataset questions use deterministic analytical tools.

## Engineering Principles

The LLM performs reasoning and explanation.
SQL and Pandas perform numerical computation.
Application code and database privileges enforce security.

## Development Milestones

| Milestone | Scope |
|---|---|
| Phases 1-10 | Portfolio V1 |
| Phase 11 | Advanced agentic workflows |
| Phase 12 | Hybrid RAG |
| Phase 13 | Authentication, authorization, frontend and containerization |
| Phase 14 | Authorized PostgreSQL and MySQL business sources |
| Phase 15 | GitHub Actions CI/CD, automated quality gates, Docker build validation and protected main branch |
| Phase 16 | Scripted and optional live AI evaluation covering routing, SQL, retrieval, analytics, latency, token usage, cost and retry diagnostics |
| Phase 17 | AWS EC2 deployment and production operations — pending |

## Verification

1585 automated tests passed:

- 610 backend tests.
- 922 frontend tests.
- 53 browser E2E tests.

The Phase 14 architecture is locally verified. Phase 15 is merged and its CI pipeline has passed the backend, frontend, Docker and Compose quality gates. Phase 16 is merged; its scripted evaluation is integrated into CI, while optional live-provider evaluation must be run separately and does not by itself establish production accuracy. Public cloud deployment remains unverified and is planned for Phase 17.

## Documentation

- [Root README](README.md)
- [Architecture](docs/architecture.md)
- [Technical Documentation](Documentation/Enterprise_Autonomous_AI_Analyst_Project_Documentation.md)
- [Frontend Guide](frontend/README.md)
- [CI/CD Guide](docs/CI_CD.md)
- [AI Evaluation and Benchmarking](docs/EVALUATION.md)

## Author

Anoop Kumar Dwivedi

MCA - Data Science & Informatics, NIT Patna
