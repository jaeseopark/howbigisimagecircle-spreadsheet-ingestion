// Optional manual hints for ambiguous legend text/colors.
export const COLOR_HINTS: Record<string, { meaning: string; coverageFactor: number }> = {
  '#97c140': { meaning: 'full', coverageFactor: 1.0 },
  '#ffd27d': { meaning: 'slight_falloff', coverageFactor: 1.02 },
  '#ff6b6b': { meaning: 'insufficient', coverageFactor: 0.90 }
};
