export interface GameConfig {
  rendering: {
    maxPixelRatio: number;
    touchPixelRatio: number;
    maxPixels: number;
    shadowSize: number;
    touchShadowSize: number;
  };
  vehicle: { wheelRadius: number; wheelCenterHeight: number; halfTrack: number; frontAxleZ: number; middleAxleZ: number; rearAxleZ: number };
  road: {
    width: number;
    shoulderWidth: number;
    chunkLength: number;
    segmentCount: number;
    activeChunksAhead: number;
    activeChunksBehind: number;
    maxCurveAngle: number;
    curveNoiseFrequency: number;
    curveNoiseOffset: number;
    curveStrength: number;
    maxGrade: number;
    elevationSmoothing: number;
  };
  roadside: {
    dhaba: RoadsideBusinessConfig;
    chai: RoadsideBusinessConfig;
    curveSideThreshold: number;
  };
  physics: {
    maxSpeed: number;        // in km/h
    acceleration: number;
    braking: number;
    reverseMaxSpeed: number;
    steerSpeed: number;
    maxSteerAngle: number;
    friction: number;
    driftFriction: number;
    suspensionStiffness: number;
    suspensionDamping: number;
    gravity: number;
  };
  autopilot: {
    cruiseSpeedKmh: number;
  };
  audio: {
    masterVolume: number;
    engineVolume: number;
    idleRpm: number;
    maxRpm: number;
    shiftSpeeds: number[];
    turboMaxVolume: number;
    airBrakeVolume: number;
  };
  camera: {
    chaseDistance: number;
    chaseHeight: number;
    driverEyeHeight: number;
    driverSideOffset: number;
    chaseDamping: number;
    lookAheadDist: number;
    fovBase: number;
    fovMax: number;
    orbitTargetHeight: number;
    orbitMinDistance: number;
    orbitMaxDistance: number;
    orbitMinVerticalAngle: number;
    orbitMaxVerticalAngle: number;
    orbitDragThreshold: number;
    orbitDragSensitivity: number;
    orbitWheelSensitivity: number;
  };
}

export interface RoadsideBusinessConfig {
  chunkInterval: number;
  chunkPhase: number;
  sampleFraction: number;
  setback: number;
  plotWidth: number;
  plotDepth: number;
  gradingTransition: number;
}

export type MusicMoodId = 'highway' | '80s-bollywood' | 'punjabi' | '90s-bollywood';

export interface MusicPlaylist {
  id: MusicMoodId;
  label: string;
  frequency: string;
  spotifyPlaylistId: string;
}

export const MUSIC_PLAYLISTS: readonly MusicPlaylist[] = [
  {
    id: 'highway',
    label: 'Highway',
    frequency: '88.1',
    spotifyPlaylistId: '1fZoi2cNS8YfDKp5qzukyZ'
  },
  {
    id: '80s-bollywood',
    label: '80s Bollywood',
    frequency: '93.5',
    spotifyPlaylistId: '37i9dQZF1DX5rOEFf3Iycd'
  },
  {
    id: 'punjabi',
    label: 'Punjabi',
    frequency: '101.2',
    spotifyPlaylistId: '37i9dQZF1DWZEYG45EmWYV'
  },
  {
    id: '90s-bollywood',
    label: '90s Bollywood',
    frequency: '106.4',
    spotifyPlaylistId: '7t63xDiHO5G2X3jpYBoDKk'
  }
] as const;

export const CONFIG: GameConfig = {
  rendering: {
    maxPixelRatio: 2,
    touchPixelRatio: 1.5,
    maxPixels: 2560 * 1440,
    shadowSize: 2048,
    touchShadowSize: 1024
  },
  vehicle: { wheelRadius: .59, wheelCenterHeight: .59, halfTrack: 1.1, frontAxleZ: 2.5, middleAxleZ: -1.35, rearAxleZ: -2.66 },
  road: {
    width: 9.0,              // 2-lane Indian highway width
    shoulderWidth: 3.5,      // Red clay / gravel road verge
    chunkLength: 220,        // Length of each procedural road segment
    segmentCount: 80,        // Resolution along spline per chunk (doubled for smoother elevation)
    activeChunksAhead: 5,    // How far ahead road is generated (~1.1 km)
    activeChunksBehind: 2,   // Chunks retained behind before recycling
    maxCurveAngle: 0.35,     // Curvature intensity
    curveNoiseFrequency: 0.044,
    curveNoiseOffset: 12.3,
    curveStrength: 0.38,
    maxGrade: 0.045,
    elevationSmoothing: 0.32
  },
  roadside: {
    dhaba: {
      chunkInterval: 5,      // One full-service dhaba about every 1.1km
      chunkPhase: 0,
      sampleFraction: 0.24,
      setback: 9.0,          // Distance beyond the outer shoulder to the plot center
      plotWidth: 14.0,
      plotDepth: 12.0,
      gradingTransition: 3.0
    },
    chai: {
      chunkInterval: 5,
      chunkPhase: 1,
      sampleFraction: 0.42,
      setback: 7.0,
      plotWidth: 10.0,
      plotDepth: 8.0,
      gradingTransition: 3.0
    },
    curveSideThreshold: 0.003
  },
  physics: {
    maxSpeed: 115,           // km/h (heavy diesel engine)
    acceleration: 22.0,
    braking: 42.0,
    reverseMaxSpeed: 30,
    steerSpeed: 3.0,
    maxSteerAngle: 0.52,     // radians
    friction: 0.985,
    driftFriction: 0.94,
    suspensionStiffness: 60.0,   // Spring constant for spring-damper model
    suspensionDamping: 18.0,     // Damping coefficient (smooth highway feel)
    gravity: 28.0
  },
  autopilot: {
    cruiseSpeedKmh: 100
  },
  audio: {
    masterVolume: 0.7,
    engineVolume: 0.45,
    idleRpm: 650,
    maxRpm: 2400,
    shiftSpeeds: [0, 20, 42, 68, 92],
    turboMaxVolume: 0.15,
    airBrakeVolume: 0.22
  },
  camera: {
    chaseDistance: 11.6,     // Frame the rear wheels and tailgate
    chaseHeight: 5.65,       // Clear the tarpaulin
    driverEyeHeight: 2.97,
    driverSideOffset: 0.55,
    chaseDamping: 6.5,
    lookAheadDist: 14.0,     // Look ahead along the road
    fovBase: 64,
    fovMax: 76,
    orbitTargetHeight: 1.8,
    orbitMinDistance: 3.5,
    orbitMaxDistance: 45.0,
    orbitMinVerticalAngle: 0.25,
    orbitMaxVerticalAngle: 1.45,
    orbitDragThreshold: 2,
    orbitDragSensitivity: 0.005,
    orbitWheelSensitivity: 0.0015
  }
};
