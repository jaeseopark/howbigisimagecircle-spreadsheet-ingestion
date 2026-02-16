import Fuse from 'fuse.js';

export const MOUNTS = [
  { id: 2, name: 'Nikon F' },
  { id: 6, name: 'Nikon Z' },
  { id: 17, name: 'Fujifilm G' },
  { id: 3, name: 'Sony E' },
  { id: 1, name: 'Canon EF' }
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
