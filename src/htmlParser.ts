import { Lens } from "./types";
import { JSDOM } from 'jsdom';
import { breakdownLensString } from "./utils";

const CACHE_DIR = "./data";

const cachedFilenames = new Set<string>();

// TODO populate cachedFilenames with existing files in CACHE_DIR to avoid re-processing the same HTML multiple times during development.

type Row = {
  cells: { [column: string]: { value?: string; backgroundHex?: string } };
};

// convert CSS `rgb(...)` / `rgba(...)` or hex strings into a normalized hex
function rgbStringToHex(rgb: string): string {
  if (!rgb) return '#000000';
  rgb = rgb.trim();
  if (rgb.startsWith('#')) return rgb.toLowerCase();
  const m = rgb.match(/rgba?\(([^)]+)\)/i);
  if (!m) return rgb.toLowerCase();
  const parts = m[1].split(',').map(p => parseFloat(p.trim()));
  const r = Math.round(parts[0] || 0);
  const g = Math.round(parts[1] || 0);
  const b = Math.round(parts[2] || 0);
  return ('#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('')).toLowerCase();
}

const htmlToRows = (html: string): Row[] => {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  const window = dom.window as Window;

  const [firstTbody] = Array.from(document.querySelectorAll('tbody')) as Element[];
  if (!firstTbody) {
    throw new Error('No tbody tag found in HTML');
  }

  const out: Row[] = [];
  const trs = Array.from(firstTbody.querySelectorAll('tr'));
  for (const tr of trs) {
    const cells = Array.from(tr.querySelectorAll('td')) as HTMLTableCellElement[];
    if (cells.length === 0) continue;

    // skip rows where the first cell explicitly spans A+B (colspan >= 2)
    const firstCell = cells[0];
    if ((firstCell.colSpan || 1) >= 2) continue;

    // expand cells into spreadsheet column indices (respecting colspan)
    const rowCells: Record<string, { value?: string; backgroundHex?: string }> = {};
    let colIndex = 0;
    for (const cell of cells) {
      const span = cell.colSpan || 1;
      const bg = window.getComputedStyle(cell).backgroundColor || '';
      const hex = rgbStringToHex(bg);
      const value = (cell.textContent || '').trim() || undefined;
      for (let s = 0; s < span; s++) {
        const key = String.fromCharCode(65 + colIndex); // A, B, C...
        rowCells[key] = { value, backgroundHex: hex };
        colIndex++;
      }
    }

    out.push({ cells: rowCells });
  }

  return out.filter(({ cells }) => cells['B']?.value); // lens name cannot be blank
};

/**
 * Returns a partial Lens with image circle information parsed.
 * The return value should be further processed for name formatting/manufacturer/mount extraction, etc.
 * 
 * if the row cannot be processed "LATER" is returned.
 */
const rowToPartialLens = (row: Row, index: number): Partial<Lens | "LATER"> => {
  const name = row.cells['B']?.value || '';
  const hashedName = sha265(name);

  if (cachedFilenames.has(hashedName)) {
    console.log(`Skipping row ${index} with name "${name}" as it has been processed before.`);
    return fs.readFile(`${CACHE_DIR}/${hashedName}.json`, 'utf8').then(data => JSON.parse(data) as Partial<Lens>);
  }

  const parsed = await breakdownLensString(name);
  // todo save to CACHE_DIR with filename `${hashedName}.json` for caching

  return {
    name: parsed.name,
    manufacturer: parsed.manufacturer,
    focalLength: parsed.focalLength,
    maxFocalLength: parsed.maxFocalLength,
    maxAperture: parsed.maxAperture,
  };

  // TODO implement image circle parsing logic based on cell background color and other heuristics.
};

const partialLensToLens = (partial: Partial<Lens>): Lens => {
  // TODO 
  return partial as Lens;
};


export const parseHtml = (html: string): {
  lenses: Lens[];
  unprocessed: Row[];
} => {
  const rows = htmlToRows(html);
  const { partials, unprocessed } = rows.reduce<{
    partials: Partial<Lens>[];
    unprocessed: Row[];
  }>((acc, curr, index) => {
    const partial = rowToPartialLens(curr, index);
    if (partial === "LATER") {
      acc.unprocessed.push(curr);
    } else {
      acc.partials.push(partial);
    }
    return acc;
  }, { partials: [], unprocessed: [] });

  const lenses = partials.map(partialLensToLens);
  return { lenses, unprocessed };
};
