# Isolated preliminary local observations — synthetic only

New experimental branch from stable PR45 `b07477afe46b4f50f7d95bbe1c8ed8d80511e39d`. Neither PR46 nor PR47 is imported/promoted. All 110 production runtime pins, real reader/controller, annular 0.97 rule and global fail-closed gates remain unchanged. No real photos, private seventh-batch results, collection, live station or H: are accessed. No eighth attempt, merge, production or preview deployment. The exact branch disables automatic Git-triggered Vercel deployments only for itself.

## Separate authority contract, not a bypass of a failed global gate

This module returns **local pixel observations only**, never an accepted coin, surface, side, year, denomination, country, valuation or passport. Global coverage and semantic glyph extent remain UNKNOWN. The new job does not call a global gate and override its refusal. It has no production/API/station hook. The public demonstration accepts ONLY closed generated synthetic IDs (`fixtures.mjs:readSynthetic`); `isolated.mjs` is an internal buffer/test seam. Real input intake is not activated. No authority depends on a readable local token. Every retained OCR observation is UNVERIFIED, including high confidence scores, digits and independently matching geometry.

## Pixel-only region proposals and exact provenance

EXIF-orient the original, record its byte SHA256 and original-resolution oriented sRGB RGBA8 canonical fingerprint, then derive white-flattened grayscale. To avoid unsupported resampling precision claims, this prototype rejects dimensions >1600 or >2.56 Mpx rather than silently resizing; original bytes remain unchanged. Encoded/oriented coordinate transforms are explicit and tested with actual EXIF input. A crop is an exact extraction of that grayscale raster: no disk mask, background removal, geometric warp, rotation search or synthetic fill is applied.

Proposals use an 11x11 local-mean residual threshold 8 and 8-connected components. Small components, points and accents have no area rejection. All scanned components participate in bounded evidence; up to 128 diagnostics retain boxes and tiny pixel coordinates. At 3,000 components, scanning stops with unknown coverage. Omitted diagnostics keep enclosing bounds/counts with individual positions UNKNOWN. Entirely unmeasured support stays explicit.

Component geometry ranks up to 64 hypotheses; it does not classify text or discard a rim semantically. Small row-like hypotheses and large contour hypotheses compete. Four bounded regions maximum are trial-read. Pixel membership (not merely overlapping component bboxes) checks whether an external contour actually enters a selected region. Clipped padding, support touching the original border and support cut by an ROI are distinct flags. Unprocessed components and hypotheses remain diagnostic; no unexplored area is called empty/complete. Signals below the fixed contrast threshold are not proof that no mark exists.

Each observation records literal text, source oriented pixel bbox, normalized source/encoded bbox, byte/canonical-gray/patch hashes, ROI/pass provenance, confidence with uncalibrated interpretation, possible clipping and unknown/unprocessed coverage. `parseTsv` preserves Unicode, with documented trim/NFC normalization; bounded raw text/TSV prefixes and full-stream hashes preserve the original engine proposals. No case correction, guessed word joining or catalog repair. Bounded/truncated raw tails remain explicitly partial, not reconstructable complete records.

## Actual offline OCR and independent geometry

Use the already pinned Tesseract English model and Noto font assets (existing Apache-2.0/OFL assets), no new model/download/service. System/frequency dictionaries are disabled as in the stable baseline; trained model priors are not claimed absent. Each of at most four regions gets two fixed segmentation passes, SPARSE_TEXT and AUTO. These are competing readings of the same pixels, not independent photographs. All proposals/conflicts stay UNVERIFIED; same text in overlapping ROIs does not create a quorum.

One separate full-raster geometry job uses the original 128-group budget, not a new budget per ROI. Its Latin/digit template limitations and incomplete segmentation do not erase OCR output; disagreement/unsupported marks stay visible. The existing English model and geometry alphabet do NOT establish reliable Slovak diacritic recognition. Unsupported accents are retained/uncertain, never stripped to manufacture agreement.

Parser bound remains 128 words per bounded TSV. A fair shared budget retains at most 128 observation records across all eight OCR passes. Parser/raw diagnostics are separate bounded evidence, not extra accepted observations. Per-pass overflows, quota-omitted boxes and unknown tail coverage remain partial. Conflicts preserve overlapping differing literals from both OCR modes/ROIs and the geometric algorithm; retained conflict budget 128, overflow UNKNOWN.

One isolated image process: 60 s / 384 MiB V8 heap / 3 MiB stdout / 64 KiB stderr; max 10 MiB input, single-frame PNG/JPEG/WebP, APNG/container checks retained. Geometry: existing 5 s / 64 MiB heap/watchdog. Tesseract cache is disabled, local transports denied. V8 heap does not cap all native decoder/WASM RSS, and metrics do not pretend otherwise. No automatic retry: regional failures are retained; process failure stays BLOCKED. Integrity/network faults do not authorize continued trust.

## Independent synthetic benchmark

Twelve development and twelve disjoint held-out cases cover ordinary disc text, incomplete image, no circle, non-coin label, simulated relief, actual downsample/blur/JPEG/upscale, damaged glyphs, diacritics, random texture, blank content, tiny marks and two lines. Held-out vocabulary, digits, dimensions and seeds differ. Algorithm and case hashes freeze in `frozen-plan.json` before the first held-out execution. No holdout tuning. This narrow font/layout sample is NOT representative of all coin inscriptions, curved/angled text or real phone photos. Synthetic relief is approximate, not physically validated.

Generator text/boxes/oracle never enter the worker. Compare the unmodified stable neutral reader and the local observer on exactly the same bytes. Retain both full results even if the global baseline abstains. Measure per-image availability of exact constructed tokens/fragments, false literal proposals, extra characters in edit alignment to the closest constructed token, possible full-token completion on partial imagery, empty readings/technical refusals, OCR calls, wall time, process CPU/RSS and every failure/coverage reason. Partial-image full-sequence scores are null; no unseen character gets full-sequence credit. Constructed truth cannot by itself prove human readability after damage. Text from non-coin objects is valid local text, never evidence of a coin.

Duplicates remain in raw evidence but distinct literals are counted once per image in aggregate scoring. A correct fragment uses >=2 literal characters contained in construction truth; this is optimistic string agreement, not independent spatial/semantic confirmation. `best_retained_pass_exact_sequence` is explicitly an oracle-scored best alternative, not a verified transcript selected by the algorithm. All false alternatives count too. Extra-character alignment diagnostics do not prove that the engine filled an unreadable physical stroke. Real accuracy remains UNMEASURED.

Baseline instrumentation imports the unchanged PR45 job and reports process usage after it finishes; it does not alter recognition. Wall time includes worker startup. CPU/RSS are per parent image worker, include its threads/native libraries but exclude the separate geometry child's CPU/RSS; do not treat them as total system resource usage. No production accuracy or performance claim follows from CI green status.

## Capture workflow proposal — no live activation

1. Retain the first ordinary image immediately. Display measured contrast, neighbor gradient and saturation as uncalibrated flags; flat content can resemble blur. No coin/phone diagnosis is inferred.
2. Show “What we see”: literal UNVERIFIED proposals and marked regions; “What we do not know”: clipping, unprocessed/unknown regions, side/identity; “What is verified”: only technical hashes/coordinates, not numismatic identity.
3. Only a concrete observed quality/clipping gap may propose ONE extra shot: a marked-region detail with surrounding margin, or one sharper full-frame exposure. A technical worker failure requests no photo. Matte background and improved light are optional tips, not archive admission requirements. Missing text alone does not justify inventing a missing year/side request.
4. Preserve source hashes, case ID and history if processing fails or the supplement does not help. Request/used markers must agree with history; resetting a marker cannot request another shot. Reopening retains the same unresolved case. No independent-photo quorum is fabricated from different hashes or duplicate processing.

`capture-plan.mjs` is a pure JSON state proposal, not a durable archive service. It catches inconsistent markers but is not signed/authenticated against a caller forging the entire history. No camera, upload, filesystem discovery or station connection is implemented.

## Reproduction and decision

```
NUMIS_LOCAL_OBSERVATIONS=1 node --test --test-concurrency=1 test/local-observations.test.js
node local-observations/evaluate.mjs development
node local-observations/evaluate.mjs holdout
node local-observations/review.mjs
```

The environment-variable syntax above is schematic; CI sets it structurally and the operator runs it without asking the user to type commands. Outputs/pointers are exclusively new under ignored `.local-runtime`. The portable offline review contains only newly generated images, crops, overlays, raw observations/conflicts, oracle comparison, tests/CI/report and checksums. Human visual acceptance remains pending.

Report improvements AND the cost in false proposals/time before any decision. Do not automatically widen the algorithm or connect to real intake. Another real attempt needs separate explicit approval with exact engine/controller pins and the existing full integrity/one-use/private-output contract. Identity, valuation and passport remain BLOCKED regardless of local reading success.
