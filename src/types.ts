export type ImageProjection = {
  diameter: number;
  feather: number;
};

export interface Lens {
  id?: number;
  title: string;
  mountId?: number;
  manufacturerId?: number;
  /** focal -> projection */
  imageCircleByFocalLength: { [focal: number]: ImageProjection };
  maxAperture: { [focal: number]: number };
  focalLength: number;
  maxFocalLength?: number;
  releaseDate?: string;
  imageUrl?: string;
  mtfChartUrl?: string;
}

export interface ParsedLens {
  title?: string;
  rawHtml?: string;
  manufacturer: string;
  manufacturerId?: number;
  model: string;
  mount: string;
  mountId?: number;
  focalLengthMin?: number;
  focalLengthMax?: number;
  isZoom: boolean;
  maxAperture?: number;
  testedOn: { model: string; sensorWidthMm: number; sensorHeightMm: number; diagonalMm: number };
  coverage: Record<string, {
    color: string; // hex
    legendText: string;
    coverageType: string; // 'full' | 'partial' | ...
    coverageFactor: number;
    imageCircleMm: number;
  }>;

  imageCircleEstimate?: number;
  imageCircleFeather?: number;
  imageCircleBounds?: { lower: number; upper: number };
  inferenceMethod?: string;
}
