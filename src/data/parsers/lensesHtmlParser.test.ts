import { describe, it, expect } from 'vitest';
import { parseHtml, toLens } from './lensesHtmlParser';

describe('lensesHtmlParser — basic behaviour', () => {
  it('parses legend colors and coverage → computes image circle per-column', () => {
    const html = `
      <div>Tested on: GFX 50S</div>
      <div class="legend">
        <table>
          <tr><td style="background-color:#97c140">No hard vignetting</td></tr>
          <tr><td style="background-color:#ffd27d">Slight falloff</td></tr>
        </table>
      </div>
      <table>
        <thead><tr><th>Info</th><th>Lens</th><th>4:3</th><th>3:2</th></tr></thead>
        <tbody>
          <tr>
            <td>Fujifilm G • GFX mount</td>
            <td>Fujinon 80mm f/1.7 GFX</td>
            <td style="background-color: rgb(151,193,64)">No hard vignetting</td>
            <td style="background-color: #ffd27d">Slight falloff</td>
          </tr>
        </tbody>
      </table>
    `;

    const parsed = parseHtml(html);
    expect(parsed.length).toBe(1);
    const p = parsed[0];
    expect(p.coverage['4:3']).toBeTruthy();
    expect(p.coverage['4:3'].coverageType).toBe('full');
    expect(p.coverage['4:3'].imageCircleMm).toBeGreaterThan(54 - 0.5);
    expect(p.title).toContain('80 mm');
  });

  it('sanitises Nikon name and extracts focal/aperture/mount ids', () => {
    const html = `
      <div>Tested on: GFX 50S</div>
      <table>
        <thead><tr><th>Info</th><th>Lens</th><th>4:3</th></tr></thead>
        <tbody>
          <tr>
            <td>Nikon F • Manufacturer: Nikon</td>
            <td>35 1.4 Nikon F AF-S G</td>
            <td style="background-color:#97c140">No hard vignetting</td>
          </tr>
        </tbody>
      </table>
    `;

    const parsed = parseHtml(html);
    expect(parsed.length).toBe(1);
    const p = parsed[0];
    expect(p.title).toMatch(/^Nikkor 35 mm f\/1.4/);
    expect(p.manufacturer).toBe('Nikon');
    expect(p.manufacturerId).toBe(2);
    expect(p.mountId).toBe(2);
    expect(p.focalLengthMin).toBe(35);
    expect(p.maxAperture).toBe(1.4);
  });

  it('matches legend color by nearest match when shades differ slightly', () => {
    const html = `
      <div>Tested on: GFX 50S</div>
      <div class="legend">
        <table>
          <tr><td style="background-color:#97c140">No hard vignetting</td></tr>
        </table>
      </div>
      <table>
        <thead><tr><th>Info</th><th>Lens</th><th>4:3</th></tr></thead>
        <tbody>
          <tr>
            <td>Info column</td>
            <td>Sample 50mm</td>
            <td style="background-color: rgb(151,193,63)">No hard vignetting (shade)</td>
          </tr>
        </tbody>
      </table>
    `;

    const parsed = parseHtml(html);
    expect(parsed[0].coverage['4:3'].coverageType).toBe('full');
  });

  it('toLens returns an object with all required Lens fields', () => {
    const html = `
      <div>Tested on: GFX 50S</div>
      <table>
        <thead><tr><th>Info</th><th>Lens</th><th>4:3</th></tr></thead>
        <tbody>
          <tr>
            <td>Nikon F • Manufacturer: Nikon</td>
            <td>35 1.4 Nikon F AF-S G</td>
            <td style="background-color:#97c140">No hard vignetting</td>
          </tr>
        </tbody>
      </table>
    `;

    const parsed = parseHtml(html);
    const lens = toLens(parsed[0]);

    // Required fields from `src/types.ts`
    expect(typeof lens.title).toBe('string');
    expect(typeof lens.focalLength).toBe('number');
    expect(typeof lens.imageCircleByFocalLength).toBe('object');
    expect(typeof lens.maxAperture).toBe('object');
    expect(typeof lens.releaseDate).toBe('string');

    // preserve ids when present
    expect(lens.manufacturerId).toBeDefined();
    expect(lens.mountId).toBeDefined();
  });
});
