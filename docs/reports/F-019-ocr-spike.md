# F-019 OCR spike report (2026-11-26)

Source: the "Spike results and learner decisions" and "Memory decision" sections of `docs/plans/F-019-plan.md`. The spike ran on Team B with a harness kept outside the repo.

## Packages (installed pinned, all dev)

- tesseract.js 7.0.0 (Apache-2.0)
- tesseract.js-core 7.0.0 (Apache-2.0)
- @tesseract.js-data/eng 1.0.0 (MIT)

## Results

| Check | Result |
|---|---|
| S1 runs in the file:// renderer under the production CSP | Pass with `workerBlobURL: false`. Every request was file://, none blocked, no IndexedDB. Only a PNG Blob works as input (ImageBitmap and ImageData fail in Leptonica), so `OcrImage.image` is a PNG Blob from `canvas.toBlob`. |
| S2 loading from app.asar | Not run (needs a visible packaged window). Checked at the v0.5 release gate; if it fails, use `asarUnpack` for `out/renderer/ocr/**` only. |
| S3 speed | 0.3-0.6 s per page warm on ocr-text.pdf, 2.3 s on scanned.pdf, worker start 0.2 s. |
| S4/S6 accuracy | PSM 3 (PSM 4 and 6 fail on the /Rotate 90 page). CER 0% at every cut-off. S1 box within 0.48 PDF units. Confidence cut-off 30. |
| S5 memory | Not measured in the app during the spike. One worker adds about 140 MB, projecting about 1,150 MB over F-024's 1,009 MB peak. |

## Learner decisions

1. Memory: render OCR pages at a 4 MP cap (not 6 MP) and end the OCR worker while the reader is paging actively, restarting it when paging settles. If the peak stayed at or above 1 GB, stop and report.
2. Packaging: checked at the v0.5 release gate with the packaged smoke test (visible window, learner warned first).

## Memory decision (2026-11-27)

AC-4 on a quiet machine: 731-913 MB while paging, 1,167 MB at the last sample (OCR restart after paging settles). The learner raised the limit with OCR running to 1.2 GB (1,229 MB); without OCR the 1 GB limits (F-024) are unchanged. Re-measured at the v0.5 release gate.

## Follow-up

The prototype fixture generator for `ocr-text.pdf` lives in a session scratchpad and is to be folded into `npm run fixtures` (C-002) and FIXTURES.md.
