function Assert-PdfNekoWindowsPath {
    param([string]$Root, [string]$Path)

    $fullPath = [IO.Path]::GetFullPath($Path, $Root)
    $prefix = $Root.TrimEnd('\') + '\'
    if ($fullPath -ne $Root -and !$fullPath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Project storage must be inside $Root. Rejected: $fullPath"
    }
    if ($fullPath.Substring([IO.Path]::GetPathRoot($fullPath).Length).Contains(':')) {
        throw "Alternate data streams are not project storage: $fullPath"
    }
    for ($ancestor = $fullPath; $ancestor; $ancestor = [IO.Path]::GetDirectoryName($ancestor)) {
        if (Test-Path -LiteralPath $ancestor) {
            $item = Get-Item -LiteralPath $ancestor -Force -ErrorAction Stop
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw "Project storage cannot go through a reparse point: $ancestor"
            }
        }
    }
    $fullPath
}

function Get-PdfNekoWindowsRoot {
    param([string]$StartPath)

    $top = git -C $StartPath rev-parse --show-toplevel
    if ($LASTEXITCODE -ne 0 -or !$top) { throw 'Could not locate the PDFNeko Git root.' }
    $root = [IO.Path]::GetFullPath($top)
    $volume = [IO.Path]::GetPathRoot($root)
    if ($volume -notmatch '^[A-BE-Z]:\\$') {
        throw "Use a local project drive outside C: and D:. Current root: $root"
    }
    Assert-PdfNekoWindowsPath -Root $root -Path $root
}
