param(
    [string[]]$PlaywrightArgs = @()
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$frontend = Join-Path $root "frontend"
$node = (Get-Command node.exe -ErrorAction Stop).Source

$cli = Join-Path `
    $frontend `
    "node_modules\@playwright\test\cli.js"

if (!(Test-Path -LiteralPath $cli -PathType Leaf)) {
    throw "Playwright executable not found."
}

$previousFlag = [Environment]::GetEnvironmentVariable(
    "E2E_RUNTIME_ACTIVE",
    "Process"
)

try {
    & (Join-Path $PSScriptRoot "start-environment.ps1") -Action {

        & (Join-Path $PSScriptRoot "start-backend.ps1") -Action {

            & (Join-Path $PSScriptRoot "start-frontend.ps1") -Action {

                if ([string]::IsNullOrWhiteSpace($env:E2E_USER_PASSWORD)) {
                    throw "Isolated user credentials are missing."
                }

                $env:E2E_RUNTIME_ACTIVE = "1"

                Push-Location $frontend

                try {
                    Write-Host "`n========== PLAYWRIGHT EXECUTION ==========" -ForegroundColor Cyan

                    & $node $cli test @PlaywrightArgs

                    $testExit = $LASTEXITCODE

                    if ($testExit -ne 0) {
                        throw "Playwright failed with exit code $testExit."
                    }

                    Write-Host "PASS: Playwright execution" -ForegroundColor Green
                }
                finally {
                    Pop-Location
                }
            }
        }
    }
}
finally {
    [Environment]::SetEnvironmentVariable(
        "E2E_RUNTIME_ACTIVE",
        $previousFlag,
        "Process"
    )
}

Write-Host "`n========== E2E EXECUTION COMPLETE ==========" -ForegroundColor Green
