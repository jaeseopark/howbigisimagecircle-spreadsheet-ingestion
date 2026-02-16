export type ImageProjection = {
  diameter: number;
  feather: number;
};

export interface Lens {
  id?: number;
  name: string;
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
