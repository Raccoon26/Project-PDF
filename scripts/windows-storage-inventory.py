"""Read-only inventory of the scoped Windows checkout."""
import argparse
import collections
import ctypes
import hashlib
import heapq
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess


def category(parts):
    path = "/".join(parts).lower()
    if parts[0] == ".git":
        return "git"
    if "node_modules" in parts:
        return "node-dependencies"
    if parts[:3] == (".dev", "build", "cargo") and "incremental" in parts:
        return "rust-incremental"
    if len(parts) > 2 and parts[:2] == (".dev", "build") and parts[2].startswith("dev"):
        return "comparison-builds"
    if parts[:2] == ("apps", "web") and "pdf-assets" in parts and "dist" not in parts:
        return "web-generated-assets"
    if parts[:2] == ("apps", "desktop") and "pdf-assets" in parts and "dist" not in parts:
        return "desktop-generated-assets"
    for prefix, name in (
        (".dev/cache/pnpm-store", "pnpm-store"),
        (".dev/cache/npm", "npm-cache"),
        (".dev/cache/cargo", "cargo-registry"),
        (".dev/cache/rustup", "rustup-toolchains"),
        (".dev/cache/turbo", "turbo-cache"),
        (".dev/cache/playwright", "playwright-browsers"),
        (".dev/build/cargo", "rust-tauri-build"),
        ("apps/web/dist", "web-build"),
        ("apps/desktop/dist", "desktop-build"),
        (".dev/artifacts/beta", "verified-installers"),
        (".dev/artifacts/dev", "comparison-builds"),
        (".dev/downloads", "downloads"),
        ("tests/fixtures/generated", "generated-fixtures"),
        (".dev/logs", "logs"),
        (".dev/vm", "vm"),
    ):
        if path.startswith(prefix):
            return name
    if parts[:2] == (".dev", "temp"):
        return "webview-profiles" if any(p.startswith("webview2") for p in parts) else "temporary"
    if parts[:2] == (".dev", "test-output"):
        return {".pdf": "test-pdf", ".png": "screenshots", ".webm": "recordings"}.get(
            Path(parts[-1]).suffix.lower(), "test-results"
        )
    if parts[0] == ".dev" or any(p in (".astro", ".turbo", "test-results") for p in parts):
        return "other-generated"
    return "source-and-assets"


def storage(root):
    get_stored_size = ctypes.WinDLL("kernel32", use_last_error=True).GetCompressedFileSizeW
    get_stored_size.argtypes = [ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_uint32)]
    get_stored_size.restype = ctypes.c_uint32
    files, folders, categories = [], collections.Counter(), {}
    identities = set()
    candidates = collections.defaultdict(list)
    logical = unique = allocated = unknown = skipped = 0
    with_folders = [root]
    while with_folders:
        directory = with_folders.pop()
        with os.scandir(directory) as listing:
            for entry in listing:
                info = entry.stat(follow_symlinks=False)
                if info.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                    skipped += 1
                    continue
                path = Path(entry.path)
                if entry.is_dir(follow_symlinks=False):
                    with_folders.append(path)
                    continue
                if not stat.S_ISREG(info.st_mode):
                    continue
                parts = path.relative_to(root).parts
                name = "/".join(parts)
                size = info.st_size
                logical += size
                for depth in range(1, len(parts)):
                    folders["/".join(parts[:depth])] += size
                group = categories.setdefault(category(parts), collections.Counter())
                group["logicalBytes"] += size
                if len(files) < 50:
                    heapq.heappush(files, (size, name))
                elif (size, name) > files[0]:
                    heapq.heapreplace(files, (size, name))
                # Windows scandir can omit NTFS file IDs even for regular files.
                identity_info = info if info.st_ino else os.stat(path, follow_symlinks=False)
                if identity_info.st_ino:
                    identity = (identity_info.st_dev, identity_info.st_ino)
                    if identity in identities:
                        continue
                    identities.add(identity)
                unique += size
                if size >= 16 * 1024**2 and parts[0] == ".dev":
                    candidates[size].append(path)
                group["uniqueLogicalBytes"] += size
                high = ctypes.c_uint32()
                ctypes.set_last_error(0)
                low = get_stored_size(str(path), ctypes.byref(high))
                if low == 0xFFFFFFFF and ctypes.get_last_error():
                    unknown += 1
                else:
                    stored = (high.value << 32) | low
                    allocated += stored
                    group["filesystemReportedBytes"] += stored
    duplicate_groups = []
    for size, paths in sorted(candidates.items(), reverse=True):
        if len(paths) < 2:
            continue
        digests = collections.defaultdict(list)
        for path in paths:
            if path.stat().st_size != size:
                continue
            with path.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            digests[digest].append(path.relative_to(root).as_posix())
        for digest, members in digests.items():
            if len(members) > 1:
                duplicate_groups.append({
                    "sha256": digest,
                    "fileBytes": size,
                    "duplicateBytes": size * (len(members) - 1),
                    "paths": members,
                })
    usage = shutil.disk_usage(root)
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=root)
    tracked_bytes = 0
    for raw in tracked.split(b"\0"):
        if not raw:
            continue
        path = root / os.fsdecode(raw)
        if path.is_file() and not path.is_symlink():
            tracked_bytes += path.stat().st_size
    return {
        "projectRoot": str(root),
        "logicalBytes": logical,
        "gitTrackedLogicalBytes": tracked_bytes,
        "uniqueLogicalBytes": unique,
        "internalHardlinkDuplicateBytes": logical - unique,
        "filesystemReportedBytesExcludingClusterSlack": allocated,
        "filesystemSizeErrors": unknown,
        "skippedReparsePoints": skipped,
        "largeGeneratedDuplicateBytes": sum(group["duplicateBytes"] for group in duplicate_groups),
        "largeGeneratedDuplicates": duplicate_groups,
        "volFreeBytes": usage.free,
        "categories": categories,
        "topFolders": [{"path": name, "bytes": size} for name, size in folders.most_common(50)],
        "topFiles": [{"path": name, "bytes": size} for size, name in sorted(files, reverse=True)],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    root = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip()).resolve()
    if os.name != "nt" or root.drive.upper() in ("C:", "D:"):
        raise SystemExit("Use the Windows project checkout outside C: and D:.")
    output = (root / args.output).resolve()
    if root / ".dev" not in output.parents or not output.parent.is_dir():
        raise SystemExit("The report must be in an existing directory under the project's .dev.")
    result = storage(root)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    totals = {
        key: value for key, value in result.items()
        if key not in ("topFolders", "topFiles", "largeGeneratedDuplicates")
    }
    print(json.dumps(totals, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
