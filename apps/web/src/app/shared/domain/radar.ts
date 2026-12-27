/** The size of a radar, with its center in 0,0. */
export const RADAR = { width: 320, height: 160 };

export interface RadarDot {
  x: number;
  y: number;
  /** It stands out from the others. */
  isBest: boolean;
}
