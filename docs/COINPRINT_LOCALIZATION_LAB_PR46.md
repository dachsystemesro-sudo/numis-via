# PR46: bounded localization experiment after the seventh diagnostic batch

Base: `b07477afe46b4f50f7d95bbe1c8ed8d80511e39d` / PR45. This is a synthetic-only, offline experiment. It does not replace the real reader, controller, pixel checker, archive or station. No real photograph, private crop, raw real result, collection, station history or H: data is read. The user-supplied symbolic failure codes are the only real-test information used.

## Algorithm-level causes, not claims about the photographs

* The baseline gradient detector scans radii ascending, then equal-valued voting peaks in raster order. Every proposed center consumes a full 96-ray check. Texture can consume 1,984 coarse checks on smaller radii before the desired radius is considered. Region fallback has 64 reserved coarse checks; it cannot recover arbitrarily many missing gradient hypotheses.
* `coin_boundary_incomplete` means the best plausible disk failed the fixed 0.94 support / 0.75 minimum-sector requirements, not proof the physical object is cropped. `localization_search_limit` means bounded search was incomplete, not absence of a coin.
* Boundary verification compares medians at five inner and three outer reference radii. At least one uniquely supported level crossing is required on each of 96 sampled rays. Missing reference contrast produces `boundary_image_support_missing`; repeated same-polarity crossings produce competing transitions. More than three retained transitions per ray causes truncated diagnostics with aggregate omission bounds. This uncertainty remains blocking.
* A missing or competing ray also prevents a 96-point fit. The resulting geometric disagreement is therefore not a separate independent photographic observation. Inner relief/reference contamination, multiple rims and varying illumination can trigger this algorithmic chain on generated images; no such feature is asserted for a real photograph.
* Tangential radial energy above the adaptive threshold is grouped into runs. A wide run (>0.48 normalized radius) causes `radial_texture_ambiguous` before the unmasked stroke guard. Rim discretization, connected relief and background transitions can contribute energy. A constant empty disk can have no text band, which is an honest missing observation, not an engine failure.

## Implemented experiment and unchanged protections

`localization-lab/ranked-gradient.mjs` is an explicit derivative of the frozen gradient detector. It divides the existing 1,984 primary checks fairly over all radii and ranks peaks by vote strength within each radius. Acceptance thresholds, angles, gradient sampling, 64 retained proposals, 1,000 refinement checks, 64 reserved fallback checks and 0.97 safe radius remain unchanged. No catalog, expected text, year, center or radius enters the worker.

All retained coarse hypotheses have locations/radii/support scores, including hypotheses merged by the existing NMS. Unmeasured peaks have a count and aggregate center/radius envelope. Individual unmeasured boundaries remain UNKNOWN; they cannot be described as fully inspected or ignored. Candidate overflow is explicitly unknown. The output is a disk proposal, never a confirmed coin. `unmeasured_candidates_block_reading` is true if candidate coverage is incomplete. **This experiment does not enable any OCR**, even when a geometric proposal succeeds.

`diagnostics.mjs` preserves every original boundary blocking reason and identifies missing, competing and truncated rays, including original retained intervals/omission bounds and parent/image SHA256. It does not select a convenient crossing or remove pixels. Boundary/radial production algorithms remain unchanged.

`noncircular.mjs` separately records a bounded contrast box and possible thin/clipped geometry without requiring a full circle. A thin object has alternatives edge/detail/unrelated line; the output stays `UNKNOWN`. It has no numismatic side inference, glyph reading or identity authority. An auxiliary branch `experiment/coinprint-noncircular-20261211` preserves this review snapshot separately from the PR46 working branch. It is not connected to production.

Both algorithms run in isolated child processes through the existing 3-second / 64 MiB V8 heap / 8 MiB semi-space / bounded-stdio runner and transport denial/watchdog. Actual maxRSS and CPU are measured. V8 heap is not a complete native-process-memory cap. Image decoding uses existing bounded sharp options. The evaluator's boundary/radial measurements are synchronous offline synthetic benchmarking, not a new exposed runtime API.

## Benchmark and interpretation

The immutable `localization-lab/benchmark-plan.json` defines 72 development and 72 held-out generated cases in 24 conditions. Held-out seeds and frame geometry differ; no holdout is used to tune the implementation. This is not an external real-data blind test. The raster generator creates textured carpet/wood/table, nearby vertical lines, shadows/glare, relief/ring competitors, weak edges, occlusion/clipping, thin/detail views, multiple disks, empty scenes, circular decoys, size/rotation variations and simulated phone noise/blur/dim light. Its masks/parameters go only to the evaluator and renderer; worker input has exactly width/height/gray bytes.

Both methods receive the same standard `makeContext` output including blur 1.2. Boundary/radial checks use unchanged original generated grayscale pixels with explicit hash bindings. Report separately:

* correct disk proposal within max(3 px, 3% radius), false proposal on negative/wrong-geometry scenes;
* consistent boundary, and consistent boundary on a negative/wrong-geometry scene (`incorrect_boundary_acceptance`, including circular decoys);
* selected radial band and actual coverage of oracle annular stroke pixels (r >= 0.45); central strokes are counted separately;
* safe rejection, unknown search coverage, retained blocking codes, coarse/refinement checks, elapsed worker time, CPU and peak RSS;
* semantic acceptances = 0, OCR/glyph-reading calls = 0, literal reading accuracy = N/A, real accuracy = UNMEASURED.

The final development comparison localized 48/51 positive full disks correctly with either method, plus 3 circular-decoy false proposals. Both had 42 consistent boundaries, including 3 negative-decoy acceptances, 38 selected radial bands and 29 with complete oracle annular-stroke coverage. The ranked variant reduced maximum coarse checks from 1,984 to 778, but increased mean time on this machine and reports unmeasured candidate coverage on 64/72 cases. **This is not a demonstrated localization-accuracy improvement or a ready real-photo replacement.** Raw evidence and all failures remain in the portable review bundle. Final held-out and exact-commit CI results are added to that bundle and PR description after execution.

## Preliminary reading safety decision and next step

Shape-only unverified observations can safely persist independently of global coin identity. Text reading with uncertain global boundaries is not enabled here: an independently bounded patch would still need complete included support, retained ambiguity, reversible coordinates, hashes and separate OCR/geometric checks. Declaring a patch must not hide a potentially decisive rim mark or turn a missing full-disk result into identity evidence. No new OCR API or production route is introduced.

Next: review synthetic failure families and candidate-omission diagnostics independently; design a more discriminating, bounded proposal mechanism if needed. Do not tune on real photos. Before any eighth real batch, present the exact new engine/controller hashes, original package/receipt verification, one-use reservation, expected writes, post-integrity and private/safe-export separation for new explicit user approval. Existing real approvals are not reusable. Identity=null; valuation and passport remain BLOCKED.

## Reproduction

```
node --test --test-concurrency=1 test/localization-lab.test.js
node localization-lab/evaluate.mjs development
node localization-lab/evaluate.mjs holdout
node localization-lab/review.mjs
```

Each evaluator writes a NEW `.local-runtime` result directory; duplicate pointers fail rather than overwrite an existing report. Holdout comparison must run after freezing the code. Review HTML is portable with relative links and no network. Human visual acceptance remains pending. Desktop ZIP sealing reads and hashes every completed ZIP entry, never includes private data, and never overwrites an existing ZIP.

Branch-scoped `vercel.json` disables Git-triggered deployments for the two experimental branches only, following [Vercel's git.deploymentEnabled configuration](https://vercel.com/docs/project-configuration/git-configuration). No remote project settings or production branch are changed.
