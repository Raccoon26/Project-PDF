# PDFNeko 0.1.0-beta.3 installation and release record

## 日本語

Beta 3 は Windows x64 向けの限定公開プレリリースです。注釈、しおりとリンク、ページ装飾、視覚的な署名、AcroForm、圧縮、暗号化、メタデータ編集、墨消しが Beta 2 以降に追加されました。PDF の処理は端末内で完結します。

GitHub Releases から `Setup.exe` と `SHA256SUMS.txt` を取得してください。`Get-FileHash -Algorithm SHA256` で照合し、PDFNeko を閉じてから Beta 2 と同じユーザーで実行します。既存の保存先にある PDF はそのまま利用できます。インストーラーは未署名のため、Windows が発行元や SmartScreen の警告を表示する場合があります。[GitHub プレリリース](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3)

管理画面の「インストールされているアプリ」から削除できます。設定を残す場合は、削除画面のアプリデータ削除を選択しないでください。再インストールには確認済みのセットアップを使います。WebView2 が不足している場合は Microsoft の公式 x64 Evergreen Runtime を確認してください。

## English

Beta 3 is a limited public prerelease for Windows x64. Features added since Beta 2 include annotations, bookmarks and links, page decorations, visual signatures, AcroForm editing, compression, encryption, metadata editing and permanent redaction. PDF processing runs on the device.

Download Setup and `SHA256SUMS.txt` from GitHub Releases. Compare the digest with `Get-FileHash -Algorithm SHA256`. Close PDFNeko and run Setup from the same Windows account used for Beta 2. Keep your documents in their existing storage locations. Windows may show an unknown-publisher or SmartScreen warning because Setup is unsigned. [GitHub prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3)

Remove PDFNeko from Windows Installed apps. Leave the app-data deletion option cleared to keep preferences. Use the verified Setup to reinstall. If the application reports a missing runtime, follow the official Microsoft x64 Evergreen Runtime instructions.

## 한국어

Beta 3는 Windows x64 한정 공개 프리릴리스입니다. Beta 2 이후 주석, 책갈피와 링크, 페이지 장식, 시각적 서명, AcroForm 편집, 압축, 암호화, 메타데이터 편집, 영구 제거를 추가했습니다. PDF는 기기 안에서 처리합니다.

GitHub Releases에서 설치 파일과 `SHA256SUMS.txt`를 받으세요. `Get-FileHash -Algorithm SHA256`으로 해시를 비교한 뒤 PDFNeko를 닫고 Beta 2를 설치한 Windows 계정에서 실행하세요. 기존 PDF는 원래 저장 위치에서 계속 사용할 수 있습니다. 설치 파일은 미서명 상태이며 Windows가 게시자 또는 SmartScreen 경고를 표시할 수 있습니다. [GitHub 프리릴리스](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3)

Windows의 설치된 앱 목록에서 PDFNeko를 제거할 수 있습니다. 설정을 유지하려면 제거 화면의 앱 데이터 삭제 옵션을 선택하지 마세요. 재설치할 때는 검증된 설치 파일을 사용하세요. 런타임이 없다는 안내가 표시되면 Microsoft의 공식 x64 Evergreen Runtime을 확인하세요.

## Compatibility and publication scope

The primary physical test target is Windows 10 Pro x64 22H2 with an
existing WebView2 Evergreen Runtime. Windows 11, first installation on
a clean machine without WebView2, Arm64 and physical 4/8 GiB systems each
need evidence before receiving a support claim. The offline installer
contains Microsoft's standalone x64 runtime installer. Treat Windows
operating-system security servicing and PDFNeko compatibility separately.

## Published offline package

The limited public prerelease was published on 2026-12-16 at 14:16 UTC.
The tag `v0.1.0-beta.3` identifies the verified Main commit
`98882fed7fd9ede6f85df2367681b95b73916946`. The shipped NSIS installer was
built from the clean commit `52ce7a554fe332ceb748726d10b6d457b96e7537`.
The revisions differ in documentation, the SBOM generator and the native
installation test. Application, bundle configuration, installer hooks,
setup build script, dependencies and lockfiles are identical. Publication
reuses the previously installed and tested Setup. The corrected SBOM
describes its installed executable.

The checkout-local copy is
`.dev/artifacts/beta03/offline/PDFNeko_0.1.0-beta.3_x64-setup.exe`.
It is 330,500,541 bytes. Its SHA-256 is
`6c6d86c19be1af110b1b20b081938985711849adf90a868e46b9a12ffb622a5a`.
The release includes `SHA256SUMS.txt`, `windows-beta.json`,
`THIRD-PARTY-NOTICES.txt` and `SBOM.cdx.json` alongside Setup. Verification
matched all five GitHub-reported digests and streamed each public download
to check its size and SHA-256. [Download offline Setup](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.3/PDFNeko_0.1.0-beta.3_x64-setup.exe) ·
[Checksums](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.3/SHA256SUMS.txt)
The offline candidate is 57,713 bytes smaller than the 330,558,254-byte
reference in the request. Its signed Microsoft runtime installer is
295,406,344 bytes before NSIS packaging. The setup itself is unsigned.

## Lighter package experiments

The experimental prerequisite package depends on an already available
WebView2 Runtime. The experimental online package carries Microsoft's
bootstrapper. Both have their own digests and validation scope. Portable
would need separate runtime, profile location and cleanup verification.

| Experiment                                        | Download bytes | Included WebView2 payload                     | SHA-256                                                            |
| ------------------------------------------------- | -------------: | --------------------------------------------- | ------------------------------------------------------------------ |
| `PDFNeko_0.1.0-beta.3_x64-prerequisite-setup.exe` |     31,198,009 | None. Requires an available runtime.          | `f924d96925b34b0b53e101d8f0d59dbda84e060358762372c9e049e4a20ac3f0` |
| `PDFNeko_0.1.0-beta.3_x64-online-setup.exe`       |     33,094,570 | Microsoft-signed 1,993,952-byte bootstrapper. | `23e2992b0024e5e3977111d135d9a6e246b861d8092e4b85b56a8c13fc1a9c2d` |

These packages are comparison artifacts. Their build manifests capture a
development worktree. Both installed 38,810,610 bytes on the host with an
existing runtime and passed local native editing and reopen, uninstall,
and reinstall. The two downloads are 90.6% and 90.0% smaller than the
offline candidate, respectively. A missing runtime, the online download
path and its network-failure recovery require separate testing. A Portable
package would also need verified Visual C++ and WebView2 dependencies and
a supported, writable profile policy for removable and read-only locations.

OCR, Office conversion and certificate-based signing are future scope.
Existing PDF signatures can be inspected and protected against incompatible
rewrites. Encrypted, XFA, malformed, active-content, tagged and layered
document support depends on the operation and structure. See
[PDF compatibility](PDF_COMPATIBILITY.md) and
[Beta 3 validation](DEV_19_VALIDATION.md).

[Official Microsoft WebView2 instructions](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) ·
[Windows 10 lifecycle](https://learn.microsoft.com/en-us/lifecycle/products/windows-10-home-and-pro)
