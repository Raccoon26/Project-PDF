# DEV-01 — Production PDF Viewer Foundation, Local File Pipeline, Virtualized Rendering & Performance Baseline

DEV-00에서 구축하고 검증한 PDF Platform foundation 위에,
실제 PDF 기능의 첫 Production 단계인 PDF Viewer를 구현해 주세요.

이번 DEV는 단순한 데모 Viewer가 아니라,
향후 다음 기능 전체가 의존하게 될 Production Viewer 기반을 구축하는 작업입니다.

- Page Management
- Merge / Split
- Editing
- OCR
- Compression
- Conversion
- Large-file Desktop processing
- Batch processing

이번 작업에는 고정 시간 제한을 두지 않습니다.

정확성, 성능, 안정성, 유지보수성, 테스트 품질을 우선하며,
아래 완료 조건을 모두 만족할 때까지 작업하세요.

이번 DEV에서는 PDF 내용을 실제로 변경하는:

- Merge
- Split
- Delete
- Reorder
- OCR
- Annotation editing
- Text editing

등은 구현하지 않습니다.

Viewer와 Local File Pipeline에 집중합니다.

================================================== 0. DEV-00 HANDOFF — 반드시 먼저 확인
==================================================

DEV-00은 이미 완료되어 있으며 다음 상태입니다.

Repository architecture:

- pnpm workspace
- Turborepo
- Astro + React Web
- Tauri 2 + Rust Desktop
- Shared UI package
- Shared Core package
- Shared i18n package
- Shared SEO package
- PDF engine interfaces
- Ad abstraction
- Updater abstraction
- Network / Local-processing boundary
- CI
- interruption / resume protocol

DEV-00 validation:

- `pnpm check:all` PASS
- TypeScript tests: 40 PASS
- Rust tests: 3 PASS
- Browser tests: 6 PASS
- Web production build PASS
- Tauri native executable build PASS

DEV-00 commits:

- c723fa6
- f20596c

DEV-00 source branch:

- dev/dev-00-foundation

DEV-00 status:

- DONE
- Known blocker 없음
- Working tree clean
- Remote push 완료
- main은 DEV-00 당시 변경하지 않음

DEV-00에서 의도적으로 구현하지 않은 것:

- 실제 PDF 기능
- 실제 광고 SDK
- 실제 updater execution
- Mobile
- production signing
- hosted CI 검증

==================================================

1. Repository Base / Branch 검증
   \==================================================

새 코드를 작성하기 전에 반드시:

- git status
- git diff
- git branch
- git log --oneline
- remote branch 상태
- 현재 main 상태
- dev/dev-00-foundation 상태
- c723fa6 / f20596c 존재 여부

를 확인하세요.

DEV-01은 반드시 DEV-00 foundation 전체를 포함하는
verified state를 base로 사용해야 합니다.

DEV-00이 아직 main에 merge되지 않았다면
과거 main에서 DEV-01 branch를 만들지 마세요.

안전한 방법을 판단하세요.

권장:

DEV-00 verified branch
→ merge/fast-forward 가능한 상태 확인
→ main에 정상 반영
→ dev/dev-01-pdf-viewer 생성

또는 repository 정책상 더 안전하다면
DEV-00 verified commit을 직접 base로 DEV-01 branch를 생성할 수 있습니다.

중요:

- force push 금지
- history rewrite 금지
- verified DEV-00 foundation 손실 금지
- 기존 architecture 재생성 금지

Branch 예:

dev/dev-01-pdf-viewer

================================================== 2. 작업 시작 전 필수 문서 읽기
==================================================

다음 파일을 모두 읽으세요.

- PROJECT_MASTER_SPEC.md
- PROJECT_STATUS.md
- DEV_PROGRESS.md
- ARCHITECTURE.md
- RELEASE_CHECKLIST.md
- AGENTS.md
- README.md

추가로 repository의:

- package 구조
- shared core interfaces
- existing PDF interfaces
- i18n 구조
- testing infrastructure
- Astro/React integration
- Tauri/Rust integration
- network abstraction
- ad abstraction
- updater abstraction

을 확인하세요.

DEV-00 architecture와 충돌하는 새로운 parallel architecture를 만들지 마세요.

기존 foundation을 확장하세요.

================================================== 3. DEV-00 Regression Gate
==================================================

Viewer 구현 전에 현재 baseline을 다시 검증하세요.

가능한 범위에서:

- pnpm install 또는 lockfile 상태 확인
- pnpm check:all
- Web production build
- Rust check/test
- Tauri check/build 가능한 수준

DEV-00에서 통과했던 baseline이 현재 깨져 있다면
DEV-01 구현 전에 원인을 찾아 복구하세요.

기존 테스트 실패를 무시하고 새 기능 개발을 시작하지 마세요.

Baseline failure가 외부 환경 문제라면
PROJECT_STATUS.md에 원인과 재현 조건을 정확히 기록하세요.

================================================== 4. 이번 DEV의 핵심 목표
==================================================

Web과 Desktop 양쪽에서 다음을 Production 수준으로 구현하세요.

1. Local PDF file selection
2. Drag & Drop
3. PDF validation
4. PDF loading/parsing
5. Page rendering
6. Page virtualization
7. Thumbnail virtualization
8. Page navigation
9. Current page detection
10. Zoom In / Out
11. 100%
12. Fit Width
13. Fit Page
14. Loading state
15. Rendering cancellation
16. Password-protected PDF flow
17. Invalid/corrupted PDF handling
18. Large-document warning foundation
19. Document replacement
20. Close document
21. Memory/resource cleanup
22. Responsive UI
23. Accessibility baseline
24. Keyboard shortcuts
25. Performance benchmark foundation
26. Web/Desktop shared Viewer architecture
27. Desktop offline Viewer
28. JA / EN / KO localization
29. Local-only privacy messaging

================================================== 5. Local Processing — 절대 원칙
==================================================

사용자 PDF는 절대 외부 서버로 전송하지 않습니다.

금지:

- PDF upload endpoint
- cloud parsing
- remote OCR
- remote PDF processing
- PDF content telemetry
- third-party document processing API
- 광고 모듈이 PDF bytes/content에 접근
- updater 모듈이 PDF bytes/content에 접근

Web에서는:

- File
- Blob
- ArrayBuffer
- Browser-local APIs

등을 이용하세요.

Desktop에서는:

- Tauri filesystem/dialog abstraction
- local file path/file stream
- 향후 Rust Native Engine 연결 가능 구조

를 사용하세요.

Network module과 PDF pipeline은 명시적으로 분리되어야 합니다.

ARCHITECTURE.md의 DEV-00 Local Processing boundary를 유지하고,
필요하면 Viewer data-flow를 추가 문서화하세요.

================================================== 6. Viewer Architecture
==================================================

DEV-00에서 준비한 PDF abstraction을 사용하세요.

UI가 PDF.js를 직접 호출하도록 만들지 마세요.

대략적인 책임 구조:

Viewer UI
↓
Viewer State / Controller
↓
PdfDocument / PdfRenderer abstraction
↓
Platform implementation
↓
PDF.js (Web/WebView)

형태를 유지하세요.

필요하다면 다음 contract를 개선할 수 있습니다.

- PdfDocumentSource
- PdfDocumentHandle
- PdfPageHandle
- PdfRenderer
- PdfRenderTask
- PdfPasswordRequest
- PdfLoadError

하지만 기존 DEV-00 public interface를 무작정 깨지 마세요.

변경이 필요하면:

- 이유
- migration
- test
- documentation

을 함께 반영하세요.

================================================== 7. PDF.js Production Integration
==================================================

Web Viewer의 초기 rendering backend로 PDF.js를 사용하세요.

반드시 확인:

- worker가 main thread와 분리됨
- bundler production build에서 worker 정상
- Astro + React 환경에서 정상
- CSP와 충돌 없음
- production asset path 정상
- preview/dev/prod 모두 일관성 있음
- dynamic import 필요 시 안전하게 구성
- SSR/SSG boundary 문제 없음

PDF.js object를 React component 여러 곳에서 직접 관리하지 마세요.

수명주기와 cleanup은 service/controller 계층에서 책임지게 하세요.

================================================== 8. Desktop Viewer
==================================================

Desktop은 Tauri 2 기반이며,
DEV-00에서 native executable build까지 성공한 상태입니다.

이번 DEV에서는 Viewer UI와 renderer의 가능한 부분을 Web과 공유하세요.

현재 rendering은 Tauri WebView 내부의 PDF.js implementation을 재사용해도 됩니다.

그러나 파일 입력 layer는 Desktop abstraction을 사용하고,
향후 Rust Native PDF Engine으로 전환 가능한 경계를 유지하세요.

Desktop-only filesystem code가 Web package 내부로 침투하지 않게 하세요.

================================================== 9. File Selection
==================================================

Web:

- Choose PDF button
- Drag & Drop
- .pdf filter
- invalid file rejection
- header/signature validation 가능한 수준
- MIME만 신뢰하지 않기

Desktop:

- native 또는 Tauri file dialog
- Drag & Drop
- local PDF open

지원.

초기 화면은 단순하고 PDF 작업 중심이어야 합니다.

JA:
PDFを選択

EN:
Choose a PDF

KO:
PDF 선택

Drag & Drop 안내도 3개 언어 모두 제공하세요.

================================================== 10. Local Privacy Message
==================================================

파일 선택 영역 주변에 실제 architecture와 일치하는 다음 메시지를 표시하세요.

JA:
ファイルは端末内で処理され、サーバーにはアップロードされません。

EN:
Your file is processed on this device and is never uploaded to our server.

KO:
파일은 이 기기에서 처리되며 서버에 업로드되지 않습니다.

모든 문자열은 기존 i18n 구조를 사용하세요.

hardcoded user-facing string 금지.

================================================== 11. Page Rendering
==================================================

문서 로드 후 각 페이지를 올바른:

- page size
- rotation
- orientation
- scale

로 렌더링하세요.

mixed page sizes를 지원하세요.

Portrait / Landscape 혼합 문서도 정상 표시되어야 합니다.

Canvas나 rendering surface의 해상도는
device pixel ratio를 고려하되
과도한 memory 사용을 방지하세요.

================================================== 12. Page Virtualization — 매우 중요
==================================================

수천 페이지 문서를 염두에 두세요.

1000페이지 PDF를 열었다고:

- 1000 canvas 생성
- 1000 page render
- 모든 페이지 bitmap 보존

을 하면 안 됩니다.

반드시 virtualization을 적용하세요.

목표:

- visible pages 우선
- 근처 page pre-render
- 먼 page render release
- canvas cleanup
- stable scroll geometry
- bounded active rendering tasks

현재 page 주변 rendering window를 사용할 수 있습니다.

예:

current viewport ±2~3 pages

하지만 상수는 한 곳의 policy/config로 관리하고,
실제 benchmark를 기반으로 판단하세요.

================================================== 13. Virtualization Layout Stability
==================================================

페이지가 아직 render되지 않았더라도
예상 page dimensions를 이용해 scroll layout이 유지되어야 합니다.

Lazy render 때문에:

- scrollbar가 갑자기 크게 변함
- 사용자의 scroll position이 튐
- page가 위아래로 움직임

같은 UX를 최소화하세요.

Page dimensions metadata를 가능한 한 먼저 확보하여
placeholder geometry를 안정적으로 유지하세요.

================================================== 14. Thumbnail Sidebar
==================================================

Thumbnail navigation을 구현하세요.

지원:

- lazy thumbnail render
- thumbnail virtualization 또는 동등한 bounded strategy
- current page highlight
- thumbnail click → page navigation
- page number
- rendering priority control

1000페이지라고 1000개 고해상도 thumbnail을 즉시 만들지 마세요.

Thumbnail 작업은 메인 page rendering보다 낮은 priority로 처리하세요.

================================================== 15. Zoom
==================================================

구현:

- Zoom In
- Zoom Out
- current zoom %
- 100%
- Fit Width
- Fit Page

합리적인 범위 예:

25% ~ 500%

실제 UX상 더 나은 범위가 있다면 조정 가능합니다.

Zoom 변경 시:

- 현재 읽던 page/context 유지
- 오래된 render task cancel
- stale canvas release
- scroll jump 최소화
- repeated zoom에도 memory leak 없음

================================================== 16. Navigation
==================================================

지원:

- Previous Page
- Next Page
- Page number input
- Total page count
- Thumbnail navigation
- Scroll-based navigation

표시 예:

12 / 348

입력 처리:

- empty
- non-number
- 0
- negative
- decimal
- pageCount 초과

모두 안전하게 처리하세요.

================================================== 17. Current Page Detection
==================================================

현재 page는 단순히 마지막으로 rendering된 page가 아닙니다.

실제 viewport에서 사용자가 가장 의미 있게 보고 있는 page를 판단하세요.

IntersectionObserver 또는
더 적절한 viewport visibility strategy를 사용할 수 있습니다.

빠른 scroll에서도 page indicator가 과도하게 흔들리지 않게 하세요.

================================================== 18. Render Scheduling
==================================================

Rendering queue/scheduler를 두세요.

Priority 예:

1. visible page
2. near-visible page
3. visible thumbnail
4. prefetch page
5. distant thumbnail

무제한 Promise/render task 생성 금지.

Queue는 bounded 해야 합니다.

================================================== 19. Render Cancellation
==================================================

빠른 scroll / zoom / document change 시
불필요한 render task를 취소하세요.

예:

Page 25 render 중
→ 사용자 Page 300 이동
→ Page 25 render cancel/release

가능하면 PDF.js native cancellation mechanism을 사용하고
필요한 경우 AbortController abstraction과 통합하세요.

Canceled task가 사용자 error UI로 잘못 표시되지 않게 하세요.

================================================== 20. Document Lifecycle
==================================================

PDF A → PDF B 교체 시 반드시:

- active render cancel
- thumbnail job cancel
- document handle dispose
- page reference release
- canvas cleanup
- object URL revoke
- stale ArrayBuffer reference release
- password state reset
- navigation reset
- viewer state reset
- scroll reset
- errors reset

을 수행하세요.

반복 Open → Close → Open에서 memory가 지속 증가하지 않게 하세요.

================================================== 21. Close Document
==================================================

명시적인 Close Document 기능을 제공합니다.

Close 후 초기 PDF 선택 화면으로 돌아갑니다.

원본 PDF는 수정하지 않습니다.

================================================== 22. Password-Protected PDF
==================================================

암호가 필요한 PDF를 감지하세요.

구현:

- password required state
- localized password form/dialog
- incorrect password handling
- retry
- cancel
- successful unlock
- normal rendering transition

Password는:

- 저장 금지
- telemetry 금지
- network 전달 금지

메모리에 필요한 시간 이상 보존하지 않는 방향을 사용하세요.

================================================== 23. Error Taxonomy
==================================================

최소 다음을 구분하세요.

- invalid PDF
- corrupted PDF
- password required
- incorrect password
- unsupported encryption
- unsupported feature
- file read failure
- render failure
- resource/memory limitation
- canceled operation
- unknown internal error

UI에서는 친절한 localized error를 표시하고
raw stack trace는 표시하지 않습니다.

개발 로그에는 진단 가능한 정보가 있어야 합니다.

================================================== 24. Large Document Policy Foundation
==================================================

Web에서는 큰 PDF에 대한 configurable policy를 만드세요.

향후 판단 요소:

- file size
- page count
- deviceMemory (available한 경우)
- browser
- platform
- rendering pressure

이번 DEV에서는 주로 warning foundation만 구현합니다.

예:

JA:
このPDFはサイズが大きいため、処理に時間がかかる可能性があります。

EN / KO도 작성하세요.

Desktop recommendation component/interface도 준비할 수 있지만:

- fake download URL 금지
- desktop 강제 금지
- web processing 강제 차단 금지

실제 Desktop download route는 후속 배포 DEV에서 연결합니다.

================================================== 25. Desktop Offline-first
==================================================

Desktop Viewer는 인터넷 연결 없이 완전히 작동해야 합니다.

앱 시작 시 Viewer가:

- 광고 응답
- updater 응답
- analytics
- network timeout

을 기다려서는 안 됩니다.

Network module 초기화가 느리거나 실패해도
PDF 선택과 Viewer startup은 즉시 가능해야 합니다.

가능하면 offline test를 추가하세요.

================================================== 26. Responsive UX
==================================================

Web Viewer는:

- Desktop browser
- Tablet
- Mobile browser

에서 사용 가능해야 합니다.

Native mobile app은 이번 DEV에서 구현하지 않습니다.

Small viewport에서는:

- thumbnail sidebar collapse
- toolbar wrap/compact
- touch target 확보
- PDF viewport 최대 확보

를 수행하세요.

Mobile browser 지원과
future native mobile architecture는 혼동하지 마세요.

================================================== 27. Accessibility
==================================================

최소:

- semantic buttons
- accessible file input
- keyboard navigation
- aria-label
- visible focus
- loading status aria-live
- error aria-live
- dialog focus management
- password form accessibility
- toolbar button tooltip/title 적절히

지원하세요.

================================================== 28. Keyboard Shortcuts
==================================================

합리적인 shortcut을 구현하세요.

후보:

Ctrl/Cmd + O
Open PDF

Ctrl/Cmd + +
Zoom In

Ctrl/Cmd + -
Zoom Out

Ctrl/Cmd + 0
100% 또는 합리적인 reset zoom

PageUp / PageDown
Navigation

Home / End는 browser/page UX와 충돌 여부를 검토하세요.

Browser default와 위험하게 충돌하는 shortcut을
무조건 override하지 마세요.

Shortcut 문서를 작성하세요.

================================================== 29. Performance Baseline
==================================================

이번 DEV부터 Viewer performance를 측정할 수 있게 만드세요.

측정/benchmark 가능한 항목:

- document load time
- first page render time
- visible page render latency
- next-page navigation latency
- zoom rerender latency
- thumbnail load latency
- repeated open/close behavior
- approximate memory behavior
- 100-page behavior
- 500-page behavior
- 1000-page lightweight behavior

CI에서 모든 benchmark를 항상 강제할 필요는 없습니다.

빠른 regression benchmark와
manual/heavy benchmark를 구분해도 됩니다.

================================================== 30. Test PDF Fixtures
==================================================

저작권 문제가 없는 자체 fixture 또는 generator를 사용하세요.

최소 유형:

- 1-page PDF
- multi-page PDF
- portrait
- landscape
- mixed sizes
- Japanese text
- Korean text
- English text
- Unicode mixed document
- password-protected PDF
- malformed PDF
- corrupted/truncated PDF
- many-page lightweight PDF

대형 fixture를 repository에 무작정 commit하지 마세요.

가능하면 test-time generation을 선호하세요.

================================================== 31. Unit Tests
==================================================

최소:

- file validation
- PDF signature validation
- viewer state
- load state
- navigation bounds
- zoom policy
- fit mode
- current page state
- render scheduling
- cancellation
- error mapping
- password flow
- large-document policy
- document cleanup
- replacement/reset

테스트를 추가하세요.

================================================== 32. Integration Tests
==================================================

최소 workflow:

PDF 선택
→ validation
→ load
→ first page render
→ page navigation
→ zoom
→ thumbnail navigation
→ close

그리고:

PDF A
→ PDF B replacement

Password PDF:
→ password prompt
→ wrong password
→ correct password
→ render

를 테스트하세요.

================================================== 33. Browser / E2E Tests
==================================================

DEV-00에서 Browser tests 6개가 이미 존재합니다.

이를 깨뜨리지 말고 Viewer E2E coverage를 확장하세요.

최소:

- local file open
- rendered page visible
- page navigation
- zoom
- close/reopen
- invalid PDF error

브라우저 자동화가 local File input을 지원하는 방식으로
fixture를 사용하세요.

================================================== 34. Regression / Stress
==================================================

다음을 반복 테스트하세요.

- Open / Close 반복
- PDF A/B 반복 교체
- rapid zoom
- rapid scroll
- rapid thumbnail click
- password failure 반복
- large page count
- component mount/unmount
- Desktop offline startup

state corruption이나 지속적인 resource growth가 없는지 확인하세요.

================================================== 35. UI / Design Direction
==================================================

PDF 작업 자체가 중심이어야 합니다.

피해야 할 것:

- AI-generated 느낌의 generic dashboard
- 의미 없는 gradient
- 과도한 card
- 대형 marketing hero
- 불필요한 animation
- 작업영역을 좁히는 장식

기본적으로:

Toolbar
Thumbnail/sidebar
PDF workspace

가 중심이어야 합니다.

DEV-00에서 정의한 광고 영역은 유지할 수 있지만
이번 DEV에서 실제 광고 SDK는 연결하지 않습니다.

================================================== 36. i18n
==================================================

새로 추가되는 모든 사용자 문자열은:

- Japanese
- English
- Korean

완성하세요.

기존 i18n package를 확장하세요.

fallback 동작을 테스트하세요.

UI component 내부에 사용자 표시 문자열을 직접 hardcode하지 마세요.

================================================== 37. SEO 영향
==================================================

Viewer는 interactive application이지만
기존 Astro SEO foundation을 깨뜨리지 마세요.

PDF를 선택하지 않은 상태에서도 페이지가 정상적으로
정적/검색 가능 shell을 갖게 하세요.

하지만 DEV-01에서는 SEO marketing content를 과도하게 만들 필요는 없습니다.

기능/architecture가 우선입니다.

================================================== 38. Security
==================================================

PDF는 untrusted input으로 취급하세요.

최소 확인:

- malformed file
- oversized dimensions
- absurd page count
- resource exhaustion
- dangerous embedded content
- link/action handling
- JavaScript/action execution 방지 또는 무력화
- 외부 링크 automatic execution 금지
- Tauri filesystem permission 최소화

Viewer가 PDF 내부 action 때문에
임의 시스템 기능을 실행하지 않게 하세요.

================================================== 39. Future Mobile Boundary
==================================================

Native iOS / Android는 구현하지 않습니다.

그러나 Viewer state와 PDF abstraction이
desktop-specific filesystem API에 강결합되지 않게 하세요.

향후 Tauri/mobile 또는 다른 shell에서
reuse 가능한 shared core를 유지하세요.

Future Mobile은 문서에서만 유지합니다.

================================================== 40. DEV-00 Historical Requirements Coverage Audit
==================================================

DEV-01 완료 전에 DEV-00에서 만든 전체 foundation과 비교하세요.

특히:

- local-only processing
- no server PDF fallback
- offline-first
- network/core isolation
- Web/Desktop shared architecture
- future mobile compatibility
- i18n
- security
- testing
- performance architecture
- updater isolation
- ad isolation
- domain independence
- interruption/resume protocol
- Git safety

중 DEV-01 변경으로 후퇴한 것이 없는지 감사하세요.

DEV-00 test count 자체를 보존하는 것이 목적은 아니지만
기존 test coverage를 삭제하거나 약화시키지 마세요.

================================================== 41. Documentation
==================================================

업데이트:

- PROJECT_STATUS.md
- DEV_PROGRESS.md
- ARCHITECTURE.md
- README.md

추가 권장:

- docs/PDF_VIEWER.md

문서에 다음을 포함하세요.

- Viewer architecture
- PDF.js isolation layer
- document lifecycle
- virtualization strategy
- render scheduling
- thumbnail strategy
- cancellation
- password flow
- error taxonomy
- memory cleanup
- Web/Desktop differences
- offline behavior
- performance benchmark methodology
- known limitations

================================================== 42. DEV_PROGRESS 상태 관리
==================================================

작업 시작 시:

DEV-01 = IN PROGRESS

로 표시하세요.

작업 중 사용량 제한/환경 종료 등으로 중단되면
DONE으로 변경하지 마세요.

반드시 다음을 기록하세요.

- 완료된 항목
- 현재 변경 파일
- 현재 실패 테스트
- 다음 정확한 작업
- 마지막 known-good commit
- 현재 branch

사용자가 이후:

"이어서 해줘"

라고 했을 때 repository만 보고 정확히 재개 가능해야 합니다.

================================================== 43. INTERRUPTION / RESUME
==================================================

중단 후 재개 시 반드시:

1. git status
2. git diff
3. branch
4. recent commits
5. PROJECT_STATUS.md
6. DEV_PROGRESS.md
7. DEV-01 section
8. current build
9. relevant tests
10. incomplete work

를 확인하고 이어가세요.

중간 state를 추측하지 마세요.

================================================== 44. Validation
==================================================

최종적으로 가능한 모든 검증을 실제 실행하세요.

Root:

- pnpm check:all

필요하다면 개별:

- format
- lint
- typecheck
- unit tests
- browser/E2E tests
- Web production build

Rust/Desktop:

- cargo fmt --check
- cargo check
- cargo clippy
- cargo test
- Tauri compile/build 가능한 수준

DEV-00 당시 성공한 Tauri native build가
DEV-01로 인해 깨지지 않았는지도 확인하세요.

오류를 발견하면 단순 보고하지 말고
이번 DEV 범위에서 수정하세요.

================================================== 45. Performance Validation
==================================================

최소 representative fixture로:

- small PDF
- moderate multipage PDF
- many-page lightweight PDF

Viewer를 검증하세요.

무거운 benchmark가 CI에 부적합하면
manual benchmark command/script와 결과를 문서화하세요.

가능한 경우 baseline 수치를 PROJECT_STATUS 또는 별도 benchmark 문서에 기록하세요.

================================================== 46. Self Review
==================================================

완료 전 반드시 직접 확인하세요.

- PDF.js가 UI에 직접 강결합되어 있지 않은가
- 모든 페이지를 동시에 render하고 있지 않은가
- thumbnail을 모두 즉시 render하지 않는가
- canvas/resource cleanup이 되는가
- stale render가 취소되는가
- A→B document replacement가 안전한가
- Open/Close 반복 state가 깨지지 않는가
- Desktop offline이 실제 가능한가
- Viewer가 ad/updater/network를 기다리지 않는가
- 사용자 파일이 network layer로 전달되지 않는가
- page count가 커져도 DOM이 무제한 증가하지 않는가
- responsive/mobile browser layout이 깨지지 않는가
- accessibility가 기본 수준 이상인가
- 모든 새 문자열이 JA/EN/KO인가
- 기존 DEV-00 baseline이 유지되는가

================================================== 47. Git Checkpoint
==================================================

완료 후:

- git status
- git diff
- untracked files
- generated artifacts
- build artifacts
- secrets
- large binaries

를 검사하세요.

논리적 checkpoint 단위로 commit하세요.

예:

feat(viewer): implement virtualized local PDF viewer

perf(viewer): add bounded rendering scheduler

test(viewer): add PDF lifecycle regression coverage

실제 변경 규모에 따라 합리적으로 조정하세요.

모든 관련 테스트가 성공한 후 commit하세요.

GitHub write permission이 있다면
DEV branch를 remote에 push하세요.

main force push 금지.

================================================== 48. 완료 상태
==================================================

모든 조건을 만족했을 때만:

DEV-01 = DONE

으로 변경하세요.

PROJECT_STATUS.md에:

- 구현 내용
- architecture
- test 결과
- benchmark
- known limitations
- unresolved issues

를 실제 repository 상태와 일치하도록 기록하세요.

================================================== 49. 최종 보고 형식
==================================================

완료 후 아래 형식으로 간결하고 정확하게 보고하세요.

1. DEV-01 status
2. 구현된 기능
3. Architecture 주요 결정
4. Web 결과
5. Desktop 결과
6. Offline 검증 결과
7. Test 결과
   - TypeScript
   - Rust
   - Browser/E2E
8. Build 결과
9. Performance/benchmark 결과
10. 핵심 변경 파일
11. Known limitations
12. Unresolved blocker
13. Git commit hash(es)
14. Remote push 여부
15. Branch
16. DEV-02 진행 준비 여부

보고서의 test 숫자나 성공 여부를 추측하지 말고
실제 실행 결과만 기록하세요.

==================================================
DEV-01 COMPLETE CRITERIA
==================================================

다음을 모두 만족해야 DEV-01 DONE입니다.

Repository:

- DEV-00 verified foundation을 올바르게 base로 사용
- 기존 architecture 보존
- working tree 최종 clean
- Git checkpoint 존재

Local file:

- Web PDF 선택
- Desktop PDF 선택
- Drag & Drop
- PDF validation
- 서버 upload 없음

Viewer:

- first page rendering
- multipage rendering
- page virtualization
- thumbnail virtualization
- bounded render scheduling
- current page detection
- previous/next
- page number navigation
- zoom in/out
- 100%
- Fit Width
- Fit Page

Lifecycle:

- render cancellation
- document replacement
- close document
- resource cleanup
- repeated open/close 안정성

Documents:

- password-protected PDF flow
- invalid PDF error
- corrupted PDF error
- mixed page size
- portrait/landscape
- multilingual PDF

Performance:

- large-document warning foundation
- UI thread responsiveness
- benchmark foundation
- no unbounded page rendering

Desktop:

- Viewer works offline
- network failure does not block Viewer
- Tauri build/check remains healthy

UX:

- responsive
- keyboard shortcuts
- accessibility baseline
- JA/EN/KO
- local-processing privacy message

Quality:

- unit tests
- integration tests
- browser/E2E tests
- regression tests
- Web production build
- Rust validation
- Desktop validation
- documentation updated
- requirements coverage audit completed

하나라도 충족하지 못했다면
DEV-01을 DONE으로 처리하지 말고
IN PROGRESS 또는 BLOCKED 상태로 남기세요.
