# DEV-03 original request

DEV-03 — Production Merge / Split Workflows + Common PDF Compatibility Expansion Phase 1

이번 작업은 DEV-02에서 완성된 비파괴 Page Management / Mutation / Local Export 기반 위에
실제 사용자가 일상적으로 사용하는 PDF 결합(Merge)과 분할(Split)을 Production 수준으로 구현하고,
DEV-02의 보수적인 preservation gate 때문에 일반적인 Office/Word 생성 PDF까지 쉽게 편집 불가가 되는 문제를
안전성을 유지하면서 단계적으로 개선하는 작업입니다.

이번 DEV에서도 시간이나 사용량 때문에 품질을 낮추지 마세요.

구현 → Self Review → Validator / Test → Regression → Integration
→ Cross-viewer Output Validation → Performance / Resource Check
→ Security / Privacy Audit → Documentation

까지 완료해야 DEV-03 DONE으로 처리합니다.

================================================== 0. 절대 원칙
==================================================

PDFNeko의 기본 원칙은 유지합니다.

- 사용자 PDF는 서버에 업로드하지 않는다.
- PDF 처리는 Web 또는 사용자의 로컬 Desktop에서 수행한다.
- 계정/로그인을 요구하지 않는다.
- 핵심 PDF 기능은 무료이고 인위적인 횟수 제한을 두지 않는다.
- Desktop 핵심 기능은 오프라인에서도 동작한다.
- 광고 / updater / network layer는 PDF core와 분리한다.
- PDF 데이터 / 파일명 / 메타데이터 / 썸네일이 광고·네트워크 모듈로 유출되지 않는다.
- 원본 파일을 기본적으로 직접 변경하지 않는다.
- 저장 결과가 검증되지 않았는데 성공했다고 표시하지 않는다.
- 일정이 늦어져도 품질을 낮추지 않는다.
- “지원하지 않음”을 남발하지 않는다.
- 지원 범위는 안전하게 계속 확대하되, 모르는 구조를 조용히 손상시키지 않는다.

PDFNeko의 장기 목표는 단순한 무료 Acrobat 대체재가 아니라:

“강력하지만 복잡하지 않고,
일반 사용자의 실제 PDF 작업에서는
기능·속도·편의성·프라이버시·신뢰성 면에서 더 좋은 도구”

입니다.

==================================================

1. DEV-02 완료 상태 검증
   \==================================================

DEV-02 완료 기준:

Branch:
dev/dev-02-page-management

Source commit:
3875a1be80815fd105209b3bf733732ad7797e3b

Final documentation commit / verified HEAD:
4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3

DEV-02 완료 상태:

- single / multi / range page selection
- reorder
- delete
- rotate
- duplicate
- extraction
- bounded Undo / Redo
- dirty-state protection
- Web local export
- Desktop native Save As
- offline native validation
- JA / EN / KO
- TypeScript 110 PASS
- Rust 9 PASS
- Browser 18 PASS
- Web/Desktop/Tauri build PASS
- 1,000 lightweight pages editing-ready ~852ms
- export ~1.13s
- working tree clean
- remote SHA matched
- main unchanged

작업 시작 전 반드시:

1. git status
2. git diff
3. git log --oneline --decorate -n 30
4. current branch / HEAD
5. origin/dev/dev-02-page-management SHA
6. PROJECT_STATUS.md
7. DEV_PROGRESS.md
8. PROJECT_MASTER_SPEC.md
9. ARCHITECTURE.md
10. AGENTS.md
11. RELEASE_CHECKLIST.md
12. docs/PDF_PAGE_MANAGEMENT.md
13. docs/PDF_MUTATION_ARCHITECTURE.md
14. docs/DEV_02_VALIDATION.md
15. docs/PAGE_MANAGEMENT_BENCHMARK.md
16. docs/PDFNEKO_FOLLOWUP.md
17. docs/REQUIREMENTS_COVERAGE.md

를 읽고 실제 저장소 상태와 일치하는지 확인하세요.

DEV-03는 검증된 DEV-02 HEAD에서 시작하세요.

권장 branch:

dev/dev-03-merge-split

오래된 main에서 시작하지 마세요.
main/history rewrite 또는 force push 금지.

================================================== 2. Baseline Regression
==================================================

새 구현 전에 DEV-02 baseline을 검증하세요.

최소:

- frozen install
- format
- lint
- boundary checks
- strict types
- TypeScript tests
- Rust tests
- Browser tests
- Web production build
- Desktop frontend build
- Tauri native build

그리고 기능 regression:

- PDF open
- password PDF
- navigation / zoom
- virtualization
- selection
- reorder
- delete
- rotate
- duplicate
- extraction
- Undo / Redo
- dirty-state protection
- Web export
- Desktop Save As
- Worker/resource cleanup

기존 기능이 깨진 상태에서 DEV-03를 진행하지 마세요.

================================================== 3. DEV-03 핵심 목표
==================================================

이번 DEV의 필수 Production 범위:

A. Multiple Source PDF Intake
B. Production Merge Workflow
C. Production Split Workflow
D. Merge/Split Preview
E. Cross-document Page Model
F. Local Web Export
G. Native Desktop Save As
H. Progress / Cancellation
I. Output Validation
J. Filename Strategy
K. Common PDF Compatibility Expansion Phase 1
L. Performance / Memory / Resource Validation
M. PDFNeko Zero-learning-curve UX
N. Historical Requirements Audit

Merge/Split이 단순 helper function으로만 존재해서는 안 됩니다.

사용자가 실제 Web / Desktop UI에서
설명서를 읽지 않고 작업을 끝낼 수 있어야 합니다.

================================================== 4. Cross-document Architecture
==================================================

현재 single-document PageEditor / mutation 구조를 망가뜨리지 말고
여러 source PDF를 다룰 수 있는 명확한 abstraction을 설계하세요.

예시 개념:

PdfSourceDocument
PdfSourceRegistry
MergePlan
SplitPlan
LogicalOutputDocument
PdfCompositionEngine

실제 이름은 repository architecture에 맞게 결정하세요.

각 logical page는 최소한:

- source document identity
- original source page index
- additional rotation
- stable instance ID

를 안전하게 추적할 수 있어야 합니다.

UI component가:

- raw bytes
- pdf-lib
- filesystem
- Worker implementation

에 직접 의존하지 않게 하세요.

Web / Desktop / future native Rust engine이 동일한 논리 workflow를 사용할 수 있어야 합니다.

================================================== 5. Multiple PDF Intake
==================================================

Merge에서는 여러 PDF를 한 번에 선택할 수 있어야 합니다.

지원:

- file picker multiple selection
- drag & drop multiple files
- 추가 파일 더 넣기
- 파일 제거
- 파일 단위 순서 변경
- 파일 내 페이지 preview
- duplicate source file handling

Desktop에서도 native multiple-file open flow를 제공하세요.

파일 선택 순서와 UI 표시 순서가 예측 가능해야 합니다.

OS/file picker가 순서를 보장하지 않는 경우
그 정책을 명확하게 정의하세요.

================================================== 6. Production Merge Workflow
==================================================

사용자가 여러 PDF를 하나의 PDF로 결합할 수 있어야 합니다.

기본 UX 예:

PDF 결합

3개 파일 · 총 47페이지

[report.pdf] 12 pages
[invoice.pdf] 5 pages
[appendix.pdf] 30 pages

드래그하여 파일 또는 페이지 순서를 변경하세요.

[ + 파일 추가 ]

                 [ PDF 결합 ]

사용자는 기본적으로
파일을 넣고 → 순서 확인 → 결합
만 하면 끝나야 합니다.

필수:

- entire document merge
- source file reorder
- page-level reorder across documents
- source file remove
- individual page remove
- preview
- total page count
- source count
- output filename
- progress
- cancel
- output validation
- local save/download

Merge 도중 원본 파일은 변경하지 마세요.

================================================== 7. Merge Page-level Editing
==================================================

Merge workspace에서는 필요하면:

- source A page 1
- source B page 3
- source A page 5

같은 순서도 만들 수 있어야 합니다.

즉 단순한 byte concatenation이 아니라
기존 logical page model을 활용한 실제 document composition이어야 합니다.

단, 너무 복잡한 UI를 기본 화면에 노출하지 마세요.

기본은 “문서 단위 순서 변경”.

페이지 세부 편집은 사용자가 펼쳤을 때만 보여주는
progressive disclosure를 우선하세요.

================================================== 8. Production Split Workflow
==================================================

Split은 하나의 PDF를 여러 PDF로 나눌 수 있어야 합니다.

최소 지원 방식:

1. 직접 페이지 범위 지정
2. 페이지마다 분할
3. N페이지마다 분할
4. 선택한 페이지 추출
5. 사용자 정의 여러 범위

예:

1-3
4-7
8-12

또는:

1-3, 7, 10-15

입력 parsing은 엄격하고 명확해야 합니다.

잘못된 입력:

1--3
0
9999
5-3

등을 silent correction하지 말고
즉시 명확한 feedback을 제공하세요.

================================================== 9. Split Presets
==================================================

처음 사용하는 사람을 위해 preset을 제공합니다.

예:

[ 원하는 범위로 나누기 ]
[ 한 페이지씩 나누기 ]
[ 5페이지마다 나누기 ]

고급 사용자만 직접 범위를 입력하도록
단계적으로 노출하세요.

================================================== 10. Split Preview
==================================================

내보내기 전에 결과를 이해할 수 있어야 합니다.

예:

출력 1
pages 1–3
→ report-001.pdf

출력 2
pages 4–7
→ report-002.pdf

출력 3
pages 8–12
→ report-003.pdf

페이지 수와 예상 파일 수를 즉시 표시하세요.

수백/수천 개 출력이 생성될 경우
사용자가 실수로 수천 개 파일을 생성하지 않도록 warning을 제공하세요.

================================================== 11. Multi-output Web Behavior
==================================================

Web에서 Split 결과가 여러 개일 경우
UX를 명확하게 정의하세요.

가능한 방식:

- 개별 다운로드
- 모두 다운로드
- 필요하다면 로컬에서 ZIP 생성

ZIP이 필요하다면:

- 외부 서버 사용 금지
- local generation
- cancellation
- memory limits

를 구현하세요.

새 dependency가 필요하면:

- license
- maintenance
- security
- memory usage

를 검토하세요.

사용자가 1,000개의 파일 다운로드 허용 prompt를 받아야 하는 식의
불편한 UX를 피하세요.

================================================== 12. Desktop Multi-output Save
==================================================

Desktop Split은 여러 output을 안전하게 저장할 수 있어야 합니다.

권장 UX:

[ 저장할 폴더 선택 ]

report-001.pdf
report-002.pdf
report-003.pdf

Desktop native layer에서:

- path traversal 방지
- filename sanitization
- collision prevention
- partial failure behavior
- atomicity 가능한 범위
- temp file cleanup

를 검토하세요.

기존 파일을 조용히 덮어쓰지 마세요.

================================================== 13. Merge/Split Filename Strategy
==================================================

예:

Merge:
document-merged.pdf

Split:
document-001.pdf
document-002.pdf

Range:
document-pages-1-5.pdf

한국어/일본어/Unicode 파일명 지원.

다음도 테스트:

- emoji
- combining characters
- very long filename
- reserved Windows filename
- invalid filesystem characters
- trailing dot/space
- duplicate destination name

Windows/macOS/Linux 차이를 abstraction 하세요.

================================================== 14. Progress / Cancellation
==================================================

Merge/Split은 긴 작업이 될 수 있습니다.

사용자에게:

- 현재 단계
- 처리된 페이지
- 전체 페이지
- 출력 파일 수
- progress
- cancel

을 보여주세요.

예:

PDF 결합 중

142 / 820 pages
████████████████░░ 71%

[ 취소 ]

cancel 시:

- Worker 종료
- output buffer 해제
- partial native files cleanup
- stale temp resource cleanup

를 검증하세요.

================================================== 15. Output Validation — 성공 표시 전 필수
==================================================

PDFNeko는:

“파일을 만들었으므로 성공”

으로 처리하지 않습니다.

Merge/Split 완료 전에 최소:

- output reparsing
- page count
- page order
- page dimensions
- rotation
- content existence

을 검증하세요.

가능한 경우 독립 parser / renderer를 이용해
재열기 검증도 수행하세요.

특히:

Merge:
A1 A2 B1 C1
→ 실제 output 순서 검사

Split:
범위 10–20
→ 정확히 11페이지인지 검사

저장 결과 검증 실패 시
파일을 성공으로 표시하지 마세요.

================================================== 16. Cross-viewer Compatibility Validation
==================================================

PDFNeko 내부에서만 제대로 보이는 파일을
성공적인 output으로 인정하지 않는 방향을 유지하세요.

자동화 가능한 범위에서:

- PDF.js
- pdf-lib parser
- qpdf
- 기타 이미 repository에서 안전하게 사용 가능한 독립 도구

중 둘 이상을 활용해 검증하세요.

외부 viewer 자동화가 불가능하면
릴리스 체크리스트에 수동 interoperability matrix를 남기세요.

================================================== 17. Common PDF Compatibility Expansion Phase 1
==================================================

DEV-02에서는 안전을 위해 많은 PDF 구조를 read-only로 막았습니다.

이 정책은 초기 안전장치였으며
장기적으로 그대로 유지하지 않습니다.

DEV-03부터 일반 PDF 호환 범위를 단계적으로 확대하세요.

중요:
무조건 허용하지 말고
각 구조를 안전하게 보존 / remap할 수 있는 경우에만 지원하세요.

================================================== 18. 일반 Office / Word PDF 우선
==================================================

특히 아래와 같은 흔한 PDF가
단순 링크나 일반 catalog 구조 때문에 불필요하게 편집 불가가 되지 않도록 개선하세요.

- Microsoft Word → PDF
- Excel → PDF
- PowerPoint → PDF
- Browser Print → PDF
- macOS/Windows Print to PDF
- 일반 Office 문서

synthetic fixture 또는 합법적으로 생성한 fixture를 통해
실제 구조를 재현하세요.

================================================== 19. Annotation / Link Compatibility
==================================================

DEV-02에서는 non-empty Annots가 있으면 전체 편집을 차단했습니다.

이번 DEV에서 최소한
일반적인 page-local annotation 중 안전하게 보존 가능한 것부터 지원하세요.

우선 검토:

- URI hyperlink
- internal page link
- text annotation
- highlight
- underline
- strikeout
- simple free-text

Merge/Split/Reorder 시:

- annotation page ownership
- rectangle
- appearance
- internal destination
- page reference

를 올바르게 유지 / remap하세요.

지원하지 못하는 annotation subtype은
정확한 capability reason으로 거부하세요.

하나의 지원하지 않는 subtype 때문에
관련 없는 PDF 구조까지 전부 불투명하게 거부하는 방식은 개선하세요.

================================================== 20. Internal Link Remapping
==================================================

페이지 링크가:

page 2 → page 20

을 가리키고 있을 때:

- reorder
- merge
- split

후 목적지가 바뀌면
링크 destination을 올바르게 remap해야 합니다.

Split으로 목적 페이지가 다른 output으로 빠지는 경우
정책을 명확히 정의하세요.

가능한 선택:

- 해당 link 제거
- 명확한 warning
- safe fallback

조용히 잘못된 페이지를 가리키게 하면 안 됩니다.

================================================== 21. Common Catalog Structures
==================================================

현재 allowlist가 너무 좁아 일반 PDF가 거부될 수 있습니다.

다음 구조를 하나씩 조사하고
안전하게 그대로 보존 가능한 것은 허용하세요.

예:

- ViewerPreferences
- PageLayout
- PageMode
- Names
- Dests
- PageLabels
- OutputIntents
- MarkInfo
- Metadata
- Lang
- Version

각 key를 단순 allowlist에 추가하는 것이 아니라:

- page reference 존재 여부
- merge/split 시 remap 필요 여부
- cross-document collision
- unsupported action

을 검토하세요.

================================================== 22. Bookmark / Outline Phase 1
==================================================

일반 outline/bookmark를 무조건 거부하지 않는 방향을 시작하세요.

가능한 경우:

- 같은 output에 남는 destination remap
- merge 시 source outline hierarchy 유지
- source filename/title를 merge root로 사용하는 방식 검토
- split 시 output에 포함되는 bookmark만 유지

를 구현하세요.

다만 매우 복잡하거나 비표준 outline 구조는
정확히 감지해 안전하게 fallback 하세요.

================================================== 23. Page Labels
==================================================

Roman numeral / prefix / custom page label이 있는 PDF를 검토하세요.

Merge/Split 후:

- label 유지
- 충돌
- range remap

정책을 구현하거나,
안전하지 않다면 사용자에게 정확히 설명하세요.

================================================== 24. Forms / AcroForm
==================================================

복잡한 양식 전체 지원을
대충 구현하지 마세요.

하지만 이번 DEV에서 최소:

- AcroForm 존재 탐지
- simple vs complex capability classification
- field/page/widget relationship 분석
- merge/split 시 field-name collision 위험
- appearance stream 상태

를 명확히 파악하고 문서화하세요.

안전하게 지원 가능한 “단순 양식” 범위가 충분히 명확하다면
DEV-03에서 일부 지원해도 됩니다.

그렇지 않다면
DEV-04+의 명확한 compatibility work item으로 기록하세요.

양식 값을 조용히 잃거나
focus 상태에서만 보이는 잘못된 appearance를 생성하는 것은 절대 금지합니다.

================================================== 25. Digital Signature Safety
==================================================

전자서명된 PDF를
일반 PDF처럼 다시 저장해서 서명을 몰래 무효화하지 마세요.

최소:

- signature field detection
- signed byte range detection 가능한 범위
- modification warning
- certification restrictions 탐지 기반

을 준비하세요.

이번 DEV에서 완전한 서명 workflow를 구현할 필요는 없지만:

“서명된 PDF를 수정하면 서명이 무효화될 수 있음”

을 시스템이 인지할 수 있는 architecture를 만들거나
정확한 후속 requirement로 남기세요.

================================================== 26. Capability Reason 개선
==================================================

DEV-02의 generic:

“주석, 링크, 양식, 북마크 등…”

만 보여주는 방식은 개발/호환성 개선에 부족합니다.

internal capability result를 세분화하세요.

예:

unsupported:

- annotation: RichMedia
- catalog: AcroForm
- outline-action: JavaScript
- certified-signature
- XFA

사용자에게는 너무 기술적이지 않은 문구를 보여주되,
internal diagnostic / test에서는 정확한 reason code를 유지하세요.

민감한 문서 내용은 log하지 마세요.

================================================== 27. Merge Mixed Compatibility
==================================================

Merge에서:

A.pdf = safe
B.pdf = unsupported structure
C.pdf = safe

인 경우 전체 작업이 어떻게 동작할지 명확해야 합니다.

기본적으로:

“B.pdf 때문에 결과가 손상될 수 있음”

이라면 실행 전에 정확히 알려주세요.

가능하면 B의 지원되지 않는 기능만 안전하게 보존하여
전체 merge를 허용하도록 계속 compatibility를 확대하세요.

silent dropping 금지.

================================================== 28. Password / Encryption
==================================================

기존 password viewer flow를 유지하세요.

여러 source merge 시
각 PDF가 서로 다른 password를 가질 수 있습니다.

UX 예:

invoice.pdf
비밀번호 필요
[ 입력 ]

report.pdf
열림

각 문서별 password state를 분리하세요.

password:

- log 금지
- persistent storage 금지
- network 금지

현재 mutation backend가 암호화 PDF export를 지원하지 않는다면
정확하게 capability 제한을 표시하세요.

향후 지원 확대가 가능하도록 architecture를 막지 마세요.

================================================== 29. Merge Metadata Policy
==================================================

여러 PDF를 합치면 metadata 충돌이 발생합니다.

정책을 명확히 하세요.

기본 output metadata는
사용자가 예측 가능한 방식이어야 합니다.

예:

Title:
첫 source title을 그대로 쓰지 않고
output filename 기반 또는 명시적인 policy

Author:
함부로 합성하지 않음

CreationDate / ModDate:
정책 정의

XMP:
지원 범위 명확화

개인정보를 새로 만들어 넣지 마세요.

================================================== 30. PDFNeko UX — 한눈에 사용
==================================================

Merge/Split은 경쟁 서비스에서 흔히 복잡해지는 기능입니다.

PDFNeko에서는 설명서 없이 바로 이해되어야 합니다.

Merge:

1. 파일 넣기
2. 순서 확인
3. 결합

Split:

1. 파일 넣기
2. 나누는 방식 선택
3. 결과 미리보기
4. 분할

핵심 action은 항상 하나가 가장 강하게 보여야 합니다.

아이콘만 사용하지 말고 text label을 사용하세요.

================================================== 31. Context-aware Home Flow
==================================================

가능하면 기존 Viewer 중심 초기 flow를
DEV-03 범위에서 자연스럽게 개선하세요.

예:

한 PDF:
[ 편집 ] [ 분할 ] [ 압축(향후) ] ...

여러 PDF:
[ 결합 ]
[ 일괄 작업(향후) ]

단 아직 구현되지 않은 기능은
작동하는 것처럼 보이는 버튼을 만들지 마세요.

fake feature / dead button 금지.

================================================== 32. No-learning-curve UX
==================================================

사용자가:

“이걸 어떻게 쓰지?”

라고 생각하게 만드는 UI는 실패로 봅니다.

필수:

- obvious drop zone
- obvious file picker
- clear source ordering
- clear selection
- clear primary action
- clear progress
- clear cancel
- clear completion
- clear download/save result

고급 옵션은 progressive disclosure.

================================================== 33. 반복 작업 마찰 최소화
==================================================

PDF를 자주 열고 닫는 업무 사용자를 고려하세요.

불필요한:

- welcome modal
- tutorial modal
- promotional modal
- share app modal
- review/rating request
- login request

를 띄우지 마세요.

“평가해 주세요”
“별점 주세요”
“친구에게 공유하세요”

같은 팝업은 PDFNeko에서 금지합니다.

================================================== 34. Notification / Popup Policy
==================================================

생산성 작업을 방해하는 팝업은 금지합니다.

허용되는 modal은 예:

- destructive confirmation
- unsaved changes
- password
- security/signature warning
- actual error requiring action

정도로 제한하세요.

광고는 future 별도 고정 영역이며
작업 도중 modal로 표시하지 않습니다.

================================================== 35. Viewer Zoom Regression / Future Actual Size
==================================================

이번 DEV 주목적은 Merge/Split이지만
기존 zoom regression을 유지하세요.

향후 반드시 지원할 요구사항:

- Fit Page
- Fit Width
- 100%
- Actual Print Size
- custom default zoom
- remembered preference

현재 DEV-03에서 architecture 또는 설정 기반을 자연스럽게 추가할 수 있다면 가능하지만,
Merge/Split 범위를 희생하면서 무리하게 구현하지 마세요.

설정 UI만 있고 실제 동작하지 않는 기능은 금지합니다.

================================================== 36. Auto-start / File Association Policy
==================================================

이번 DEV에서 설치 프로그램을 만들지 않습니다.

하지만 향후 Desktop 원칙은 유지합니다.

- OS startup 자동 실행 기본 OFF
- explicit opt-in만 허용
- PDF default app 변경은 사용자 명시적 선택
- uninstall 후 잘못된 association을 남기지 않음
- promotional startup behavior 금지

architecture/docs에서 이 원칙을 훼손하지 마세요.

================================================== 37. Future Windows Distribution
==================================================

이번 DEV에서 배포 구현은 하지 않습니다.

향후 Windows 제공 방식:

Primary:
PDFNeko-Setup.exe

Optional:
Portable build

설치형:

- updater
- optional file association
- OS integration

Portable:

- 설치 없이 실행
- registry/startup 흔적 최소화

가 가능한 architecture를 유지하세요.

================================================== 38. Accessibility
==================================================

Merge/Split 모두 keyboard만으로 사용할 수 있어야 합니다.

필수:

- logical tab order
- visible focus
- buttons with accessible names
- source reorder keyboard alternative
- remove action accessible label
- progress announcements
- modal focus trapping
- error association
- reduced motion
- high contrast

drag & drop이 유일한 조작 방법이면 안 됩니다.

================================================== 39. Responsive Web
==================================================

좁은 화면에서도:

- 파일명
- 순서
- primary action
- progress

가 깨지지 않아야 합니다.

Mobile 앱은 아직 만들지 않지만
Web responsive layout은 유지합니다.

수백 개 page thumbnail을 모바일 DOM에 전부 생성하지 마세요.

================================================== 40. Performance
==================================================

Merge/Split은 여러 document를 다루므로
DEV-02보다 더 신중한 resource control이 필요합니다.

유지:

- bounded concurrency
- Worker isolation
- cancellation
- virtualization
- no unnecessary source duplication
- prompt release of source buffers
- output buffer release
- stale object URL revoke
- bounded preview rendering

================================================== 41. Stress / Benchmark
==================================================

최소 테스트:

Merge:

- 2 files
- 10 files
- 50 lightweight files
- total 100 pages
- total 500 pages
- total 1,000 pages

Split:

- 100 pages
- 500 pages
- 1,000 lightweight pages
- one-page-each output stress
- N-page ranges
- arbitrary ranges

측정:

- intake ready time
- preview ready time
- interaction latency
- export time
- peak memory approximation
- cleanup after close/cancel

수치는 hardware-specific임을 문서화하세요.

================================================== 42. Resource Limits
==================================================

DEV-02의:

Viewer 512 MiB
Mutation input 64 MiB
Output 128 MiB
20,000 pages
120s

정책을 이유 없이 제거하지 마세요.

다중 source에서는 aggregate limit이 별도로 필요할 수 있습니다.

실제 memory model을 검토해서
합리적인 aggregate policy를 정의하세요.

무조건 64 MiB × 파일 수를 허용해서
브라우저 메모리를 폭발시키지 마세요.

Web과 Desktop policy를 분리할 수 있는 구조로 만드세요.

================================================== 43. Large-file Desktop Direction
==================================================

현재 pdf-lib whole-buffer parser 한계 때문에
GB-scale production merge가 불가능할 수 있습니다.

그 한계를 숨기지 마세요.

향후 Rust/native streaming engine이 들어갈 때
UI/plan layer를 재사용할 수 있도록 분리하세요.

Web에서 한계를 넘으면:

“Desktop 권장”

architecture는 유지하되
아직 fake download URL을 만들지 마세요.

================================================== 44. Security
==================================================

PDF는 untrusted input입니다.

검토:

- malformed xref
- recursive objects
- huge object count
- decompression bombs
- unsafe action
- JavaScript action
- embedded files
- launch action
- URI
- path handling
- filename traversal
- invalid Unicode
- resource exhaustion

PDF action을 실행하지 마세요.

Merge/Split한다고 embedded JavaScript를 실행하면 안 됩니다.

================================================== 45. Embedded Files / Attachments
==================================================

PDF 내부 첨부파일이 존재할 수 있습니다.

Merge/Split 시:

- preserve?
- remove?
- collision?

정책을 명확히 정하세요.

모르면 조용히 삭제하지 마세요.

지원하지 못하면 capability reason을 남기세요.

================================================== 46. Test Fixtures
==================================================

기존 fixture를 유지하고 확장하세요.

최소:

- 1-page
- 12-page
- 100-page
- 500-page
- 1,000-page
- mixed sizes
- rotations
- Unicode
- Word-like hyperlinks
- internal links
- annotations
- outlines
- page labels
- metadata
- password
- encrypted
- simple AcroForm
- complex AcroForm marker
- signature field
- XFA marker 가능 시
- malformed
- unusual catalog keys

Office-like fixture는 직접 생성 가능한 문서 구조를 사용하세요.

저작권 있는 실제 문서를 repository에 넣지 마세요.

================================================== 47. Unit Tests
==================================================

최소:

- cross-source page IDs
- document reorder
- page reorder across source
- remove source
- duplicate source input
- merge plan generation
- split range parser
- invalid ranges
- overlap policy
- every-N split
- per-page split
- custom split
- filename generation
- filename collision
- metadata policy
- annotation capability
- link remap
- bookmark remap
- page labels
- capability reasons
- cancellation
- cleanup

================================================== 48. Integration Tests
==================================================

Merge:

A.pdf + B.pdf + C.pdf
→ reorder sources
→ reorder some pages
→ merge
→ reopen
→ verify exact page order/count/rotation/content

Split:

100-page PDF
→ ranges
→ export
→ reopen every result
→ verify exact source-page mapping

================================================== 49. Realistic Office PDF Regression
==================================================

직접 생성한 Word-like PDF fixture에서:

- hyperlink
- metadata
- common catalog structures

가 있어도
안전하게 지원 가능한 경우 Merge/Split이 가능해야 합니다.

DEV-02에서 단순 generic unsupported로 막혔던 사례를
최소 하나 이상 fixture로 재현하고,
DEV-03에서 개선되었다는 regression test를 추가하세요.

================================================== 50. Browser / E2E
==================================================

최소:

Merge:

- multiple picker
- multi drag/drop
- source reorder
- remove source
- page-level reorder
- merge
- download
- reopen validation
- cancel

Split:

- open
- preset selection
- custom range
- preview
- export
- multi-output download/ZIP
- cancel
- error flow

공통:

- keyboard
- accessibility
- narrow layout
- password source
- unsupported capability message

================================================== 51. Desktop Native Validation
==================================================

가능한 실제 Linux Desktop environment에서:

- multiple native picker
- merge
- native Save As
- split
- output folder selection
- multiple file write
- reopen
- qpdf / parser validation
- offline
- cleanup
- cancel
- no original overwrite

를 검증하세요.

Windows/macOS 실제 검증이 현재 환경에서 불가능하다면
release matrix로 정확히 기록하세요.

================================================== 52. Offline
==================================================

Desktop에서 외부 네트워크를 차단한 상태에서도:

- multiple PDF open
- merge
- split
- save
- reopen

가 정상 동작해야 합니다.

network/ad/updater failure가 PDF workflow를 block하면 안 됩니다.

================================================== 53. i18n
==================================================

최소:

- Japanese
- English
- Korean

추가 문자열:

- Merge PDF
- Split PDF
- Add files
- Remove
- Reorder
- Total pages
- Split method
- Range
- Every N pages
- One file per page
- Output preview
- Save folder
- Download all
- Invalid range
- Unsupported structure reason
- Signature warning

component에 hardcode하지 마세요.

문구는 짧고 명확하게.

================================================== 54. SEO / Tool Pages Foundation
==================================================

이번 DEV부터 실제 기능 페이지 foundation도 자연스럽게 준비할 수 있습니다.

향후 Production URL 예:

/en/pdf/merge
/ja/pdf/merge
/ko/pdf/merge

/en/pdf/split
/ja/pdf/split
/ko/pdf/split

Production에서만 indexable.

Dev/preview:
noindex

아직 실제 pdfneko.com production launch는 하지 마세요.

metadata foundation:

- localized title
- description
- canonical
- hreflang

이 architecture와 충돌하지 않게 하세요.

실제 sitemap/Search Console은 후속 release 단계.

================================================== 55. No Fake Marketing
==================================================

아직 구현되지 않은 기능을:

“지원”

한다고 표시하지 마세요.

Beta 기능이면 Beta라고 표시.

안전하게 보존하지 못하는 구조는
지원한다고 주장하지 마세요.

================================================== 56. Crash / Recovery Direction
==================================================

이번 DEV에서 전체 crash recovery 시스템을 구현할 필요는 없습니다.

하지만 여러 파일을 긴 시간 편집하는 Merge workspace를 고려하여:

- logical merge plan serialization 가능성
- local-only recovery architecture

를 검토하세요.

향후 비정상 종료 후:

“작업을 복구할까요?”

를 서버 없이 제공할 수 있는 구조를 막지 마세요.

================================================== 57. Historical Requirements Coverage Audit
==================================================

DEV-00 / DEV-01 / DEV-02 / DEV-03와
모든 프로젝트 문서를 다시 대조하세요.

특히 최근 확정된 제품 원칙:

- 설명서 없이 한눈에 사용
- professional 90% / subtle cat 10%
- rating/review popup 절대 금지
- share/promotional modal 금지
- auto-start default OFF
- settings must actually work
- Actual Print Size 향후 요구
- 저장 후 reopen 검증
- 외부 호환성
- 편집 가능 PDF 범위 지속 확대
- 공식 양식 신뢰성
- no silent corruption
- Windows installer + Portable 미래 배포
- 로컬 전자서명 미래 계획
- Acrobat 이상을 목표로 하는 실사용 품질

을 REQUIREMENTS_COVERAGE.md에 반영하세요.

누락된 요구사항이 이번 DEV 범위에서 안전하게 해결 가능하면 수정하고,
큰 후속 작업은 PROJECT_STATUS.md에 구체적으로 기록하세요.

================================================== 58. Explicitly Out of Scope
==================================================

이번 DEV의 주목적을 흐리지 않기 위해
다음을 본격 구현하지 마세요.

- Compression
- OCR
- searchable PDF
- PDF → Word
- PDF → Excel
- PDF → PowerPoint
- existing PDF text editing
- image object editor
- watermark
- page numbering
- full annotation editor
- full AcroForm editor
- electronic signature workflow
- cloud signing / tracking / reminders
- ads SDK
- Playwire
- updater execution
- installer
- portable build packaging
- mobile apps
- macOS release

다만 future architecture를 막지 마세요.

================================================== 59. Documentation
==================================================

업데이트:

- PROJECT_STATUS.md
- DEV_PROGRESS.md
- PROJECT_MASTER_SPEC.md 필요한 경우
- ARCHITECTURE.md
- RELEASE_CHECKLIST.md
- docs/REQUIREMENTS_COVERAGE.md
- README.md 필요한 경우

신규 권장:

- docs/PDF_MERGE_SPLIT.md
- docs/PDF_COMPOSITION_ARCHITECTURE.md
- docs/PDF_COMPATIBILITY.md
- docs/DEV_03_VALIDATION.md
- docs/MERGE_SPLIT_BENCHMARK.md

PDF_COMPATIBILITY.md에는:

- supported
- preserved
- remapped
- view-only
- unsupported
- future

를 구조별로 기록하세요.

================================================== 60. Interruption / Resume Protocol
==================================================

사용량 제한으로 다시 끊길 수 있습니다.

중단 전 반드시 DEV_PROGRESS.md에:

- branch
- HEAD
- git status
- completed
- verified
- partial
- not implemented
- failures
- current files
- last successful tests
- next exact step

을 기록하세요.

가능하면 기능 단위 green checkpoint를 commit하세요.

다음 재개 시 완료 항목을 처음부터 재구현하지 않게
구체적으로 남기세요.

================================================== 61. Git
==================================================

논리적 checkpoint마다 commit.

완료 전:

- final full gate
- staged diff review
- generated artifacts review
- secret scan
- large accidental files check

수행.

완료 시:

- working tree clean
- normal push
- local HEAD == remote SHA

확인.

main 수정 / force push 금지.

================================================== 62. DEV-03 DONE Criteria
==================================================

모두 충족해야 DONE입니다.

[ ] verified DEV-02 base
[ ] multiple PDF intake
[ ] Merge production UI
[ ] Merge document reorder
[ ] Merge page-level reorder
[ ] Merge remove/add sources
[ ] Merge local export
[ ] exact output validation
[ ] Split production UI
[ ] range split
[ ] per-page split
[ ] every-N split
[ ] multiple custom ranges
[ ] Split output preview
[ ] safe multi-output Web handling
[ ] native multi-output handling
[ ] cancellation
[ ] progress
[ ] filename/collision handling
[ ] source originals protected
[ ] Web/Desktop parity
[ ] offline Desktop PASS
[ ] common Word/Office PDF compatibility improved
[ ] common hyperlinks supported or safely reasoned
[ ] internal link remap policy implemented
[ ] common catalog compatibility expanded
[ ] outline/bookmark Phase 1 addressed
[ ] page label policy addressed
[ ] forms capability classified
[ ] digital-signature safety detection/planning
[ ] detailed compatibility reason codes
[ ] password regression
[ ] Viewer regression
[ ] Page Management regression
[ ] Worker/resource cleanup
[ ] 100/500/1000-page stress
[ ] multi-document stress
[ ] cross-viewer validation
[ ] security/privacy audit
[ ] accessibility
[ ] responsive Web
[ ] JA/EN/KO
[ ] PDFNeko UX principles preserved
[ ] no review/rating/promotional popup
[ ] historical requirement coverage audit
[ ] docs updated
[ ] PROJECT_STATUS updated
[ ] DEV_PROGRESS updated
[ ] tests PASS
[ ] builds PASS
[ ] benchmark PASS
[ ] no unresolved DEV-03 blocker
[ ] clean Git
[ ] commit/push
[ ] remote SHA verified

================================================== 63. Final Report
==================================================

완료 후 다음 형식으로 보고하세요.

1. DEV-03 Status
2. Base / Branch
3. Merge Features
4. Split Features
5. Composition Architecture
6. Web Behavior
7. Desktop Behavior
8. Offline Validation
9. Compatibility Expansion
10. Word / Office PDF Results
11. Annotation / Link Results
12. Bookmark / Page Label Results
13. Forms / Signature Safety Status
14. UX Changes
15. Accessibility
16. Test Counts
17. Build Results
18. Performance / Benchmark
19. Output / Cross-viewer Validation
20. Security / Privacy
21. Important Files / Docs
22. Known Limitations
23. Unresolved Blockers
24. Commit Hashes
25. Push / Remote SHA
26. Working Tree
27. DEV-04 Readiness

Known limitations은 숨기지 마세요.

================================================== 64. 최종 품질 기준
==================================================

DEV-03가 끝났을 때 사용자는:

Merge:
파일 여러 개 넣기
→ 순서 확인
→ PDF 결합
→ 저장

Split:
PDF 넣기
→ 나누는 방법 선택
→ 결과 확인
→ 저장

만 알면 사용할 수 있어야 합니다.

그리고 결과 PDF는:

- 원본을 손상시키지 않고
- 페이지 순서가 정확하고
- 링크/구조를 가능한 한 보존하고
- 다른 PDF viewer에서도 정상적으로 열리며
- 저장 결과를 실제로 재검증한 뒤
- 사용자에게 성공이라고 표시

해야 합니다.

“대충 작동”은 완료가 아닙니다.

시간이나 사용량이 부족하면 품질을 낮추지 말고
정확한 상태를 문서화한 뒤 다음 세션에서 이어가세요.
