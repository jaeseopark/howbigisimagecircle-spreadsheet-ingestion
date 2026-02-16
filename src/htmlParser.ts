import { Lens } from "./types";
import { JSDOM } from 'jsdom';
import { breakdownLensString } from "./utils";
import * as fs from 'fs/promises';
import * as path from 'path';
import { createHash } from 'crypto';

const CACHE_DIR = "./data";
const cachedFilenames = new Set<string>();

// Populate cachedFilenames with existing files in CACHE_DIR
async function populateCache() {
  try {
    const files = await fs.readdir(CACHE_DIR);
    for (const file of files) {
      if (file.endsWith('.json')) {
        cachedFilenames.add(file.replace(/\.json$/, ''));
      }
    }
  } catch (e) {
    // Directory may not exist yet
    await fs.mkdir(CACHE_DIR, { recursive: true });
  }
}

// Utility: sha256 hash for cache key
function sha256(str: string): string {
  return createHash('sha256').update(str).digest('hex');
}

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

const rowToPartialLens = async (row: Row, index: number): Promise<Partial<Lens> | "LATER"> => {
  const name = row.cells['B']?.value || '';
  const hashedName = sha256(name);

  if (cachedFilenames.has(hashedName)) {
    console.log(`Skipping row ${index} with name "${name}" as it has been processed before.`);
    const data = await fs.readFile(path.join(CACHE_DIR, `${hashedName}.json`), 'utf8');
    return JSON.parse(data) as Partial<Lens>;
  }

  const parsed = await breakdownLensString(name);
  // Save to CACHE_DIR for caching
  await fs.writeFile(path.join(CACHE_DIR, `${hashedName}.json`), JSON.stringify(parsed, null, 2), 'utf8');

  // Image circle parsing logic (E, F, G columns)
  const colMap: Record<string, number> = { E: 55.0, F: 34.79, G: 46.67 };
  const greenHex = '#92d050';
  const found: { col: string; value: number }[] = [];
  for (const col of ['E', 'F', 'G']) {
    const cell = row.cells[col];
    if (!cell) continue;
    const hex = (cell.backgroundHex || '').toLowerCase();
    if (hex === greenHex) {
      found.push({ col, value: colMap[col] });
    }
  }
  if (found.length === 0) return "LATER";

  // Use the largest image circle found
  const imageCircle = Math.max(...found.map(f => f.value));

  // Convert maxAperture and secondMaxAperture to the correct type if they exist
  const { maxAperture, secondMaxAperture, focalLength, ...restParsed } = parsed;
  return {
    ...restParsed,
    focalLength,
    imageCircleByFocalLength: {
      [focalLength]: { diameter: imageCircle, feather: 0 }
    },
    ...(typeof maxAperture === "number"
      ? { maxAperture: { [focalLength]: maxAperture } }
      : {}),
    ...(typeof secondMaxAperture === "number"
      ? { secondMaxAperture: { [focalLength]: secondMaxAperture } }
      : {})
  };
};

const partialLensToLens = (partial: Partial<Lens>): Lens => {
  // TODO 
  return partial as Lens;
};


export const parseHtml = async (html: string): Promise<{
  lenses: Lens[];
  unprocessed: Row[];
}> => {
  await populateCache();
  const rows = htmlToRows(html);
  const partials: Partial<Lens>[] = [];
  const unprocessed: Row[] = [];
  for (let i = 0; i < rows.length; i++) {
    const partial = await rowToPartialLens(rows[i], i);
    if (partial === "LATER") {
      unprocessed.push(rows[i]);
    } else {
      partials.push(partial);
    }
  }
  const lenses = partials.map(partialLensToLens);
  return { lenses, unprocessed };
};
