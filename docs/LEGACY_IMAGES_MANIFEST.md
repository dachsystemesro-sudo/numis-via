# Exact legacy images profile (PR45 supplement)

Base commit: b0bc9f29b805cadb604fe6db2571c1107a65893c. This adds a second narrow representation under `numis-via-blind-photo-test/1`. It does not change OCR, pixel decoding, 0.97, storage protection, ZIP/header/CRC limits, externally frozen source hashes or approval gates. The original source has not been downloaded/restored/located, opened, checked or decoded during this development task. No real phase A, seventh attempt, collection/live station/H: access, merge or deployment.

## Accepted images form

Root must contain `schema: numis-via-blind-photo-test/1` and exactly one of `images` or `files`. Both keys together (even if null/empty) are ambiguous and rejected. For `images`, exactly THREE unique neutral WebP names are required, each with EXACTLY `file`, `sha256`, `bytes`, `width_px`, `height_px`, `type`. No aliases or extra image fields are accepted. `type` must equal `image/webp`; byte hash must be lowercase SHA256; size must be a positive safe integer <=10 MiB. Both dimensions must be positive safe integers and their product <=25 Mpx. Names remain foto_01.webp, foto_02.webp, foto_03.webp. Entry order is normalized by those neutral names, not used as a side/view identity.

Already tested `files` aliases and strict canonical `numis-blind-input/1` remain supported. Formatted LF/CRLF legacy JSON is accepted without rewriting the manifest. Duplicate-aware bounded JSON, exact file allowlists, existing opaque top-level scalar/short-list metadata rules, ZIP size <=32 MiB and all other protections remain. The three original byte hashes/sizes are checked before any pixel worker is invoked. Original ZIP/manifest hashes are external trust anchors, never silently replaced or recomputed to authorize a changed real source.

Top-level descriptive text, country/year-like labels or scalar coordinate lists are NOT identity evidence. They are never forwarded to decoding/reading, returned in the frozen receipt or used to select a crop, centre, radius, expected text or identity. Unknown nested metadata and extra image-record fields remain blocked.

## Dimensions are checked claims, never reading hints

`width_px` and `height_px` are interpreted as the encoded WebP canvas dimensions BEFORE EXIF orientation. They are verified against actual original RIFF/VP8X/VP8L/VP8 headers using a bounded integrity-only parser (<=64 chunks, exact RIFF length, bounded chunks, one frame). Contradictions block before pixel decoding. The existing bounded full single-frame WebP decoder remains authoritative for actual pixels, format/decoder validity and canonical oriented sRGB RGBA8 dimensions/hashes. It is unchanged. The header parser does not replace full decoding or establish semantics, image quality, object location or identity.

A synthetic EXIF-6 case deliberately declares encoded 112x80 while measured canonical dimensions are 80x112. Correct rotation is accepted; the encoded claims do not override the measured canonical frame. Canonical hashes still cover UTF8 `${width}x${height}:rgba\0` plus all actual oriented RGBA8 bytes at original resolution. No invented pixel fingerprints or metadata-derived coordinates are supplied to recognition. If the real source uses a different dimension convention, compatibility must stop for review rather than silently reinterpret it.

## Validation and future read-only phase A

New synthetic tests cover exact images fields, lossless/lossy/extended WebP, EXIF orientation, LF/CRLF and entry order, previous formats, both list keys, unknown/missing fields, MIME mismatch, byte/size/hash mismatch, impossible/contradictory dimensions, duplicate/traversal names, malformed container/JSON, opaque metadata isolation and frozen receipt requirements. A real Windows invocation of the unchanged compatibility library uses ONLY a NEW synthetic ZIP, with application writes blocked; no OCR or attempt reservation occurs. A separate orchestrator simulation tests unchanged source/post-integrity/BLOCKED behavior and is not an OCR accuracy trial.

The user's statement that the intact original exists in ChatGPT is external information, not a local verification result. This task does not restore/download it or check whether it has been restored. Any future phase A remains conditional on the original package being present at the approved local path and NEW explicit permission tied to the final clean commit, read-only checker SHA256, original ZIP/manifest size+SHA256 and prepared native checker hashes. The original source ZIP and manifest must stay immutable. Phase A alone can decode pixels and produce a NEW private C: frozen receipt, without OCR or a diagnostic reservation. Only after independent receipt review could ANOTHER approval permit a diagnostic batch. No such real permission is created or consumed by this development task.

All evidence remains unverified for identity. Identity=null, valuation=false, passport=false and BLOCKED remain.
