# PDFNeko 0.1.0-beta.4 for Windows — limited public prerelease

The owner approved limited public distribution on 2026-12-21. The
[GitHub prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.4)
was published at 10:51:14 UTC (19:51:14 JST). Publication is complete with
the verdict **LIMITED_RELEASE_PUBLISHED**. The verified Windows scope
remains Windows 10 Pro 22H2 x64 with WebView2 Evergreen already installed.
Website deployment requires separate authorization.

The tag `v0.1.0-beta.4` identifies the verified Main merge commit
`7b2281f4b5270e90f013a31506b775d13dbfdec7` (PR [#52](https://github.com/Raccoon26/Project-PDF/pull/52)).
The original installed and tested package was reused. Changes from its build
commit to the tag involve documentation and validation tests. Application
and packaging inputs match. Main Foundation and Windows Packaging CI passed.

The published offline NSIS installer was built from clean commit
`7821d996508fe68944e40b37477972e68fa03701`. Its file is
`.dev/artifacts/beta04/offline/PDFNeko_0.1.0-beta.4_x64-setup.exe`,
337,735,411 bytes (322.09 MiB), SHA-256
`7e75920e67381f7ba780e03da15ef65bd0c5fa00f1c842974e3f718041b2558f`.
The adjacent checksum, notices, CycloneDX SBOM and manifest passed local
integrity verification. The actual installed application and bundled
resources occupy 46,270,486 bytes, excluding the existing system WebView2
runtime and per-user profiles. The published setup is 7,234,870 bytes larger than
the public Beta 3 installer. The verified executable is unsigned. The
bundled Microsoft WebView2 installer has a valid signature.

The previous [Beta 3 lighter experiments](WINDOWS_BETA_03.md#lighter-package-experiments)
measured 31,198,009 bytes for prerequisite-only setup and 33,094,570 bytes
for online bootstrapper setup. They ran on a host with an existing runtime.
Missing-runtime installation and network-failure recovery remained unverified.
Beta 4 publishes the completely offline NSIS setup as its sole installer.

## Published assets and integrity

All five draft assets matched the original files by size and SHA-256 before
publication. The public download URLs were then streamed and every asset's
actual size and SHA-256 matched the approved local files and GitHub digests.
The release includes Japanese, English and Korean notes. Beta 1–3 release
IDs, published dates, tags and attachment metadata matched their
pre-publication snapshots.

| Asset                                                                                                                                             |       Bytes | SHA-256                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: | ------------------------------------------------------------------ |
| [PDFNeko_0.1.0-beta.4_x64-setup.exe](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.4/PDFNeko_0.1.0-beta.4_x64-setup.exe) | 337,735,411 | `7e75920e67381f7ba780e03da15ef65bd0c5fa00f1c842974e3f718041b2558f` |
| [SHA256SUMS.txt](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.4/SHA256SUMS.txt)                                         |         359 | `6297756dd84e68c7644f1394ea25edcdc9d7cf7f998c57ed75c29b1aa54ba32f` |
| [SBOM.cdx.json](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.4/SBOM.cdx.json)                                           |      89,093 | `643d5c5cceb876ace0273548f93e7e9940e4b741e64f70f376fe82519b2510c5` |
| [THIRD-PARTY-NOTICES.txt](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.4/THIRD-PARTY-NOTICES.txt)                       |     673,326 | `df3608687b96068788e1dbcf711944cd0e0f0283fb433c85ff1d0e4c26f63b6e` |
| [windows-beta.json](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.4/windows-beta.json)                                   |         580 | `7ed0fc8a8348db38df02cd3a7a6fa0660ea83c4df9e8254701534846674a53da` |

Verification evidence: `.dev/logs/beta04-public-preflight.json`,
`beta04-public-draft-verified.json`, `beta04-public-download-verification.json`
and `beta04-public-prior-releases{,-after}.json`.

## English

### What's new

- Local OCR for English, Japanese and Korean, including mixed languages and
  Japanese vertical writing.
- Automatic and manual image preparation, selected-region recognition and
  searchable PDFs that preserve the source visual content.
- Advanced document layout analysis, proposed reading order, simple tables,
  cell review and correction, and safe TSV copying.
- Sequential basic OCR for up to 10 PDFs, 64 MiB in total and up to 100 pages
  per file. Each completed document is saved separately. Use Advanced OCR
  in an individual document for layout and table review.
- Existing PDF viewing, editing, form, signing, compression, encryption and
  permanent redaction tools remain part of the product.

### Install and upgrade

1. Download the verified `PDFNeko_0.1.0-beta.4_x64-setup.exe` and `SHA256SUMS.txt`
   from GitHub Releases. Compare the SHA-256 using PowerShell `Get-FileHash`.
2. Close PDFNeko and run the installer. The app uses the existing per-user
   PDFNeko identity and can upgrade an existing compatible installation.
3. Open PDFNeko, select a local document, choose OCR and review the recognized
   text. Use Save As for a searchable copy.
4. Remove PDFNeko in Windows Apps & features. Retain important PDFs and
   separately saved results outside the application directory.

The verified limited scope is Windows 10 Pro 22H2 x64 with existing Microsoft
Edge WebView2 Evergreen Runtime. The offline installer includes Microsoft's
runtime, but installation on a fresh machine without WebView2 needs separate
verification. The application installer is unsigned and SmartScreen may
display a warning. Keep Windows security protections enabled. Windows 10
OS security support is a separate consideration from app compatibility.

### Review before use

OCR results may contain errors. Check money, currency signs, dates, account
numbers, addresses, phone numbers and important contract text against the
source, even when confidence appears high. Difficult low-resolution Japanese,
some Korean tables and currency signs, complex tables, ruby and mixed writing
directions need special review. Chrome may reverse the copied order of
Japanese vertical columns. PDFNeko's local review and independent viewer
verification cover different aspects of text order. Signed, encrypted or
otherwise protected PDF structures may restrict changes. Windows 11, Arm64,
physical 4/8 GB machines, touch/stylus, GPU-specific display, Acrobat Reader
and clean offline WebView2 installation require further validation. Some
UI feedback is slower on constrained CPUs. The offline installer is the
published variant for this release.

## 日本語

### 主な変更点

- 英語・日本語・韓国語のローカル OCR、複数言語の混在、日本語の縦書きに対応。
- 自動・手動の画像補正、指定範囲の文字認識、元の見た目を保つ検索可能 PDF。
- 文書レイアウト解析、読み順の確認、簡単な表の検出・セルの修正、安全な TSV コピー。
- 基本 OCR の一括処理は最大10ファイル、合計64 MiB、各ファイル100ページまで。
  個別に保存できます。高度なレイアウト・表の確認は個々の文書で行います。
- 既存の PDF 閲覧・編集、フォーム、署名、圧縮、暗号化、墨消し機能を維持。

### インストール・更新

1. GitHub Releases から確認済みの `PDFNeko_0.1.0-beta.4_x64-setup.exe` と
   `SHA256SUMS.txt` を取得し、PowerShell の `Get-FileHash` で一致を確認します。
2. PDFNeko を終了してセットアップを実行します。既存のユーザー単位の
   インストールと互換性のある更新を使用します。
3. PDF を開いて OCR を実行し、文字認識結果を確認して別名保存します。
4. Windows の「アプリと機能」からアンインストールできます。重要な PDF を
   アプリのインストール先とは別の場所に保管してください。

限定対象は WebView2 Evergreen Runtime が既に導入済みの Windows 10 Pro
22H2 x64 です。同梱の WebView2 を使った未導入 PC への初回オフライン導入は別途検証が
必要です。PDFNeko セットアップは署名なしのため SmartScreen が警告する可能性が
あります。Windows のセキュリティ保護は有効なままにしてください。OS のサポート
状況とアプリの動作確認範囲は別の事項です。

### 注意事項

高い認識信頼度でも、金額・通貨記号・日付・口座番号・住所・電話番号・契約文は
原本と照合してください。低解像度の日本語、一部の韓国語の表や通貨記号、複雑な表、
ルビ、縦横混在の読み順には制約があります。Chrome では縦書きの列のコピー順が
逆になる場合があります。保護された PDF の変更は制限されることがあります。
Windows 11、Arm64、実機の4/8 GBメモリ、タッチ・ペン、GPU固有の表示経路、
Acrobat Reader、WebView2 未導入環境の初回オフライン導入は追加検証対象です。
低性能 CPU では一部の画面操作への応答が遅くなることがあります。

## 한국어

### 주요 변경 사항

- 영어·일본어·한국어 로컬 OCR, 다국어 혼합 및 일본어 세로쓰기 인식.
- 자동·수동 이미지 보정, 지정 영역 인식, 원본 외관을 유지하는 검색 가능 PDF.
- 문서 레이아웃 분석, 읽기 순서 검토, 단순 표·셀 인식과 수정, 안전한 TSV 복사.
- 기본 일괄 OCR은 최대 10개 PDF, 합계 64 MiB, 파일당 100페이지까지입니다.
  각 결과는 별도로 저장합니다. 고급 레이아웃과 표 관리는 개별 문서에서 실행합니다.
- 기존 PDF 보기·편집, 양식, 서명, 압축, 암호화 및 영구 제거 기능을 유지합니다.

### 설치 및 업그레이드

1. GitHub Releases에서 검증된 `PDFNeko_0.1.0-beta.4_x64-setup.exe`와 `SHA256SUMS.txt`를
   내려받고 PowerShell의 `Get-FileHash`로 SHA-256을 확인합니다.
2. PDFNeko를 종료하고 설치 파일을 실행합니다. 기존 사용자 단위 설치와 호환되는
   업그레이드 경로를 사용합니다.
3. PDF를 열고 OCR 결과를 검토한 후 검색 가능한 PDF로 별도 저장합니다.
4. Windows 앱 및 기능에서 제거할 수 있습니다. 중요한 PDF는 앱 설치 경로와
   별도 위치에 저장하세요.

한정 대상은 WebView2 Evergreen Runtime이 이미 설치된 Windows 10 Pro 22H2
x64입니다. WebView2가 동봉되지만 미설치 PC의 최초 오프라인 설치는 별도 검증이
필요합니다. PDFNeko 설치 파일은 미서명 상태로 SmartScreen 경고가 표시될 수
있습니다. Windows 보안 보호를 유지하세요. Windows 10 OS 보안 지원 상태와 앱
호환성 검증 범위는 별개입니다.

### 알려진 제한

인식 신뢰도가 높더라도 금액, 통화 기호, 날짜, 계좌번호, 주소, 전화번호 및 중요
계약 문구를 원본과 대조하세요. 저해상도 일본어, 일부 한국어 표와 통화 기호,
복잡한 표, 후리가나 및 가로·세로 혼합 읽기 순서는 별도 검토가 필요합니다.
Chrome에서는 일본어 세로쓰기 열의 복사 순서가 역전될 수 있습니다. 보호된 PDF의
변경은 제한될 수 있습니다. Windows 11, Arm64, 물리 4/8 GB 장비, 실제 터치와
스타일러스, GPU 표시 경로, Acrobat Reader, WebView2 미설치 PC의 오프라인 최초 설치는
추가 검증 대상입니다. 저사양 CPU 환경에서는 일부 UI 반응이 지연될 수 있습니다.
