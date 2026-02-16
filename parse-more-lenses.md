# Parse plan — `Yes, FF lenses on GFX.html`

## Summary 🎯
Short plan for reliably parsing the HTML table in `src/data/more-lenses/Yes, FF lenses on GFX.html`. Covers extracting legend → color mapping, reading cell background colours, converting legend text to quantifiable coverage, sanitizing lens names, computing image-circle diameters per format column, and producing typed JSON output suitable for ingestion.

---

## Goals
- Produce a deterministic parser that converts each HTML row into a normalized lens object.
- Derive image-circle diameters (mm) per aspect-ratio/format column by combining legend semantics + camera sensor geometry.
- Keep parsing robust against CSS-in-external-files (resolve styles) and small color variations.

---

## High-level approach (recommended)
1. Load the HTML and inline any stylesheet used by the page (the `resources/sheet.css` file in the same folder).
2. Render DOM using `jsdom` (or `puppeteer` for hardest cases) so `getComputedStyle` / inline-style lookup becomes reliable.
3. Extract the legend: map legend cell color → canonical legend text.
4. Parse header to identify "tested on" camera/body and column aspect ratios.
5. Parse each data row, sanitize lens name, extract mount/manufacturer/focal-range.
6. For each coverage cell: read background color, match to legend (exact or nearest), convert to coverageType + numeric factor, compute image circle (mm).
7. Emit normalized objects and unit tests.

Tools/libraries: `jsdom` + `css`/`cssom` or `puppeteer` (fallback). Use TypeScript and add unit tests with Vitest.

---

## Construction guidelines (detailed)
### 1) Legend & color → semantics
- Find legend block (usually a table or set of cells labeled with explanatory text).
- For each legend-item: capture `computedStyle.backgroundColor` (normalize to hex) and the text content.
- Ignore speculative/untested annotations in legend text (e.g., phrases like "at least it should", "probably", "seems to") — these are not verified measurements and must not be used to derive numeric coverage values. Record such phrases as `note` on the legend item and flag for manual review.
- Build a color→legend mapping map used to decode table cells.
- Matching strategy: exact match first; if not exact, use nearest color match with delta-E (or simple RGB Euclidean) and a configurable tolerance.

Example legend entry parsed result:
```json
{"color":"#97c140","text":"No hard vignetting","meaning":"full-coverage"}
```

### 2) Legend text → quantifiable scale factor
- Convert semantic phrases to a canonical coverageType and coverageFactor (multiplier of the *tested sensor diagonal*).
- Suggested canonical coverageTypes and default factors (adjustable):
  - `full` / "no hard vignetting" => factor = 1.00 (image circle >= sensor diagonal)
  - `slight_falloff` / "mild corner falloff" => factor = 1.02
  - `partial` / "corners cut" => factor = 0.95
  - `insufficient` / "vignetting" => factor = 0.90
  - explicit format label (e.g. "covers 6x7") => compute exact diagonal for that format

Note: factors are conservative defaults — we store both `coverageFactor` and the original legend text so consumers can refine later.

### 3) Camera body & aspect-ratio columns
- Parse the table header for the "tested on" camera info (e.g. `GFX 50S`).
- Use a sensor lookup table (new file `src/data/sensors.ts`) mapping camera model → physical sensor width/height (mm). If unknown, fallback to standardized format sizes (e.g. "medium format 43.8×32.9 mm" etc.).
- Compute sensor diagonal: D = sqrt(w^2 + h^2).
- For each aspect-ratio column (if header lists aspect ratios or formats), compute the required image circle diameter as `coverageFactor * diagonal(format)`.

Formula to get width,height from ratio and diagonal D:
- width = D * (w / sqrt(w^2 + h^2))
- height = D * (h / sqrt(w^2 + h^2))

---

## Lens data parsing guidelines
1. Sanitise lens names
   - Normalize whitespace and HTML entities and preserve the original string in `rawTitle` for traceability.
   - Canonical display-name format (enforced):
     `{displayManufacturer} {focal length} {max aperture} {rest of metadata}`
     - Examples:
       - Input: `35 1.4 Nikon F AF-S G` → `lens.title`: `Nikkor 35 mm f/1.4 AF-S G`
       - Input: `Fujinon 80mm f/1.7 GFX` → `lens.title`: `Fujinon 80 mm f/1.7 GFX`
   - Special rule: lenses manufactured by **Nikon** should have the display-manufacturer replaced with the brand name **`Nikkor`**. The `manufacturer` field (and `manufacturerId`) still maps to `Nikon` in `src/data/manufacturers.ts`.
   - Common replacements / rules (examples):
     - `8o` → `80` (regex: `(?<=\b)8o(?=\b)` → `80`)
     - `–`, `—` → `-`
     - `FE` / `EF` / `F` mount tokens normalized to canonical mount names (map against `src/data/mounts.ts`).
     - Ensure `mm` is present for focal length values; `50` → `50 mm` if context indicates focal length.
   - Mapping to IDs:
     - Detect mount text (case-insensitive) and resolve to `mountId` using `mounts.ts` (e.g. `Nikon F` → `mountId: 2`).
     - Detect manufacturer and resolve to `manufacturerId` using `manufacturers.ts` (e.g. `Nikon` → `manufacturerId: 2`).
     - Set `lens.title` using the *display* manufacturer (`Nikkor` for Nikon) but keep `manufacturerId` pointing to the canonical manufacturer record.
   - Produce structured fields: `manufacturer`, `manufacturerId`, `mount`, `mountId`, `model`, `focalLengthMin`, `focalLengthMax`, `isZoom`.

   - Example normalized output for input `35 1.4 Nikon F AF-S G`:

```json
{
  "title": "Nikkor 35 mm f/1.4 AF-S G",
  "manufacturer": "Nikon",
  "manufacturerId": 2,
  "mount": "Nikon F",
  "mountId": 2,
  "focalLength": 35,
  "maxAperture": 1.4
}
```


2. Row → object
- Each table row becomes one canonical object. For zooms, also include per-column focal or range metadata if the table encodes per-focal behavior.

3. Coverage cells
- Save `cellColorHex`, raw `cellText`, `legendMatch` and `coverageType`.
- For primes: usually single coverage value. For zooms: multiple cells may indicate varying coverage across focal range — store coverage per cell/column.

### Single image-circle for primes & column-based inference 🔎
- **One diameter per prime:** despite different measurements shown across table columns, a *prime* lens should have a single canonical `imageCircleMm` value. Per-column cells are used only to *bound* and *estimate* that single diameter.
- **Sensor equivalence:** Fuji GFX, Hasselblad XCD and Leica S use very similar sensor sizes (approx `44 mm × 33 mm`) — treat them as the same reference sensor when interpreting the table columns.
- **Column diameter definitions (example mapping used by this table):**
  - **Column E (4:3, full sensor)** — diameter ≈ **55 mm** (uses the full physical sensor area; corner-to-corner diagonal rounded).
  - **Column F (1:3 vertical mode)** — diameter ≈ **34.79 mm**.
  - **Column G** — diameter ≈ **46.67 mm**.

- **How to infer a single image circle from mixed cell colours:**
  1. Convert each column cell to a `coverageType` using the legend (e.g. `full`, `slight_falloff`, `partial`, `insufficient`).
  2. Build numeric constraints:
     - If a cell shows `insufficient` / hard-vignette → image circle **<** columnDiameter.
     - If a cell shows `full` / no hard vignetting → image circle **>=** columnDiameter.
     - Intermediate flags (`slight_falloff`, `partial`) produce soft constraints around the columnDiameter.
  3. Compute a conservative interval: `lowerBound = max(all columnDiameters that the lens _fails_)`, `upperBound = min(all columnDiameters that the lens _passes_)`.
  4. If `lowerBound < upperBound` set a conservative estimate biased toward the lower bound, for example:
     - `estimated = round(lowerBound * 0.7 + upperBound * 0.3, 2)` and then optionally round to nearest mm for storage.
     - Example: red@E, yellow@G, green@F → bounds are `lowerBound = 34.79`, `upperBound = 46.67` → `estimated ≈ 38.35 mm` → store `38 mm` (conservative).
  5. Persist `bounds` + `estimated` and the set of columns used so the decision is auditable.

- **Missing or uncoloured cells:** if a row lacks colour in key columns, the parser should look to adjacent columns (or subsequent rows/legend context) until there is enough evidence to form bounds. If still ambiguous, use a *feathered fallback* rather than an exact guess (see rules below).

  Feathered-fallback rules:
  - Set `imageCircleEstimate` to the safe `columnDiameter` for the most relevant column (i.e. the sensor-size diameter for that column).
  - Assign an `imageCircleFeather` value to indicate softness/uncertainty. The feather should be proportional to sensor size and legend ambiguity (suggested defaults: `0.10`–`0.25` of the diameter).
  - Record `inferenceMethod: "feathered-fallback"`, and persist `imageCircleBounds` to show the conservative interval used.
  - Example storage on the parsed object:

```json
{
  "imageCircleEstimate": 55.00,
  "imageCircleFeather": 0.15,
  "imageCircleBounds": { "lower": 46.67, "upper": 55.00 },
  "inferenceMethod": "feathered-fallback"
}
```

  - Downstream consumers can render a gradual vignette using `imageCircleFeather` (no hard cut-off).
  - Continue to flag the row for manual review when possible.

- **Zoom lenses:** may legitimately have multiple image-circle behaviours across focal range — allow storing `imageCircleMm` as a range or a per-focal entry for zooms.

Example: store both `imageCircleEstimate` and `imageCircleBounds` on the parsed lens object to preserve traceability.

Parser output type (transient) and mapping to `#/types`:

```ts
// Parser-time shape — what `parseHtml()` returns before conversion.
interface ParsedLens {
  manufacturer: string;
  model: string;
  mount: string;
  focalLengthMin?: number;
  focalLengthMax?: number;
  isZoom: boolean;
  testedOn: { model: string; sensorWidthMm: number; sensorHeightMm: number; diagonalMm: number };
  coverage: Record<string, {
    color: string;           // hex
    legendText: string;
    coverageType: string;    // 'full' | 'partial' | ...
    coverageFactor: number;  // multiplier of that format diagonal
    imageCircleMm: number;   // coverageFactor * diagonal(format)
  }>;

  // inference results (audit-friendly)
  imageCircleEstimate?: number;            // conservative single-diameter estimate for primes
  imageCircleFeather?: number;             // uncertainty / soft-edge value (mm or relative)
  imageCircleBounds?: { lower: number; upper: number };

  rawHtml?: string;
}

Relevant `#/types` (copied here for reference)

```ts
// from src/types.ts — kept here so the parser plan uses the exact repo shapes
export type ImageProjection = {
  diameter: number;
  /**
   * Amount of blurring at the edge of the image circle, represented in mm. Higher means smoother transition, but also more light falloff.
   * Ex. A feather of 1 on a 36 mm image circle would create a relatively hard transition, with the clear area having a daiemter of 34 mm.
   * Ex. A feather of 5 on a 36 mm image circle would create a much softer transition, but the image will appear darker overall.
   */
  feather: number;
};

export interface Lens {
  id: number;
  title: string;
  mountId: number;
  manufacturerId: number;
  /**
   * Focal length in mm -> image circle in mm
   * Guaranteed to have at least 1 entry (prime lenses will have exactly 1)
   */
  imageCircleByFocalLength: { [focalLength: number]: ImageProjection };
  /**
   * Focal length in mm -> max aperture (f-number)
   * 'maximum' == wide open
   */
  maxAperture: { [focalLength: number]: number };
  /**
   * Focal length in mm.
   * For zoom lenses, this is the minimum focal length. e.g. "35mm".
   */
  focalLength: number;
  /**
   * Optional property for zoom lenses.
   * Ex. a 24-70mm would have maxFocalLength=70
   */
  maxFocalLength?: number;
  /**
   * ISO date string (YYYY-MM-DD)
   */
  releaseDate: string;
  imageUrl?: string;
  mtfChartUrl?: string;
}
```

// Mapping to repo types (use the `#/types` definitions already in this project):
import type { Lens, ImageProjection } from '#/types';

// Example conversion (prime lens at 80mm):
const parsed: ParsedLens = /* parser output */ {} as any;
const focal = parsed.focalLengthMin ?? parsed.focalLengthMax ?? 80;
const projection: ImageProjection = {
  diameter: parsed.imageCircleEstimate ?? (parsed.imageCircleBounds?.upper ?? 0),
  feather: parsed.imageCircleFeather ?? 0.15,
};

const lensRecord: Partial<Lens> = {
  title: `${parsed.manufacturer} ${parsed.model}`,
  focalLength: focal,
  maxFocalLength: parsed.isZoom ? parsed.focalLengthMax : undefined,
  imageCircleByFocalLength: { [focal]: projection },
};
```

Notes:
- `ImageProjection` (from `#/types`) already contains `diameter` and `feather` — the parser should populate those fields directly when converting parsed results.
- The parser will expose a lightweight mapper `toLens(parsed: ParsedLens): Partial<Lens>` so downstream code can persist or validate against the canonical `Lens` shape.

---

## Parsing algorithm (step-by-step)
1. Preprocess HTML
   - Read file `Yes, FF lenses on GFX.html`.
   - Inline `resources/sheet.css` by inserting into a `<style>` tag (simple string concat) so `jsdom` can compute styles.
2. Create DOM with `jsdom`.
3. Extract legend map:
   - Query legend container nodes, collect color + text.
   - Normalize colors to hex.
4. Parse header for `testedOn` camera and read column headers (format names/aspect ratios).
5. For each table row:
   - Extract text columns (manufacturer, model, mount, focal lengths) and strip speculative qualifiers or parenthetical comments such as "at least it should", "probably", or "seems to". Save any stripped commentary into a `notes` field but do **not** use it when deriving numeric coverage or image-circle values.
   - Sanitize values with regex rules.
   - For each coverage cell: read `getComputedStyle(cell).backgroundColor` → hex; find legend entry; derive coverageFactor and imageCircleMm.
6. Return array of `ParsedLens` objects (transient). Provide a `toLens(parsed: ParsedLens): Partial< import('#/types').Lens >` mapper that outputs data conforming to `#/types.Lens`.

---

## Color matching & tolerances
- Primary: exact hex equality (preferred).
- Secondary: RGB Euclidean distance with threshold (e.g. 12) to allow small CSS/lightness shifts.
- Persist original color value in the output for traceability.

---

## Example output (single row)
```json
{
  "manufacturer":"Fujinon",
  "model":"80mm f/1.7",
  "mount":"GFX",
  "focalLengthMin":80,
  "focalLengthMax":80,
  "isZoom":false,
  "testedOn": {"model":"GFX 50S","sensorWidthMm":43.8,"sensorHeightMm":32.9,"diagonalMm":54.6},
  "coverage":{
    "4:3": {"color":"#97c140","legendText":"No hard vignetting","coverageType":"full","coverageFactor":1.0,"imageCircleMm":54.6},
    "3:2": {"color":"#ffd27d","legendText":"Slight falloff","coverageType":"slight_falloff","coverageFactor":1.02,"imageCircleMm":55.7}
  }
}
```

---

## Validation & tests ✅
- Unit tests for:
  - color→legend mapping (including near-match cases)
  - legend-text → coverageFactor conversions
  - sensor diagonal computation for several camera models and formats
  - name-sanitizer regex edge-cases (`8o`, `ƒ`, missing `mm`, weird punctuation)
  - full end-to-end parse of the provided `Yes, FF lenses on GFX.html` sample — assert number of rows and sample parsed row fields

---

## Implementation plan & files to add 🔧
- Add `src/data/parsers/lensesHtmlParser.ts` — main parser implementation
- Add `src/data/sensors.ts` — sensor geometry lookup (or extend existing data files)
- Add tests: `src/data/parsers/lensesHtmlParser.test.ts`
- Add small `color-map` constant file if needed: `src/data/parsers/lensesColorHints.ts`

---

## Reference data — mounts (inlined from `src/data/mounts.ts`) 🔩
Useful for mapping `mount` strings to `mountId` during name sanitization.

| id | name | flangeDistance (mm) | supported sensor sizes (mm) |
|----:|------|--------------------:|-----------------------------|
| 1 | Canon EF | 44.00 | 36 × 24 |
| 2 | Nikon F | 46.50 | 36 × 24; 24 × 16 |
| 3 | Sony E | 18.00 | 36 × 24; 23.5 × 15.6 |
| 4 | Fuji X | 17.70 | 23.5 × 15.6 |
| 5 | Micro 4/3 | 19.25 | 17.3 × 13.0 |
| 6 | Nikon Z | 16.00 | 36 × 24; 23.5 × 15.7 |
| 7 | Canon RF | 20.00 | 36 × 24 |
| 8 | Leica M | 27.80 | 36 × 24 |
| 9 | Leica M39 (LTM) | 28.80 | 36 × 24 |
| 10 | Canon FD | 42.00 | 36 × 24 |
| 11 | Minolta SR/MC/MD | 43.50 | 36 × 24 |
| 12 | Minolta/Sony A | 44.50 | 36 × 24 |
| 13 | M42 | 45.46 | 36 × 24 |
| 14 | Pentax K | 45.46 | 36 × 24 |
| 15 | Olympus OM | 46.00 | 36 × 24 |
| 16 | PL | 52.00 | 36 × 24 |
| 17 | Fujifilm G | 26.70 | 44 × 33 |
| 18 | Hasselblad X | 20.00 | 44 × 33 |
| 19 | Hasselblad V | 74.90 | 56 × 56 |
| 20 | Hasselblad H | 61.63 | 44 × 33 |
| 21 | Mamiya 647 (Manual) | 63.30 | 56 × 41.5 |
| 22 | Mamiya RZ67 | 105.00 | 56 × 70 |
| 23 | Mamiya RB67 | 112.00 | 56 × 70 |
| 24 | Pentax 645 | 70.87 | 44 × 33 |
| 25 | Pentax 67 | 84.95 | 56 × 70 |
| 26 | Pentacon Six (P6) | 74.10 | 56 × 56 |

---

## Reference data — manufacturers (inlined from `src/data/manufacturers.ts`) 🏷️
Useful for mapping `manufacturer` strings to `manufacturerId` during name sanitization.

| id | name |
|----:|------|
| 1 | Canon |
| 2 | Nikon |
| 3 | Sony |
| 4 | Fujifilm |
| 5 | Olympus |
| 6 | Panasonic |
| 7 | Leica |
| 8 | Hasselblad |
| 9 | Mamiya |
| 10 | Pentax |
| 11 | Minolta |
| 12 | Tamron |
| 13 | Sigma |
| 14 | Tokina |
| 15 | Samyang/Rokinon |
| 16 | Zeiss |
| 17 | Voigtlander |
| 18 | Laowa |
| 19 | Viltrox |
| 20 | 7Artisans |
| 21 | Pergear |
| 22 | TTArtisan |
| 23 | Sirui |
| 24 | Meike |
| 25 | Thypoch |
| 26 | Zhongyi/Mitakon |
| 27 | Brightin Star |
| 28 | Yongnuo |
| 29 | AstrHori |
| 30 | SG Image |


## Repository & package.json — standalone parser repo 📦
- The parser will be maintained in a **standalone repository**; include a minimal Node + TypeScript package setup so the parser can be installed or published independently.
- Minimal files to include in the repo:
  - `package.json`, `tsconfig.json`, `vitest.config.ts`, `README.md`
  - `src/` (parser code), `test/` or `src/__tests__/`
  - `.github/workflows/ci.yml` (CI for build + test), `.eslintrc` or `eslint.config.js`
- Example `package.json` (starter):
```json
{
  "name": "@howbigisimagecircle/more-lenses-parser",
  "version": "0.1.0",
  "private": false,
  "description": "Parser for the 'Yes, FF lenses on GFX' table — outputs normalized JSON",
  "main": "dist/index.cjs.js",
  "module": "dist/index.esm.js",
  "types": "dist/index.d.ts",
  "files": ["dist/", "lib/"],
  "engines": {"node": ">=18"},
  "scripts": {
    "build": "tsup",
    "test": "vitest",
    "lint": "eslint 'src/**/*.{ts,tsx}'",
    "typecheck": "tsc --noEmit",
    "prepare": "husky install"
  },
  "dependencies": {
    "jsdom": "^22.0.0"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "tsup": "^6.0.0",
    "vitest": "^1.0.0",
    "eslint": "^8.0.0",
    "@types/jsdom": "^20.0.0"
  }
}
```
- Notes:
  - Set `private: true` while experimenting; add `repository` + `license` if publishing.
  - Export a single entrypoint function `parseHtml(html: string): ParsedLens[]` and provide a helper `toLens(parsed: ParsedLens): Partial< import('#/types').Lens >` to convert parser output into the repository's canonical `Lens` shape.
  - CI should run `npm run test`, `npm run lint`, and `npm run build` on PRs.
  - Use `tsup` (or `tsc`) to build distributable `.cjs`/`.esm` outputs and include types.

Order of work:
1. Extract legend + color tests (low risk)
2. Implement row parser + sanitiser
3. Add sensor lookup + compute logic
4. Add end-to-end test and run

Estimated effort: 4–8 hours (one developer) including tests and small sensor-table.

---

## Failure modes & mitigations ⚠️
- CSS uses variables / images: fallback to parsing the stylesheet text or use `puppeteer` to compute styles.
- Legend color shades don't match table cells exactly: use nearest-match with conservative tolerance and log unmatched colors for manual review.
- Ambiguous legend text: preserve original legend string and require manual mapping in `lensesColorHints.ts` when necessary.
- Untested commentary (phrases like "at least it should", "probably"): treat as non-authoritative annotations — ignore for numeric inference, persist as `notes`, and surface for manual validation.

---

## Open questions & assumptions ❓
- Q: Are there canonical camera model → sensor-dimensions already available in the repo?  
  A: I assume not; plan includes adding a small lookup. Please confirm if you want a full camera DB or only models that appear in this table.

- Q: How should ambiguous legend phrases be handled (e.g. "acceptable")?  
  A: Default -> store raw text + map to `partial` with a review flag.

- Assumption: Column headers explicitly name formats/aspect-ratios or include camera model; parser relies on that. If not, we will infer formats from the page context or add manual overrides.

---

## Acceptance criteria ✅
- Parser produces a JSON array that: contains one object per row, includes `testedOn` sensor diagonal, includes coverage for each aspect-ratio column with `imageCircleMm` computed, and passes unit tests for legend/color mapping and name sanitization.

---

## Next steps
1. Confirm the `sensor` lookup approach (small curated table vs external package).  
2. Approve this plan and I will implement the parser + tests.

