# Local Frame QA

A small, dependency-free browser tool for checking revised raster assets against references.
Designed for independent game artists, UI designers and developers who cannot send project images to a remote service.

**Status: v0.1.0, early experimental release candidate.** No affiliation with any game, AI provider or platform.

## Why
A visual upgrade often changes more than colors: a resized or regenerated image can move edges, alter its aspect ratio or accidentally duplicate a different image.
Local Frame QA compares pairs and makes likely mistakes easier to find. It works without a server or account, can export structured findings, and never modifies source images.

## Run
Open `dist/Local-Frame-QA.html` in a recent browser that supports Canvas and createImageBitmap; the single HTML file includes the complete interface and core. No CDN or network dependency.

1. Choose multiple reference and candidate files (PNG, JPEG, WebP or BMP).
2. Same basename, ignoring extension and case, pairs images: e.g. `room01.webp` and `ROOM01.jpg`. Ambiguous or missing files are flagged.
3. Run the audit. Open the **Inspect** preview for decoded pairs. Export CSV or JSON to review findings later.
4. **Try synthetic demo** uses generated rectangles, not third-party assets. It illustrates correct alignment, a translation, and a missing candidate.

## Interpreting results
- **OK**: sufficient edge agreement under the default heuristic (reference recall ≥ 85%, candidate precision ≥ 70%).
- **REVIEW**: edge metrics below threshold, no measurable edges, or exact duplicate candidate bytes shared by different pairs.
- **FAIL**: missing or ambiguous pair, unsupported/failed decode, or aspect-ratio difference > 1%.
- **Recall** is the fraction of detected reference edge pixels within the chosen Manhattan-distance tolerance of a candidate edge. **Precision** measures the reverse. All calculations use a common aspect-preserving canvas with longest edge ≤ 480 pixels.
- Mean luma difference is computed after compositing transparency onto gray. A lighting change can affect that metric without being geometric displacement.
- SHA-256 candidate duplicates are reported when the browser exposes Web Crypto. If unavailable, the report explicitly says so.
- These are screening heuristics. Scores are not proof of preserved geometry; the tool does not verify collision, occlusion masks, perspective, animation, or game behavior.
- Files are processed sequentially. Limit: 2,000 files total, 24 MiB per file, decoded size ≤ 32 megapixels (the size check is **after** decode). Extremely large/corrupt files and slow hardware may still cause high memory pressure. Cancellation takes effect between pairs.

## Development
Node.js 20+ (tested with Node 24). No npm dependency installation.

```sh
node build.cjs
node --test test/*.test.cjs
```

Source: `src/core.js` (deterministic measurements), `src/app.js` (browser orchestration), `src/template.html`, `src/style.css`. The build inlines these into an offline HTML distribution.

## Privacy and security
The Content Security Policy prohibits outgoing connections and external resources. No analytics, account, persistent store, external service, or copyrighted sample image is included. Files are read in memory and only the user-triggered JSON/CSV download leaves the audit view. Reports may contain filenames and content hashes; share them deliberately. Filenames are rendered with textContent, and text cells in CSV are escaped to reduce spreadsheet formula risks.

## Verification and roadmap
15 deterministic core tests and one build test cover pairing, malformed dimensions, edge metrics, translation, transparency, formula escaping and offline packaging. The browser import, mobile touch interactions, file:// permissions, downloads, memory performance and a full real-asset workflow still need independent on-device testing. See TESTING.md.

Future contributions: cross-browser automation, configurable edge thresholds, optional manual landmarks, and performance profiling. Please open reproducible issues with synthetic or rights-cleared examples only.

## License
Licensed under the MIT license (see LICENSE). No bundled third-party code or game assets.
