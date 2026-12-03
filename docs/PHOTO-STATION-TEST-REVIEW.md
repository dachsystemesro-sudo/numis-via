# Photo station: review of the 69 local failures (2026-12-03)

## Historical full local run: 441 passed / 69 failed / 510 total

This is a diagnosis of the preserved local Windows run, not a claim that the
full suite passed. Every failing test is listed without private paths or raw
logs in `photo-station-test-review-20261203.json`.

| Suite | Failures | Confirmed cause | Consequence for this station |
| --- | ---: | --- | --- |
| catalogue-workflow | 6 | `bash` cannot be spawned; the shell workflow never executes | Catalogue publishing is untested locally; station never calls this shell workflow. Linux CI must validate it. |
| pilot-assets | 6 | Five success-path tests hit the explicit Windows rejection in the POSIX private-file validator; one cannot create a symlink (`EPERM`) | The existing image benchmark cannot run here. Identity/valuation/pilot acceptance must stay blocked. These tests do not exercise collection storage. |
| reference-source-audit | 15 | Thirteen hit `private_vault_required` because this source-vault implementation explicitly rejects Windows; two cannot create symlinks | Private source-document retrieval is unavailable through that old API on this machine. Do not equate this with validated references or weaken permission checks. |
| specimen-intake | 35 | Twelve direct `powershell_script_security_block`; 23 dependent tests lack their shared dossier fixture after initialization was blocked | This is a real limitation of the legacy intake/dossier workflow. Its actual-OS storage checks were NOT validated locally. |
| specimen-local-prepare | 1 | Same PowerShell security block before vault creation | Legacy preparation cannot be substituted for a successful native archive import. |
| windows-helper | 4 | `python` resolves to the Windows application alias, not a working Python interpreter; exit 9009 | ZIP unpack/reproduction tests cannot run locally. Reproduction and packaged checks remain required in CI. The photo station does not execute this ZIP or require Python. |
| windows-intake-diagnostics | 2 | Tests assume `helper_started=true` / complete diagnosis, while the helper was correctly blocked | An assumption in the legacy tests is incompatible with the local policy. The station must not override policy to make these tests green. |
| **Total** | **69** | **13 direct script blocks + 23 dependent fixture failures + 33 other failures** | **None is evidence that the new native path passed; that needs separate tests.** |

Windows PowerShell **5.1** was rechecked read-only: MachinePolicy, UserPolicy,
Process and CurrentUser are Undefined; LocalMachine is Restricted. PowerShell
7 may report a different policy and must not be used to diagnose the 5.1
helper. No policy, Defender, registry, existing ACL or signing trust was changed.
The legacy script was not unblocked, signed with invented trust, or run with a
policy override. Windows-only negative permission tests are exercised by the
new native provider on newly created synthetic objects instead.

## Actual defect found in Windows CI

On PR #31 head `4a7e0be09f4d91792ff3da4d3bea3c3717af0951`, Linux passed
508 tests with 2 explicit skips. Both Windows jobs failed when concurrent Node
test processes published the same `collection-<source-hash>.exe`; `COPYFILE_EXCL`
correctly rejected the second writer with `EEXIST`. That can block startup and
is relevant to archive availability, even though no overwrite occurred.

Both native build caches now have an independent random process-session
namespace. A process reuses only its own source/executable/manifest pair and
still checks SHA-256 on every access. Directory creation tolerates concurrent
creation and rechecks links. Existing cache objects are neither overwritten
nor removed. A regression test starts four Node processes concurrently,
compiles and invokes both providers, and verifies private storage operations.
A second test alters only newly created test cache objects and requires both
integrity checks to refuse them. No security setting or protection was relaxed.

## Relevant verification and scope

The local native test group is `private-collection`, `photo-station`,
`station-backup-policy`, and `native-build-concurrency`. It tests NTFS ACL and
link rejection, decoding, duplicates, source preservation, SHA-256, session
separation, durable uncertain imports, target identity, approval gates, backup
manifest and restore, failed automatic backup after a saved coin, and recovery
of the pending obligation after restart. Only disk topology is simulated in
portable tests; this is explicitly not physical photo accuracy or real coins.
CI additionally runs the full Linux suite and the inherited Windows regression
suite on Node 22/24. Results must be read from the exact final commit.

A separate local physical test on the selected external NTFS disk restored one
synthetic coin with two generated photos, a document, versioned cards, reports
and index. Hashes and the archive API validated the restored copy. Only a new
private target and synthetic backup were created. This does not constitute
approval or successful backup of the user's real photographs.

## First controlled real coin

The collection API and manual-folder mode can be assessed independently of
the old PowerShell intake and benchmark. A real import still needs explicit
same-physical-coin selection and a separately approved backup plan. Real backup
and automatic backup remain disabled until that approval; synthetic success
does not grant it. An interrupted or failed backup blocks the next import.

Samsung WPD enumeration/inventory was observed, but a successful physical MTP
byte transfer was not observed before disconnection. The MTP route therefore
is not hardware-accepted yet. Use a user-confirmed local-folder selection for
the first controlled trial, or first reconnect Samsung and verify its transfer.
The collection currently has no archived real coin. The older six-photo intake
is a separate archive and is not silently migrated or included in this backup.
No bulk import, identity confirmation, valuation, merge or deployment follows
from any test result.
