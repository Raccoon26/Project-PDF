# Dot-source from a PowerShell 7 development shell. Settings affect this process and its children.
param(
    [string]$RustBin,
    [string[]]$PdfToolsBin
)

. (Join-Path $PSScriptRoot 'windows-dev-paths.ps1')
$pdfNekoRoot = Get-PdfNekoWindowsRoot -StartPath $PSScriptRoot
$pdfNekoDev = Assert-PdfNekoWindowsPath -Root $pdfNekoRoot -Path '.dev'
$pdfNekoCache = Join-Path $pdfNekoDev 'cache'
$pdfNekoRunId = "$PID-$([Guid]::NewGuid().ToString('N'))"
if ($env:PDFNEKO_PROJECT_ROOT -eq $pdfNekoRoot -and $env:PDFNEKO_DEV_SESSION -match "^$PID-[a-f0-9]{32}$") {
    $pdfNekoPrevious = Join-Path $pdfNekoDev "temp\runs\$($env:PDFNEKO_DEV_SESSION)\.complete"
    if (!(Test-Path -LiteralPath $pdfNekoPrevious)) { $pdfNekoRunId = $env:PDFNEKO_DEV_SESSION }
}
$pdfNekoRun = Join-Path $pdfNekoDev "temp\runs\$pdfNekoRunId"
$pdfNekoRustVersion = (Get-Content -LiteralPath (Join-Path $pdfNekoRoot 'rust-toolchain.toml') |
    Select-String '^channel\s*=\s*"([^"]+)"$').Matches.Groups[1].Value
if (!$RustBin) {
    foreach ($pdfNekoHome in ((Join-Path $pdfNekoCache 'rustup'), $env:RUSTUP_HOME,
        (Join-Path ([Environment]::GetFolderPath('UserProfile')) '.rustup'))) {
        if (!$pdfNekoHome) { continue }
        $pdfNekoRustPath = Join-Path $pdfNekoHome "toolchains\$pdfNekoRustVersion-x86_64-pc-windows-msvc\bin"
        if (Test-Path -LiteralPath (Join-Path $pdfNekoRustPath 'rustc.exe')) {
            $RustBin = $pdfNekoRustPath
            break
        }
    }
}

$pdfNekoWritableDirs = @{
    TEMP = Join-Path $pdfNekoRun 'temp'
    TMP = Join-Path $pdfNekoRun 'temp'
    TMPDIR = Join-Path $pdfNekoRun 'temp'
    npm_config_cache = Join-Path $pdfNekoCache 'npm'
    NODE_COMPILE_CACHE = Join-Path $pdfNekoCache 'node-compile-cache'
    PNPM_HOME = Join-Path $pdfNekoCache 'pnpm-home'
    PNPM_CONFIG_STORE_DIR = Join-Path $pdfNekoCache 'pnpm-store'
    XDG_CONFIG_HOME = Join-Path $pdfNekoCache 'config'
    XDG_CACHE_HOME = $pdfNekoCache
    XDG_DATA_HOME = Join-Path $pdfNekoCache 'data'
    XDG_STATE_HOME = Join-Path $pdfNekoCache 'state'
    CARGO_HOME = Join-Path $pdfNekoCache 'cargo'
    RUSTUP_HOME = Join-Path $pdfNekoCache 'rustup'
    CARGO_TARGET_DIR = Join-Path $pdfNekoDev 'build\cargo'
    PLAYWRIGHT_BROWSERS_PATH = Join-Path $pdfNekoCache 'playwright'
    WEBVIEW2_USER_DATA_FOLDER = Join-Path $pdfNekoRun 'webview2'
    TURBO_CACHE_DIR = Join-Path $pdfNekoCache 'turbo'
}
$pdfNekoFolders = @('logs', 'benchmarks', 'test-output', 'artifacts', 'downloads', 'vm')
$pdfNekoPaths = @($pdfNekoWritableDirs.Values) + @($pdfNekoFolders | ForEach-Object { Join-Path $pdfNekoDev $_ })
foreach ($pdfNekoPath in $pdfNekoPaths) {
    $null = Assert-PdfNekoWindowsPath -Root $pdfNekoRoot -Path $pdfNekoPath
}
foreach ($pdfNekoPath in $pdfNekoPaths | Sort-Object -Unique) {
    New-Item -Path $pdfNekoPath -ItemType Directory -Force -ErrorAction Stop | Out-Null
}
foreach ($pdfNekoEntry in $pdfNekoWritableDirs.GetEnumerator()) {
    [Environment]::SetEnvironmentVariable($pdfNekoEntry.Key, $pdfNekoEntry.Value, 'Process')
}

# Use an existing compiler and PDF validators in place.
foreach ($pdfNekoBin in @($PdfToolsBin) + @($RustBin)) {
    if ($pdfNekoBin -and $pdfNekoBin -notin ($env:Path -split ';')) {
        $env:Path = "$pdfNekoBin;$env:Path"
    }
}
$env:ASTRO_TELEMETRY_DISABLED = '1'
$env:TURBO_TELEMETRY_DISABLED = '1'
$env:DO_NOT_TRACK = '1'
$env:PDFNEKO_PROJECT_ROOT = $pdfNekoRoot
$env:PDFNEKO_DEV_ROOT = $pdfNekoDev
$env:PDFNEKO_DEV_SESSION = $pdfNekoRunId
