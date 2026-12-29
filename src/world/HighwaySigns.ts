import * as T from 'three';
import { shoulderEdge, type RoadProfile } from './RoadProfile';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type Warning = 'left' | 'right' | 'descent' | 'rocks' | 'narrow' | 'hairpin-left' | 'hairpin-right';
export type Sign = Warning | 'fork' | 'speed' | 'chevron-left' | 'chevron-right' | 'ghat' | 'directions' | 'milestone';

// Illustrative stops on a repeating route. Both stones and boards measure from the same origin.
const stops = [
  ['सिवनी', 'Seoni'], ['खवासा', 'Khawasa'], ['रामटेक', 'Ramtek'], ['नागपुर', 'Nagpur']
];
const ink = '#161917';
const white = '#f8f7ed';
const red = '#c71d21';
const gold = '#ffbc12';

export interface Place { local: string; english: string; km: number }

/** What the boards on a stretch of road should say. Without one they follow NH 44. */
export interface Boards {
  route: string;
  limit: number;
  places: Place[];
  fork?: { branch: string; ahead: string; right?: boolean };
}

function destinations(metres: number): Place[] {
  const leg = 34000;
  const next = Math.floor((metres + 17500) / leg) + 1;
  return [next, next + 1].map(n => {
    const [local, english] = stops[((n % stops.length) + stops.length) % stops.length];
    return { local, english, km: Math.ceil((n * leg - 17500 - metres) / 1000) };
  });
}

function drawFace(kind: Sign, metres: number, width: number, height: number, boards: Boards | null): T.CanvasTexture {
  const route = boards?.route ?? 'NH 44';
  const places = boards?.places ?? destinations(metres);
  const canvas = document.createElement('canvas');
  canvas.width = kind === 'directions' || kind === 'fork' ? 1280 : 512;
  canvas.height = Math.round(canvas.width * height / width);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / 512, canvas.height / 512);
  const text = (value: string, x: number, y: number, size: number, max: number, color = ink) => {
    ctx.fillStyle = color;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(height/width,1);
    ctx.font = 'bold ' + size + 'px Arial, "Noto Sans Devanagari", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, 0, 0, max*width/height);
    ctx.restore();
  };
  function polygon(color: string, ...points: number[][]) {
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function border(color: string) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(13,13,486,486,18);
    ctx.stroke();
  }

  ctx.fillStyle = white;
  ctx.fillRect(0,0,512,512);
  if (kind === 'directions') {
    const enamel = ctx.createLinearGradient(0,0,0,512);
    enamel.addColorStop(0,'#087351');
    enamel.addColorStop(1,'#034832');
    ctx.fillStyle = enamel;
    ctx.fillRect(0,0,512,512);
    border(white);
    ctx.fillStyle = '#ffffff63';
    if (places.length > 1) ctx.fillRect(30,278,452,2);
    ctx.fillStyle = gold;
    ctx.fillRect(206,26,100,68);
    text(route,256,63,47,86);
    places.forEach(({ local, english, km }, i) => {
      const y = 184 + i * 195;
      polygon(white,[35,y-3],[64,y-70],[93,y-3],[71,y-26],[71,y+54],[57,y+54],[57,y-26]);
      text(local,225,y-27,71,210,white);
      text(english,225,y+46,70,216,white);
      text(km + ' km',413,y+6,81,124,white);
    });
  } else if (kind === 'fork') {
    ctx.fillStyle = '#075639';
    ctx.fillRect(0,0,512,512);
    border(white);
    ctx.fillStyle = '#ffffff80';
    ctx.fillRect(26,254,460,3);
    ctx.fillStyle = gold;
    ctx.fillRect(196,25,120,64);
    text(route,256,60,49,108);
    const arrow = [[34,160],[92,102],[92,140],[118,140],[118,180],[92,180],[92,218]];
    polygon(white,...(boards?.fork?.right ? arrow.map(([x,y]) => [152-x,y]) : arrow));
    text(boards?.fork?.branch ?? '',312,160,84,340,white);
    polygon(white,[34,350],[72,290],[110,350],[84,350],[84,420],[60,420],[60,350]);
    text(boards?.fork?.ahead ?? '',312,356,84,340,white);
  } else if (kind === 'milestone') {
    ctx.fillStyle = gold;
    ctx.fillRect(0,0,512,155);
    text(route,256,96,76,295);
    const [stop] = places;
    text(stop.local,256,215,72,445);
    text(stop.english,256,283,62,445);
    text(String(stop.km),256,384,123,435);
    ctx.fillStyle = ink;
    ctx.fillRect(0,470,512,42);
    ctx.fillRect(58,325,396,3);
    const dust = ctx.createLinearGradient(0,390,0,512);
    dust.addColorStop(0,'rgba(91,57,33,0)');
    dust.addColorStop(1,'rgba(91,57,33,.63)');
    ctx.fillStyle = dust;
    ctx.fillRect(0,390,512,122);
    for (let i=0; i<3100; i++) {
      ctx.fillStyle = i%2 ? '#71564333' : '#d7c8a64a';
      ctx.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*4,2);
    }
  } else if (kind === 'ghat') {
    ctx.fillStyle = gold;
    ctx.fillRect(0,0,512,512);
    border(ink);
    text('घाट मार्ग',256,121,98,414);
    text('GHAT ROAD',256,263,91,410);
    text('GO SLOW',256,396,101,380,red);
  } else if (kind.startsWith('chevron')) {
    ctx.fillStyle = gold;
    ctx.fillRect(0,0,512,512);
    if (kind === 'chevron-left') { ctx.translate(512,0); ctx.scale(-1,1); }
    polygon(ink,[33,15],[230,15],[480,256],[230,497],[33,497],[277,256]);
  } else if (kind === 'speed') {
    ctx.strokeStyle = red;
    ctx.lineWidth = 48;
    ctx.beginPath();
    ctx.arc(256,256,229,0,2*Math.PI);
    ctx.stroke();
    text(String(boards?.limit ?? 60),256,278,235,342);
  } else {
    polygon(red,[256,-5],[-4,516],[516,516]);
    polygon(white,[256,96],[76,464],[436,464]);
    if (kind === 'descent') {
      polygon(ink,[132,432],[132,339],[386,432]);
      ctx.translate(257,333);
      ctx.rotate(.365);
      text('4%',0,0,75,152);
    } else if (kind === 'rocks') {
      polygon(ink,[146,433],[180,337],[222,250],[239,308],[208,344],[220,433]);
      for (const [x,y] of [[263,285],[283,343],[260,400],[328,413]]) {
        polygon(ink,[x-17,y],[x,y-21],[x+21,y-6],[x+12,y+17],[x-15,y+12]);
      }
    } else if (kind === 'narrow') {
      for (const side of [-1,1]) {
        ctx.beginPath();
        ctx.moveTo(256+side*72,420);
        ctx.lineTo(256+side*72,357);
        ctx.lineTo(256+side*29,292);
        ctx.lineTo(256+side*29,238);
        ctx.lineWidth = 21;
        ctx.strokeStyle = ink;
        ctx.stroke();
      }
    } else {
      if (kind.endsWith('left')) { ctx.translate(512,0); ctx.scale(-1,1); }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 32;
      ctx.beginPath();
      ctx.moveTo(211,421);
      ctx.lineTo(211,330);
      if (kind.startsWith('hairpin')) {
        ctx.bezierCurveTo(211,235,306,235,306,330);
        ctx.lineTo(306,353);
        ctx.stroke();
        polygon(ink,[261,351],[306,417],[351,351]);
      } else {
        ctx.quadraticCurveTo(211,292,254,292);
        ctx.lineTo(282,292);
        ctx.stroke();
        polygon(ink,[269,242],[333,292],[269,342]);
      }
    }
  }
  if (kind !== 'milestone') {
    ctx.resetTransform();
    const film = ctx.createLinearGradient(0,0,canvas.width,canvas.height);
    film.addColorStop(0,'#ffffff24');
    film.addColorStop(0.54,'#ffffff00');
    film.addColorStop(1,'#4b331421');
    ctx.fillStyle = film;
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** A single batched steel truss spanning both shoulders, with the board over approaching traffic. */
function gantry(halfSpan: number, y: number): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * halfSpan;
    parts.push(new T.CylinderGeometry(.16,.22,y+2,12).translate(x,y/2-.5,-.24));
    parts.push(new T.BoxGeometry(.68,1.8,.68).translate(x,-.55,-.24));
    parts.push(new T.BoxGeometry(halfSpan*2,.16,.32).translate(0,y+side*.6,-.24));
  }
  const bays = 16;
  const step = 2 * halfSpan / bays;
  for (let i=0; i<bays; i++) {
    const angle = Math.atan2(i%2 ? -1.2 : 1.2,step);
    parts.push(new T.BoxGeometry(Math.hypot(step,1.2),.09,.12)
      .rotateZ(angle).translate(-halfSpan+(i+.5)*step,y,-.24));
  }
  return mergeGeometries(parts);
}

export function highwaySign(kind: Sign, metres: number, boards: Boards | null, profile: RoadProfile): T.Group {
  const halfSpan = kind === 'fork' ? shoulderEdge(profile) + 0.5 : 0;
  const group = new T.Group();
  group.name = kind;
  const stone = kind === 'milestone';
  const directions = kind === 'directions' || kind === 'fork';
  const chevron = kind.startsWith('chevron');
  const rectangle = directions || chevron || kind === 'ghat';
  const [w,h] = halfSpan ? [6.4,2.9] : directions ? [4.6,2.65] : stone ? [.7,1.1] : chevron ? [.62,.86]
    : kind === 'ghat' ? [1.78,1.25] : kind === 'speed' ? [.92,.92] : [1.18,1.04];
  const depth = stone ? .27 : .05;
  const y = halfSpan ? 7.65 : stone ? h/2 : directions ? 3.32 : chevron ? 1.48 : 2.43;
  const metal = new T.MeshStandardMaterial({ color: 0x969b95, metalness: .67, roughness: .52 });
  const material = new T.MeshStandardMaterial({
    map: drawFace(kind,metres,w,h,boards), roughness: stone ? .94 : .38
  });
  if (!stone) {
    // Boost reflected headlamp illumination with the light close to the viewing axis.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        #if NUM_SPOT_LIGHTS > 0
          vec3 viewDir = normalize(vViewPosition);
          float facing;
          #pragma unroll_loop_start
          for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
            getSpotLightInfo(spotLights[i], geometryPosition, directLight);
            facing = clamp(dot(directLight.direction, viewDir), 0.0, 1.0);
            outgoingLight += diffuseColor.rgb * directLight.color * pow(facing, 80.0) * 2.2;
          }
          #pragma unroll_loop_end
        #endif
        #include <opaque_fragment>
      `);
    };
  }
  function add(geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
    const part = new T.Mesh(geo, mat);
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    group.add(part);
  }
  const outline = new T.Shape();
  if (stone) {
    outline.moveTo(-w/2,-h/2);
    outline.lineTo(w/2,-h/2);
    outline.lineTo(w/2,h/2-w/2);
    outline.absarc(0,h/2-w/2,w/2,0,Math.PI,false);
  } else if (rectangle) {
    outline.moveTo(-w/2,-h/2);
    outline.lineTo(w/2,-h/2);
    outline.lineTo(w/2,h/2);
    outline.lineTo(-w/2,h/2);
  } else if (kind === 'speed') {
    outline.absarc(0,0,w/2,0,Math.PI*2,false);
  } else {
    outline.moveTo(-w/2,-h/2);
    outline.lineTo(w/2,-h/2);
    outline.lineTo(0,h/2);
  }
  outline.closePath();
  const backing = new T.ExtrudeGeometry(outline,{ depth, bevelSize:.008, bevelThickness:.006, bevelSegments:2 });
  const concrete = stone ? new T.MeshStandardMaterial({ color:0xd6d0bd, roughness:.98 }) : metal;
  add(backing,concrete,0,y,-depth);
  const face = new T.ShapeGeometry(outline);
  const uv = face.getAttribute('uv');
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)/w+.5,uv.getY(i)/h+.5);
  add(face,material,0,y,.008);
  if (stone) {
    add(new RoundedBoxGeometry(w+.12,.24,depth+.12,1,.025),concrete,0,-.04,-depth/2);
    return group;
  }
  if (halfSpan) {
    for (const panel of group.children) panel.position.x = -(profile.width + profile.median) / 4;
    add(gantry(halfSpan,y),metal,0,0,0);
    return group;
  }
  for (const x of directions ? [-1.56,1.56] : [0]) {
    const postHeight = y+h*.34;
    add(new T.CylinderGeometry(.054,.06,postHeight+.45,10),metal,x,(postHeight-.45)/2,-.134);
    for (const level of [-.21,.21]) {
      add(new T.BoxGeometry(directions ? 1.16 : .29,.061,.038),metal,x,y+level*h,-.072);
      add(new T.CylinderGeometry(.015,.015,.017,6).rotateX(Math.PI/2),metal,x,y+level*h,.013);
    }
    if (!directions) {
      const bands = new T.MeshStandardMaterial({ color: 0x242526, roughness: .71 });
      add(mergeGeometries([.38,.84,1.3].filter(level => level < y-h/2)
        .map(level => new T.CylinderGeometry(.061,.062,.23,10).translate(0,level,0))),bands,x,0,-.134);
    }
    if (directions) add(new RoundedBoxGeometry(.32,.36,.32,1,.025),metal,x,.02,-.134);
  }
  return group;
}
