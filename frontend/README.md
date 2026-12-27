# Enterprise Autonomous AI Analyst - Frontend

The application uses Next.js App Router, React, TypeScript,
Tailwind CSS, shadcn components, and Recharts.

It replaces the legacy Streamlit frontend.

## Architecture

    Browser
      |
    Next.js Pages and Components
      |
    Same-origin API Routes
      |
    Server-side Authentication and API Services
      |
    FastAPI Backend

## Application Routes

| Route | Purpose |
|---|---|
| / | Public landing page |
| /login | Authentication entry |
| /dashboard | Protected overview |
| /analysis | Natural-language analysis |
| /datasets | Dataset profiling |
| /analytics | Deterministic analytics |
| /documents | Document library |
| /users | Admin user management |
| /resources | Admin resource management |
| /admin/architecture | Architecture overview |

Protected pages and API handlers enforce relevant permissions.
Backend authorization remains mandatory.

## Development

Ensure PostgreSQL and FastAPI are configured and running.

From the frontend directory:

    npm ci
    $env:BACKEND_API_URL = "http://127.0.0.1:8000"
    $env:APP_ORIGIN = "http://localhost:3000"
    npm run dev

Open http://localhost:3000.

## Security

Session cookies are HttpOnly with SameSite restrictions.
Production cookies require appropriate secure transport.

Server-side services handle authentication, validation,
backend communication, and response projection.

## Visualization

Backend chart representations are converted into interactive
frontend charts with formatting, legends, tooltips, and fallbacks.

Numerical values originate from backend analytical results.

## Testing

    npm test
    npm run typecheck
    npm run lint
    npm run build

Verified frontend baseline: 922 passing tests.

The isolated Playwright suite contains 53 passing browser tests.

Run E2E tests from the repository root:

    .\scripts\e2e\run-e2e.ps1

Do not point isolated E2E tests at production databases.

## Docker

The frontend Dockerfile builds a standalone Next.js application.
The container communicates with FastAPI through the Compose network.

Verified local frontend image size: approximately 385 MB.

## References

- [Root README](../README.md)
- [System Architecture](../docs/architecture.md)
- [Development Instructions](AGENTS.md)

## Business database selection

Open Resources as an administrator and expand Manage business databases.
Enter an operator-approved IPv4 destination and a restricted reader. Supply
lower-case table names separated by commas. Test connection checks the schema
and clears the password. Re-enter it to register. Use the existing grant panel
to share that fixed set of tables. Owners can rotate passwords and disable
sources. Analysis offers only readable, enabled sources plus the default.
Changing selection clears the previous result. The BFF forwards only the selected
UUID with the question and any uploaded file.
