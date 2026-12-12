import * as T from 'three';
import { CONFIG } from '../config';

// The vertical coordinate follows the tyre profile, from the outer bead to the inner bead.
function tyreSurface(front: boolean): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#969696';
  ctx.fillRect(0, 0, 2048, 512);
  ctx.fillStyle = '#c6c6c6';
  for (const y of [21, 26, 113, 119, 125, 394, 486]) ctx.fillRect(0, y, 2048, 3);
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Arial, sans-serif';
  for (let i = 0; i < 4; i++) {
    ctx.fillText(i % 2 ? 'RADIAL   •   16 PR' : '11.00 R22.5', 256 + 512 * i, 86);
  }
  ctx.fillStyle = '#242424';
  for (let x = -32; x <= 2048; x += 32) {
    for (const side of [-1, 1]) {
      const y = 256 + (front ? 69 : 5) * side;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 13, 256 + 91 * side);
      ctx.lineTo(x + 11, 256 + 118 * side);
      ctx.lineTo(x + 4, 256 + 118 * side);
      ctx.lineTo(x + 6, 256 + 91 * side);
      ctx.lineTo(x - 5, y);
      ctx.fill();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

function turned(profile: number[][]): T.LatheGeometry {
  return new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), 72).rotateX(Math.PI / 2);
}

/** Build one complete hub along +Z. Left and right assemblies share the finished meshes. */
export function createTruckWheel(front: boolean): T.Group {
  const group = new T.Group();
  const mould = tyreSurface(front);
  const rubber = new T.MeshStandardMaterial({
    color: 0x44403c, roughness: 0.86, map: mould, bumpMap: mould, bumpScale: 0.007, vertexColors: true
  });
  const rim = new T.MeshStandardMaterial({ color: 0xb4aa95, roughness: 0.5, metalness: 0.54 });
  const steel = new T.MeshStandardMaterial({ color: 0x544e45, roughness: 0.54, metalness: 0.64 });
  const nuts = new T.MeshStandardMaterial({ color: 0xb3aea0, roughness: 0.38, metalness: 0.76 });
  const paint = new T.MeshStandardMaterial({ color: 0x862d22, roughness: 0.49, metalness: 0.32 });

  function add(geo: T.BufferGeometry, material: T.Material, z: number, x = 0, y = 0): T.Mesh {
    const part = new T.Mesh(geo, material);
    part.position.set(x, y, z);
    part.castShadow = part.receiveShadow = true;
    group.add(part);
    return part;
  }
  function disc(r: number, depth: number, material: T.Material, z: number, x = 0, y = 0, sides = 40) {
    add(new T.CylinderGeometry(r, r, depth, sides).rotateX(Math.PI / 2), material, z, x, y);
  }

  const radius = CONFIG.vehicle.wheelRadius;
  const shoulder = [[.317,-.138],[.36,-.157],[.425,-.165],[.493,-.16],[.548,-.144],[.578,-.122]];
  const grooves = front ? [-.078, -.026, .026, .078] : [-.068, 0, .068];
  const tread = [[radius, -.106]];
  for (const z of grooves) {
    tread.push([radius,z-.008],[radius-.016,z-.005],[radius-.016,z+.005],[radius,z+.008]);
  }
  tread.push([radius, .106]);
  const profile = [...shoulder, ...tread, ...shoulder.slice().reverse().map(([r, z]) => [r, -z])];
  const tyre = turned(profile);
  const uv = tyre.getAttribute('uv');
  const shade = new T.Float32BufferAttribute(new Float32Array(uv.count * 3), 3);
  for (let i = 0; i < uv.count; i++) {
    const row = i % profile.length;
    const [r, z] = profile[row];
    const ao = Math.abs(z) < .11 && r < radius ? .16 : T.MathUtils.smoothstep(r,.32,.48)*.53+.47;
    shade.setXYZ(i,ao,ao,ao);
    uv.setY(i, Math.abs(z) > .11 ? .5 + Math.sign(z) * (.5 - (r - .317)) : .5 + z * 2);
  }
  tyre.setAttribute('color',shade);
  add(tyre, rubber, 0);
  if (!front) {
    add(tyre, rubber, -.365);
    disc(.324, .29, steel, -.365);
  }
  // Rolled lip and a hollow barrel expose the shadowed brake drum through the vents.
  add(turned([[.319,.138],[.333,.157],[.333,.17],[.315,.176],[.301,.154],[.294,.107],[.293,-.142]]), rim, 0);
  add(new T.TorusGeometry(.32,.007,6,64), nuts, .176);
  add(new T.TorusGeometry(.29,.006,6,64), steel, .104);
  disc(.311, .08, steel, -.098);
  const dish = new T.Shape();
  dish.absarc(0, 0, .299, 0, Math.PI * 2, false);
  const face = front ? .097 : .012;
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    const x = Math.cos(angle), y = Math.sin(angle);
    const vent = new T.Path();
    vent.absarc(.237 * x, .237 * y, .04, 0, Math.PI * 2, true);
    dish.holes.push(vent);
    disc(.026, .012, steel, face+.023, x*.156, y*.156, 12);
    disc(.02, .039, nuts, face+.042, x*.156, y*.156, 6);
  }
  add(new T.ExtrudeGeometry(dish, {
    depth: .018, curveSegments: 8, bevelSize: .004, bevelThickness: .004, bevelSegments: 2
  }), rim, face);
  disc(.13, .065, steel, face+.046);
  disc(.108, front ? .068 : .139, paint, face + (front ? .103 : .136));
  const cap = face + (front ? .14 : .21);
  disc(.071, .022, front ? nuts : steel, cap, 0, 0, 10);
  for (let i=0; i<8; i++) {
    const angle = i*Math.PI/4;
    disc(.009,.016,nuts,cap,Math.cos(angle)*.09,Math.sin(angle)*.09,6);
  }
  return group;
}
