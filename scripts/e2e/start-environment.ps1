param(
    [Parameter(Mandatory = $true)]
    [scriptblock]$Action
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$python = Join-Path $root ".venv\Scripts\python.exe"

$existing = @(
    docker ps -aq --filter "label=com.docker.compose.project=enterprise-analyst-e2e"
)

if ($LASTEXITCODE -ne 0 -or $existing.Count -gt 0) {
    throw "Expected no existing E2E containers."
}

$variables = @(
    "E2E_POSTGRES_PASSWORD",
    "E2E_AUTH_PASSWORD",
    "E2E_BUSINESS_OWNER_PASSWORD",
    "E2E_BUSINESS_READER_PASSWORD",
    "E2E_USER_PASSWORD",
    "JWT_SECRET_KEY"
)

$previous = @{}

foreach ($name in $variables) {
    $previous[$name] = [Environment]::GetEnvironmentVariable(
        $name, "Process"
    )
}

$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()

Push-Location $root

try {
    foreach ($name in $variables) {
        $bytes = New-Object byte[] 32
        $rng.GetBytes($bytes)

        $secret = [BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant()

        [Environment]::SetEnvironmentVariable(
            $name, $secret, "Process"
        )
    }

    & "$PSScriptRoot\start-database.ps1"

    foreach ($module in @(
        "bootstrap.py",
        "seed_business.py",
        "seed_auth.py"
    )) {
        Write-Host "`n========== $module ==========" -ForegroundColor Cyan

        & $python (Join-Path $PSScriptRoot $module)

        if ($LASTEXITCODE -ne 0) {
            throw "E2E initialization failed: $module"
        }
    }

    Write-Host "`n========== E2E ENVIRONMENT READY ==========" -ForegroundColor Green

    & $Action
}
finally {
    try {
        & "$PSScriptRoot\stop-database.ps1"
    }
    finally {
        foreach ($name in $variables) {
            [Environment]::SetEnvironmentVariable(
                $name,
                $previous[$name],
                "Process"
            )
        }

        $rng.Dispose()
        Pop-Location
    }
}
