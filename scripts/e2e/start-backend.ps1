param(
    [Parameter(Mandatory = $true)]
    [scriptblock]$Action
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$python = Join-Path $root ".venv\Scripts\python.exe"

foreach ($name in @(
    "E2E_AUTH_PASSWORD",
    "E2E_BUSINESS_READER_PASSWORD",
    "JWT_SECRET_KEY"
)) {
    $value = [Environment]::GetEnvironmentVariable(
        $name, "Process"
    )

    if ([string]::IsNullOrWhiteSpace($value) -or $value.Length -lt 32) {
        throw "Missing isolated environment credential: $name"
    }
}

$connections = @(
    Get-NetTCPConnection `
        -LocalPort 8100 `
        -State Listen `
        -ErrorAction SilentlyContinue
)

if ($connections.Count -gt 0) {
    throw "E2E backend port 8100 is occupied."
}

$workspace = Join-Path `
    ([System.IO.Path]::GetTempPath()) `
    ("analyst-e2e-backend-" + [Guid]::NewGuid().ToString("N"))

$backend = Join-Path $workspace "backend"

$process = $null

$config = @{
    AUTH_DB_HOST = "127.0.0.1"
    AUTH_DB_PORT = "55433"
    AUTH_DB_NAME = "e2e_auth"
    AUTH_OWNER_PASSWORD = $env:E2E_AUTH_PASSWORD

    BUSINESS_DB_HOST = "127.0.0.1"
    BUSINESS_DB_PORT = "55433"
    BUSINESS_DB_NAME = "e2e_business"
    BUSINESS_DB_USER = "business_reader"
    BUSINESS_READER_PASSWORD = $env:E2E_BUSINESS_READER_PASSWORD

    REDIS_ENABLED = "false"
    OPENAI_API_KEY = "e2e-disabled-provider-key"
    GROQ_API_KEY = "e2e-disabled-provider-key"

    E2E_PROVIDER_MODE = "deterministic"
    SOURCE_TARGETS = "postgresql:127.0.0.1:55433:e2e_business:business_reader"
    SOURCE_LOCAL_DEV = "1"
    SOURCE_KEY = (& $python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())")
    PYTHONPATH = $backend
    PYTHONNOUSERSITE = "1"
    PYTHONDONTWRITEBYTECODE = "1"
}

$previous = @{}

foreach ($name in $config.Keys) {
    $previous[$name] = [Environment]::GetEnvironmentVariable(
        $name, "Process"
    )
}

try {
    New-Item `
        -ItemType Directory `
        -Path $backend `
        -Force | Out-Null

    $copyCode = @"
from pathlib import Path
import shutil
import sys

source = Path(sys.argv[1])
destination = Path(sys.argv[2])

shutil.copytree(
    source,
    destination,
    ignore=shutil.ignore_patterns(
        "__pycache__",
        "*.pyc",
        ".env*",
        "*.bak",
    ),
)

print("PASS: Isolated backend source copied")
"@

    $copyCode | & $python - `
        (Join-Path $root "backend\app") `
        (Join-Path $backend "app")

    if ($LASTEXITCODE -ne 0) {
        throw "Backend source isolation failed."
    }

    foreach ($name in $config.Keys) {
        [Environment]::SetEnvironmentVariable(
            $name,
            $config[$name],
            "Process"
        )
    }

    foreach ($module in @(
        "llm_guard.py",
        "llm_fixtures.py",
        "langchain_stub.py",
        "e2e_bootstrap.py"
    )) {
        Copy-Item `
            -LiteralPath (Join-Path $PSScriptRoot $module) `
            -Destination (Join-Path $backend $module) `
            -ErrorAction Stop
    }

    Write-Host "PASS: Test-only provider modules copied"

    $stdout = Join-Path $workspace "backend.stdout.log"
    $stderr = Join-Path $workspace "backend.stderr.log"

    Write-Host "`n========== START ISOLATED FASTAPI ==========" -ForegroundColor Cyan

    $process = Start-Process `
        -FilePath $python `
        -ArgumentList @(
            "-m",
            "uvicorn",
            "e2e_bootstrap:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8100"
        ) `
        -WorkingDirectory $backend `
        -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr `
        -PassThru `
        -NoNewWindow

    $healthUrl = "http://127.0.0.1:8100/api/v1/health"

    $ready = $false

    for ($attempt = 1; $attempt -le 60; $attempt++) {
        $process.Refresh()

        if ($process.HasExited) {
            throw "Isolated FastAPI exited during startup."
        }

        try {
            $response = Invoke-RestMethod `
                -Uri $healthUrl `
                -TimeoutSec 2

            if ($response.status -eq "healthy") {
                $ready = $true
                break
            }
        }
        catch {
            Start-Sleep -Seconds 1
        }
    }

    if (!$ready) {
        throw "Isolated FastAPI readiness timeout."
    }

    Write-Host "PASS: FastAPI health endpoint" -ForegroundColor Green

    $listeners = @(
        Get-NetTCPConnection `
            -LocalPort 8100 `
            -State Listen `
            -ErrorAction Stop
    )

    if ($listeners.Count -eq 0) {
        throw "No backend listener found."
    }

    function Test-ProcessDescendant {
        param(
            [int]$CandidateId,
            [int]$RootId
        )

        $visited = @{}

        while ($CandidateId -gt 0) {
            if ($CandidateId -eq $RootId) {
                return $true
            }

            if ($visited.ContainsKey($CandidateId)) {
                return $false
            }

            $visited[$CandidateId] = $true

            $entry = Get-CimInstance `
                -ClassName Win32_Process `
                -Filter "ProcessId = $CandidateId" `
                -ErrorAction Stop

            if ($null -eq $entry) {
                return $false
            }

            $CandidateId = [int]$entry.ParentProcessId
        }

        return $false
    }

    foreach ($listener in $listeners) {
        $listenerId = [int]$listener.OwningProcess

        Write-Host "Launcher PID: $($process.Id)"
        Write-Host "Listener PID: $listenerId"

        if ($listener.LocalAddress -ne "127.0.0.1") {
            throw "Unexpected backend bind address."
        }

        if (!(Test-ProcessDescendant `
            -CandidateId $listenerId `
            -RootId $process.Id)) {
            throw "Backend listener is not owned by the launched process tree."
        }

        Write-Host "PASS: Listener process ancestry verified" -ForegroundColor Green
    }

    Write-Host "PASS: Isolated backend process verified" -ForegroundColor Green

    $chromaPath = Join-Path $backend "data\processed\chroma_db"

    if (!(Test-Path -LiteralPath $chromaPath)) {
        throw "Expected isolated ChromaDB directory not found."
    }

    Write-Host "PASS: Isolated ChromaDB storage initialized" -ForegroundColor Green

    Write-Host "`n========== BACKEND READY ==========" -ForegroundColor Green

    & $Action
}
catch {
    if ($stderr -and (Test-Path -LiteralPath $stderr)) {
        Write-Host "`n========== BACKEND ERROR LOG ==========" -ForegroundColor Yellow

        Get-Content -LiteralPath $stderr -Tail 60
    }

    throw
}
finally {
    try {
        if ($null -ne $process) {
            $process.Refresh()

            if (!$process.HasExited) {
                taskkill.exe /PID $($process.Id) /T /F

                $process.Refresh()

                if (!$process.WaitForExit(10000)) {
                    throw "Backend process tree did not terminate."
                }
            }
        }

        if (Test-Path -LiteralPath $workspace) {
            Remove-Item `
                -LiteralPath $workspace `
                -Recurse `
                -Force `
                -ErrorAction Stop
        }

        Write-Host "PASS: Isolated backend workspace removed" -ForegroundColor Green
    }
    finally {
        foreach ($name in $config.Keys) {
            [Environment]::SetEnvironmentVariable(
                $name,
                $previous[$name],
                "Process"
            )
        }
    }
}
