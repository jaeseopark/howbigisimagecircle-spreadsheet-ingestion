import Fuse from 'fuse.js';

export type SensorProfile = { id: string; model: string; width: number; height: number; diagonal: number };

const RAW: Array<{ id: string; model: string; width: number; height: number }> = [
  { id: 'GFX 50S', model: 'GFX 50S', width: 43.8, height: 32.9 },
  { id: 'Fujifilm G', model: 'Fujifilm G', width: 43.8, height: 32.9 },
  { id: 'Hasselblad X', model: 'Hasselblad X', width: 44.0, height: 33.0 },
  { id: 'Full Frame', model: 'Full Frame 35mm', width: 36.0, height: 24.0 }
];

const sensorFuse = new Fuse(RAW, { keys: ['id', 'model'], threshold: 0.3, ignoreLocation: true });

export function lookupSensor(modelName?: string): SensorProfile {
  const defaultProfile = RAW.find(r => r.id === 'Full Frame')!;
  if (!modelName) return { ...defaultProfile, diagonal: Math.hypot(defaultProfile.width, defaultProfile.height) };
  const k = modelName.toLowerCase();
  const exact = RAW.find(r => r.model.toLowerCase() === k || r.id.toLowerCase() === k);
  if (exact) return { ...exact, diagonal: Math.hypot(exact.width, exact.height) };
  const contains = RAW.find(r => k.includes(r.model.toLowerCase()) || k.includes(r.id.toLowerCase()));
  if (contains) return { ...contains, diagonal: Math.hypot(contains.width, contains.height) };

  // fuzzy search with Fuse.js
  const res = sensorFuse.search(modelName, { limit: 1 });
  if (res.length) {
    const s = res[0].item;
    return { ...s, diagonal: Math.hypot(s.width, s.height) };
  }

  return { ...defaultProfile, diagonal: Math.hypot(defaultProfile.width, defaultProfile.height) };
}
