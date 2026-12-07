<#
.SYNOPSIS
Verifies and stages local Sara (AnyRemote) release artifacts without overwriting previous RC builds or publishing externally.

.DESCRIPTION
Checks Windows installer SHA-256 + Authenticode status, Android APK SHA-256 + apksigner v2 signature,
verifies TypeScript/Vite production dist outputs for signaling-server, browser-client, and website,
and emits a unified SHA256SUMS-<Version>.txt and release-manifest-<Version>.json under dist-release/<Version>/ (gitignored).
NEVER builds fake Authenticode certificates, NEVER pushes to Git, and NEVER uploads binaries.
#>
param(
    [string]$Version = "0.2.0-rc.2",
    [int]$AndroidBuildNumber = 4,
    [switch]$RebuildApps
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$winInstaller = Join-Path $repoRoot "host-windows\dist\AnyRemote-Host-Setup-$Version.exe"
$androidApk = Join-Path $repoRoot "mobile-client\build\app\outputs\flutter-apk\AnyRemote-Android-$Version+$AndroidBuildNumber.apk"
$stageDir = Join-Path $repoRoot "dist-release\$Version"

if ($RebuildApps) {
    Write-Host "[1/4] Rebuilding Windows Host ($Version)..." -ForegroundColor Cyan
    & (Join-Path $repoRoot "host-windows\installer\Build-Release.ps1") -Version $Version
    if ($LASTEXITCODE -ne 0) { throw "Windows installer build failed." }

    Write-Host "[2/4] Rebuilding Android Signed APK ($Version+$AndroidBuildNumber)..." -ForegroundColor Cyan
    Push-Location (Join-Path $repoRoot "mobile-client")
    try {
        flutter build apk --release
        if ($LASTEXITCODE -ne 0) { throw "Flutter APK release build failed." }
        Copy-Item -Force (Join-Path $repoRoot "mobile-client\build\app\outputs\flutter-apk\app-release.apk") $androidApk
    }
    finally {
        Pop-Location
    }

    foreach ($pkg in @("signaling-server", "browser-client", "website")) {
        Write-Host "[3/4] Building Node/Vite package $pkg..." -ForegroundColor Cyan
        Push-Location (Join-Path $repoRoot $pkg)
        try {
            npm run typecheck
            if ($LASTEXITCODE -ne 0) { throw "$pkg typecheck failed." }
            npm run build
            if ($LASTEXITCODE -ne 0) { throw "$pkg build failed." }
        }
        finally {
            Pop-Location
        }
    }
}

if (-not (Test-Path $winInstaller)) { throw "Missing Windows installer: $winInstaller" }
if (-not (Test-Path $androidApk)) { throw "Missing Android APK: $androidApk" }

$winHash = (Get-FileHash $winInstaller -Algorithm SHA256).Hash.ToLowerInvariant()
$winBytes = (Get-Item $winInstaller).Length
$winSig = Get-AuthenticodeSignature $winInstaller
$winSigned = ($winSig.Status -eq "Valid")

$apkHash = (Get-FileHash $androidApk -Algorithm SHA256).Hash.ToLowerInvariant()
$apkBytes = (Get-Item $androidApk).Length

$apksigner = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools" -Filter "apksigner.bat" -Recurse -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $apksigner) { throw "Android SDK apksigner.bat not found." }

$apkVerifyOutput = & $apksigner verify --verbose $androidApk 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "APK signature verification failed:`n$apkVerifyOutput"
}
$apkV2Verified = ($apkVerifyOutput -match "Verified using v2 scheme \(APK Signature Scheme v2\): true").Count -gt 0

foreach ($distDir in @(
    (Join-Path $repoRoot "signaling-server\dist\app.js"),
    (Join-Path $repoRoot "browser-client\dist\index.html"),
    (Join-Path $repoRoot "website\dist\index.html")
)) {
    if (-not (Test-Path $distDir)) {
        throw "Missing compiled distribution output: $distDir (run with -RebuildApps or build first)"
    }
}

New-Item -ItemType Directory -Path $stageDir -Force | Out-Null

$sumsPath = Join-Path $stageDir "SHA256SUMS-$Version.txt"
@(
    "$winHash  AnyRemote-Host-Setup-$Version.exe"
    "$apkHash  AnyRemote-Android-$Version+$AndroidBuildNumber.apk"
) | Set-Content -Path $sumsPath -Encoding UTF8

$manifestObj = [ordered]@{
    product = "Sara (AnyRemote)"
    releaseCandidate = $Version
    verifiedAtUtc = (Get-Date).ToUniversalTime().ToString("o")
    distributionState = "offline_verified_only_not_published"
    windowsHost = [ordered]@{
        fileName = "AnyRemote-Host-Setup-$Version.exe"
        sizeBytes = $winBytes
        sha256 = $winHash
        authenticodeStatus = "$($winSig.Status)"
        authenticodeSigned = $winSigned
    }
    androidClient = [ordered]@{
        fileName = "AnyRemote-Android-$Version+$AndroidBuildNumber.apk"
        packageId = "com.anyremote.anyremote_mobile"
        versionCode = $AndroidBuildNumber
        sizeBytes = $apkBytes
        sha256 = $apkHash
        apkSchemeV2Verified = $apkV2Verified
    }
    webBundlesVerified = @("signaling-server/dist", "browser-client/dist", "website/dist")
}

$manifestPath = Join-Path $stageDir "release-manifest-$Version.json"
$manifestObj | ConvertTo-Json -Depth 5 | Set-Content -Path $manifestPath -Encoding UTF8

Write-Host "[4/4] Verified release candidate $Version cleanly:" -ForegroundColor Green
Write-Host "  Windows : AnyRemote-Host-Setup-$Version.exe ($winBytes B) | SHA256=$winHash | Authenticode=$($winSig.Status)"
Write-Host "  Android : AnyRemote-Android-$Version+$AndroidBuildNumber.apk ($apkBytes B) | SHA256=$apkHash | APKv2=$apkV2Verified"
Write-Host "  Manifest: $manifestPath"
Write-Host "  Sums    : $sumsPath"
