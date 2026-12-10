[CmdletBinding(SupportsShouldProcess)]
param(
    [switch]$CompleteSession,
    [switch]$Prune,
    [ValidateRange(1, 365)][int]$RetentionDays = 7,
    [ValidateRange(0, [long]::MaxValue)][long]$PlannedBytes = 0
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'windows-dev-paths.ps1')
$root = Get-PdfNekoWindowsRoot -StartPath $PSScriptRoot
$dev = Assert-PdfNekoWindowsPath -Root $root -Path '.dev'
$runs = Assert-PdfNekoWindowsPath -Root $root -Path '.dev\temp\runs'

if ($CompleteSession) {
    if ($env:PDFNEKO_PROJECT_ROOT -ne $root -or $env:PDFNEKO_DEV_SESSION -notmatch "^$PID-[a-f0-9]{32}$") {
        throw 'Complete the project session from its configured PowerShell process.'
    }
    $runPath = Assert-PdfNekoWindowsPath -Root $root -Path (Join-Path $runs $env:PDFNEKO_DEV_SESSION)
    if (!(Test-Path -LiteralPath $runPath -PathType Container)) { throw 'Project session is missing.' }
    $marker = Assert-PdfNekoWindowsPath -Root $root -Path (Join-Path $runPath '.complete')
    if ($PSCmdlet.ShouldProcess($runPath, 'Mark session complete')) {
        [DateTime]::UtcNow.ToString('o') | Set-Content -LiteralPath $marker -Encoding ascii
    }
}

function Measure-PdfNekoTree {
    param([System.IO.FileSystemInfo]$Item, [switch]$SkipDev)

    $open = [Collections.Generic.Stack[System.IO.FileSystemInfo]]::new()
    $open.Push($Item)
    $bytes = 0L
    $links = 0
    while ($open.Count) {
        $entry = $open.Pop()
        if ($SkipDev -and $entry.FullName -eq $dev) { continue }
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { $links++; continue }
        if ($entry -is [IO.DirectoryInfo]) {
            foreach ($nested in $entry.EnumerateFileSystemInfos()) { $open.Push($nested) }
        } else {
            $bytes += $entry.Length
        }
    }
    [pscustomobject]@{ Bytes = $bytes; ReparsePoints = $links }
}

$removedBytes = 0L
if ($Prune -and (Test-Path -LiteralPath $runs)) {
    $before = [DateTime]::UtcNow.AddDays(-$RetentionDays)
    foreach ($run in Get-ChildItem -LiteralPath $runs -Directory -Force) {
        if ($run.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        if ($run.Name -notmatch '^([0-9]{1,10})-[a-f0-9]{32}$') { continue }
        $owner = 0
        if (![int]::TryParse($Matches[1], [ref]$owner) -or $owner -lt 1) { continue }
        if (Get-Process -Id $owner -ErrorAction SilentlyContinue) { continue }
        $path = Assert-PdfNekoWindowsPath -Root $runs -Path $run.FullName
        $marker = Get-Item -LiteralPath (Join-Path $path '.complete') -Force -ErrorAction SilentlyContinue
        if (!$marker -or $marker.PSIsContainer -or $marker.LastWriteTimeUtc -gt $before -or
            $marker.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        $active = Get-CimInstance Win32_Process | Where-Object {
            $_.CommandLine -and $_.CommandLine.Contains($path, [StringComparison]::OrdinalIgnoreCase)
        } | Select-Object -First 1
        if ($active) { continue }
        $measurement = Measure-PdfNekoTree -Item $run
        if ($measurement.ReparsePoints) { continue }
        if ($PSCmdlet.ShouldProcess($path, 'Remove completed temporary test session')) {
            Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction Stop
            $removedBytes += $measurement.Bytes
        }
    }
}

$entries = if (Test-Path -LiteralPath $dev) {
    foreach ($item in Get-ChildItem -LiteralPath $dev -Force) {
        $result = Measure-PdfNekoTree -Item $item
        [pscustomobject]@{ Name = $item.Name; Bytes = $result.Bytes; ReparsePoints = $result.ReparsePoints }
    }
}
$devBytes = [long]($entries | Measure-Object -Property Bytes -Sum).Sum
$vmBytes = [long]($entries | Where-Object Name -eq 'vm' | Measure-Object -Property Bytes -Sum).Sum
$checkoutBytes = (Measure-PdfNekoTree -Item (Get-Item -LiteralPath $root) -SkipDev).Bytes
$projectBytes = $devBytes + $checkoutBytes
[ordered]@{
    projectRoot = $root
    checkoutBytes = $checkoutBytes
    devBytes = $devBytes
    vmBytes = $vmBytes
    projectBytes = $projectBytes
    projectedBytes = $projectBytes + $PlannedBytes
    removedBytes = $removedBytes
    devDirectories = @($entries)
}
if ($projectBytes - $vmBytes -gt 30000000000) {
    Write-Warning 'Ordinary project data exceeds the 30 GB target. Review the directory totals.'
}
if ($projectBytes -gt 50000000000) {
    Write-Warning 'Project data exceeds 50 GB. Review completed sessions, duplicate packages and obsolete VM copies.'
}
if ($PlannedBytes -gt 0 -and $projectBytes + $PlannedBytes -gt 100000000000) {
    throw 'This operation is projected to exceed 100 GB. Analyze the growth and obtain user approval first.'
}
