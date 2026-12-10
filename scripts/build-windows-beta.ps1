param(
    [Parameter(Mandatory)][string]$OutputDirectory,
    [string]$ExpectedTag,
    [ValidateSet('offline', 'online')][string]$Mode = 'offline'
)

$ErrorActionPreference = 'Stop'
if (-not $env:CARGO_TARGET_DIR) {
    throw 'Set CARGO_TARGET_DIR before building. On the development PC, use windows-dev-env.ps1.'
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$desktop = Join-Path $repo 'apps\desktop'
$commit = (git -C $repo rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Could not identify the source commit.' }
$sourceChanges = @(git -C $repo status --porcelain=v1 --untracked-files=all)
if ($LASTEXITCODE -ne 0) { throw 'Could not check the source tree.' }
$sourceTreeClean = $sourceChanges.Count -eq 0
if ($env:GITHUB_REF_TYPE -eq 'tag' -and !$sourceTreeClean) {
    throw 'Tag builds must use a clean source tree.'
}
$config = Get-Content (Join-Path $desktop 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json
$tag = "v$($config.version)"
if ($ExpectedTag -and $ExpectedTag -cne $tag) {
    throw "Expected release tag $tag from tauri.conf.json."
}
if ($config.productName -cne 'PDFNeko' -or $config.version -cnotmatch '^\d+\.\d+\.\d+-beta\.[1-9]\d*$') {
    throw 'The Beta build requires the PDFNeko product name and a Beta SemVer.'
}

$output = [IO.Path]::GetFullPath($OutputDirectory)
$target = [IO.Path]::GetFullPath($env:CARGO_TARGET_DIR)
if ($env:PDFNEKO_DEV_ROOT) {
    . (Join-Path $PSScriptRoot 'windows-dev-paths.ps1')
    $root = Get-PdfNekoWindowsRoot -StartPath $repo
    $output = Assert-PdfNekoWindowsPath -Root $root -Path $output
    $target = Assert-PdfNekoWindowsPath -Root $root -Path $target
}
$env:CARGO_TARGET_DIR = $target
$architecture = 'x86_64-pc-windows-msvc'
$modeName = $Mode.ToLowerInvariant()
$online = $modeName -eq 'online'
$installerSuffix = if ($online) { 'online-setup' } else { 'setup' }
$name = "$($config.productName)_$($config.version)_x64-$installerSuffix.exe"
$builtName = "$($config.productName)_$($config.version)_x64-setup.exe"
$destination = Join-Path $output $name
$checksums = Join-Path $output 'SHA256SUMS.txt'
$manifest = Join-Path $output 'windows-beta.json'
$noticeDestination = Join-Path $output 'THIRD-PARTY-NOTICES.txt'
foreach ($file in $destination, $checksums, $manifest, $noticeDestination) {
    if (Test-Path -LiteralPath $file) {
        throw "Choose a new output directory to preserve the existing file: $file"
    }
}

$buildInput = Join-Path $target 'windows-beta-input'
New-Item -ItemType Directory -Path $buildInput -Force | Out-Null
$npmLicenses = Join-Path $buildInput 'npm-licenses.json'
$cargoMetadata = Join-Path $buildInput 'cargo-metadata.json'
$notices = Join-Path $buildInput 'THIRD-PARTY-NOTICES.txt'
$bundleConfig = Join-Path $buildInput 'bundle-resources.json'
Push-Location $repo
try {
    pnpm --filter '@pdf/desktop...' licenses list --prod --json | Set-Content -LiteralPath $npmLicenses -Encoding utf8
    if ($LASTEXITCODE -ne 0) { throw 'Could not list desktop JavaScript licenses.' }
    cargo metadata --locked --format-version 1 --filter-platform $architecture | Set-Content -LiteralPath $cargoMetadata -Encoding utf8
    if ($LASTEXITCODE -ne 0) { throw 'Could not resolve desktop Rust licenses.' }
    node ./scripts/windows-beta-notices.mjs $npmLicenses $cargoMetadata $notices
    if ($LASTEXITCODE -ne 0) { throw 'Could not generate third-party notices.' }
} finally {
    Pop-Location
}
$bundle = @{resources = @{$notices = 'THIRD-PARTY-NOTICES.txt'}}
if ($online) {
    # Let Microsoft's signed bootstrapper display download and network errors.
    $bundle.windows = @{webviewInstallMode = @{type = 'embedBootstrapper'; silent = $false}}
}
@{bundle = $bundle} | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $bundleConfig -Encoding utf8

Push-Location $desktop
try {
    # Call the pinned CLI directly so pnpm does not consume the Cargo argument separator.
    node ./node_modules/@tauri-apps/cli/tauri.js build --ci --bundles nsis --target $architecture --config $bundleConfig -- --locked
    if ($LASTEXITCODE -ne 0) { throw "Tauri build failed ($LASTEXITCODE)." }
} finally {
    Pop-Location
}

$release = Join-Path $target "$architecture\release"
$built = Get-Item -LiteralPath (Join-Path $release "bundle\nsis\$builtName")
if ($env:PDFNEKO_DEV_ROOT) {
    $null = Assert-PdfNekoWindowsPath -Root $root -Path $built.FullName
}
$installerScript = Get-Content -LiteralPath (Join-Path $release 'nsis\x64\installer.nsi') -Raw
$nsisMode = if ($online) { 'embedBootstrapper' } else { 'offlineInstaller' }
$runtimeDefine = if ($online) { 'WEBVIEW2BOOTSTRAPPERPATH' } else { 'WEBVIEW2INSTALLERPATH' }
$expectedMode = '(?m)^!define INSTALLWEBVIEW2MODE "' + $nsisMode + '"'
$runtimePath = [regex]::Match($installerScript, ('(?m)^!define ' + $runtimeDefine + ' "([^"]+)"')).Groups[1].Value
if ($installerScript -notmatch $expectedMode -or !$runtimePath) {
    throw "The NSIS script does not identify the expected WebView2 package for $modeName setup."
}
$runtime = Get-Item -LiteralPath $runtimePath
if ($env:PDFNEKO_DEV_ROOT) {
    $null = Assert-PdfNekoWindowsPath -Root $root -Path $runtime.FullName
}
$runtimeSignature = Get-AuthenticodeSignature -LiteralPath $runtime.FullName
if ($runtimeSignature.Status -ne 'Valid' -or $runtimeSignature.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)') {
    throw 'The packaged Microsoft WebView2 runtime installer lacks a valid Microsoft signature.'
}
New-Item -ItemType Directory -Path $output -Force | Out-Null
Move-Item -LiteralPath $built.FullName -Destination $destination
$installer = Get-Item -LiteralPath $destination
Copy-Item -LiteralPath $notices -Destination $noticeDestination
$hash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant()
$signature = Get-AuthenticodeSignature -LiteralPath $destination
"$hash  $name" | Set-Content -LiteralPath $checksums -Encoding ascii
[ordered]@{
    version = $config.version
    tag = $tag
    target = $architecture
    installMode = $modeName
    file = $name
    bytes = $installer.Length
    sha256 = $hash
    authenticode = [string]$signature.Status
    webview2InstallerSha256 = (Get-FileHash -LiteralPath $runtime.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    webview2InstallerSignature = [string]$runtimeSignature.Status
    webview2InstallerBytes = $runtime.Length
    commit = $commit
    sourceTreeClean = $sourceTreeClean
} | ConvertTo-Json | Set-Content -LiteralPath $manifest -Encoding utf8
Get-Content -LiteralPath $manifest
