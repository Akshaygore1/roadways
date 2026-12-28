import type * as THREE from 'three';
import type { RoadLayout } from './RoadLayout';

/** Noise for the landscape, with optional regional height and ruggedness. */
export interface TerrainNoise {
  (x: number, z: number): number;
  baseHeight?(z: number): number;
  relief?(z: number): number;
}

/** Where the road goes. RoadManager streams and draws whatever a source describes. */
export interface RoadSource extends RoadLayout {
  readonly noise2D: TerrainNoise;
  /** Control points for one chunk, padded by two on each side. */
  getChunkControlPoints(chunkIndex: number, road: number): THREE.Vector3[];
}
