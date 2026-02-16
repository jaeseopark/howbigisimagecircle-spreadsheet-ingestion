import Fuse from 'fuse.js';

export const MANUFACTURERS = [
  {
    id: 1,
    name: 'Canon',
  },
  {
    id: 2,
    name: 'Nikon',
  },
  {
    id: 3,
    name: 'Sony',
  },
  {
    id: 4,
    name: 'Fujifilm',
  },
  {
    id: 5,
    name: 'Olympus',
  },
  {
    id: 6,
    name: 'Panasonic',
  },
  {
    id: 7,
    name: 'Leica',
  },
  {
    id: 8,
    name: 'Hasselblad',
  },
  {
    id: 9,
    name: 'Mamiya',
  },
  {
    id: 10,
    name: 'Pentax',
  },
  {
    id: 11,
    name: 'Minolta',
  },
  {
    id: 12,
    name: 'Tamron',
  },
  {
    id: 13,
    name: 'Sigma',
  },
  {
    id: 14,
    name: 'Tokina',
  },
  {
    id: 15,
    name: 'Samyang/Rokinon',
  },
  {
    id: 16,
    name: 'Zeiss',
  },
  {
    id: 17,
    name: 'Voigtlander',
  },
  {
    id: 18,
    name: 'Laowa',
  },
  {
    id: 19,
    name: 'Viltrox',
  },
  {
    id: 20,
    name: '7Artisans',
  },
  {
    id: 21,
    name: 'Pergear',
  },
  {
    id: 22,
    name: 'TTArtisan',
  },
  {
    id: 23,
    name: 'Sirui',
  },
  {
    id: 24,
    name: 'Meike',
  },
  {
    id: 25,
    name: 'Thypoch',
  },
  {
    id: 26,
    name: 'Zhongyi/Mitakon',
  },
  {
    id: 27,
    name: 'Brightin Star',
  },
  {
    id: 28,
    name: 'Yongnuo',
  },
  {
    id: 29,
    name: 'AstrHori',
  },
  {
    id: 30,
    name: 'SG Image',
  },
  {
    id: 31,
    name: 'Konica',
  },
  {
    id: 32,
    name: 'Yashica',
  },
  {
    id: 33,
    name: 'Ricoh',
  },
  {
    id: 34,
    name: 'Contax',
  },
  {
    id: 35,
    name: 'Zenza Bronica',
  },
  {
    id: 36,
    name: 'Irix',
  },
  {
    id: 37,
    name: 'NiSi',
  },
  {
    id: 38,
    name: 'MS Optics',
  },
  {
    id: 39,
    name: 'Vivitar',
  },
  {
    id: 40,
    name: 'Meyer-Optik Gorlitz',
  },
  {
    id: 41,
    name: 'Schneider-Kreuznach',
  },
  {
    id: 42,
    name: 'Angenieux',
  },
  {
    id: 43,
    name: 'Astro-Berlin',
  },
  {
    id: 44,
    name: 'Bausch & Lomb',
  },
  {
    id: 45,
    name: 'Dallmeyer',
  },
  {
    id: 46,
    name: 'Cooke / Taylor Hobson',
  },
  {
    id: 47,
    name: 'Rodenstock',
  },
  {
    id: 48,
    name: 'Kilfitt',
  },
  {
    id: 49,
    name: 'Kinoptik',
  },
  {
    id: 50,
    name: 'Lomo',
  },
  {
    id: 51,
    name: 'Meopta',
  },
  {
    id: 52,
    name: 'Kollmorgen',
  },
  {
    id: 53,
    name: 'Steinheil',
  },
  {
    id: 54,
    name: 'Zenitar',
  },
  {
    id: 55,
    name: 'Helios',
  },
  {
    id: 56,
    name: 'Jupiter',
  },
];

const manufacturerFuse = new Fuse(MANUFACTURERS, { keys: ['name'], threshold: 0.4, ignoreLocation: true, minMatchCharLength: 2 });

export function findManufacturerId(raw?: string): number | undefined {
  if (!raw) return undefined;
  const s = raw.toLowerCase();
  // match by exact substring first, then try alias splits (e.g. "Samyang/Rokinon")
  let found = MANUFACTURERS.find(m => s.includes(m.name.toLowerCase()));
  if (found) return found.id;

  // try matching individual aliases separated by common delimiters
  for (const m of MANUFACTURERS) {
    const parts = m.name.split(/\s*[/,&]+\s*/);
    for (const p of parts) {
      if (s.includes(p.toLowerCase())) return m.id;
    }
  }

  // fuzzy lookup with Fuse.js as a last resort
  const fuseRes = manufacturerFuse.search(raw, { limit: 1 });
  if (fuseRes.length) return fuseRes[0].item.id;

  return undefined;
}

export function findManufacturerName(raw?: string): string | undefined {
  const id = findManufacturerId(raw);
  return MANUFACTURERS.find(m => m.id === id)?.name;
}
