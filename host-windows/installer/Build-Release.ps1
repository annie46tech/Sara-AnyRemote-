param(
    [string]$Version = "0.2.0-rc.1",
    [switch]$SkipTests,
    [string]$Configuration = "Release",
    [string]$Runtime = "win-x64"
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$hostRoot = Split-Path -Parent $scriptDir
$csproj = Join-Path $hostRoot "src\AnyRemote.TrayApp\AnyRemote.TrayApp.csproj"
$testProj = Join-Path $hostRoot "src\AnyRemote.Tests\AnyRemote.Tests.csproj"
$publishDir = Join-Path $hostRoot "publish\$Runtime"
$distDir = Join-Path $hostRoot "dist"
$issPath = Join-Path $scriptDir "AnyRemoteHost.iss"

$dotnetExe = Join-Path $env:LOCALAPPDATA "Microsoft\dotnet\dotnet.exe"
if (-not (Test-Path $dotnetExe)) {
    $dotnetExe = (Get-Command dotnet -ErrorAction Stop).Source
}

if (-not $SkipTests) {
    Write-Host "[1/4] Running AnyRemote.Tests..." -ForegroundColor Cyan
    & $dotnetExe test $testProj -p:UseSharedCompilation=false -m:1 --verbosity minimal
    if ($LASTEXITCODE -ne 0) { throw "Windows Host tests failed." }
}

Write-Host "[2/4] Publishing self-contained $Runtime bundle..." -ForegroundColor Cyan
if (Test-Path $publishDir) { Remove-Item $publishDir -Recurse -Force }
& $dotnetExe publish $csproj `
    -c $Configuration `
    -r $Runtime `
    --self-contained true `
    -p:PublishSingleFile=false `
    -p:UseSharedCompilation=false `
    -m:1 `
    -o $publishDir
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

# Optional Authenticode signing when cert environment variables are configured
$authenticodeSigned = $false
$pfxPath = $env:ANYREMOTE_CODESIGN_PFX
$pfxPass = $env:ANYREMOTE_CODESIGN_PASSWORD
$thumbprint = $env:ANYREMOTE_CODESIGN_THUMBPRINT
$timestampUrl = if ($env:ANYREMOTE_TIMESTAMP_URL) { $env:ANYREMOTE_TIMESTAMP_URL } else { "http://timestamp.digicert.com" }

$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match "\\x64\\signtool\.exe$" } |
    Select-Object -First 1 -ExpandProperty FullName

function Invoke-CodeSign([string]$TargetFile) {
    if (-not $signtool) { throw "signtool.exe not found; cannot sign $TargetFile." }
    if ($pfxPath -and (Test-Path $pfxPath)) {
        & $signtool sign /fd SHA256 /tr $timestampUrl /td SHA256 /f $pfxPath /p $pfxPass $TargetFile
        if ($LASTEXITCODE -ne 0) { throw "signtool failed for $TargetFile" }
        return $true
    }
    elseif ($thumbprint) {
        & $signtool sign /fd SHA256 /tr $timestampUrl /td SHA256 /sha1 $thumbprint $TargetFile
        if ($LASTEXITCODE -ne 0) { throw "signtool failed for $TargetFile" }
        return $true
    }
    return $false
}

$trayExe = Join-Path $publishDir "AnyRemote.TrayApp.exe"
if ($pfxPath -or $thumbprint) {
    Write-Host "[3/4] Authenticode signing AnyRemote.TrayApp.exe..." -ForegroundColor Cyan
    $authenticodeSigned = Invoke-CodeSign $trayExe
} else {
    Write-Host "[3/4] No Authenticode certificate configured (ANYREMOTE_CODESIGN_PFX / THUMBPRINT unset). Building unsigned local installer." -ForegroundColor Yellow
}

$iscc = @(
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles}\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $iscc) {
    throw "Inno Setup 6 (ISCC.exe) not found."
}

New-Item -ItemType Directory -Path $distDir -Force | Out-Null
Write-Host "[4/4] Building installer with Inno Setup 6..." -ForegroundColor Cyan
& $iscc "/DAppVersion=$Version" "/DPublishDir=$publishDir" "/DOutputDir=$distDir" $issPath
if ($LASTEXITCODE -ne 0) { throw "ISCC failed." }

$installerPath = Join-Path $distDir "AnyRemote-Host-Setup-$Version.exe"
if ($authenticodeSigned) {
    Invoke-CodeSign $installerPath | Out-Null
}

$hash = (Get-FileHash $installerPath -Algorithm SHA256).Hash.ToLowerInvariant()
$size = (Get-Item $installerPath).Length
$manifest = [ordered]@{
    product = "AnyRemote Windows Host"
    version = $Version
    platform = "windows-x64"
    fileName = Split-Path -Leaf $installerPath
    sizeBytes = $size
    sha256 = $hash
    authenticodeSigned = $authenticodeSigned
    builtAtUtc = (Get-Date).ToUniversalTime().ToString("o")
}
$manifestPath = Join-Path $distDir "windows-release-manifest-$Version.json"
$manifest | ConvertTo-Json -Depth 4 | Set-Content $manifestPath -Encoding UTF8

Write-Host "Built: $installerPath ($size bytes)" -ForegroundColor Green
Write-Host "SHA-256: $hash" -ForegroundColor Green
Write-Host "Authenticode Signed: $authenticodeSigned" -ForegroundColor Green
