# Independent support-completeness experiment

New branch from stable PR45 `b07477afe46b4f50f7d95bbe1c8ed8d80511e39d`. PR46 `1f9c96cb3e035daf8e26308527586802aaa4d9de` is reference evidence only; its ranked localizer is NOT used. All 110 production runtime pins, real controller, OCR and 0.97 boundary stay unchanged. No real photos, private real results, collection, station or H: are accessed. No eighth attempt, merge or deployment. The exact branch disables automatic Vercel deployment without changing remote/production settings.

## Eight reference gaps and algorithmic explanation

The original PR46 synthetic generator is preserved verbatim in `pr46-reference-fixtures.mjs`. Eight development cases are replayed: plain-1, wood-2, shadow-2, glare-1, relief-0, weak_boundary-1, rotated-0 and phone-2. The old geometry+radial gates succeed but oracle support coverage is only 96.9–97.6%. This is **not** a confirmed text/identity claim by the baseline: it already records semantic glyph completeness as false. The issue is that those geometric readiness signals are insufficient evidence of captured visible support.

The existing stroke guard scans contrast residual components only in r=0.30..1.02, and skips components not near the proposed strip or with insufficient tangential response. Its small-fragment guard applies only near strip boundaries. Disjoint support and central strokes entering the r>=0.45 benchmark domain can therefore be omitted. The reference mask counts those entering central strokes, not just typography known to be an inscription. No text is inferred from this mask.

## Added audit, not a production replacement

`coverage-audit.mjs` measures the same unmasked grayscale and fixed residual threshold 8/local mean radius 5. It scans ALL components within the unchanged probe domain. It does not filter by component size, tangential response, expected identity or OCR text. Every retained component has bounds, area, radial/angular envelope, residual support and covered/uncovered counts. One-, two- and four-pixel components retain their exact pixel coordinates/values. Components wholly outside the safe domain remain explicitly unassessed. Components crossing 0.45 or 0.97 stay unresolved; no boundary or image is enlarged to pass a test.

The existing 3,000-component/64-spatial-record budgets are retained. Omitted records retain counts and aggregate enclosing x/y/r bounds; individual omitted positions are explicitly UNKNOWN. Component-cap termination marks scanning incomplete. Domains not scanned remain explicitly unassessed. Input/raster/mask/band and output bind through SHA256. Small-support absence is not semantic completeness. A candidate expanded band is diagnostic only and never permission to read. Semantic glyph completeness, identity, valuation and passport remain blocked even for `COMPLETE_OBSERVED_SUPPORT_ONLY`.

A separate network-denied worker uses the existing 5-second/64-MiB V8/8-MiB semi-space geometry budgets, 4-MiB stdin, and a stricter 64-KiB stdout cap. V8 heap is not a full native RSS cap. No OCR is imported or enabled. Worker schema rejects generator/oracle/expected text fields. `validateAudit` independently recomputes evidence to detect even rehashed corruption; the runtime runner verifies bindings/hash/authority flags but does not claim cryptographic authenticity against a malicious local executable.

## Competing boundaries and non-coin objects

The old 96-ray intensity-crossing/geometric-fit verifier remains intact. Every missing/competing/truncated transition and original omission interval remains in saved results; the audit does not pick a convenient outer contour. New scenes include double rims, radial decoration, washers, coin-like buttons and incomplete/edge/detail views. A circular object can pass geometrical checks without being a coin. All views remain UNKNOWN, and all semantic acceptance counts remain zero. Distinguishing a rim from a connected letter is NOT solved by rejecting/renaming it as noise.

## New generators and a frozen independent set

Family A uses a hash-verified bundled Noto Sans font (existing SIL OFL asset) and finite-difference metal height fields. Family B independently constructs analytic signed-distance dies with an elliptical silhouette and different shading. Only the camera-degradation helper is shared. Families include physical-light approximations, irregular signs/dots, wear, highlights, side light, backgrounds, double rims, ornament, weak edges, actual downsample/blur/JPEG/upscale, partial/detail/edge views and circular decoys. This is more varied procedural synthesis, not physically validated photorealism.

The evaluator alone holds generator geometry and text. Workers receive only pixels plus previously machine-derived mask/band; there are no oracle centers, radii, identity, year or text hints. New oracle masks are computed from paired post-camera images with/without glyphs (absolute grayscale difference >=3). They measure glyph-induced visible changes, including compression/light footprints, not semantic characters. PR46 uses its original stroke mask, so masks from the two benchmarks are NOT interchangeable.

32 development and 32 separately seeded held-out scenes are fixed in `frozen-plan.json`, including hashes of the audit and independent generators. The first held-out comparison happens after code freeze, with no tuning afterward. Both methods use identical pixels and the unchanged original localization/boundary/radial pipeline. The proposed method is strictly the baseline plus audit, not a second localizer. CPU/time comparisons measure the baseline once and its incremental audit cost; they are not two independent end-to-end reruns. CPU includes parent context/boundary/radial work and child CPU; peak RSS is a high-water mark including evaluator/generator work and must not be interpreted as algorithm-only allocation.

Report localization correctness, false disk proposals, geometry readiness before/after audit, incomplete oracle support among ready cases, added blocking, omissions, every error/reason, elapsed/CPU/RSS, by family/condition. OCR/glyph-reading calls=0; literal accuracy=N/A, real accuracy=UNMEASURED. Process completion and a green CI do not establish reading accuracy.

## Stop condition and alternatives

On development, the audit catches all eight old gaps but also blocks all newly localized scenes, including both formerly geometry-ready cases. It adds time/CPU and does not improve localization or semantic discrimination. Implementation expansion stops here. The held-out comparison is retained as evaluation, not used for further tuning. Do not connect this experiment or PR46 to production.

Concrete choices for a later separately scoped phase:

1. A capture guide with a plain matte background, adequate image scale and one targeted additional shot. Measure actual reduction in missing support; do not treat guidance as evidence of coin identity.
2. Separately scoped visible-patch observations, preserving every unresolved original region and never calling local coverage global completeness. Requires a reviewed API/coverage contract and separate approval before real use.
3. Independent segmentation/contour technology evaluated on a newly frozen dataset, with explicit model/license/download approval if needed. No model is downloaded in this phase.

No eighth real test is recommended on the basis of this experiment. A real attempt would require new explicit authorization with exact engine/controller hashes and complete integrity/one-use/private-output gates. The local ZIP contains only generated imagery, reference synthetic reproductions, evidence, comparisons, tests, CI and hashes. Human visual acceptance remains pending.

## Reproduction

```
node --test --test-concurrency=1 test/support-audit.test.js
node support-lab/evaluate.mjs reference
node support-lab/evaluate.mjs development
node support-lab/evaluate.mjs holdout
node support-lab/review.mjs
```

Each run/output is new and pointers use exclusive creation. Existing reports are not overwritten. Holdout is a synthetic seed/geometry holdout, not an external real-photo blind test.
