# DEV-20 OCR comparison and performance

## Engine selection

The synthetic English corpus has four fixed lines and 152 characters
after whitespace normalization. It includes several fonts, small print,
digits and punctuation. The same four images were processed in three
rounds for each candidate. The variants are clear print, 42% downsampling,
3.15° skew and deterministic dot noise. CER and WER use character and
word edit distance against the known reference text, with case and
punctuation kept. The observed error rates apply to this synthetic corpus.

| Candidate                                              | Model or binary bytes | Mean time per image | Mean CPU time |    CER |    WER |
| ------------------------------------------------------ | --------------------: | ------------------: | ------------: | -----: | -----: |
| Tesseract.js 7.0.0, tessdata_fast English 4.1.0        |             4,113,088 |              373 ms |        443 ms |  1.97% | 14.58% |
| Tesseract.js 7.0.0, tessdata_best English 4.1.0        |            15,400,601 |              997 ms |      1,059 ms |  2.63% |  9.38% |
| OCRAD.js 0.0.1, rule-based model bundled in JavaScript |             1,154,934 |               65 ms |         70 ms | 24.01% | 53.13% |

Both Tesseract variants used the same Chromium scalar WebAssembly Worker
on this Windows host. Chromium CPU includes process-group work. OCRAD
consumed equivalent grayscale pixels under Node.js and its CPU time is
reported for that process. The timing across runtimes is indicative.
The clear-print Tesseract fast sample was exact. Its CER was 3.95% on
the low-resolution sample, 1.32% on the skewed sample and 2.63% on the
noisy sample. Noise was the weakest fast-model sample by WER at 29.17%.
The best model improved skew and noise WER. The fast model used 73.3%
fewer model bytes and yielded lower cold initialization on this host.
The scalar build also sidestepped an upstream missing SSE function
observed in the Node auto-selected build during candidate evaluation.

Tesseract was selected for the measured English baseline and a common
WebAssembly build across Web and Windows. Upstream publishes Japanese,
Korean and vertical models for follow-up testing. OCRAD is small but
had much higher errors and its GPL-3.0 distribution terms differ from
the chosen Apache-2.0 runtime. Windows.Media.Ocr is a native-only
alternative dependent on installed OS language packs. On the test
host only JA and KO recognizers were available, so it was excluded
from the English comparison. OCRS is a Rust/ONNX alternative with
Latin-script coverage, while PaddleOCR offers multilingual models and
a different runtime and asset footprint. Their Web/Windows packaging
and recognition accuracy were reviewed at the published capability level.

[Tesseract.js](https://github.com/naptha/tesseract.js) ·
[Tesseract fast models](https://github.com/tesseract-ocr/tessdata_fast) ·
[OCRAD.js](https://github.com/antimatter15/ocrad.js) ·
[Windows.Media.Ocr](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr.ocrengine) ·
[OCRS](https://github.com/robertknight/ocrs) ·
[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)

## Reproduction and evidence

A repeated comparison on the same four images produced the same CER and
WER. The fast model averaged 279 ms and the best model averaged 897 ms.
The Chromium working set before initialization, just after initialization
and after all samples measured 317.8/377.2/387.3 MiB for fast and
336.5/452.8/456.9 MiB for best. The repeated OCRAD Node process reached
125.0 MiB RSS in its samples. Chromium measurements include browser
overhead and OCRAD reports a single Node process. Both attempts are
retained in the benchmark directory.

With a scoped Windows shell and production builds, serve the local Web
output on port 4430 using `node scripts/serve-static.mjs apps/web/dist 4430`.
The comparison script uses the English fast model from the source tree.
Under `.dev/downloads/dev20-ocr`, it uses the evaluation-only best model
and the extracted OCRAD package. The best model is
`eng.traineddata` from [tessdata_best 4.1.0](https://github.com/tesseract-ocr/tessdata_best/tree/e2aad9b983032bb1beff9133104a67cdbb87ca4d),
saved as `tessdata_best.eng.traineddata` with SHA-256
`8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba`.
Extract [OCRAD.js 0.0.1](https://registry.npmjs.org/ocrad.js/-/ocrad.js-0.0.1.tgz)
under the `ocrad` subdirectory after checking archive SHA-256
`4291f3fb99381819c76b826bd8cb7ad61f4aa8cd7b77676b701076700bb95431`.
Run `node tests/performance/dev20-ocr-engines.mjs` followed by
`node tests/performance/dev20-ocr-app.mjs`. Raw comparison, synthetic inputs,
and app timing are stored under `.dev/benchmarks/dev20-ocr`.

## Production application on Windows

Measured with Chromium 153.0.8010.12 at 1366×768 on Windows 10 Pro x64,
Ryzen 7 4800H and 39.9 GiB RAM. Each size uses a fresh browser and the
same scanned XObject on each page. The 1,000-page case opens the full
document and recognizes pages 991–1,000, within the 100-page job limit.
These are synthetic scheduling and resource measurements.

| Document / pages recognized | First page | OCR wall time | Browser CPU | Sampled peak working set | After document close |
| --------------------------- | ---------: | ------------: | ----------: | -----------------------: | -------------------: |
| 1 / 1                       |     423 ms |        1.42 s |  1.48 CPU s |                328.0 MiB |            306.2 MiB |
| 10 / 10                     |     437 ms |        6.65 s |  7.84 CPU s |                451.9 MiB |            329.2 MiB |
| 100 / 100                   |     431 ms |       58.24 s | 65.33 CPU s |                508.7 MiB |            344.4 MiB |
| 1,000 / 10                  |     965 ms |        6.63 s |  7.62 CPU s |                475.1 MiB |            336.3 MiB |

For the 100-page case, the initial working set was 363.4 MiB and there
were 35 resource samples. Sampled working set sums the browser processes
and includes platform overhead. Each case reached zero OCR Workers after
recognition and zero PDF Workers and page canvases after document close.
The resource measurements cover the recorded sessions.

The first selection frame of the thumbnail toggle measured 11.4 ms p95
at idle and 12.2 ms p95 during recognition, from 14 samples per state.
The same two-frame boundary was 33.3 ms and 29.7 ms respectively. OCR
start feedback ranged from 11.6 to 15.2 ms across the four jobs. The
10-page cancellation stopped and released the Worker after 48.4 ms in
one measurement. The clean-image line boxes overlapped four independently
calculated rendered text bounds by 96.6–99.1% intersection over union.
The measured application recorded zero external requests.
