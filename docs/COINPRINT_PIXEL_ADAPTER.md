# Pixel-only image adapter, synthetic validation stage

Base: PR43 `2a7df485eb83294177ab18d573939c3d2693e382`. No live route or collection integration. Real photographs and their prepared copies are not accessed.

The new bounded worker accepts image bytes without centre, radius, view or text hints. The public synthetic demonstrations use only a closed generator. Existing localization proposes circles; independent boundary and radial controls inspect unmasked pixels. Safe outer radius remains 0.97. Unknown support is not dropped. Unmasked source regions and hashes remain available in diagnostics. A separate bounded contrast scan proposes a thin profile when no unambiguous circle exists; it cannot establish that the object is a coin edge.

**Known incomplete functionality:** geometric evidence alone cannot reliably label an arbitrary coin obverse versus reverse. The adapter returns UNKNOWN with alternatives rather than inventing a semantic side. Edge/detail alternatives are likewise uncertain. No new OCR path is enabled, and the proposed regions are explicitly ineligible for reading. This stage supplies automatic geometric proposals, not a fully functioning real-image recognition pipeline. Existing PR43 machine reading remains synthetic-only.

Limits: 10 MiB input, 25 Mpx decode, 1600-square context, 640-square detection, 384 MiB V8 heap / 60 seconds / 3 MiB stdout / 64 KiB stderr. Localizer retains its independent 64 MiB/3-second cap. V8 heap does not cap all native/WASM RSS. Localizer starts first and its child exits within 3 seconds, well before the outer deadline. Network transport is denied in both workers. Source pixels are never overwritten.

Tests cover ordinary, offset, small, blurred, dim, relief, edge, detail, clipped, multiple-object, blank and line scenes, plus batches of 1–5 with no assumed registration or source independence. These are geometry/safety tests, not real-photo accuracy. Separate photo failures must not erase others; no semantic fusion or majority decision is permitted.

`image-adapter/blind-controller.mjs` is an explicit preparation-only controller. It performs no file access and always rejects execution. Its printed plan is not a permission token. A blind run is **not ready for approval** on this implementation alone: reliable uncertain view/region handling and cross-photo correspondence remain missing. Next development should test semantic view cues on independently authored synthetic families, without tying fixture IDs to outputs, and then integrate bounded literal reading where coverage is eligible. A new review and explicit real-test approval must precede any access to the prepared three images.

No seventh real attempt, private-image inspection, H: access, station change, merge or deployment. Identity, valuation and passports remain BLOCKED.
