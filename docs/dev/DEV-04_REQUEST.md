# DEV-04 original request

DEV-04 — Production Page Geometry
Crop / Resize / Blank Page Insertion

- PDF Page Box Correctness
- Compatibility Phase 2
- Automatic GitHub PR / Conditional Merge

이번 작업은 DEV-03까지 완성된 Viewer / Page Management / Merge / Split /
logical page model / local export / validated-output 기반 위에
PDF 페이지의 기하학적 편집 기능을 Production 수준으로 완성하는 작업입니다.

핵심 기능:

- Crop
- Resize / Page Size
- Blank Page Insertion
- 정확한 PDF Page Box 처리
- rotation / non-zero origin / UserUnit 등 page geometry correctness
- 기존 annotation/link/bookmark/page-label 보존
- Undo / Redo / dirty-state 통합
- Web / Desktop local export
- output reopen / cross-parser validation

시간 제한 때문에 품질을 낮추지 마세요.

구현
→ Self Review
→ Unit / Integration / E2E
→ Regression
→ Output Validation
→ Native Offline Validation
→ Performance / Resource Validation
→ Security / Privacy Audit
→ Historical Requirements Audit
→ Documentation
→ Git push
→ Pull Request
→ 조건 충족 시 자동 main merge

까지 완료되어야 DEV-04 DONE입니다.

================================================== 0. VERIFIED STARTING POINT
==================================================

GitHub에서 확인된 현재 상태:

Repository:
Raccoon26/Project-PDF

DEV-03 PR:
#8

DEV-03 final branch SHA:
49631e098753b594a5f0e7b6be37b73568da8be8

DEV-03 merge commit / current main HEAD:
da738fe5ba7a716016de67efad70cf4f69a74430

DEV-03는 이미 main에 정상 merge되어 있습니다.

작업 시작 시 반드시 remote 상태를 다시 확인하세요.

- git status
- git fetch origin
- git branch -vv
- git log --oneline --decorate -n 30
- origin/main SHA
- local main SHA

main이 위 merge 이후 더 진행되어 있다면
remote의 최신 main을 Source of Truth로 사용하세요.

오래된 dev/dev-03 branch에서 DEV-04를 시작하지 마세요.

새 DEV-04 branch는 반드시 최신 main에서 생성:

dev/dev-04-page-geometry

예:

git switch main
git pull --ff-only origin main
git switch -c dev/dev-04-page-geometry

force push / history rewrite 금지.

==================================================

1. REQUIRED DOCUMENT AUDIT
   \==================================================

구현 전에 반드시 읽으세요.

- PROJECT_STATUS.md
- DEV_PROGRESS.md
- PROJECT_MASTER_SPEC.md
- ARCHITECTURE.md
- AGENTS.md
- RELEASE_CHECKLIST.md
- README.md
- docs/RESUME.md
- docs/REQUIREMENTS_COVERAGE.md
- docs/PDFNEKO_FOLLOWUP.md
- docs/PDF_PAGE_MANAGEMENT.md
- docs/PDF_MUTATION_ARCHITECTURE.md
- docs/PDF_MERGE_SPLIT.md
- docs/PDF_COMPOSITION_ARCHITECTURE.md
- docs/PDF_COMPATIBILITY.md
- docs/DEV_03_VALIDATION.md
- docs/MERGE_SPLIT_BENCHMARK.md
- docs/dev/DEV-03_REQUEST.md

실제 repository 상태가 문서보다 우선입니다.

문서와 코드가 불일치하면 원인을 확인하고
잘못된 상태를 그대로 이어가지 마세요.

================================================== 2. DEV-03 BASELINE REGRESSION
==================================================

새 기능을 구현하기 전에
현재 main이 정상임을 확인하세요.

최소:

- frozen install
- format
- lint
- boundary checks
- strict TypeScript
- TypeScript tests
- Rust tests
- Browser/E2E tests
- Web production build
- Desktop frontend build
- Tauri native build

기존 기능:

- Viewer
- password flow
- zoom/navigation
- virtualization
- page selection
- reorder
- delete
- rotate
- duplicate
- extract
- Undo/Redo
- dirty-state
- Web export
- Desktop Save As
- Merge
- Split
- Web ZIP
- Desktop multi-output save
- cancellation
- output validation
- Worker cleanup

중 regression이 있으면 먼저 복구하세요.

================================================== 3. ABSOLUTE PRODUCT POLICY
==================================================

PDFNeko의 PDF 처리 정책은:

LOCAL-ONLY PDF PROCESSING

입니다.

절대 유지:

- 모든 PDF 처리는 사용자 기기에서 수행
- Web = browser / Worker / WASM / optional WebGPU
- Desktop = Tauri / Rust / local CPU/GPU/filesystem
- PDF upload backend 없음
- PDF processing server 없음
- 사용자 문서 저장 서버 없음
- PDF 작업용 서버 DB 없음
- 외부 OCR API 없음
- 외부 Office conversion API 없음
- 사용자 PDF를 광고/updater/analytics에 전달하지 않음

처리 경로:

user file
→ user's device
→ user output file

만 허용합니다.

================================================== 4. DEV-04 PRIMARY GOALS
==================================================

이번 DEV의 필수 Production 기능:

A. Crop pages
B. Resize page / change page size
C. Blank page insertion
D. Accurate Page Box model
E. Page geometry preview
F. Multi-page operations
G. Undo / Redo integration
H. Web local export
I. Desktop native Save As
J. Output re-open validation
K. Annotation/link geometry preservation
L. Rotation / coordinate correctness
M. Performance / memory validation
N. Accessibility / JA EN KO
O. Historical requirements audit
P. Automatic PR + conditional merge

================================================== 5. PAGE GEOMETRY DOMAIN MODEL
==================================================

UI에서 raw PDF dictionaries를 직접 다루지 마세요.

공유 domain layer에 명확한 geometry abstraction을 만드세요.

예시 개념:

PdfPageGeometry
PdfPageBox
CropOperation
ResizeOperation
BlankPageSpec
PageTransform
PageCoordinateMapper

실제 이름은 repository convention에 맞게 결정하세요.

최소 표현:

- MediaBox
- CropBox
- BleedBox
- TrimBox
- ArtBox
- Rotate
- UserUnit
- visible width / height
- PDF coordinate origin

기존 logical page model과 결합하세요.

================================================== 6. PAGE BOX CORRECTNESS
==================================================

PDF는 단순히 width / height만 있는 형식이 아닙니다.

다음을 정확히 처리하세요.

- MediaBox
- CropBox
- BleedBox
- TrimBox
- ArtBox
- inherited page boxes
- non-zero lower-left origin
- rotated pages
- missing optional boxes
- malformed/inverted boxes
- UserUnit

PDF spec의 inheritance를 무시하고
page.getWidth()/getHeight() 정도로 단순화하지 마세요.

================================================== 7. CROP — USER EXPERIENCE
==================================================

사용자는 페이지를 선택하고:

[ 자르기 / Crop ]

를 누르면 즉시 이해할 수 있어야 합니다.

기본 UX:

페이지 선택
→ Crop
→ 시각적 영역 조절
→ 적용

지원:

- drag handles
- numeric margins
- top / bottom / left / right
- reset
- preview
- selected page
- multiple selected pages
- all pages

고급 PDF 용어를 기본 UI에 노출하지 마세요.

사용자는 CropBox를 몰라도 됩니다.

================================================== 8. CROP SEMANTICS
==================================================

기본 Crop은 PDF 콘텐츠 자체를 파괴적으로 삭제하는 기능이 아니라
표시 영역을 안전하게 조정하는 동작으로 구현하는 것을 우선하세요.

즉 가능한 경우:

- content stream 유지
- resources 유지
- CropBox 조정
- original MediaBox 보존

을 기본으로 합니다.

사용자가 보지 못하는 콘텐츠를
Crop 과정에서 임의로 삭제하지 마세요.

================================================== 9. CROP VALIDATION
==================================================

다음은 허용하지 마세요.

- zero-width crop
- zero-height crop
- inverted coordinates
- NaN / infinity
- page bounds를 완전히 벗어나는 영역
- malformed result

UI에서 즉시 검증하세요.

silent clamping을 남발하지 마세요.

자동 보정하는 경우
정확하고 예측 가능한 정책을 테스트하세요.

================================================== 10. MULTI-PAGE CROP
==================================================

여러 페이지를 선택해서 같은 Crop을 적용할 수 있어야 합니다.

페이지 크기가 서로 다를 수 있으므로
“같은 rectangle 좌표”와 “같은 margin”을 혼동하지 마세요.

기본 multi-page UX는 가능하면:

Apply same margins

개념을 사용하세요.

예:

top 10mm
bottom 10mm
left 15mm
right 15mm

각 페이지 크기에 맞춰 적용.

mixed page sizes에서도 결과가 예측 가능해야 합니다.

================================================== 11. ROTATED PAGE CROP
==================================================

/Rotate = 90 / 180 / 270인 페이지에서도
사용자가 화면에서 움직인 방향과 실제 Crop 결과가 일치해야 합니다.

즉:

화면의 위쪽
≠ 항상 PDF 좌표의 +Y

입니다.

visible coordinates
↔ PDF coordinates

변환을 명확한 reusable mapper로 구현하세요.

rotation별 regression test 필수.

================================================== 12. RESIZE / PAGE SIZE UX
==================================================

사용자가 페이지 크기를 변경할 수 있어야 합니다.

기본 preset:

- A3
- A4
- A5
- Letter
- Legal
- Custom

필요하면 현재 페이지 크기도 명확히 표시하세요.

단위:

- mm
- inch
- pt

단위 변경 시 실제 값이 정확히 변환되어야 합니다.

설정만 바뀌어 보이고 결과가 안 바뀌는 UI는 금지입니다.

================================================== 13. STANDARD PAGE SIZE ACCURACY
==================================================

물리 단위는 정확히 계산하세요.

기준:

1 inch = 25.4 mm
1 inch = 72 PDF points

예:

A4 = 210 × 297 mm

반올림 때문에 반복 변환 시
페이지 크기가 계속 drift하지 않도록 하세요.

internal canonical unit을 명확하게 정하세요.

================================================== 14. RESIZE MODES
==================================================

사용자가 의도를 이해할 수 있도록
페이지 크기 변경 정책을 명확히 분리하세요.

최소 두 모드 권장:

1. Fit content to new page
2. Change canvas size only

기본 추천:

Fit content to new page

Fit 모드:

- aspect ratio 유지
- 콘텐츠 왜곡 금지
- 비율 유지 scaling
- 기본 center alignment
- content가 page 밖으로 잘리지 않도록 contain behavior

Canvas-only:

- content scale 유지
- page canvas만 변경
- advanced option으로 배치

“Resize”라는 이름 아래
예측 불가능하게 stretch하지 마세요.

================================================== 15. RESIZE CONTENT TRANSFORM
==================================================

Fit 모드에서 기존 content를 scale/translate할 경우:

- text
- vector
- image
- font resources

를 rasterize하지 마세요.

가능하면 PDF content를 그대로 보존하는
vector-safe transformation을 사용하세요.

페이지 전체를 이미지로 만들어 붙이는 구현은 금지입니다.

================================================== 16. ANNOTATION / LINK TRANSFORM
==================================================

DEV-03에서 지원한 annotation/link를
Resize 때문에 잘못된 위치에 남겨두면 안 됩니다.

지원되는 구조에 대해 transform:

- Rect
- QuadPoints
- InkList
- Vertices
- destination coordinates
- 기타 현재 지원 중인 geometry-bearing fields

URI link는 URI 자체를 변경하지 않습니다.

internal page destination은
page reference뿐 아니라 coordinate-based destination도 검토하세요.

지원하지 못하는 annotation geometry는
silent corruption 대신 정확한 capability refusal을 사용하세요.

================================================== 17. BOOKMARK / OUTLINE DESTINATIONS
==================================================

resize 자체로 page reference가 바뀌지는 않지만
XYZ/FitH/FitV 등 좌표 기반 destination이 존재할 수 있습니다.

필요한 경우 transform하거나,
안전하게 보존할 수 없는 경우 정확히 분류하세요.

잘못된 좌표로 이동하는 bookmark를 생성하지 마세요.

================================================== 18. BLANK PAGE INSERTION
==================================================

사용자는 빈 페이지를 추가할 수 있어야 합니다.

지원:

- before selected page
- after selected page
- document start
- document end

기본 page size:

- selected/current page와 동일

선택 가능:

- A3
- A4
- A5
- Letter
- Legal
- Custom
- portrait
- landscape

필요하면 여러 장 추가를 지원하되
합리적인 count limit을 두세요.

================================================== 19. SYNTHETIC PAGE ARCHITECTURE
==================================================

현재 logical page는 source PDF page 중심입니다.

Blank page를 위해
architecture를 임시 hack하지 마세요.

논리 페이지가 미래에 다음을 표현할 수 있게 설계하세요.

- source PDF page
- generated blank page

예:

kind: source
kind: generatedBlank

실제 type 이름은 프로젝트 스타일을 따르세요.

이 구조는 향후:

- Image → PDF
- inserted image pages
- generated separator pages

등에도 재사용할 수 있어야 합니다.

하지만 DEV-04에서 미래 기능을 구현하지는 마세요.

================================================== 20. BLANK PAGE OUTPUT
==================================================

빈 페이지는 실제 valid PDF page여야 합니다.

불필요한:

- raster image
- invisible placeholder
- external resource

를 넣지 마세요.

최소하고 정상적인 PDF page structure를 생성하세요.

================================================== 21. PAGE INSERTION + HISTORY
==================================================

Crop / Resize / Blank insert 모두
기존 Undo / Redo domain에 통합하세요.

예:

crop
→ undo
→ original geometry

resize
→ undo
→ original size/content transform

insert blank
→ undo
→ blank removed

Redo도 정확히 복원.

history memory bounds 유지.

================================================== 22. DIRTY STATE
==================================================

Crop / Resize / Blank insert는 모두 document mutation입니다.

따라서:

- close
- file replace
- drop another file
- app close

시 기존 unsaved-change 보호가 동일하게 동작해야 합니다.

================================================== 23. SIGNED / CERTIFIED PDF SAFETY
==================================================

현재 signed/certified PDF를 page mutation할 때
서명을 조용히 무효화하지 마세요.

DEV-03의 signature safety gate를 유지하세요.

완전히 안전한 정책이 구현되기 전까지
signed documents는 page geometry mutation을
명확한 이유와 함께 제한할 수 있습니다.

================================================== 24. ACROFORM SAFETY
==================================================

이번 DEV에서 full form editing을 구현하지 않습니다.

특히 Resize 시 Widget Annotation 및 Appearance Stream 문제가 있으므로
현재 안전 gate를 이유 없이 해제하지 마세요.

폼을 지원하려면:

- Widget Rect
- Appearance Stream
- field hierarchy
- page ownership
- inherited attributes

까지 올바르게 transform할 수 있어야 합니다.

그 전에는 silent damage보다 정확한 refusal이 우선입니다.

================================================== 25. ACTUAL PRINT SIZE FOUNDATION
==================================================

이번 DEV에서
“Actual Print Size” 화면 zoom 기능을 완성할 필요는 없습니다.

하지만 page physical size 계산은 정확해야 합니다.

향후 Actual Print Size가 사용할 수 있도록:

- points
- mm
- inch
- UserUnit

conversion을 공유 domain utility로 구현하세요.

현재 100% zoom을
Actual Print Size라고 이름만 바꾸는 것은 금지입니다.

================================================== 26. WEB
==================================================

모든 기능은 브라우저 로컬에서 수행.

- no upload
- no API
- no document backend

작업:

Crop
Resize
Blank insert
Export

후 local download.

기존 output validation 정책 유지.

================================================== 27. DESKTOP
==================================================

Desktop:

- local native input
- local mutation
- native Save As
- original protection
- no-clobber
- reopen validation
- offline operation

유지.

외부 network 완전 차단 상태에서도
DEV-04 기능이 동작해야 합니다.

================================================== 28. OUTPUT VALIDATION
==================================================

성공이라고 표시하기 전에 결과를 다시 검증하세요.

최소:

- output parse
- page count
- page order
- MediaBox
- CropBox
- rotation
- page physical size
- expected content existence

Resize의 경우:

- transform
- content position
- annotations/links

도 확인.

Blank page의 경우:

- exact insertion position
- expected dimensions

검증.

================================================== 29. INDEPENDENT VALIDATION
==================================================

가능한 범위에서 최소 두 종류의 독립 검증을 유지하세요.

예:

- PDF.js
- qpdf
- pdf-lib reparse
- repository에서 이미 승인된 도구

PDFNeko 내부 parser 하나만 성공한다고
성공 처리하지 않는 원칙을 유지하세요.

================================================== 30. TEST FIXTURES
==================================================

추가/확장 fixture:

- portrait A4
- landscape A4
- Letter
- Legal
- mixed page sizes
- rotated 90
- rotated 180
- rotated 270
- non-zero MediaBox origin
- explicit CropBox
- inherited CropBox
- TrimBox/BleedBox/ArtBox
- UserUnit
- hyperlinks
- internal destinations
- supported annotations
- bookmarks
- page labels
- Office-like PDF
- malformed boxes
- signed marker
- AcroForm marker

저작권 있는 실제 사용자 문서 금지.

================================================== 31. UNIT TESTS
==================================================

최소 테스트:

- unit conversion
- standard page sizes
- box inheritance
- crop rectangle validation
- crop margins
- mixed size multi-crop
- rotated coordinate transform
- resize fit transform
- resize canvas-only
- alignment
- annotation geometry transform
- internal destination transform
- blank page descriptor
- insert before/after
- undo/redo
- dirty state
- filename/output regression
- capability reasons
- cancellation
- cleanup

================================================== 32. INTEGRATION TESTS
==================================================

대표 시나리오:

A.
12-page PDF
→ pages 2–5 선택
→ crop
→ save
→ reopen
→ exact boxes/content 검증

B.
mixed-size PDF
→ all pages A4 Fit
→ save
→ reopen
→ page dimensions/content/links 검증

C.
page 3 뒤에 A4 blank page 추가
→ reorder
→ save
→ reopen
→ correct page count/order/blank size 검증

D.
crop
→ resize
→ insert
→ undo ×3
→ original state 검증

================================================== 33. BROWSER / E2E
==================================================

최소 실제 UI flow:

- open
- select pages
- Crop
- visual/numeric adjustment
- apply
- Undo/Redo
- Resize preset
- custom size
- unit change
- orientation
- Fit / canvas-only
- Blank insert
- save
- reopen
- invalid input
- cancel
- keyboard flow
- narrow viewport

================================================== 34. NATIVE OFFLINE VALIDATION
==================================================

가능한 현재 Linux native test environment에서
외부 network를 차단한 상태로:

- open
- crop
- resize
- blank insertion
- Save As
- qpdf
- reopen
- original unchanged
- dirty close
- cancel
- cleanup

검증하세요.

Windows/macOS 실제 release validation은
후속 release matrix로 남기되
architecture를 플랫폼에 종속시키지 마세요.

================================================== 35. PERFORMANCE
==================================================

최소 lightweight benchmark:

- 100 pages
- 500 pages
- 1,000 pages

측정:

- geometry-ready time
- multi-page crop apply
- resize plan creation
- export
- reopen validation
- interaction responsiveness
- cleanup

Resize가 콘텐츠 재작성 때문에 비용이 크면
그 사실을 숨기지 말고 문서화하세요.

UI thread를 장시간 block하지 마세요.

================================================== 36. RESOURCE / CANCELLATION
==================================================

기존 bounded Worker / cancellation architecture 유지.

긴 Resize/export 중:

[ 취소 ]

가 실제로 작업을 중단해야 합니다.

취소 후:

- Worker cleanup
- ArrayBuffer cleanup
- object URL cleanup
- native temp cleanup

검증.

================================================== 37. EXISTING LIMITS
==================================================

현재 검증된 제한을 이유 없이 제거하지 마세요.

예:

Viewer:
512 MiB

Mutation:
64 MiB input
128 MiB output
20,000 pages
120 sec

Composition:
100 sources
2,000 outputs

새 기능에 더 적절한 제한이 필요하면
실제 memory model을 근거로 조정하고 문서화하세요.

================================================== 38. ACCESSIBILITY
==================================================

Crop/Resize/Blank 기능은 mouse-only이면 안 됩니다.

필수:

- keyboard controls
- visible focus
- accessible labels
- numeric input labels
- error association
- focus restoration
- modal/dialog focus handling
- reduced motion
- high contrast compatibility

Crop drag handles에는 keyboard alternative 제공.

================================================== 39. I18N
==================================================

JA / EN / KO 모두 구현.

예:

Crop
Resize page
Page size
Width
Height
Margins
Top
Bottom
Left
Right
Fit content
Canvas only
Orientation
Portrait
Landscape
Insert blank page
Before
After
Custom size
Reset crop
Apply to selected pages

visible string hardcode 금지.

================================================== 40. ZERO-LEARNING-CURVE UX
==================================================

PDFNeko의 핵심 원칙:

강력하지만 복잡하지 않은 PDF 도구.

사용자는:

Crop:
페이지 선택
→ 자르기
→ 영역 조절
→ 적용

Resize:
페이지 선택
→ 크기 선택
→ 적용

Blank:
위치 선택
→ 빈 페이지 추가

정도만 이해하면 되어야 합니다.

PDF internals는 advanced/detail UI로 숨기세요.

================================================== 41. PROHIBITED PRODUCT BEHAVIOR
==================================================

절대 추가 금지:

- “평가해 주세요”
- review popup
- rating popup
- share popup
- 다른 앱 홍보
- login/signup nudge
- forced ad viewing
- 광고 때문에 기능 제한
- free user watermark
- PDFNeko watermark 자동 삽입
- startup promotion modal

워터마크는 향후 사용자가 명시적으로 선택한 경우에만 적용.

================================================== 42. SETTINGS POLICY
==================================================

설정으로 노출되는 항목은
실제 behavior를 변경해야 합니다.

decorative / fake settings 금지.

사용자가 선택한:

- units
- resize mode
- orientation
- crop values

등은 표시와 실제 output이 일치해야 합니다.

================================================== 43. SECURITY
==================================================

악성 PDF 입력을 계속 untrusted로 취급.

검토:

- malformed boxes
- absurd coordinates
- huge UserUnit
- NaN-like malformed numeric objects
- recursive structures
- resource exhaustion
- oversized dimensions
- transformed annotation attacks
- malformed destinations

합리적인 dimension / coordinate safety limit을 사용하세요.

PDF JavaScript / Launch action 실행 금지.

================================================== 44. COMPATIBILITY PHASE 2
==================================================

DEV-03에서 추가한 compatibility를 보존하세요.

특히:

- hyperlink
- internal links
- annotations
- bookmarks
- page labels
- common catalog structures

Crop/Resize가 이들을 다시 깨뜨리지 않도록 합니다.

새 unsupported reason이 필요하면
구체적인 internal reason code를 추가하세요.

generic “unsupported PDF”만 표시하는 방향으로 회귀하지 마세요.

================================================== 45. HISTORICAL REQUIREMENTS AUDIT
==================================================

DEV-00 ~ DEV-04 및 프로젝트 전체 문서를 대조하세요.

특히:

- local-only PDF processing
- own processing-server cost target ≈ 0
- no upload
- no account
- free core
- no forced watermark
- no rating/review popup
- no promotional popup
- ads never gate Core
- actual settings behavior
- Actual Print Size future requirement
- crash recovery future requirement
- forms appearance correctness
- signature safety
- Windows Setup.exe + Portable future distribution
- autostart OFF
- explicit file association opt-in
- broad PDF compatibility
- output reopen validation
- cross-viewer compatibility

누락된 문서 요구사항을 보완하세요.

================================================== 46. DOCUMENTATION
==================================================

업데이트:

- PROJECT_STATUS.md
- DEV_PROGRESS.md
- PROJECT_MASTER_SPEC.md 필요 시
- ARCHITECTURE.md
- RELEASE_CHECKLIST.md
- docs/REQUIREMENTS_COVERAGE.md
- docs/PDF_COMPATIBILITY.md
- README.md 필요 시

신규 권장:

- docs/PDF_PAGE_GEOMETRY.md
- docs/DEV_04_VALIDATION.md
- docs/PAGE_GEOMETRY_BENCHMARK.md

원본 DEV 요청도 저장:

docs/dev/DEV-04_REQUEST.md

================================================== 47. INTERRUPTION / RESUME
==================================================

사용량 제한으로 중단될 수 있습니다.

중단 전 DEV_PROGRESS.md에:

- branch
- HEAD
- remote SHA
- git status
- completed
- verified
- partial
- unimplemented
- failing tests
- blockers
- files being edited
- last successful tests/build
- exact next step

을 기록하세요.

가능하면 green checkpoint commit/push.

다음 세션에서 완료된 기능을 처음부터 다시 만들지 않도록
구체적으로 남기세요.

================================================== 48. AUTOMATIC GITHUB DELIVERY — DEV-04부터 필수
==================================================

DEV-04부터 GitHub delivery를 수동으로 사용자에게 맡기지 않습니다.

모든 DEV-04 DONE Criteria와 최종 검증이 성공했을 경우
다음 절차를 자동으로 수행하세요.

1. final source/docs commit 완료
2. working tree clean 확인
3. dev/dev-04-page-geometry 정상 push
4. local HEAD == remote branch SHA 확인
5. 동일한 head/base Pull Request 존재 여부 확인
6. 없으면 자동 PR 생성

PR:

head:
dev/dev-04-page-geometry

base:
main

권장 제목:

DEV-04: Production page geometry and blank-page editing

PR body에 반드시 포함:

- scope
- major implementation
- test counts
- build results
- native/offline results
- benchmark
- output validation
- compatibility changes
- security/privacy
- known limitations
- commit SHA

중복 PR 생성 금지.

================================================== 49. CONDITIONAL AUTOMATIC MERGE
==================================================

PR 생성 후 다음을 다시 확인하세요.

- DEV-04 DONE Criteria 모두 충족
- required local full gate PASS
- remote branch SHA가 예상 HEAD와 일치
- PR mergeable
- merge conflict 없음
- GitHub checks가 존재한다면 실패/pending 없음
- unresolved blocker 없음

조건이 모두 충족되면
사용자에게 merge 버튼을 누르라고 요청하지 말고
PR을 자동 merge하세요.

Merge 방식:

MERGE COMMIT

을 기본으로 사용하세요.

Squash/Rebase를 기본 사용하지 마세요.
DEV 문서에 기록한 source/final checkpoint SHA의 history를 보존합니다.

merge 시 expected head SHA를 사용하여
PR head가 중간에 바뀌었으면 merge가 실패하도록 하세요.

================================================== 50. AUTOMATIC MERGE SAFETY
==================================================

다음 경우 절대 자동 merge하지 마세요.

- test failure
- build failure
- GitHub check failure
- merge conflict
- unexpected remote change
- blocker
- incomplete DONE criteria
- security regression
- output validation failure
- local-only policy violation

branch protection을 우회하지 마세요.

force merge / force push 금지.

실패하면 정확한 이유를 보고하고
DEV-04를 DONE+MERGED라고 주장하지 마세요.

================================================== 51. POST-MERGE VERIFICATION
==================================================

자동 merge 성공 후:

- git fetch origin
- origin/main SHA 확인
- PR merged state 확인
- merge commit 확인
- DEV-04 head SHA가 merge history에 포함되었는지 확인

가능하면 local main도 fast-forward/update하여
다음 DEV가 최신 main에서 시작할 수 있도록 합니다.

DEV branch는 감사/history를 위해 기본적으로 자동 삭제하지 마세요.

================================================== 52. DEV-04 DONE CRITERIA
==================================================

모두 충족해야 합니다.

[ ] verified merged DEV-03 main base
[ ] Crop UI
[ ] Crop multi-page
[ ] visual crop
[ ] numeric crop
[ ] rotated crop correctness
[ ] non-zero-origin correctness
[ ] inherited Page Box correctness
[ ] Resize UI
[ ] standard page sizes
[ ] custom page size
[ ] mm/in/pt correctness
[ ] portrait/landscape
[ ] Fit-content mode
[ ] canvas-only mode
[ ] no rasterization fallback
[ ] annotation/link transforms
[ ] coordinate destination handling
[ ] blank page insertion
[ ] synthetic page architecture
[ ] before/after/start/end insertion
[ ] Undo/Redo
[ ] dirty-state
[ ] Web export
[ ] Desktop Save As
[ ] output reopen validation
[ ] independent parser/qpdf validation
[ ] Viewer regression
[ ] Page Management regression
[ ] Merge/Split regression
[ ] password regression
[ ] signed/form safety gates preserved
[ ] local-only audit
[ ] offline native PASS
[ ] cancellation
[ ] cleanup
[ ] performance benchmark
[ ] accessibility
[ ] responsive UI
[ ] JA/EN/KO
[ ] no rating/review/promotional popups
[ ] no automatic watermark
[ ] historical requirements audit
[ ] documentation complete
[ ] full tests PASS
[ ] builds PASS
[ ] no DEV-04 blocker
[ ] clean working tree
[ ] branch pushed
[ ] remote SHA verified
[ ] PR automatically created
[ ] PR validation complete
[ ] PR automatically merged when safe
[ ] main merge verified

================================================== 53. FINAL REPORT
==================================================

최종적으로 다음 형식으로 보고하세요.

1. DEV-04 Status
2. Starting Main SHA
3. Branch
4. Crop Features
5. Resize Features
6. Blank Page Features
7. Page Geometry Architecture
8. Page Box / Rotation / UserUnit Results
9. Annotation / Link Preservation
10. Web Results
11. Desktop Results
12. Offline Validation
13. Undo / Redo / Dirty State
14. Accessibility / i18n
15. Test Counts
16. Build Results
17. Performance
18. Output / Cross-viewer Validation
19. Security / Privacy / Local-only Audit
20. Compatibility Changes
21. Known Limitations
22. Unresolved Blockers
23. Source / Final Commit SHA
24. Remote Branch SHA
25. PR Number / URL
26. PR Checks
27. Merge Result
28. Final main SHA
29. Working Tree
30. DEV-05 Readiness

================================================== 54. FINAL QUALITY BAR
==================================================

DEV-04가 끝났을 때 사용자가 PDF의 페이지를:

- 자르고
- A4/Letter 등의 크기로 바꾸고
- 빈 페이지를 넣고
- Undo/Redo하고
- 저장하고
- 다시 열었을 때

예상한 그대로 보여야 합니다.

다른 PDF viewer에서도 정상이어야 합니다.

페이지 geometry가 조금이라도 애매하면
“대충 맞아 보임”으로 통과시키지 마세요.

특히 rotation, CropBox, MediaBox, annotation coordinates,
physical page units는 정확성이 중요합니다.

완료된 기존 기능을 재구현하지 마세요.
사용량이 부족하면 품질을 낮추지 말고 정확한 상태를 기록한 후 이어가세요.
