# Blind diagnostic controller: security supplement to PR45

The modern-only compatibility restrictions below are supplemented by [the separate legacy read-only approval flow](COINPRINT_LEGACY_COMPATIBILITY.md). Original legacy source bytes are never rewritten; separately frozen real pixel evidence and a second approval are mandatory before any legacy inference.

This document supersedes the older PR45 blind plan. No real data is accessed during development. The recognition algorithm, 0.97 boundary and its time/memory/image limits are unchanged. This library has no CLI, endpoint, input discovery or automatic connection to the station. A new explicit operator approval is required for real inputs. An approval record is a trusted procedural gate, not a signature or proof of the approving person's identity.

## Exact input contract and approval

`executeApproved(approval, sourceZipPath)` accepts a specifically approved local C: ZIP, not the old preparation directory. The clean Git HEAD and controller SHA256 must match the approval. Approval includes a new `APPROVAL-UUID`, purpose `single_blind_diagnostic_batch`, `explicit_user_approval: true`, and `source_zip: {bytes, sha256, manifest_bytes, manifest_sha256}`. The user-supplied original ZIP hash must remain the external trust anchor; do not generate a replacement source package to bypass a mismatch. No expected text, identity, side, year, coordinates or catalogue input is accepted by the image worker.

The supported ZIP profile is deliberately narrow: four flat regular files, `foto_01.webp`, `foto_02.webp`, `foto_03.webp`, `manifest.json`; stored or raw-deflated data; no encryption, descriptors, ZIP64, comments, extra fields, directories, links, duplicate names, overlaps, gaps, prefix or trailing data. Both directory/local headers, sizes and CRC32 must agree. ZIP <=32 MiB, each image <=10 MiB, manifest <=64 KiB, three images only. Inflation is bounded to the declared capped size. The archive is parsed in memory, never extracted using paths from the archive.

Manifest must be compact UTF8 JSON (`JSON.stringify` round-trip byte equality, hence no duplicate keys/BOM/whitespace ambiguity) with exactly:

```
{"schema":"numis-blind-input/1","canonical_pixels":"oriented-srgb-rgba8-v1","files":[
  {"file":"foto_01.webp","bytes":123,"sha256":"64 lowercase hex","pixel_sha256":"64 lowercase hex","width":100,"height":100},
  {"file":"foto_02.webp","bytes":123,"sha256":"64 lowercase hex","pixel_sha256":"64 lowercase hex","width":100,"height":100},
  {"file":"foto_03.webp","bytes":123,"sha256":"64 lowercase hex","pixel_sha256":"64 lowercase hex","width":100,"height":100}
]}
```

The example is illustrative, not a runnable manifest. Manifest hash/size are independently pinned in the approval, all three byte hashes/sizes and decoded pixel hashes/dimensions must match. Canonical pixels: single-frame WebP, EXIF orientation applied, sRGB, unsigned RGBA8, four channels, row-major. SHA256 is over UTF8 `${width}x${height}:rgba\0` followed by all decoded RGBA bytes, not a resized/thumbnail raster. Decoder is pinned sharp/libvips from the commit/lockfile, input <=25 Mpx, separate 384 MiB V8 heap / 30 s / 4096-byte stdout / 64 KiB stderr worker, local transport denied. V8 heap does not fully cap native decoder allocations. This added integrity stage does not alter recognition budgets.

**Compatibility with the existing real ZIP has NOT been checked.** Its bytes or manifest have not been opened. A different manifest convention, canonical pixel definition or ZIP layout causes a pre-inference stop, not an automatic conversion, new hashes or an inference retry. Any compatibility work on that real source needs separately authorized read-only preparation. Do not describe the three real inputs as validated under this contract.

## Durable one-use lifecycle and post-verification

1. Validate approval structure, clean toolchain binding and Windows/internal C: constraint without source access.
2. Create an exclusive, private NTFS reservation in `%LOCALAPPDATA%/NUMIS-VIA-BlindApprovalReservations`. Reservation records the chosen NEW run root. Reusing the ID fails, even after preflight failure, storage failure or interruption. Initialization failures get a separate immutable failure record if storage is writable.
3. Create a NEW private `%LOCALAPPDATA%/NUMIS-VIA-BlindDiagnostic-UUID` with input/results/events/export. Only new ACLs are created; existing source permissions are never changed. Native source validation rejects reparse/hardlink hazards. Stable-handle reads check size and timestamps across the read. No collection/station/history/H: access occurs.
4. Persist STARTED, validate original ZIP hash/size, profile, pinned manifest and all three byte/pixel hashes before inference.
5. Store byte-identical source ZIP and manifest, and write exactly three fresh working copies. Read every copy back FROM DISK and recompute byte/pixel hashes/dimensions. Read back the stored ZIP/manifest too. Inference receives the verified disk-copy buffers, never an expected answer or catalogue hint.
6. Persist INFERENCE_STARTED before exactly one serial batch, at most three unchanged per-image recognition jobs. No automatic retry. Integrity/network faults retain the existing batch-stop behavior; ordinary image-processing failures remain explicitly BLOCKED per image.
7. Even if inference throws, re-read original source ZIP and verify profile/manifest/bytes/pixels; recheck stored ZIP/manifest and all disk copies including decoded pixels. A mismatch prevents completion. Persist post-check and success/failure outcome. All outcomes retain identity=null/value=false/passport=false.

Events are separate CREATE_NEW files with sequence and previous-file SHA256, flushed using the existing native FileStream.Flush(true). They are accidental-corruption diagnostics, not signed/tamper-proof evidence. A valid terminal record binds the final event and saved batch. An abrupt kill/power failure cannot write a terminal outcome; the existing reservation/journal reports `INCOMPLETE_NO_RETRY`. It cannot by itself distinguish an interrupted process from a still-running one. `inspectAttempt(id)` is read-only and NEVER resumes inference. A storage failure can prevent writing the failure record; the durable reservation remains the fallback. No claim is made about recovery from physical disk loss or hardware ignoring flush.

## Private viewer and safe technical export

After a completed batch (which can contain individual BLOCKED photo errors), controller creates a static private `index.html`, displaying the three private working originals and literal unverified observations/coordinates. Values are HTML-escaped. CSP disallows scripts and network requests; image links are relative, and no server is started. Raw per-photo/batch JSON may contain private patches and stays inside the private run. It is not shareable.

`export/` contains ONLY allowlisted `technical-report.json`, Slovak `SPRAVA.txt` and per-file SHA256 manifest. It excludes photographs, crops, base64, EXIF, OCR text, image hashes, source/case IDs, user names/paths, private exception text and credentials. It reports booleans/counts, toolchain commit/controller hash, and BLOCKED status. No public text transcription is implied by counts. Viewer and export are created only after successful post-integrity; preflight/storage/inference exceptions leave the private journal/failure record and do not claim a ready viewer/export. The controller does NOT itself open Chrome, create a Desktop ZIP or copy an export elsewhere. Those are separately performed local operator steps; a real-results ZIP may contain ONLY `export/` after an explicit privacy check, never the run root.

## Tests and real-use stop

Synthetic tests cover stored/deflated packages, EXIF orientation, byte/pixel/size/dimension/name pins, bad manifest, CRC and malformed archives, corrupted copy readback, storage fault, source/copy post-change, processing exception, identity-unlock attempt, result/source mismatch, journal corruption, actual abrupt child termination, export leakage and HTML escaping. Windows integration exercises the actual production facade and unchanged image reader on a NEW synthetic-only ZIP; reservation replay is refused for both success and initialization failure. Test doubles used for fault injection are labelled orchestration tests, not OCR accuracy measurements.

No seventh real test is authorized. After review, ask separately for ONE limited diagnostic batch bound to the exact final commit, controller hash, original ZIP hash and an independently frozen compatible manifest hash/size. Stop before inference on ANY mismatch; no automatic retry/conversion. At most three photo jobs, no claim of same physical coin or full inscription/identity, source ZIP and private copies verified before/after. Never access or modify collection, live station or H:. Identity, valuation and digital passport remain BLOCKED.
