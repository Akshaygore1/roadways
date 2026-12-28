import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArtItem, ArtKind } from '../data/fleet';
import { TextureGenerator } from '../world/Textures';
import type { CarModel } from './CarModel';

const PAINTED = /Bottle enamel|Freight orange|Ivory|Peacock/;

/** Slogan board, body colour and garlands bought in the paint shop. */
export class TruckArt {
  private readonly paints: { material: THREE.MeshStandardMaterial; original: THREE.Color }[] = [];
  private board: THREE.Mesh | null = null;
  private garland: THREE.Mesh | null = null;

  constructor(private readonly model: CarModel) {
    const seen = new Set<THREE.Material>();
    model.group.traverse(part => {
      if (!(part instanceof THREE.Mesh) || seen.has(part.material) || !PAINTED.test(part.material.name)) return;
      seen.add(part.material);
      this.paints.push({ material: part.material, original: part.material.color.clone() });
    });
  }

  /** `base` is the maker's colour for the truck being driven. */
  public apply(worn: (kind: ArtKind) => ArtItem, base: number): void {
    const colour = new THREE.Color(worn('colour').value || base);
    for (const { material, original } of this.paints) material.color.copy(original).multiply(colour);
    this.setSlogan(worn('slogan').value);
    this.setGarland(worn('garland').value);
  }

  private remove(mesh: THREE.Mesh | null): null {
    if (!mesh) return null;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    for (const material of [mesh.material].flat()) {
      (material as THREE.MeshStandardMaterial).map?.dispose();
      material.dispose();
    }
    return null;
  }

  private setSlogan(text: string): void {
    this.board = this.remove(this.board);
    if (!text) return;
    const { texture, aspect } = TextureGenerator.createTruckLetteringTexture(text, '#ffe9a8');
    const image = texture.image as HTMLCanvasElement;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#7d1512';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.strokeStyle = '#f2b52c';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 1008, 112);
    const width = Math.min(960, 100 * aspect);
    ctx.drawImage(image, (1024 - width) / 2, 64 - width / aspect / 2, width, width / aspect);
    texture.dispose();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const plain = new THREE.MeshStandardMaterial({ color: 0x5a1210, roughness: 0.7 });
    const face = new THREE.MeshStandardMaterial({ map, roughness: 0.55 });
    this.board = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.29, 0.05), [plain, plain, plain, plain, plain, face]);
    this.board.position.set(0, 2.62, -this.model.length / 2 + 0.18);
    this.board.castShadow = true;
    this.model.group.add(this.board);
  }

  private setGarland(color: string): void {
    this.garland = this.remove(this.garland);
    if (!color) return;
    const flower = new THREE.IcosahedronGeometry(0.045, 1);
    const flowers: THREE.BufferGeometry[] = [];
    // Three swags across the front of the cab and a tassel at each end.
    const front = this.model.hoodZ + 0.1, top = 1.82, half = 1.08;
    for (let swag = 0; swag < 3; swag++) {
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        flowers.push(flower.clone().translate(-half + (swag + t) * half * 2 / 3, top - Math.sin(t * Math.PI) * 0.24, front));
      }
    }
    for (const x of [-half, half]) for (let i = 1; i < 8; i++) flowers.push(flower.clone().translate(x, top - i * 0.075, front));
    flower.dispose();
    this.garland = new THREE.Mesh(mergeGeometries(flowers), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    flowers.forEach(geometry => geometry.dispose());
    this.garland.castShadow = true;
    this.model.group.add(this.garland);
  }
}
