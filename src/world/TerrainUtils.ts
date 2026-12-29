import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Neighbour } from './RoadLayout';
import { shoulderEdge, type RoadProfile } from './RoadProfile';
import type { TerrainNoise } from './RoadSource';

export class TerrainUtils {
  /** Distance beyond the shoulder, negative on the road. */
  public static pastEdge(lateral: number, profile: RoadProfile): number {
    return Math.abs(lateral) - shoulderEdge(profile);
  }

  /** Smooth channel beyond the gravel, shared by wheel probes and verge shading. */
  public static drainageProfile(distancePastShoulder: number): number {
    const t = distancePastShoulder / CONFIG.road.drainWidth;
    return 1 - THREE.MathUtils.smoothstep(Math.abs(2 * t - 1), 0, 1);
  }

  /**
   * Low-frequency FBM for highway centerline grade. Filters out micro-ridges and high-frequency noise.
   */
  public static fbmHighwayGrade2D(
    x: number,
    z: number,
    noise2D: (nx: number, nz: number) => number
  ): number {
    // Large, gentle rolling landforms for highways (smooth long wavelengths)
    const qx = noise2D(x * 0.002 + 1.2, z * 0.002 + 2.8) * 16.0;
    const qz = noise2D(x * 0.002 + 5.3, z * 0.002 + 8.1) * 16.0;

    const wx = x + qx;
    const wz = z + qz;

    // Octave 1: Rolling highway hills
    let elevation = noise2D(wx * 0.0025, wz * 0.0025) * 18.0;

    // Octave 2: Gentle elevation transitions
    elevation += noise2D(wx * 0.006, wz * 0.006) * 5.0;

    return elevation;
  }

  /**
   * 4-Octave Fractional Brownian Motion (FBM) with gentle domain warping for natural rolling terrain.
   */
  public static fbmNoise2D(
    x: number,
    z: number,
    noise2D: (nx: number, nz: number) => number
  ): number {
    // Domain warp: perturb input coordinates subtly
    const qx = noise2D(x * 0.003 + 1.2, z * 0.003 + 2.8) * 22.0;
    const qz = noise2D(x * 0.003 + 5.3, z * 0.003 + 8.1) * 22.0;

    const wx = x + qx;
    const wz = z + qz;

    // Octave 1: Large rolling landforms & hills
    let elevation = noise2D(wx * 0.0035, wz * 0.0035) * 24.0;

    // Octave 2: Mid-range terrain variation & knolls
    elevation += noise2D(wx * 0.009, wz * 0.009) * 10.0;

    // Octave 3: Small ridges and undulations
    elevation += noise2D(wx * 0.022, wz * 0.022) * 4.0;

    // Octave 4: Fine surface roughness
    elevation += noise2D(wx * 0.055, wz * 0.055) * 1.2;

    // Gentle ridge definition
    const ridgeNoise = Math.abs(noise2D(wx * 0.006 + 10.0, wz * 0.006 + 30.0));
    elevation += (1.0 - ridgeNoise) * 4.5;

    return elevation;
  }

  /**
   * Calculates the natural ground elevation at (x, z) blended with the highway earthworks (cut & fill).
   * Supports 3D banked binormal and normal vectors for exact alignment with the visual road mesh.
   */
  public static getEngineeredHeight(
    worldX: number,
    worldZ: number,
    roadCenterPoint: THREE.Vector3,
    distanceFromCenter: number,
    noise2D: TerrainNoise,
    profile: RoadProfile,
    roadBinormal?: THREE.Vector3,
    roadNormal?: THREE.Vector3,
    other: Neighbour | null = null
  ): number {
    if (other && roadBinormal) {
      // Beside a junction the ground belongs to whichever road is nearer.
      const lateral = distanceFromCenter - other.lateral;
      if (this.pastEdge(lateral, other.profile) < this.pastEdge(distanceFromCenter, profile)) {
        const theirs = this.getEngineeredHeight(
          worldX, worldZ, roadCenterPoint.clone().addScaledVector(roadBinormal, other.lateral), lateral,
          noise2D, other.profile, roadBinormal, roadNormal
        );
        if (other.weight === 1) return theirs;
        const ours = this.getEngineeredHeight(
          worldX, worldZ, roadCenterPoint, distanceFromCenter, noise2D, profile, roadBinormal, roadNormal
        );
        return THREE.MathUtils.lerp(ours, theirs, other.weight);
      }
    }
    const roadY = roadCenterPoint.y;
    const absDist = Math.abs(distanceFromCenter);

    const halfRoadWidth = profile.width * 0.5;
    const shoulderWidth = profile.shoulderWidth;
    const roadEdge = halfRoadWidth + shoulderWidth;

    // Vector components for 3D banking and normal inclination
    const by = roadBinormal ? roadBinormal.y : 0;
    const ny = roadNormal ? roadNormal.y : 1;

    // On road: exact 3D banked road surface with parabolic camber crown (+0.06m at center)
    if (absDist <= halfRoadWidth) {
      const normalizedDist = absDist / halfRoadWidth;
      const camberHeightOffset = (1.0 - normalizedDist * normalizedDist) * 0.06;
      return roadY + by * distanceFromCenter + ny * camberHeightOffset;
    }

    // On shoulder: gentle slope down by ~0.10m matching shoulder mesh
    if (absDist <= roadEdge) {
      const shoulderRatio = (absDist - halfRoadWidth) / shoulderWidth;
      const shoulderHeightOffset = -0.04 - shoulderRatio * 0.10;
      return roadY + by * distanceFromCenter + ny * shoulderHeightOffset;
    }

    // Outside shoulder: Earthwork transition (cut or fill)
    const distPastShoulder = absDist - roadEdge;
    const shoulderEdgeSide = Math.sign(distanceFromCenter) * roadEdge;
    const shoulderEdgeY = roadY + by * shoulderEdgeSide + ny * -0.14;

    // Long spurs alternate with valleys. The same field drives terrain and
    // wheel probes, while the paved road and shoulders above stay unchanged.
    const smooth = THREE.MathUtils.smoothstep;
    const x = worldX, z = worldZ;
    const flank = Math.sign(distanceFromCenter) * Math.cos(
      roadCenterPoint.z * 0.006 + roadCenterPoint.x * 0.004 + noise2D(x * 0.003, z * 0.003)
    );
    const ridge = 1 - Math.abs(noise2D(x * 0.008, z * 0.008));
    const ledge = noise2D(x * 0.038, z * 0.038) + noise2D(x * 0.12, z * 0.12) * 0.28;
    const upland = smooth(flank + ridge * 0.4, -0.44, 0.74);
    const escarpment = smooth(distPastShoulder + ledge * 2, 10, 32) * (16 + ridge * 14);
    // Two shelves in the cutting, with a gentler wooded crest above them.
    const shelfDistance = distPastShoulder + ledge * 2.5;
    const shelves = smooth(shelfDistance, 13, 17) + smooth(shelfDistance, 23, 27);
    // Broad mesa tops and eroded gullies start beyond the roadside earthworks.
    const cap = smooth(ridge + ledge * 0.045, 0.61, 0.78);
    const gully = 1 - smooth(Math.abs(noise2D(x * 0.017, z * 0.013)), 0, 0.32);
    const peak = smooth(distPastShoulder, 32, 188)
      * (32 + 44 * smooth(ridge, 0.25, 0.96) + 27 * cap - 14 * gully);
    const valley = -smooth(distPastShoulder, 12, 124) * (32 + 30 * ridge);
    const relief = noise2D.relief?.(z) ?? 1;
    const rawTerrainY = (noise2D.baseHeight?.(z) ?? 0) + relief * (this.fbmNoise2D(x, z, noise2D)
      + THREE.MathUtils.lerp(valley, escarpment + shelves * 3 + peak, upland)
      + smooth(distPastShoulder, 5, 30) * ledge * 3.5);

    // Height difference between road shoulder edge and natural landscape
    const heightDiff = rawTerrainY - shoulderEdgeY;

    const drain = CONFIG.road.drainDepth * this.drainageProfile(distPastShoulder);
    if (heightDiff < 0) {
      // Valley / Embankment condition: Fill slope down to terrain
      const fillTransitionWidth = Math.max(14.0, Math.min(55.0, Math.abs(heightDiff) * 2.2));
      const t = Math.min(1.0, distPastShoulder / fillTransitionWidth);
      const smoothT = t * t * (3.0 - 2.0 * t);
      const swaleDip = Math.sin(t * Math.PI) * -0.2 * (1.0 - t);
      return THREE.MathUtils.lerp(shoulderEdgeY, rawTerrainY, smoothT) + swaleDip - drain;
    } else {
      // Hill / Cutting condition: Cut slope up to mountain terrain
      const cutTransitionWidth = Math.max(12, Math.min(28, heightDiff * 1.25));
      const t = Math.min(1.0, distPastShoulder / cutTransitionWidth);
      const smoothT = t * t * (3.0 - 2.0 * t);
      return THREE.MathUtils.lerp(shoulderEdgeY, rawTerrainY, smoothT) - drain;
    }
  }
}
