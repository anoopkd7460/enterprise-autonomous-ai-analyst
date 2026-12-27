$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$composeFile = Join-Path $root "compose.e2e.yml"
$project = "enterprise-analyst-e2e"

$previousPassword = $env:E2E_POSTGRES_PASSWORD

try {
    if ([string]::IsNullOrWhiteSpace($env:E2E_POSTGRES_PASSWORD)) {
        $env:E2E_POSTGRES_PASSWORD = "cleanup-only-placeholder"
    }

    docker compose `
        -p $project `
        -f $composeFile `
        down

    if ($LASTEXITCODE -ne 0) {
        throw "E2E PostgreSQL cleanup failed."
    }

    Write-Host "Isolated E2E PostgreSQL stopped." -ForegroundColor Green
}
finally {
    if ($null -eq $previousPassword) {
        Remove-Item Env:E2E_POSTGRES_PASSWORD -ErrorAction SilentlyContinue
    }
    else {
        $env:E2E_POSTGRES_PASSWORD = $previousPassword
    }
}
