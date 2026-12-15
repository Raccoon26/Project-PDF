param(
    [Parameter(Mandatory)][string]$PackageDirectory,
    [Parameter(Mandatory)][string]$ScratchDirectory,
    [switch]$CheckShortcuts,
    [switch]$CheckCancellation,
    [switch]$CheckInvalidDestination,
    [switch]$KeepInstalled,
    [string]$DocumentToPreserve
)

$ErrorActionPreference = 'Stop'
$package = (Resolve-Path -LiteralPath $PackageDirectory).Path
$scratch = [IO.Path]::GetFullPath($ScratchDirectory)
if ($env:PDFNEKO_DEV_ROOT) {
    $repoScripts = Join-Path $PSScriptRoot '..\..\scripts'
    . (Join-Path $repoScripts 'windows-dev-paths.ps1')
    $root = Get-PdfNekoWindowsRoot -StartPath $PSScriptRoot
    $package = Assert-PdfNekoWindowsPath -Root $root -Path $package
    $scratch = Assert-PdfNekoWindowsPath -Root $root -Path $scratch
    $runtimeId = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    $minimum = [version]'0.0.0.0'
    $windowsConfig = Get-Content -LiteralPath (Join-Path $root 'apps\desktop\src-tauri\tauri.windows.conf.json') -Raw | ConvertFrom-Json
    if ($windowsConfig.bundle.windows.minimumWebview2Version) {
        $minimum = [version]$windowsConfig.bundle.windows.minimumWebview2Version
    }
    $present = @(
        Get-ItemProperty -LiteralPath "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$runtimeId" -Name pv -ErrorAction SilentlyContinue
        Get-ItemProperty -LiteralPath "HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$runtimeId" -Name pv -ErrorAction SilentlyContinue
    ) | Where-Object { $_.pv -and [version]$_.pv -gt [version]'0.0.0.0' -and [version]$_.pv -ge $minimum }
    if (!$present) {
        throw 'The host needs WebView2 installed or updated. Use a separate approved QA guest for the clean-runtime scenario.'
    }
}
$install = Join-Path $scratch 'installed'
$binary = Join-Path $install 'PDFNeko.exe'
$uninstaller = Join-Path $install 'uninstall.exe'
$registration = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFNeko'
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'PDFNeko\PDFNeko.lnk'
$desktopShortcut = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'PDFNeko.lnk'
if ((Test-Path -LiteralPath $install) -or (Test-Path -LiteralPath $registration) -or
    (Test-Path -LiteralPath $shortcut) -or (Test-Path -LiteralPath $desktopShortcut)) {
    throw 'Use an isolated test installation. An existing PDFNeko installation or shortcut was found.'
}

$manifest = Get-Content -LiteralPath (Join-Path $package 'windows-beta.json') -Raw | ConvertFrom-Json
$label = switch ($manifest.installMode) {
    'online' { 'online-' }
    'prerequisite' { 'prerequisite-' }
    { !$_ -or $_ -eq 'offline' } { '' }
    default { throw 'Unexpected installer mode.' }
}
$pattern = '^PDFNeko_\d+\.\d+\.\d+-beta\.\d+_x64-' + $label + 'setup\.exe$'
if ($manifest.file -cnotmatch $pattern) {
    throw 'Unexpected installer manifest filename.'
}
$installer = Get-Item -LiteralPath (Join-Path $package $manifest.file)
if ((Get-FileHash -LiteralPath $installer.FullName).Hash -ne $manifest.sha256 -or $installer.Length -ne $manifest.bytes) {
    throw 'The test installer does not match the package manifest.'
}
$sbomPath = Join-Path $package 'SBOM.cdx.json'
$expectedAppSha256 = if (Test-Path -LiteralPath $sbomPath) {
    $sbom = Get-Content -LiteralPath $sbomPath -Raw | ConvertFrom-Json
    $entry = @($sbom.components | Where-Object 'bom-ref' -eq 'file:desktop')
    $digests = @($entry.hashes | Where-Object alg -eq 'SHA-256')
    if ($entry.Count -ne 1 -or $digests.Count -ne 1 -or $digests[0].content -cnotmatch '^[a-f0-9]{64}$') {
        throw 'The installer SBOM has no unique desktop executable checksum.'
    }
    $digests[0].content
}
New-Item -ItemType Directory -Path $scratch -Force | Out-Null
if (!$DocumentToPreserve) {
    $DocumentToPreserve = Join-Path $scratch 'keep.pdf'
    if (!(Test-Path -LiteralPath $DocumentToPreserve)) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot '..\fixtures\source\password.pdf') -Destination $DocumentToPreserve
    }
}
$document = (Resolve-Path -LiteralPath $DocumentToPreserve).Path
if ($document.StartsWith("$install\", [StringComparison]::OrdinalIgnoreCase)) {
    throw 'The preservation check needs a document outside the installation directory.'
}
$originalHash = (Get-FileHash -LiteralPath $document).Hash

function Get-UserIntegration {
    foreach ($path in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run',
        'HKCU:\Software\Classes\.pdf', 'HKCU:\Software\Classes\.pdf\OpenWithProgids',
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice') {
        if (Test-Path -LiteralPath $path) {
            $key = Get-Item -LiteralPath $path
            foreach ($name in ($key.GetValueNames() | Sort-Object)) {
                "$path|${name}|$($key.GetValue($name))"
            }
        }
    }
}
$integrationBefore = @(Get-UserIntegration) -join [Environment]::NewLine

if ($CheckCancellation) {
    # The test uses the visible setup dialog and cancels before installing.
    $setup = Start-Process -FilePath $installer.FullName -ArgumentList "/NS /D=$install" -PassThru
    try {
        & (Join-Path $PSScriptRoot 'windows_picker.ps1') -AppPid $setup.Id -Cancel | Out-Null
        if (!$setup.WaitForExit(12000)) { throw 'Cancelled setup did not exit.' }
        if ((Test-Path -LiteralPath $install) -or (Test-Path -LiteralPath $registration) -or
            (Test-Path -LiteralPath $shortcut) -or (Test-Path -LiteralPath $desktopShortcut)) {
            throw 'Cancelled setup left program files or user integration.'
        }
        if ((Get-FileHash -LiteralPath $document).Hash -ne $originalHash) {
            throw 'Cancelled setup modified a document outside the installation directory.'
        }
    } finally {
        if (!$setup.HasExited) { $setup.Kill() }
    }
}

$verifyInvalidDestination = $CheckCancellation -or $CheckInvalidDestination
if ($verifyInvalidDestination) {
    # A path below a regular file can never become an installation directory.
    $obstruction = Join-Path $scratch 'blocked-destination.txt'
    [IO.File]::WriteAllText($obstruction, 'PDFNeko synthetic setup obstruction')
    $obstructionHash = (Get-FileHash -LiteralPath $obstruction).Hash
    $blockedInstall = Join-Path $obstruction 'installed'
    $failed = Start-Process -FilePath $installer.FullName -ArgumentList "/S /NS /D=$blockedInstall" -WindowStyle Hidden -PassThru
    try {
        if (!$failed.WaitForExit(15000)) {
            throw 'Silent setup did not exit after receiving an invalid destination.'
        }
        if ($failed.ExitCode -ne 2) {
            throw "Setup returned $($failed.ExitCode) for an invalid destination. Expected 2."
        }
        if ((Test-Path -LiteralPath $registration) -or
            (Get-FileHash -LiteralPath $obstruction).Hash -ne $obstructionHash -or
            (Get-FileHash -LiteralPath $document).Hash -ne $originalHash) {
            throw 'A failed setup registered an incomplete app or changed an existing file.'
        }
    } finally {
        if (!$failed.HasExited) { $failed.Kill() }
    }
}

function Install-Beta {
    $options = if ($CheckShortcuts) { '/S' } else { '/S /NS' }
    $process = Start-Process -FilePath $installer.FullName -ArgumentList "$options /D=$install" -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Setup failed ($($process.ExitCode))." }
    $app = Get-Item -LiteralPath $binary
    $entry = Get-ItemProperty -LiteralPath $registration
    if ($app.VersionInfo.ProductName -cne 'PDFNeko' -or
        $app.VersionInfo.ProductVersion -cne $manifest.version -or
        $entry.DisplayVersion -cne $manifest.version -or $entry.InstallLocation.Trim('"') -ne $install) {
        throw 'Installed program or uninstall registration has unexpected identity.'
    }
    if ($expectedAppSha256 -and (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash -ne $expectedAppSha256) {
        throw 'The installed app does not match the installer SBOM.'
    }
    if (!(Test-Path -LiteralPath (Join-Path $install 'THIRD-PARTY-NOTICES.txt')) -or
        !(Test-Path -LiteralPath (Join-Path $install 'vcruntime140.dll'))) {
        throw 'The installer failed to deploy its notices or bundled Visual C++ runtime.'
    }
    if (@(Get-Process -Name 'PDFNeko' -ErrorAction SilentlyContinue | Where-Object Path -eq $binary).Count) {
        throw 'The silent installation started the app without a launch request.'
    }
    if ((@(Get-UserIntegration) -join [Environment]::NewLine) -cne $integrationBefore) {
        throw 'Setup modified the user startup or PDF association registrations.'
    }
    if ($CheckShortcuts) {
        if (!(Test-Path -LiteralPath $shortcut)) { throw 'The Start menu shortcut was not installed.' }
        $shell = New-Object -ComObject WScript.Shell
        if ($shell.CreateShortcut($shortcut).TargetPath -ne $binary) {
            throw 'The Start menu shortcut has an unexpected target.'
        }
        if (!(Test-Path -LiteralPath $desktopShortcut) -or $shell.CreateShortcut($desktopShortcut).TargetPath -ne $binary) {
            throw 'The silent installer did not create the expected desktop shortcut.'
        }
    }
}

function Uninstall-Beta {
    $process = Start-Process -FilePath $uninstaller -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Uninstall failed ($($process.ExitCode))." }
    if ((Test-Path -LiteralPath $binary) -or (Test-Path -LiteralPath $uninstaller) -or
        (Test-Path -LiteralPath $registration) -or (Test-Path -LiteralPath $shortcut) -or
        (Test-Path -LiteralPath $desktopShortcut)) {
        throw 'Uninstall left program files or registration.'
    }
    if ((Get-FileHash -LiteralPath $document).Hash -ne $originalHash) {
        throw 'Uninstall modified a document outside the installation directory.'
    }
}

Install-Beta
$installedBytes = (Get-ChildItem -LiteralPath $install -Recurse -File | Measure-Object -Property Length -Sum).Sum
Uninstall-Beta
Install-Beta
if (!$KeepInstalled) { Uninstall-Beta }
[ordered]@{
    version = $manifest.version
    installerSha256 = $manifest.sha256
    windows = [Environment]::OSVersion.VersionString
    installedBytes = $installedBytes
    startMenuVerified = [bool]$CheckShortcuts
    silentDesktopShortcutVerified = [bool]$CheckShortcuts
    installationCancellationVerified = [bool]$CheckCancellation
    invalidDestinationRecoveryVerified = $verifyInvalidDestination
    startupAndPdfAssociationsPreserved = $true
    uninstallPreservedDocument = $true
    reinstallVerified = $true
    leftInstalled = [bool]$KeepInstalled
} | ConvertTo-Json | Tee-Object -FilePath (Join-Path $scratch 'windows-beta-install.json')
