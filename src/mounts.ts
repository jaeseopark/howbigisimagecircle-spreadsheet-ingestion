import Fuse from 'fuse.js';

export const MOUNTS = [
  {
    id: 1,
    name: 'Canon EF',
    flangeDistance: 44.0,
    sensorSizes: [[36, 24]],
  },
  {
    id: 2,
    name: 'Nikon F',
    flangeDistance: 46.5,
    sensorSizes: [
      [36, 24],
      [24, 16],
    ],
  },
  {
    id: 3,
    name: 'Sony E',
    flangeDistance: 18.0,
    sensorSizes: [
      [36, 24],
      [23.5, 15.6],
    ],
  },
  {
    id: 4,
    name: 'Fuji X',
    flangeDistance: 17.7,
    sensorSizes: [[23.5, 15.6]],
  },
  {
    id: 5,
    name: 'Micro 4/3',
    flangeDistance: 19.25,
    sensorSizes: [[17.3, 13.0]],
  },
  {
    id: 6,
    name: 'Nikon Z',
    flangeDistance: 16.0,
    sensorSizes: [
      [36, 24],
      [23.5, 15.7],
    ],
  },
  {
    id: 7,
    name: 'Canon RF',
    flangeDistance: 20.0,
    sensorSizes: [[36, 24]],
  },
  {
    id: 8,
    name: 'Leica M',
    flangeDistance: 27.8,
    sensorSizes: [[36, 24]],
  },
  {
    id: 9,
    name: 'Leica M39 (LTM)',
    flangeDistance: 28.8,
    sensorSizes: [[36, 24]],
  },
  {
    id: 10,
    name: 'Canon FD',
    flangeDistance: 42.0,
    sensorSizes: [[36, 24]],
  },
  {
    id: 11,
    name: 'Minolta SR/MC/MD',
    flangeDistance: 43.5,
    sensorSizes: [[36, 24]],
  },
  {
    id: 12,
    name: 'Minolta/Sony A',
    flangeDistance: 44.5,
    sensorSizes: [[36, 24]],
  },
  {
    id: 13,
    name: 'M42',
    flangeDistance: 45.46,
    sensorSizes: [[36, 24]],
  },
  {
    id: 14,
    name: 'Pentax K',
    flangeDistance: 45.46,
    sensorSizes: [[36, 24]],
  },
  {
    id: 15,
    name: 'Olympus OM',
    flangeDistance: 46.0,
    sensorSizes: [[36, 24]],
  },
  {
    id: 16,
    name: 'PL',
    flangeDistance: 52.0,
    sensorSizes: [[36, 24]],
  },
  {
    id: 17,
    name: 'Fujifilm G',
    flangeDistance: 26.7,
    sensorSizes: [[44, 33]],
  },
  {
    id: 18,
    name: 'Hasselblad X',
    flangeDistance: 20.0,
    sensorSizes: [[44, 33]],
  },
  {
    id: 19,
    name: 'Hasselblad V',
    flangeDistance: 74.9,
    sensorSizes: [[56, 56]],
  },
  {
    id: 20,
    name: 'Hasselblad H',
    flangeDistance: 61.63,
    sensorSizes: [[44, 33]],
  },
  {
    id: 21,
    name: 'Mamiya 647 (Manual)',
    flangeDistance: 63.3,
    sensorSizes: [[56, 41.5]],
  },
  {
    id: 22,
    name: 'Mamiya RZ67',
    flangeDistance: 105.0,
    sensorSizes: [[56, 70]],
  },
  {
    id: 23,
    name: 'Mamiya RB67',
    flangeDistance: 112.0,
    sensorSizes: [[56, 70]],
  },
  {
    id: 24,
    name: 'Pentax 645',
    flangeDistance: 70.87,
    sensorSizes: [[44, 33]],
  },
  {
    id: 25,
    name: 'Pentax 67',
    flangeDistance: 84.95,
    sensorSizes: [[56, 70]],
  },
  {
    id: 26,
    name: 'Pentacon Six (P6)',
    flangeDistance: 74.1,
    sensorSizes: [[56, 56]],
  },
];

const mountsFuse = new Fuse(MOUNTS, { keys: ['name'], threshold: 0.3, ignoreLocation: true });

export function findMountId(raw?: string): number | undefined {
  if (!raw) return undefined;
  const s = raw.toLowerCase();
  const found = MOUNTS.find(m => s.includes(m.name.toLowerCase()) || s.includes(m.name.split(' ')[0].toLowerCase()));
  if (found) return found.id;

  const res = mountsFuse.search(raw, { limit: 1 });
  if (res.length) return res[0].item.id;
  return undefined;
}
