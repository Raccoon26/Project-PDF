# Dot-source this script from a Windows development shell. Settings are process-scoped.
param(
    [string]$DevRoot = 'E:\PDFNeko-Dev',
    [string]$PnpmStore = 'E:\.pnpm-store',
    [string]$RustBin,
    [string[]]$PdfToolsBin
)

$pdfNekoRepo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (-not (Test-Path -LiteralPath 'E:\' -PathType Container)) {
    throw 'Connect the E drive before running PDFNeko development commands.'
}
foreach ($pdfNekoPath in $pdfNekoRepo, $DevRoot, $PnpmStore) {
    if ([IO.Path]::GetPathRoot([IO.Path]::GetFullPath($pdfNekoPath)) -ne 'E:\') {
        throw "PDFNeko development storage must be on E: $pdfNekoPath"
    }
}
$DevRoot = [IO.Path]::GetFullPath($DevRoot)
$PnpmStore = [IO.Path]::GetFullPath($PnpmStore)

$pdfNekoRustVersion = '1.94.0-x86_64-pc-windows-msvc'
if (-not $RustBin) {
    $pdfNekoExistingRustup = if ($env:RUSTUP_HOME) { $env:RUSTUP_HOME } else {
        Join-Path ([Environment]::GetFolderPath('UserProfile')) '.rustup'
    }
    foreach ($pdfNekoCandidate in (Join-Path $DevRoot 'rustup-home'), $pdfNekoExistingRustup,
        (Join-Path ([Environment]::GetFolderPath('UserProfile')) '.rustup')) {
        $pdfNekoRustPath = Join-Path $pdfNekoCandidate "toolchains\$pdfNekoRustVersion\bin"
        if (Test-Path -LiteralPath (Join-Path $pdfNekoRustPath 'rustc.exe')) {
            $RustBin = $pdfNekoRustPath
            break
        }
    }
}

$pdfNekoWritableDirs = @{
    TEMP = Join-Path $DevRoot 'temp'
    TMP = Join-Path $DevRoot 'temp'
    TMPDIR = Join-Path $DevRoot 'temp'
    npm_config_cache = Join-Path $DevRoot 'npm-cache'
    NODE_COMPILE_CACHE = Join-Path $DevRoot 'cache\node-compile-cache'
    PNPM_HOME = Join-Path $DevRoot 'cache\pnpm-home'
    PNPM_CONFIG_STORE_DIR = $PnpmStore
    XDG_CONFIG_HOME = Join-Path $DevRoot 'cache\config'
    XDG_CACHE_HOME = Join-Path $DevRoot 'cache'
    XDG_DATA_HOME = Join-Path $DevRoot 'cache\data'
    XDG_STATE_HOME = Join-Path $DevRoot 'cache\state'
    CARGO_HOME = Join-Path $DevRoot 'cargo-home'
    RUSTUP_HOME = Join-Path $DevRoot 'rustup-home'
    CARGO_TARGET_DIR = Join-Path $DevRoot 'cargo-target'
    PLAYWRIGHT_BROWSERS_PATH = Join-Path $DevRoot 'playwright'
    WEBVIEW2_USER_DATA_FOLDER = Join-Path $DevRoot 'browser-profiles\webview2'
    TURBO_CACHE_DIR = Join-Path $DevRoot 'cache\turbo'
}
foreach ($pdfNekoEntry in $pdfNekoWritableDirs.GetEnumerator()) {
    New-Item -Path $pdfNekoEntry.Value -ItemType Directory -Force | Out-Null
    [Environment]::SetEnvironmentVariable($pdfNekoEntry.Key, $pdfNekoEntry.Value, 'Process')
}
foreach ($pdfNekoFolder in 'logs', 'benchmarks', 'test-output', 'artifacts', 'downloads') {
    New-Item -Path (Join-Path $DevRoot $pdfNekoFolder) -ItemType Directory -Force | Out-Null
}

# Execute the pinned compiler directly so rustup does not modify a system installation.
foreach ($pdfNekoBin in @($PdfToolsBin) + @($RustBin)) {
    if ($pdfNekoBin -and $pdfNekoBin -notin ($env:Path -split ';')) {
        $env:Path = "$pdfNekoBin;$env:Path"
    }
}
$env:ASTRO_TELEMETRY_DISABLED = '1'
$env:TURBO_TELEMETRY_DISABLED = '1'
$env:DO_NOT_TRACK = '1'
$env:PDFNEKO_DEV_ROOT = $DevRoot
