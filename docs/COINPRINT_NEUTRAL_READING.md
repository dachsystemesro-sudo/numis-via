# Neutral multiview preliminary reading

Base PR44: `43e67e3a6cae4d66e8bddd43f813a984e7316c2d`. No real photographs, prepared copies, collection, station or H: are accessed. New isolated library only; no live/public HTTP endpoint or archive integration.

## Neutral labels and membership

Official obverse/reverse is not required or inferred. The first detected face is labelled side A; later faces are side B candidates, **not confirmed different sides**. Thin profiles remain edge candidates; ambiguous regions remain unknown. A label is a review handle, not numismatic meaning. Exact byte equality establishes only repeated image data, not physical identity. Otherwise same coin, same/different side and correspondence remain UNVERIFIED. There is deliberately no fusion, vote, or fabricated source quorum. This implementation does not solve independent physical-object verification or geometric cross-view registration.

## Reading eligibility

PR43's isolated Tesseract SPARSE_TEXT/AUTO and separate procedural-glyph verification pattern is reused in a new bytes-only worker. It imports no fixture generator, expected text, centre, radius, human transcript or catalogue. The old synthetic-only API stays closed and unchanged. The new worker automatically localizes the disk and runs the existing independent boundary and annular guards. All their outputs and uncertainty remain in the result.

A **separate central-patch coverage purpose** is implemented, without relaxing annular coverage. Original unmasked pixels are scanned with the existing local-mean radius 5 and contrast threshold 8, bounded to 1600² and 3000 components. Single-pixel components are included. Components wholly inside radial 0.8 form a provisional central support union, expanded by 8 real pixels; every crop corner must remain within 0.97 and no excluded residual component may intersect the crop. Any uncertainty blocks this patch. Boundary consistency remains mandatory. All support belonging to a selected component is retained. The 0.8 selection defines the central purpose only, not a declaration that outer strokes are noise or dispensable. Outer regions remain unknown/BLOCKED. No annular reading is enabled by central success.

Only this independently eligible unmasked patch reaches actual OCR and geometry. Doslovné návrhy remain UNVERIFIED; false fragments are retained. The geometry sees only pixels, never OCR text or boxes. Same photograph still counts as one source, and shared Noto generator/verifier font does not prove training-lineage independence. OCR failure does not erase geometry; geometry incompleteness does not promote OCR. Whole-image coverage and final identity remain blocked.

Limits remain 10 MiB input, 25 Mpx decoding, 1600² working raster, 384 MiB V8 heap / 60 s / 3 MiB stdout / 64 KiB stderr; localizer 3 s / 64 MiB, geometry 5 s / 64 MiB, 128 words per OCR mode and 128 geometric groups. Native/WASM allocations are not fully capped by a V8 heap limit. Children are launched at the beginning of their respective stages and have their independent short deadlines. Inference network transport is denied. Original bytes are never rewritten.

## Synthetic evidence and accuracy

Two independently drawn forward families are used: pinned Noto outlines and hand-authored bitmap stencil characters. Conditions: plain, wood-like and carpet-like background, dim light, blur, JPEG phone simulation, relief and wear. Controls: blank disk, rim-only disk, actual boundary mark, edge and alternative face. Fictional shield/arc and arbitrary denomination/year-like legends are test artifacts, **not authoritative national-symbol references**. SVG arc rendering uses host text rasterization and may differ between platforms; hashes bind actual produced pixels. No oracle or generator coordinates enter the reading worker.

Report process success separately from localization, regional eligibility, exact central-string match, edit distance, expected-token recall and extraneous literal proposals. Rates are stratified by family/condition. Keep blocked/error cases in the denominator and show null reading metrics when no reading ran. This is a tiny deterministic development benchmark, not held-out or real-photo accuracy. Cross-photo lifecycle calls may repeat the same generated input; they are not independent recognition trials.

## Legacy radial diagnosis

The PR44 synthetic scenes are replayed unchanged and their exact guard reasons recorded. Blank disk and missing text are not inferred from low OCR confidence. Rim-only controls isolate responses from the disk edge; a boundary-mark control must remain blocked at the annulus. Probe extent 1.02 plus margin can propose a radius beyond 0.97, including for rasterized rim tangential responses. No boundary or single-pixel support is ignored to make the test pass. There is no validated semantic classifier that can universally distinguish rim from glyph support.

## Future blind-test proposal (not executed)

**Superseded by [the exact ZIP/controller security contract](COINPRINT_BLIND_CONTROLLER.md).** The new facade takes a source ZIP, not the old preparation directory. Original ZIP/manifest/byte/canonical-pixel pins, durable reservations/journal, disk-copy readback, post-verification and the exact viewer/export limitations are specified there. Compatibility of the real prepared package is untested; no real source was opened.

After independent review, a separately approved one-use controller may verify the already prepared ZIP and byte/pixel hashes, copy inputs into a NEW private C: run root, and publish an exclusive attempt_started record. One batch of three serial readNeutral calls; no retry or fallback after failure. Record raw observations, rejected regions, geometry, mappings, hashes and faults separately per photo. Labels A/B are neutral handles; do not assert same coin or merge unregistered text. Local private viewer only; shareable ZIP technical reports only, with no photographs or derivatives. Recheck source ZIP and copies afterwards. Existing collection, station/history and H: must not even be opened.

The preparation controller remains disabled now. Independent review must first decide whether this limited diagnostic scope is acceptable; it does not promise complete inscriptions, identity, side pairing or accuracy. A real attempt requires a new explicit approval tied to the final engine commit and controller SHA-256. Identity=null, valuation=false and passport=false throughout; no merge or deployment.
