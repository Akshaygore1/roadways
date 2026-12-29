import type { Assist } from './vehicle/Driveline';
import type { RoadProfile } from './world/RoadProfile';

export interface GameConfig {
  rendering: {
    maxPixelRatio: number;
    touchPixelRatio: number;
    maxPixels: number;
    shadowSize: number;
    touchShadowSize: number;
    occlusionRadius: number;
    occlusionStrength: number;
    bloomStrength: number;
    bloomThreshold: number;
    reflection: { width: number; height: number };
  };
  nationalTruck: { length: number; axleZ: number[]; halfTrack: number; wheelRadius: number; hoodZ: number };
  vehicle: { length: number; wheelRadius: number; wheelCenterHeight: number; halfTrack: number; frontAxleZ: number; middleAxleZ: number; rearAxleZ: number };
  vegetation: { detailDistance: number; fullTreeDistance: number; viewDistance: number; forestScale: number; attemptsPerSide: number; touchAttemptsPerSide: number; groundCoverWidth: number };
  weather: { rainDrops: number; touchRainDrops: number; sprayParticles: number };
  roadProfiles: { twoLane: RoadProfile; ghat: RoadProfile; divided: RoadProfile };
  road: {
    drainWidth: number;
    drainDepth: number;
    chunkLength: number;
    maxSavedMeters: number;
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
    depot: RoadsideBusinessConfig;
    fuel: RoadsideBusinessConfig;
    toll: { chunkInterval: number; chunkPhase: number };
    bay: { length: number; inner: number; outer: number };
    curveSideThreshold: number;
  };
  physics: {
    maxSpeed: number;        // in km/h
    rollingResistance: number;
    offRoadResistance: number;
    airDrag: number;
    brakeDeceleration: number;
    reverseMaxSpeed: number;
    steerSpeed: number;
    maxSteerAngle: number;
    suspensionStiffness: number;
    suspensionDamping: number;
    swayStiffness: number;
    swayDamping: number;
    gravity: number;
  };
  driveline: {
    ratios: number[];
    reverseRatio: number;
    finalDrive: number;
    wheelRadius: number;
    efficiency: number;
    peakTorque: number;
    peakRpm: [number, number];
    idleRpm: number;
    maxRpm: number;
    upshiftRpm: number;
    downshiftRpm: number;
    brakingRpm: number;
    shiftSeconds: number;
    settleSeconds: number;
    dragTorque: number;
    engineBrakeTorque: number;
  };
  brakes: {
    fullBar: number;
    workingBar: number;
    lockBar: number;
    pumpPerSecond: number;
    usePerSecond: number;
    ambientCelsius: number;
    drumHeat: number;
    coolingPerSecond: number;
    fadeStart: number;
    fadeEnd: number;
    fadedShare: number;
    warningCelsius: number;
  };
  assists: Record<Assist, { power: number; brakeWear: number; autoEngineBrake: boolean }>;
  trailer: {
    hitchBehind: number;
    length: number;
    bodyLength: number;
    width: number;
    tonnes: number;
    maxAngle: number;
  };
  reverseCamera: { width: number; height: number; holdSeconds: number };
  autopilot: {
    cruiseSpeedKmh: number;
    stoppingGap: number;
    deceleration: number;
  };
  collision: {
    truckWidth: number;
    truckTonnes: number;
    restitution: number;
    minSeverity: number;
    harmlessKmh: number;
    damagePerKmh: number;
    limpDamage: number;
    repairCostPerPercent: number;
    maxCargoPenalty: number;
  };
  economy: { startingMoney: number };
  calendar: { minutesPerSecond: number; startMinutes: number; seasonDays: number; closureChance: number };
  career: {
    xpPerDelivery: number;
    xpPerKm: number;
    onTimeBonus: number;
    levelStep: number;
    trailerLevel: number;
    trailerPay: number;
    trailerTonnes: number;
    overloadChance: number;
    overloadShare: number;
  };
  loans: { amounts: number[]; interest: number; days: number; missedFee: number };
  fines: {
    speeding: number;
    toleranceKmh: number;
    speedingSeconds: number;
    settleSeconds: number;
    overloadPerTonne: number;
    skippedCheck: number;
    unfitTruck: number;
    tiredDriver: number;
    unfitDamage: number;
  };
  checkpoints: { speedKmh: number; zoneMeters: number };
  crossing: {
    openSeconds: number;
    closedSeconds: number;
    warningSeconds: number;
    gateMeters: number;
    coachMeters: number;
    coaches: number;
  };
  fatigue: { hoursAwake: number; warnAt: number; urgentAt: number; restHours: number; restCost: number; exhaustedKmh: number };
  drivers: { hireFee: number; dailyIncome: number; dailyWage: number };
  parking: { skipCut: number; yardMeters: number };
  traffic: {
    count: number;
    touchCount: number;
    aheadMeters: number;
    behindMeters: number;
    startClearance: number;
    fullDetailMeters: number;
    poolMeters: number;
    headlampPool: number;
    hornRange: number;
    yieldSeconds: number;
    stunnedSeconds: number;
    overtakingBoost: number;
    overtakingGain: number;
    abortSeconds: number;
    branchShare: number;
    crossingMeters: number;
    giveWayMeters: number;
    giveWaySeconds: number;
    crossingSeconds: number;
    courtesySeconds: number;
  };
  jobs: {
    distanceScale: number;
    minMeters: number;
    depotHops: number[];
    loadingFee: number;
    freightPerTonneKm: number;
    standard: JobTerms;
    express: JobTerms;
    latePenaltyPerMinute: number;
    maxLatePenalty: number;
    cancelFee: number;
    toll: number;
    parkedSeconds: number;
  };
  fuel: {
    tankLitres: number;
    pricePerLitre: number;
    emptyKmPerLitre: number;
    kmPerLitreLostPerTonne: number;
    rescueLitres: number;
    rescueCost: number;
    warningLitres: number;
  };
  tilt: { wheelLock: number; fullLock: number; deadZone: number; curve: number; smoothingMs: number; minGravity: number; sensorTimeoutMs: number };
  audio: {
    masterVolume: number;
    engineVolume: number;
    turboMaxVolume: number;
    airBrakeVolume: number;
  };
  camera: {
    chaseDistance: number;
    chaseHeight: number;
    driverEyeHeight: number;
    cabEyeHeight: number;
    driverSideOffset: number;
    cockpitFov: number;
    cockpitPitch: number;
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

export interface JobTerms {
  averageKmh: number;
  graceSeconds: number;
  payRate: number;
}

export interface RoadsideBusinessConfig {
  chunkInterval: number;
  chunkPhase: number;
  sampleFraction: number;
  setback: number;
  plotWidth: number;
  plotDepth: number;
  gradingTransition: number;
  building?: [number, number]; // solid footprint along and across the road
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
    maxPixels: 1920 * 1080,
    shadowSize: 2048,
    touchShadowSize: 1024,
    occlusionRadius: 1.3,     // metres
    occlusionStrength: 2.6,
    bloomStrength: 0.32,
    bloomThreshold: 1.15,    // above sunlit paint, below lamps
    reflection: { width: 640, height: 360 }
  },
  // National 5763 uses a midpoint between the first and last axles as its origin.
  nationalTruck: { length: 10.7, axleZ: [3.775, 2.135, -.995, -2.385, -3.775], halfTrack: 1.055, wheelRadius: .56, hoodZ: 5.65 },
  vehicle: { length: 7.4, wheelRadius: .59, wheelCenterHeight: .59, halfTrack: 1.1, frontAxleZ: 2.5, middleAxleZ: -1.35, rearAxleZ: -2.66 },
  vegetation: { detailDistance: 250, fullTreeDistance: 400, viewDistance: 850, forestScale: 360, attemptsPerSide: 4600, touchAttemptsPerSide: 1500, groundCoverWidth: 26 },
  weather: { rainDrops: 5000, touchRainDrops: 1800, sprayParticles: 480 },
  roadProfiles: {
    // Limits match the posted signs.
    twoLane: { width: 9.0, shoulderWidth: 3.5, lanesPerDirection: 1, speedLimitKmh: 60, median: 0 },
    ghat: { width: 9.0, shoulderWidth: 3.5, lanesPerDirection: 1, speedLimitKmh: 40, median: 0 },
    divided: { width: 17.0, shoulderWidth: 3.5, lanesPerDirection: 2, speedLimitKmh: 80, median: 2 }
  },
  road: {
    drainWidth: 1.6,
    drainDepth: 0.22,
    chunkLength: 220,        // Length of each procedural road segment
    maxSavedMeters: 5_000_000, // A save further along the endless road is treated as corrupt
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
      gradingTransition: 3.0,
      building: [10.8, 9.1]
    },
    chai: {
      chunkInterval: 5,
      chunkPhase: 1,
      sampleFraction: 0.42,
      setback: 7.0,
      plotWidth: 10.0,
      plotDepth: 8.0,
      gradingTransition: 3.0,
      building: [5.6, 6.4]
    },
    // Depots, pumps and tolls use chunk phases that dhabas and chai stalls leave free.
    depot: {
      chunkInterval: 10,
      chunkPhase: 4,
      sampleFraction: 0.5,
      setback: 9.0,
      plotWidth: 14.0,
      plotDepth: 12.0,
      gradingTransition: 3.0
    },
    fuel: {
      chunkInterval: 20,
      chunkPhase: 7,
      sampleFraction: 0.5,
      setback: 9.0,
      plotWidth: 14.0,
      plotDepth: 12.0,
      gradingTransition: 3.0
    },
    toll: { chunkInterval: 20, chunkPhase: 13 },
    bay: { length: 22, inner: 0.2, outer: 3.3 },  // metres from the paved edge
    curveSideThreshold: 0.003
  },
  physics: {
    maxSpeed: 115,           // km/h (heavy diesel engine)
    rollingResistance: 0.008,
    offRoadResistance: 0.045,
    airDrag: 3.6,            // newtons per (m/s)^2
    brakeDeceleration: 7,    // m/s^2 with an empty truck and cool drums
    reverseMaxSpeed: 30,
    steerSpeed: 3.0,
    maxSteerAngle: 0.52,     // radians
    suspensionStiffness: 60.0,   // Spring constant for spring-damper model
    suspensionDamping: 18.0,     // Damping coefficient (smooth highway feel)
    swayStiffness: 70.0,         // Body roll and pitch spring
    swayDamping: 9.0,
    gravity: 9.81
  },
  autopilot: {
    cruiseSpeedKmh: 100,     // Upper limit. The road's speed limit applies first.
    stoppingGap: 8,          // metres left behind a stopped vehicle
    deceleration: 1.6        // m/s^2 of braking planned for whatever is ahead
  },
  driveline: {
    ratios: [9.2, 6.5, 4.6, 3.3, 2.4, 1.75, 1.3, 1],
    reverseRatio: 8.6,
    finalDrive: 5,
    wheelRadius: 0.56,
    efficiency: 0.88,
    peakTorque: 1300,        // Nm, about 280 hp at the top end
    peakRpm: [1150, 1700],
    idleRpm: 650,
    maxRpm: 2400,
    upshiftRpm: 1950,
    downshiftRpm: 1050,
    brakingRpm: 2150,
    shiftSeconds: 0.45,
    settleSeconds: 1.1,
    dragTorque: 160,
    engineBrakeTorque: 950
  },
  brakes: {
    fullBar: 8.5,
    workingBar: 5.5,         // full braking needs at least this much
    lockBar: 3,              // springs clamp the brakes below this
    pumpPerSecond: 0.16,
    usePerSecond: 0.5,
    ambientCelsius: 32,
    drumHeat: 80000,        // joules per degree
    coolingPerSecond: 0.004,
    fadeStart: 280,
    fadeEnd: 600,
    fadedShare: 0.22,
    warningCelsius: 260
  },
  assists: {
    easy: { power: 3, brakeWear: 0, autoEngineBrake: true },
    normal: { power: 1.8, brakeWear: 1, autoEngineBrake: false },
    realistic: { power: 1.15, brakeWear: 1.6, autoEngineBrake: false }
  },
  trailer: {
    hitchBehind: 5.6,        // metres behind the truck origin
    length: 7.4,             // hitch to axle group
    bodyLength: 8.4,
    width: 2.5,
    tonnes: 7,
    maxAngle: 1.2            // radians before the drawbar meets the chassis
  },
  reverseCamera: { width: 400, height: 240, holdSeconds: 2.5 },
  traffic: {
    count: 22,
    touchCount: 12,
    aheadMeters: 750,
    behindMeters: 300,
    startClearance: 130,     // Empty road around the truck when a drive starts
    fullDetailMeters: 160,
    poolMeters: 13,          // Length of the light thrown on the road at night
    headlampPool: 0.3,
    hornRange: 70,
    yieldSeconds: 7,
    stunnedSeconds: 5,
    overtakingBoost: 1.25,
    overtakingGain: 0.4,     // m/s² of extra acceleration that makes passing worthwhile
    abortSeconds: 4.5,
    branchShare: 0.35,       // of vehicles that turn off at a fork
    crossingMeters: 170,
    giveWaySeconds: 8,
    crossingSeconds: 14,     // a loaded truck needs this long to clear the far lanes
    courtesySeconds: 4,      // how long the player waits before traffic holds back
    giveWayMeters: 185       // the waiting line, where a branch is about to touch the main road
  },
  collision: {
    truckWidth: 2.6,
    truckTonnes: 12,         // Unladen
    restitution: 0.1,
    minSeverity: 0.15,       // Share of the impact felt even from the lightest vehicle
    harmlessKmh: 4,
    damagePerKmh: 0.6,       // Percent of truck damage
    limpDamage: 60,          // Percent at which the engine loses half its top speed
    repairCostPerPercent: 60,
    maxCargoPenalty: 0.5
  },
  economy: {
    startingMoney: 10000     // rupees
  },
  calendar: {
    minutesPerSecond: 1,     // a game day lasts 24 minutes of driving
    startMinutes: 480,
    seasonDays: 4,
    closureChance: 0.45
  },
  career: {
    xpPerDelivery: 60,
    xpPerKm: 14,
    onTimeBonus: 1.25,
    levelStep: 220,          // each level needs this much more than the last
    trailerLevel: 3,
    trailerPay: 1.15,
    trailerTonnes: 14,
    overloadChance: 0.3,
    overloadShare: 0.25
  },
  loans: { amounts: [25000, 50000, 100000], interest: 0.12, days: 10, missedFee: 0.04 },
  fines: {
    speeding: 1000,
    toleranceKmh: 12,
    speedingSeconds: 4,
    settleSeconds: 6,
    overloadPerTonne: 400,
    skippedCheck: 2000,
    unfitTruck: 1500,
    tiredDriver: 1000,
    unfitDamage: 45
  },
  checkpoints: { speedKmh: 30, zoneMeters: 90 },   // autopilot slows this far ahead
  crossing: { openSeconds: 75, closedSeconds: 26, warningSeconds: 5, gateMeters: 7, coachMeters: 21, coaches: 7 },
  fatigue: {
    hoursAwake: 16,
    warnAt: 60,              // percent
    urgentAt: 85,
    restHours: 8,
    restCost: 200,
    exhaustedKmh: 45
  },
  drivers: { hireFee: 5000, dailyIncome: 2600, dailyWage: 900 },
  parking: { skipCut: 0.15, yardMeters: 45 },
  jobs: {
    distanceScale: 5,        // Pay and fuel treat each driven km as five
    minMeters: 1500,
    depotHops: [0, 2, 4],    // Depots beyond the nearest eligible one, per offer
    loadingFee: 800,
    freightPerTonneKm: 3,
    standard: { averageKmh: 45, graceSeconds: 60, payRate: 1 },
    express: { averageKmh: 68, graceSeconds: 40, payRate: 1.35 },
    latePenaltyPerMinute: 0.1,
    maxLatePenalty: 0.5,
    cancelFee: 500,
    toll: 240,
    parkedSeconds: 2         // Standing still this long counts as parked without a handbrake
  },
  fuel: {
    tankLitres: 60,
    pricePerLitre: 98,
    emptyKmPerLitre: 5,
    kmPerLitreLostPerTonne: 0.05,
    rescueLitres: 20,
    rescueCost: 3500,
    warningLitres: 10
  },
  tilt: {
    wheelLock: 50,
    fullLock: 35,            // Degrees of phone turn for full steering
    deadZone: 2,
    curve: 1.4,              // Above 1 is gentler near the centre
    smoothingMs: 50,
    minGravity: 2.5,         // m/s² across the screen. Below this the phone is lying flat
    sensorTimeoutMs: 2000
  },
  audio: {
    masterVolume: 0.7,
    engineVolume: 0.45,
    turboMaxVolume: 0.15,
    airBrakeVolume: 0.22
  },
  camera: {
    chaseDistance: 13,     // Frame the rear wheels and tailgate
    chaseHeight: 5.65,       // Clear the cargo body
    driverEyeHeight: 2.97,
    cabEyeHeight: 2.56,
    driverSideOffset: 0.55,
    cockpitFov: 70,
    cockpitPitch: 0.14,
    chaseDamping: 6.5,
    lookAheadDist: 14.0,     // Look ahead along the road
    fovBase: 64,
    fovMax: 76,
    orbitTargetHeight: 1.8,
    orbitMinDistance: 6.1,
    orbitMaxDistance: 45.0,
    orbitMinVerticalAngle: 0.25,
    orbitMaxVerticalAngle: 1.45,
    orbitDragThreshold: 2,
    orbitDragSensitivity: 0.005,
    orbitWheelSensitivity: 0.0015
  }
};
