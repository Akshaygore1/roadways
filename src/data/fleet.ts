export interface Truck {
  id: string;
  name: string;
  note: string;
  price: number;
  power: number;       // multiplies engine torque
  brakes: number;
  tankLitres: number;
  capacity: number;    // tonnes it may legally carry
  paint: number;
}

export const TRUCKS: readonly Truck[] = [
  { id: 'national', name: 'National 5763', note: 'Your first truck', price: 0, power: 1, brakes: 1, tankLitres: 60, capacity: 25, paint: 0xffffff },
  { id: 'sahyadri', name: 'Sahyadri 3118', note: 'Pulls harder on the ghat', price: 65000, power: 1.3, brakes: 1.1, tankLitres: 75, capacity: 28, paint: 0xffb38a },
  { id: 'maharaja', name: 'Maharaja 4225', note: 'Heavy loads and long runs', price: 160000, power: 1.65, brakes: 1.25, tankLitres: 100, capacity: 31, paint: 0x9db8ff }
];

export type UpgradeId = 'engine' | 'brakes' | 'tank';
export const UPGRADES: Record<UpgradeId, { name: string; note: string; step: number; price: number }> = {
  engine: { name: 'Engine tune', note: '+10% pull', step: 0.1, price: 20000 },
  brakes: { name: 'Bigger brakes', note: '+12% braking', step: 0.12, price: 15000 },
  tank: { name: 'Longer range tank', note: '+20 L', step: 20, price: 12000 }
};
export const MAX_UPGRADE = 3;
export const UPGRADE_PRICE_GROWTH = 1.7;

export const DRIVER_NAMES: readonly string[] = ['Ramesh', 'Salim', 'Gurpreet', 'Lakshmi', 'Joseph', 'Bhau'];

export type ArtKind = 'slogan' | 'colour' | 'garland' | 'horn';
export interface ArtItem { id: string; kind: ArtKind; name: string; price: number; value: string }

export const ART: readonly ArtItem[] = [
  { id: 'slogan-none', kind: 'slogan', name: 'No board', price: 0, value: '' },
  { id: 'slogan-nazar', kind: 'slogan', name: 'Buri nazar', price: 1500, value: 'बुरी नज़र वाले तेरा मुँह काला' },
  { id: 'slogan-milenge', kind: 'slogan', name: 'Phir milenge', price: 1500, value: 'फिर मिलेंगे' },
  { id: 'slogan-maa', kind: 'slogan', name: 'Maa ka aashirwad', price: 2500, value: 'माँ का आशीर्वाद' },
  { id: 'slogan-dheere', kind: 'slogan', name: 'Dheere chalo', price: 2500, value: 'धीरे चलो, घर पर कोई इंतज़ार करता है' },
  { id: 'colour-factory', kind: 'colour', name: 'Factory paint', price: 0, value: '' },
  { id: 'colour-marigold', kind: 'colour', name: 'Marigold', price: 4000, value: '#ffc65c' },
  { id: 'colour-peacock', kind: 'colour', name: 'Peacock', price: 4000, value: '#7fd0ff' },
  { id: 'colour-gulal', kind: 'colour', name: 'Gulal pink', price: 5000, value: '#ff9cc4' },
  { id: 'garland-none', kind: 'garland', name: 'No garland', price: 0, value: '' },
  { id: 'garland-marigold', kind: 'garland', name: 'Marigold garland', price: 2000, value: '#f08a12' },
  { id: 'garland-jasmine', kind: 'garland', name: 'Jasmine garland', price: 3000, value: '#f7f1dc' },
  { id: 'horn-air', kind: 'horn', name: 'Pressure horn', price: 0, value: '' },
  { id: 'horn-filmi', kind: 'horn', name: 'Filmi horn', price: 3000, value: '392 494 587 784' },
  { id: 'horn-shehnai', kind: 'horn', name: 'Shehnai horn', price: 4000, value: '587 659 587 494 587' }
];
export const ART_KINDS: readonly ArtKind[] = ['slogan', 'colour', 'garland', 'horn'];
