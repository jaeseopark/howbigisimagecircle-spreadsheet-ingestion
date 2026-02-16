import { describe, it, expect } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { parseHtml } from './htmlParser';

describe('integration — parse first HTML in project root', () => {
  it('parses the first HTML file in project root and writes JSON to out/', async () => {
    const root = process.cwd();
    const files = await fs.readdir(root);
    const htmlFile = files.find(f => f.toLowerCase().endsWith('.html'));
    expect(htmlFile).toBeTruthy();

    const html = await fs.readFile(path.join(root, htmlFile!), 'utf8');
    const result = parseHtml(html);
    expect(result.lenses.length).toBeGreaterThan(0);

    // write to out/ as Lens[]
    const outDir = path.join(root, 'out');
    await fs.mkdir(outDir, { recursive: true });
    const outPath = path.join(outDir, `${path.basename(htmlFile!, '.html')}.json`);
    await fs.writeFile(outPath, JSON.stringify(result, null, 2), 'utf8');
  }, 20000);
});
