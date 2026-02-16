import { describe, it, expect } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { parseHtmlToLenses } from '../src/data/parsers/lensesHtmlParser';

describe('integration — parse first HTML in project root', () => {
  it('parses the first HTML file in project root and writes JSON to out/', async () => {
    const root = process.cwd();
    const files = await fs.readdir(root);
    const htmlFile = files.find(f => f.toLowerCase().endsWith('.html'));
    expect(htmlFile).toBeTruthy();

    const html = await fs.readFile(path.join(root, htmlFile!), 'utf8');
    const lenses = parseHtmlToLenses(html);
    expect(Array.isArray(lenses)).toBe(true);

    // basic shape assertions: ensure output is Lens[] (title, focalLength, imageCircleByFocalLength)
    expect(lenses.length).toBeGreaterThanOrEqual(0);
    for (const l of lenses) {
      expect(typeof l.title).toBe('string');
      expect(typeof l.focalLength).toBe('number');
      expect(typeof l.imageCircleByFocalLength).toBe('object');
      const keys = Object.keys(l.imageCircleByFocalLength || {});
      expect(keys.length).toBeGreaterThan(0);
      const proj = l.imageCircleByFocalLength[Number(keys[0])];
      expect(typeof proj.diameter).toBe('number');
      expect(typeof proj.feather).toBe('number');

      // required fields
      expect(typeof l.releaseDate).toBe('string');
      expect(typeof l.maxAperture).toBe('object');
    }

    // write to out/ as Lens[]
    const outDir = path.join(root, 'out');
    await fs.mkdir(outDir, { recursive: true });
    const outPath = path.join(outDir, `${path.basename(htmlFile!, '.html')}.json`);
    await fs.writeFile(outPath, JSON.stringify(lenses, null, 2), 'utf8');

    const written = await fs.readFile(outPath, 'utf8');
    const parsedBack = JSON.parse(written);
    expect(Array.isArray(parsedBack)).toBe(true);
    // verify first element conforms to Lens shape
    if (parsedBack.length > 0) {
      const first = parsedBack[0];
      expect(first).toHaveProperty('title');
      expect(first).toHaveProperty('focalLength');
      expect(first).toHaveProperty('imageCircleByFocalLength');
      expect(first).toHaveProperty('releaseDate');
    }

    const stat = await fs.stat(outPath);
    expect(stat.isFile()).toBe(true);
  }, 20000);
});
