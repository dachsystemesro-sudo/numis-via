# Large lossless working copies: isolated fix

A camera JPEG below the 10 MiB input cap may expand beyond 12 MiB when decoded
to the existing oriented sRGB RGBA lossless PNG representation. The old archive
rejected that representation during preflight, before creating any coin
directory. A preceding station `import_intent` can therefore remain pending
even when the archive has no partial coin. Pending intent is not proof of a
committed card, and must not be automatically retried or erased.

This fix keeps the original JPEG, 25M decoded-pixel ceiling, lossless processing
version and all SHA-256 checks. It permits a working PNG up to 110 MiB (enough
for the bounded decoded RGBA data plus PNG overhead). The aggregate 128 MiB
batch budget and 4 GiB backup budget remain in force. It does not downscale,
recompress with loss, change duplicate rules, relax ACLs or allow overwrites.

The native writer accepts a raw, length-framed binary stdin payload, bounded
at 110 MiB. Short, excess, zero and oversized payloads are refused before file
creation. Existing protected NTFS creation, owner/ACL validation, path locks,
link rejection, CREATE_NEW and flush checks still apply. The old bounded Base64
mode is retained for compatibility; the archive uses the binary mode to avoid
Base64 expansion. Archive verification, snapshot hashing, backup and restore
use the same bounded file limit.

`test/large-working-copy.test.js` generates synthetic high-resolution JPEGs
without user imagery. It first reproduces the old `working_copy_resource_limit`
failure, then exercises the corrected archive/restore path with a PNG above
12 MiB, exact original and working hashes, unchanged source timestamps,
corruption rejection, native framing, no overwrites and the unchanged batch
limit. Only physical disk topology is simulated; all writes, ACL checks,
hashing and restore API validation are real. No test writes to the user's
external disk or live station root.

## Proposed recovery, requiring separate operator approval

1. Record a read-only checkpoint of the live journal head, selected source and
   staged hashes, current collection snapshot, and known backup inventories.
2. Verify that the exact failed intent has no committed or partial coin. If
   anything differs or any uncertain write is found, stop for further review.
3. After approval, first create a fresh private checkpoint of the existing
   journal and staging data. Load the tested code while preserving every old
   event and staging file. Record explicit authorization of a controlled
   continuation referring to the failed intent, without clearing its pending
   state, rewinding revisions, or creating an unrelated session. This patch
   supplies no automatic recovery or retry.
4. Require the exact selected photograph to be confirmed for that continuation.
   Perform one controlled attempt through the archive API. Only a verified
   success may advance the session to committed in a new journal event; verify
   the card, original bytes and working PNG. Identity and valuation stay blocked.
5. Execute only the separately authorized real backup, verify all manifest
   hashes and restore to a fresh test directory. A saved coin with a failed
   backup remains saved but blocks further import.

This document is a proposal, not authorization to alter a real pending import.
The fix must remain isolated until the operator approves that intervention.
