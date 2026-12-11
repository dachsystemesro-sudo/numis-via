# Native path diagnostics: no relaxed storage checks

Base PR45 commit: `56c4510bf92a1b5e5f8995037c54911dcd634d38`. This isolated development change does NOT check the original real source path, read any original ZIP/manifest/photo/pixel, start OCR, reserve the seventh attempt, or access collection/live station/H:. It updates the development helper only. Existing deployed executables, source files and permissions are not replaced.

## Immediate error capture and anonymous output

Both `CreateFileW` calls now have `Marshal.GetLastWin32Error()` as the immediately following statement, BEFORE `IsInvalid`, disposal, exception construction or any other operation. The P/Invoke declaration retains `SetLastError=true`. The captured integer is stored separately so later disposal/serialization cannot replace it. Only failed opens emit it; successful opens and unrelated failures never inherit stale last-error data.

`LockPath` keeps its exact original parameters: desired access 0, share 3 (READ|WRITE, no DELETE), OPEN_EXISTING 3, flags `0x02200000`, original null template/security attributes. It still opens and holds every existing ancestor; all NTFS/fixed-volume/synced-root/reparse/offline/hardlink checks stay intact. The write-new call likewise keeps access `0x40000000`, share 0, CREATE_NEW 1 and flags `0x80`. No ACL/owner/policy/Defender/OneDrive change is implemented.

Failed native opens return `valid:false`, the existing symbolic code (`path_open_failed` or `exclusive_file_creation_failed`), `win32_error` (integer), `path_segment_index` (integer) and `path_segment_index_base:0`. Index 0 is the drive root, 1 the next segment, etc.; no path strings, directory names, total path, file contents, OS error message or stack trace is emitted. Error strings are restricted to safe symbolic codes; untrusted exception messages become `native_storage_failed`. Successful `check-source` now also omits its previous basename field. Existing status flags remain fail-closed. No Windows error is guessed when no native failed-open diagnostic exists.

## Tests: distinguish physical observations from simulations

Windows tests compile the actual helper from its current source, verify source/executable hashes, and compile a separate test-only harness. The harness creates a NEW private NTFS synthetic root, never discovers or accepts the real original path, and never modifies existing ACLs or deletes test objects.

Four actual Windows cases: missing leaf, missing parent, metadata open while a DELETE-access handle is held on a NEW empty file (no deletion/DELETE_ON_CLOSE), and ordinary metadata open after releasing that handle. Missing segments must yield code 2 or 3 with the exact expected anonymous index. A genuine sharing failure, if the OS produces one, must yield code 32; a successful access-0 metadata open is separately recorded and is NOT called a sharing failure. The original access/share flags are never changed to force failure.

Because desired access is 0, ordinary DACL denial and even a held DELETE handle do not reliably block metadata opens. No real access-denied outcome is claimed and no ACL is changed to manufacture one. Nine isolated diagnostic-state simulations feed captured integer state through the ACTUAL helper's private exception/JSON serializer: 0, 2, 3, 5, 21, 32, 87, 206, 1117. Codes 5 and 32 are explicitly labelled simulations unless the sharing test actually observes 32. Simulations verify preservation/serialization of diagnostics, NOT OS behavior or the cause of the earlier real failure. Privacy tests cover untrusted exception text, unrelated errors without stale codes, and anonymous-only output. Static regression checks enforce immediate capture and unchanged original call parameters/guards.

The compiled helper is unsigned, built locally from the pinned source with the existing Windows compiler. Hash verification establishes the exact prepared bytes, not a publisher certificate or reproducible-build guarantee. Its SHA256 must be taken from the final prepared artifact, not invented from a previous build; every executable/manifest is new and old helpers remain preserved.

The historical 110-file runtime manifest is updated for ONLY the explicitly authorized CollectionStorage.cs change, with its old/new hashes and authorization recorded. The guard code and all other 109 pins remain unchanged. A regression test additionally freezes their combined digest; this is a precise new source pin, not a disabled integrity check. Initial CI correctly rejected the stale historical native hash before this manifest update.

Windows storage regression scope is seven selected native-relevant cases: Unicode source metadata without disclosure, inherited public ACL refusal, one decoded synthetic coin with exact originals/working copies, exclusive writes/path traversal, single-coin session confirmation, independent disk identity rejection, and corrupted synthetic backup refusal with preserved source/restore snapshots. The last case backs up an empty synthetic collection/header, not real photographs. Full test discovery runs separately on Linux CI. An initial unfiltered local Windows station suite was stopped because its full native subprocess workload was prolonged; it is not reported as passing. Final logs/CI report the selected Windows scope explicitly. No production runtime timeout, image budget or safety threshold is raised.

## Proposed NEXT separately approved metadata check (not executed)

1. Review the final commit, source SHA256, exact newly prepared executable SHA256 and synthetic/CI results. The prior prepared helper/approval is not silently reused for a new check.
2. Obtain a NEW explicit user approval for exactly ONE `check-source` on the previously approved original path. This is neither phase A nor inference approval.
3. Before any source-path operation, verify the final clean code state and actual helper bytes against that approved record. Do not compile/replace the helper at check time.
4. Invoke only the exact existing prepared executable with `check-source` ONCE. Capture exit code, safe launch error if any, valid/error and optional numeric Win32/index/base fields. Export only this allowlist; never raw paths/stacks/messages. Do not open the ZIP contents, hash it, read its manifest/photos, decode pixels, reserve any attempt or retry.
5. On rejection stop and report the ACTUAL numbers. An index alone identifies a position, not a private name; a Win32 code alone must not trigger ACL edits, moves, hydration, share changes or a retry. Propose a case-specific remedy for separate review. If the check passes, also stop: that does NOT authorize phase A or OCR.

No additional check of the original path has been run during this task. Identity=null, valuation=false, passport=false and BLOCKED remain.
