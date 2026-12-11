param(
    [Parameter(Mandatory = $true)]
    [scriptblock]$Action
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$frontend = Join-Path $root "frontend"
$node = (Get-Command node.exe -ErrorAction Stop).Source

$next = Join-Path $frontend "node_modules\next\dist\bin\next"

if (!(Test-Path -LiteralPath $next -PathType Leaf)) {
    throw "Next.js executable is missing."
}

$health = Invoke-RestMethod `
    -Uri "http://127.0.0.1:8100/api/v1/health" `
    -TimeoutSec 5

if ($health.status -ne "healthy") {
    throw "Isolated backend is not ready."
}

$listeners = @(
    Get-NetTCPConnection `
        -LocalPort 3100 `
        -State Listen `
        -ErrorAction SilentlyContinue
)

if ($listeners.Count -gt 0) {
    throw "E2E frontend port 3100 is occupied."
}

$workspace = Join-Path `
    (Split-Path $root -Parent) `
    ("analyst-e2e-frontend-" + [Guid]::NewGuid().ToString("N"))

$isolated = Join-Path $workspace "frontend"
$modules = Join-Path $isolated "node_modules"

$process = $null
$stderr = $null
$stdout = $null
$dependenciesCopied = $false

$config = @{
    BACKEND_API_URL = "http://127.0.0.1:8100"
    APP_ORIGIN = "http://127.0.0.1:3100"
    NODE_ENV = "development"
    NEXT_TELEMETRY_DISABLED = "1"
}

$previous = @{}

foreach ($name in $config.Keys) {
    $previous[$name] = [Environment]::GetEnvironmentVariable(
        $name, "Process"
    )
}

function Test-FrontendDescendant {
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

try {
    New-Item `
        -ItemType Directory `
        -Path $isolated `
        -Force | Out-Null

    Write-Host "`n========== COPY FRONTEND SOURCE ==========" -ForegroundColor Cyan

    $files = @(git -C $root ls-files -- frontend/)

    if ($LASTEXITCODE -ne 0 -or $files.Count -eq 0) {
        throw "Frontend source inventory failed."
    }

    $copied = 0

    foreach ($file in $files) {
        $relative = $file.Substring("frontend/".Length)

        if (
            $relative -match '(^|/)\.env' -or
            $relative -match '\.bak$' -or
            $relative -match '(^|/)(node_modules|\.next|coverage|playwright-report|test-results)(/|$)'
        ) {
            continue
        }

        $from = Join-Path $frontend $relative
        $to = Join-Path $isolated $relative

        if (!(Test-Path -LiteralPath $from -PathType Leaf)) {
            throw "Tracked frontend file is missing: $relative"
        }

        New-Item `
            -ItemType Directory `
            -Path (Split-Path $to -Parent) `
            -Force | Out-Null

        Copy-Item `
            -LiteralPath $from `
            -Destination $to `
            -ErrorAction Stop

        $copied++
    }

    Write-Host "PASS: Copied $copied frontend files" -ForegroundColor Green

    $environmentFiles = @(
        Get-ChildItem `
            -LiteralPath $isolated `
            -Recurse `
            -Force `
            -File |
        Where-Object { $_.Name -like ".env*" }
    )

    if ($environmentFiles.Count -gt 0) {
        throw "Unexpected environment file in isolated frontend."
    }

    Write-Host "PASS: No development environment files copied" -ForegroundColor Green

    Write-Host "Copying installed dependencies..." -ForegroundColor Cyan

    $originalModules = Join-Path $frontend "node_modules"

    robocopy.exe `
        $originalModules `
        $modules `
        /E /XJ /R:1 /W:1 /MT:8 /NFL /NDL /NP /NJH /NJS

    $copyExit = $LASTEXITCODE

    if ($copyExit -ge 8) {
        throw "Dependency copy failed: robocopy exit $copyExit"
    }

    $moduleEntry = Get-Item -LiteralPath $modules -Force

    if ($moduleEntry.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
        throw "Isolated dependencies must be a physical directory."
    }

    $copiedNext = Join-Path $modules "next\\dist\\bin\\next"

    if (!(Test-Path -LiteralPath $copiedNext -PathType Leaf)) {
        throw "Copied Next.js executable is missing."
    }

    $dependenciesCopied = $true

    Write-Host "PASS: Independent dependencies copied" -ForegroundColor Green

    foreach ($name in $config.Keys) {
        [Environment]::SetEnvironmentVariable(
            $name,
            $config[$name],
            "Process"
        )
    }

    $stdout = Join-Path $workspace "frontend.stdout.log"
    $stderr = Join-Path $workspace "frontend.stderr.log"

    $isolatedNext = Join-Path $modules "next\dist\bin\next"

    Write-Host "`n========== START ISOLATED NEXT.JS ==========" -ForegroundColor Cyan

    $process = Start-Process `
        -FilePath $node `
        -ArgumentList @(
            ('"{0}"' -f $isolatedNext),
            "dev",
            "--hostname",
            "127.0.0.1",
            "--port",
            "3100"
        ) `
        -WorkingDirectory $isolated `
        -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr `
        -PassThru `
        -NoNewWindow

    $ready = $false

    for ($attempt = 1; $attempt -le 90; $attempt++) {
        $process.Refresh()

        if ($process.HasExited) {
            throw "Isolated Next.js exited during startup."
        }

        try {
            $response = Invoke-WebRequest `
                -Uri "http://127.0.0.1:3100/login" `
                -UseBasicParsing `
                -TimeoutSec 10

            if ($response.StatusCode -eq 200) {
                $ready = $true
                break
            }
        }
        catch {
            if ($_.Exception.Response) {
                $statusCode = [int]$_.Exception.Response.StatusCode

                if ($statusCode -ge 500) {
                    throw "Frontend compilation or runtime failure: HTTP $statusCode"
                }
            }

            Start-Sleep -Seconds 1
        }
    }

    if (!$ready) {
        throw "Isolated Next.js readiness timeout."
    }

    Write-Host "PASS: Frontend login page HTTP 200" -ForegroundColor Green

    $listeners = @(
        Get-NetTCPConnection `
            -LocalPort 3100 `
            -State Listen `
            -ErrorAction Stop
    )

    if ($listeners.Count -eq 0) {
        throw "No frontend listener found."
    }

    foreach ($listener in $listeners) {
        if ($listener.LocalAddress -ne "127.0.0.1") {
            throw "Unexpected frontend bind address."
        }

        if (!(Test-FrontendDescendant `
            -CandidateId $listener.OwningProcess `
            -RootId $process.Id)) {
            throw "Unexpected frontend listener process."
        }

        Write-Host "Launcher PID: $($process.Id)"
        Write-Host "Listener PID: $($listener.OwningProcess)"
    }

    Write-Host "PASS: Frontend process ancestry verified" -ForegroundColor Green

    if (!(Test-Path -LiteralPath (Join-Path $isolated ".next"))) {
        throw "Isolated Next.js build directory missing."
    }

    Write-Host "PASS: Independent Next.js build directory" -ForegroundColor Green

    Write-Host "`n========== FRONTEND READY ==========" -ForegroundColor Green

    & $Action
}
catch {
    foreach ($log in @($stdout, $stderr)) {
        if ($log -and (Test-Path -LiteralPath $log)) {
            Write-Host "`n========== FRONTEND LOG ==========" -ForegroundColor Yellow

            Write-Host "--- Initial log entries ---"
            Get-Content -LiteralPath $log -TotalCount 100

            Write-Host "--- Latest log entries ---"
            Get-Content -LiteralPath $log -Tail 40
        }
    }

    throw
}
finally {
    try {
        if ($null -ne $process) {
            $process.Refresh()

            if (!$process.HasExited) {
                taskkill.exe /PID $($process.Id) /T /F

                if (!$process.WaitForExit(10000)) {
                    throw "Frontend process tree did not terminate."
                }
            }
        }

        if (Test-Path -LiteralPath $workspace) {
            $workspaceEntry = Get-Item -LiteralPath $workspace -Force

            if ($workspaceEntry.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
                throw "Unsafe cleanup: workspace is a reparse point."
            }

            $expectedParent = Split-Path $root -Parent
            $actualParent = Split-Path $workspace -Parent
            $workspaceName = Split-Path $workspace -Leaf

            if (
                $actualParent -ne $expectedParent -or
                $workspaceName -notmatch '^analyst-e2e-frontend-[a-f0-9]{32}$'
            ) {
                throw "Unsafe temporary workspace path."
            }

            $cleanupPython = Join-Path $root ".venv\\Scripts\\python.exe"

            & $cleanupPython -c "import shutil, sys; shutil.rmtree(sys.argv[1])" $workspace

            if ($LASTEXITCODE -ne 0) {
                throw "Isolated frontend cleanup failed."
            }

            if (Test-Path -LiteralPath $workspace) {
                throw "Temporary frontend workspace still exists."
            }
        }

        Write-Host "PASS: Isolated frontend workspace removed" -ForegroundColor Green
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
