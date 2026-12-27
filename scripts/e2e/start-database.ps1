$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$composeFile = Join-Path $root "compose.e2e.yml"
$project = "enterprise-analyst-e2e"

if ([string]::IsNullOrWhiteSpace($env:E2E_POSTGRES_PASSWORD)) {
    throw "E2E_POSTGRES_PASSWORD must be configured."
}

$existing = @(docker ps -aq --filter "label=com.docker.compose.project=$project")

if ($LASTEXITCODE -ne 0) {
    throw "Unable to inspect Docker containers."
}

if ($existing.Count -gt 0) {
    throw "An E2E container already exists. Stop the previous environment first."
}

$connections = @(
    Get-NetTCPConnection `
        -LocalPort 55433 `
        -State Listen `
        -ErrorAction SilentlyContinue
)

if ($connections.Count -gt 0) {
    throw "E2E database port 55433 is occupied."
}

docker compose `
    -p $project `
    -f $composeFile `
    up -d --wait --wait-timeout 120

if ($LASTEXITCODE -ne 0) {
    throw "E2E PostgreSQL startup failed."
}

docker compose `
    -p $project `
    -f $composeFile `
    exec -T postgres-e2e `
    pg_isready -U e2e_admin -d postgres

if ($LASTEXITCODE -ne 0) {
    throw "E2E PostgreSQL readiness check failed."
}

Write-Host "Isolated E2E PostgreSQL is ready." -ForegroundColor Green
