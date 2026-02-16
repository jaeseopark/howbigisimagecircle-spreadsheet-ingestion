import { JSDOM } from 'jsdom';
import type { ParsedLens, Lens, ImageProjection } from '../../types';
import { lookupSensor } from '../sensors';
import { findManufacturerId, findManufacturerName } from '../manufacturers';
import { findMountId } from '../mounts';
import { COLOR_HINTS } from './lensesColorHints';

// (contents are identical to the original parser but import COLOR_HINTS from the new filename)

function rgbStringToHex(rgb: string): string {
  if (!rgb) return '#000000';
  rgb = rgb.trim();
  if (rgb.startsWith('#')) return rgb.toLowerCase();
  const m = rgb.match(/rgba?\(([^)]+)\)/i);
  if (!m) return rgb.toLowerCase();
  const parts = m[1].split(',').map(p => parseFloat(p.trim()));
  const r = Math.round(parts[0]);
  const g = Math.round(parts[1]);
  const b = Math.round(parts[2]);
  return ('#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('')).toLowerCase();
}

function colorDistanceHex(a: string, b: string) {
  const pa = hexToRgb(a);
  const pb = hexToRgb(b);
  if (!pa || !pb) return Infinity;
  return Math.hypot(pa.r - pb.r, pa.g - pb.g, pa.b - pb.b);
}
function hexToRgb(hex: string) {
  const h = hex.replace('#', '');
  if (h.length === 3) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16)
    };
  }
  if (h.length === 6) {
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  return null;
}

function findLegendMap(doc: Document, win: Window): Map<string, { text: string }> {
  const legend = new Map<string, { text: string }>();
  const candidates: Element[] = Array.from(doc.querySelectorAll('.legend, .key, table.legend, .legend-list'));
  if (candidates.length === 0) {
    const elems = Array.from(doc.querySelectorAll('td, th, li, span')) as Element[];
    for (const el of elems.slice(0, 200)) {
      const txt = el.textContent?.trim() ?? '';
      const style = win.getComputedStyle(el);
      const bg = style.backgroundColor;
      if (txt && bg && bg !== 'rgba(0, 0, 0, 0)' && txt.length < 120) {
        const hex = rgbStringToHex(bg);
        legend.set(hex, { text: txt });
      }
    }
    return legend;
  }

  for (const node of candidates) {
    const items = Array.from(node.querySelectorAll('td, th, li, span'));
    for (const it of items) {
      const txt = it.textContent?.trim();
      if (!txt) continue;
      const bg = win.getComputedStyle(it).backgroundColor;
      if (!bg || bg === 'rgba(0, 0, 0, 0)') continue;
      const hex = rgbStringToHex(bg);
      legend.set(hex, { text: txt });
    }
  }
  return legend;
}

function nearestLegendMatch(legend: Map<string, { text: string }>, colorHex: string, tolerance = 16) {
  if (legend.has(colorHex)) return { hex: colorHex, item: legend.get(colorHex)! };
  let best: { hex: string; dist: number } | null = null;
  for (const k of legend.keys()) {
    const dist = colorDistanceHex(k, colorHex);
    if (best === null || dist < best.dist) best = { hex: k, dist };
  }
  if (best && best.dist <= tolerance) return { hex: best.hex, item: legend.get(best.hex)! };
  const hintKeys = Object.keys(COLOR_HINTS);
  for (const hk of hintKeys) {
    if (colorDistanceHex(hk, colorHex) <= tolerance) return { hex: hk, item: { text: COLOR_HINTS[hk].meaning } };
  }
  return null;
}

function legendTextToCoverage(text: string) {
  const t = (text || '').toLowerCase();
  if (t.includes('no hard vign') || t.includes('no hard vignetting') || t.includes('no vignet')) return { type: 'full', factor: 1.0 };
  if (t.includes('slight') || t.includes('mild') || t.includes('falloff')) return { type: 'slight_falloff', factor: 1.02 };
  if (t.includes('partial') || t.includes('cut') || t.includes('acceptable')) return { type: 'partial', factor: 0.95 };
  if (t.includes('vignet') || t.includes('insufficient') || t.includes('hard vign')) return { type: 'insufficient', factor: 0.90 };
  const m = t.match(/covers?\s*(\d+x\d+)/i);
  if (m) return { type: 'explicit-format', factor: NaN };
  return { type: 'unknown', factor: 1.0 };
}

function parseRatio(ratioText?: string): { w: number; h: number } | null {
  if (!ratioText) return null;
  const m = ratioText.match(/(\d+)\s*:\s*(\d+)/);
  if (m) return { w: Number(m[1]), h: Number(m[2]) };
  return null;
}

function computeCropDiagonal(sensorW: number, sensorH: number, ratioStr?: string) {
  if (!ratioStr) return Math.hypot(sensorW, sensorH);
  const r = parseRatio(ratioStr);
  if (!r) return Math.hypot(sensorW, sensorH);
  const scale = Math.min(sensorW / r.w, sensorH / r.h);
  const w = r.w * scale;
  const h = r.h * scale;
  return Math.hypot(w, h);
}

function sanitizeLensTitle(raw: string) {
  let t = (raw || '').trim();
  t = t.replace(/\u2013|\u2014/g, '-');
  t = t.replace(/\b8o\b/gi, '80');
  t = t.replace(/\s+/g, ' ');
  const manufacturerMatch = t.match(/\b(Canon|Nikon|Fujinon|Fujifilm|Sony|Leica|Hasselblad)\b/i);
  const manufacturer = manufacturerMatch ? manufacturerMatch[1] : '';
  const displayManufacturer = manufacturer.toLowerCase() === 'nikon' ? 'Nikkor' : (manufacturer || '');
  const focalMatch = t.match(/(\d{1,3}(?:-\d{1,3})?)(?:\s*mm)?/i);
  const focal = focalMatch ? focalMatch[1] : undefined;
  let aperture: number | undefined;
  const apertureMatch = t.match(/f\/?(\d+(?:\.\d+)?)/i);
  if (apertureMatch) aperture = Number(apertureMatch[1]);
  else if (focalMatch) {
    const after = t.slice(focalMatch.index! + focalMatch[0].length).trim().split(/[\s,]+/)[0];
    if (/^\d+\.\d+$/.test(after)) aperture = Number(after);
  }
  const rest = t
    .replace(new RegExp(manufacturer, 'i'), '')
    .replace(new RegExp(`${focal}`), '')
    .replace(/f\/?\d+(?:\.\d+)?/i, '')
    .replace(/\b(mm)\b/i, '')
    .trim();
  const focalPart = focal ? `${focal} mm` : '';
  const aperturePart = aperture ? ` f/${aperture}` : '';
  const remaining = rest.replace(/\b(Nikon F|Sony E|Canon EF|Fujifilm G)\b/i, '').trim();
  const title = `${displayManufacturer || manufacturer || ''} ${focalPart}${aperturePart}${remaining ? ' ' + remaining : ''}`.trim();
  return { title, manufacturer, focal, aperture };
}

function inferImageCircleFromColumnData(columns: Array<{ header: string; diag: number; coverageType: string }>) {
  const passDiags = columns.filter(c => c.coverageType === 'full').map(c => c.diag);
  const failDiags = columns.filter(c => c.coverageType === 'insufficient').map(c => c.diag);
  let lower = passDiags.length ? Math.max(...passDiags) : 0;
  let upper = failDiags.length ? Math.min(...failDiags) : Infinity;
  if (lower > 0 && upper !== Infinity && lower < upper) {
    const estimated = Math.round((lower * 0.7 + upper * 0.3) * 100) / 100;
    return { lower, upper, estimated, method: 'bounded-estimate' };
  }
  if (lower > 0 && upper === Infinity) {
    return { lower, upper: lower, estimated: Math.round(lower * 100) / 100, method: 'lower-bound' };
  }
  if (lower === 0 && upper !== Infinity) {
    const est = Math.round((upper * 0.9) * 100) / 100;
    return { lower: 0, upper, estimated: est, method: 'upper-bound' };
  }
  const fallback = Math.max(...columns.map(c => c.diag));
  return {
    lower: 0,
    upper: fallback,
    estimated: Math.round(fallback * 100) / 100,
    feather: 0.15,
    method: 'feathered-fallback'
  } as any;
}

export function parseHtml(html: string): ParsedLens[] {
  const dom = new JSDOM(html, { pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;

  const legend = findLegendMap(document, window);
  const tables = Array.from(document.querySelectorAll('table'));
  const dataTable = tables.find(t => Array.from(t.querySelectorAll('th')).some(th => /lens/i.test(th.textContent || ''))) || tables[0];
  if (!dataTable) return [];
  const headerCells = Array.from(dataTable.querySelectorAll('thead th')).map(h => (h.textContent || '').trim());
  const headerRow = headerCells.length ? headerCells : Array.from(dataTable.querySelectorAll('tr')).slice(0, 1).flatMap(r => Array.from(r.querySelectorAll('td,th')).map(c => (c.textContent || '').trim()));
  const pageText = document.body.textContent || '';
  const testedMatch = pageText.match(/tested on[:\-\s]*([A-Za-z0-9 _-]+)/i);
  const testedModel = testedMatch ? testedMatch[1].trim() : (headerRow.find(h => /gfx|hasselblad|leica|tested on/i.test(h)) || 'GFX 50S');
  const sensor = lookupSensor(testedModel);
  const columnMeta: Array<{ header: string; diag: number }> = headerRow.map(h => ({ header: h, diag: computeCropDiagonal(sensor.width, sensor.height, (h.match(/\d+:\d+/) || [])[0]) }));
  const rows = Array.from(dataTable.querySelectorAll('tbody tr'));
  const parsed: ParsedLens[] = [];
  for (const row of rows) {
    const cells = Array.from(row.querySelectorAll('td,th'));
    if (cells.length === 0) continue;
    // Column B (index 1) contains the lens display/title in the spreadsheet-derived HTML.
    // Fall back to column A (index 0) when column B is missing.
    const rawTitle = (cells[1]?.textContent || cells[0].textContent || '').trim();
    const rowText = cells.map(c => (c.textContent || '').trim()).join(' ');
    const sanitized = sanitizeLensTitle(rawTitle);
    // manufacturer/mount lookups should consider the whole row (some tables put mount/manufacturer in column A)
    const manufacturerId = findManufacturerId(sanitized.manufacturer || rowText) || undefined;
    const mountId = findMountId(rowText) || undefined;
    const isZoom = /\d+-\d+/.test(sanitized.focal || '');
    const focalParts = (sanitized.focal || '').split('-').map(s => Number(s));
    const coverage: Record<string, any> = {};
    const colDataForInference: Array<{ header: string; diag: number; coverageType: string } > = [];
    for (let i = 1; i < Math.min(cells.length, columnMeta.length); i++) {
      const c = cells[i];
      const header = columnMeta[i]?.header || `col${i}`;
      const bg = window.getComputedStyle(c).backgroundColor || '';
      const hex = rgbStringToHex(bg || '');
      const legendMatch = nearestLegendMatch(legend, hex, 18);
      const legendText = legendMatch?.item.text ?? ((c.textContent || '').trim() || '');
      const semantic = legendTextToCoverage(legendText);
      const factor = (!isNaN(semantic.factor) && semantic.factor > 0) ? semantic.factor : (COLOR_HINTS[hex]?.coverageFactor ?? 1.0);
      const diag = computeCropDiagonal(sensor.width, sensor.height, (header.match(/\d+:\d+/) || [])[0]);
      const imageCircle = Math.round((factor * diag) * 100) / 100;
      coverage[header || `col${i}`] = { color: hex, legendText, coverageType: semantic.type, coverageFactor: factor, imageCircleMm: imageCircle };
      colDataForInference.push({ header, diag, coverageType: semantic.type });
    }
    const inference = inferImageCircleFromColumnData(colDataForInference);
    const parsedLens: ParsedLens = {
      rawHtml: row.innerHTML,
      title: sanitized.title,
      manufacturer: sanitized.manufacturer || findManufacturerName(rawTitle) || '',
      manufacturerId,
      model: sanitized.title.replace(/^(?:Nikkor|Canon|Fujifilm|Fujinon|Sony|Leica|Hasselblad)\s*/i, '').trim(),
      mount: rawTitle.match(/GFX|Nikon F|Sony E|Canon EF|Fujifilm G/i)?.[0] || '',
      mountId,
      focalLengthMin: focalParts[0] || undefined,
      focalLengthMax: focalParts[1] || focalParts[0] || undefined,
      isZoom,
      maxAperture: sanitized.aperture,
      testedOn: { model: sensor.model, sensorWidthMm: sensor.width, sensorHeightMm: sensor.height, diagonalMm: Math.round(sensor.diagonal * 100) / 100 },
      coverage,
      imageCircleEstimate: inference.estimated,
      imageCircleFeather: (inference as any).feather ?? 0.15,
      imageCircleBounds: { lower: inference.lower ?? 0, upper: inference.upper ?? inference.estimated },
      inferenceMethod: inference.method
    };
    parsed.push(parsedLens);
  }
  return parsed;
}

export function toLens(parsed: ParsedLens): Lens {
  const focal = parsed.focalLengthMin ?? parsed.focalLengthMax ?? 0;
  const diameter = parsed.imageCircleEstimate ?? parsed.imageCircleBounds?.upper ?? 0;
  const feather = parsed.imageCircleFeather ?? 0.15;
  const projection: ImageProjection = { diameter, feather };

  // Ensure required Lens fields are present according to `src/types.ts`.
  const imageCircleByFocalLength = { [focal]: projection };
  const maxAperture = parsed.maxAperture ? { [focal]: parsed.maxAperture } : {};

  return {
    title: parsed.title || `${parsed.manufacturer} ${parsed.model}`,
    focalLength: focal,
    maxFocalLength: parsed.isZoom ? parsed.focalLengthMax : undefined,
    imageCircleByFocalLength,
    maxAperture,
    // preserve IDs when available
    manufacturerId: parsed.manufacturerId,
    mountId: parsed.mountId,
    // releaseDate is required by the `Lens` type — use empty string when unknown.
    releaseDate: ''
  };
}

/**
 * Convenience helper: parse HTML and return canonical `Lens[]` objects ready for
 * persistence or export.
 */
export function parseHtmlToLenses(html: string): Lens[] {
  const parsed = parseHtml(html);
  return parsed.map(toLens);
}
