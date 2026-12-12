import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CONFIG } from '../config';
import { paintedPanel, surface } from '../world/Surface';
import { TextureGenerator } from '../world/Textures';

// Fine dust catches on lower paintwork and abrades the enamel at panel edges.
function enamelWear(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0,0,0,512);
  gradient.addColorStop(0,'#fffdf9');
  gradient.addColorStop(.78,'#f8f5ef');
  gradient.addColorStop(1,'#cec2ad');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,512,512);
  for (let i=0; i<7500; i++) {
    const x = Math.random()*512, y = 512*(1-Math.random()**2);
    const edge = Math.min(x,512-x,y,512-y);
    ctx.fillStyle = edge < 5 ? '#58423766' : '#6847371c';
    ctx.fillRect(x,y,Math.random()*2.2,Math.random()*1.9);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

/** Reference-based cargo truck, in metres with +Z forward. */
export function createIndianTruck(): T.Group {
  const truck = new T.Group();
  truck.name = 'Rajasthan Express';
  const materials: Record<string, T.MeshStandardMaterial> = {};
  for (const [name, color] of Object.entries({ saffron: '#eee5cf', red: '#af262e', teal: '#164f66', cream: '#fff1c4', gold: '#ffc94b', black: '#20252b', rubber: '#272321', chrome: '#ced1cb', glass: '#294455', rope: '#b59867', green: '#424b3d', white: '#ffffff' })) {
    materials[name] = new T.MeshStandardMaterial({ name, color, roughness: name === 'rubber' ? 0.92 : 0.4, metalness: name === 'chrome' ? 0.8 : 0.12 });
  }
  const wear = enamelWear();
  for (const paint of [materials.saffron, materials.teal, materials.red]) {
    paint.map = wear;
    paint.roughness = .51;
  }
  materials.chrome.roughness = 0.23;
  materials.enamel = new T.MeshStandardMaterial({ map: surface('signwriting'), roughness: .52 });
  materials.orange = new T.MeshStandardMaterial({ color: 0xe95e12, roughness: .82 });
  materials.oil = new T.MeshStandardMaterial({ color: 0x37322d, metalness: .52, roughness: .69 });
  materials.mirror = new T.MeshStandardMaterial({ color: 0xc3cdd2, roughness: .09, metalness: .94 });
  materials.teal.color.setHex(0x08665f);
  materials.glass = new T.MeshPhysicalMaterial({
    color: 0x55717b, roughness: 0.09, transparent: true, opacity: 0.53,
    depthWrite: false, envMapIntensity: 1.65, clearcoat: 1
  });
  materials.green.normalMap = surface('denim_fabric_nor_gl');
  materials.green.normalScale.set(0.32, 0.32);
  materials.rope.roughness = 0.95;
  materials.steel = new T.MeshStandardMaterial({
    map: surface('rusty_painted_metal_diff'), roughness: 0.68, metalness: 0.26
  });
  materials.sides = new T.MeshStandardMaterial({ map: surface('dala'), roughness: 0.64 });
  materials.tailgate = new T.MeshStandardMaterial({ map: surface('rajasthan'), roughness: 0.59 });
  const chevrons = TextureGenerator.createHazardStripeTexture('#e9b125', '#292320');
  chevrons.colorSpace = T.SRGBColorSpace;
  materials.chevrons = new T.MeshStandardMaterial({ map: chevrons, roughness: 0.47 });
  const flap = TextureGenerator.createMudflapTexture();
  flap.colorSpace = T.SRGBColorSpace;
  materials.flap = new T.MeshStandardMaterial({ map: flap, roughness: 0.93 });

  function mesh(name: string, geometry: T.BufferGeometry, material: string, x: number, y: number, z: number, parent = truck) {
    const m = new T.Mesh(geometry, materials[material]);
    m.name = name; m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function box(name: string, w: number, h: number, d: number, mat: string, x: number, y: number, z: number) { return mesh(name, new T.BoxGeometry(w,h,d), mat,x,y,z); }
  function rounded(name: string,w: number,h: number,d: number,mat: string,x: number,y: number,z: number,r=.08) { return mesh(name,new T.BufferGeometry().copy(new RoundedBoxGeometry(w,h,d,3,r)),mat,x,y,z); }
  function cyl(name: string, r: number, h: number, mat: string, x: number,y: number,z: number) { return mesh(name, new T.CylinderGeometry(r,r,h,24),mat,x,y,z); }
  function label(text: string, size: number, mat: string, x: number,y: number,z: number, rotation = 0): T.Mesh {
    const artwork = TextureGenerator.createTruckLetteringTexture(text, materials[mat].color.getStyle());
    const height = size * 1.45;
    const geometry = new T.PlaneGeometry(height * artwork.aspect, height);
    const material = new T.MeshStandardMaterial({ map: artwork.texture, transparent: true, depthWrite: false, roughness: .6 });
    const sign = new T.Mesh(geometry, material);
    sign.name = text;
    sign.position.set(x, y + size * .48, z);
    sign.rotation.y = rotation;
    truck.add(sign);
    return sign;
  }
  function rod(name: string,a: number[],b: number[],r: number,mat: string) {
    const av = new T.Vector3(...a), bv = new T.Vector3(...b), delta = bv.clone().sub(av);
    const m = cyl(name,r,delta.length(),mat,av.clone().add(bv).multiplyScalar(.5).x, (av.y+bv.y)/2, (av.z+bv.z)/2); m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()); return m;
  }
  function pipe(name: string, points: number[][], radius: number, material: string) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    mesh(name, new T.TubeGeometry(path, points.length * 4, radius, 8, false), material, 0, 0, 0);
  }
  const { frontAxleZ, middleAxleZ, rearAxleZ, wheelCenterHeight, halfTrack } = CONFIG.vehicle;
  for(const x of [-.72,.72]) box('Chassis rail',.16,.28,8,'black',x,1.02,-.2);
  for(const z of [-3,-1,1,3]) box('Chassis crossmember',1.6,.16,.15,'black',0,1,z);
  box('Cargo floor',2.55,.22,5.4,'red',0,1.38,-1.48);
  // Taper the nose into the windscreen, with a continuous sill over the radiator.
  rounded('Coachwork',2.45,1.07,2.18,'saffron',0,1.93,2.39,.13);
  rounded('Lower apron',2.32,.31,.39,'oil',0,1.375,3.362,.052);
  rounded('Engine cradle',1.56,.5,1.53,'oil',0,1.05,2.576,.1);
  rounded('Cab back',2.39,1.25,.19,'saffron',0,2.91,1.43);
  rounded('Scuttle',2.43,.17,2.17,'teal',0,2.46,2.43,.055);
  rounded('Dashboard',2.26,.16,.45,'rubber',0,2.51,3.16,.045);
  rounded('Cab roof',2.53,.19,2.3,'saffron',0,3.58,2.4,.09);
  for (const side of [-1, 1]) {
    rounded('Apron return',.204,.52,.348,'teal',side*1.109,1.261,3.4,.069);
    rounded('Bumper stay',.176,.2,.64,'oil',side*.72,1.19,3.318,.037);
    rounded('Door pillar',.15,1.07,.19,'saffron',side*1.15,3.01,3.35,.065).rotation.x = -.1;
    rounded('Sleeper panel',.17,1.07,.39,'saffron',side*1.13,3.01,1.62);
    rounded('Seat back',.64,.8,.19,'rubber',side*.57,2.66,1.88);
    rounded('Headrest',.4,.23,.18,'black',side*.57,3.09,1.87);
    for (let i=0; i<9; i++) {
      const x = side*(.92+i*.026);
      rod('Curtain pleat',[x,3.5,1.83],[x,2.5,1.85+i%2*.035],.024,i%2?'red':'steel');
    }
    // Rounded rubber reveals frame the glass without filling the opening.
    const x = side*.591;
    for (const dx of [-.472,.472]) {
      rod('Glass border',[x+dx,2.621,3.521],[x+dx,3.407,3.441],.008,'gold');
    }
    for (const y of [2.621,3.407]) {
      const z = 3.521-(y-2.621)*.1;
      rod('Glass border',[x-.472,y,z],[x+.472,y,z],.008,'gold');
    }
    for (const y of [2.558,3.46]) {
      rounded('Window seal',1.053,.055,.065,'rubber',x,y,3.502-(y-2.558)*.1,.024);
    }
    for (const dx of [-.523,.523]) {
      rounded('Window seal',.048,.89,.07,'rubber',x+dx,3.01,3.457,.021).rotation.x = -.1;
    }
    rounded('Split windshield',1.02,.877,.025,'glass',x,3.01,3.451,.012).rotation.x = -.1;
    rod('Wiper arm',[x+.23,2.546,3.58],[x-.14,2.72,3.55],.012,'black');
    rod('Wiper blade',[x-.39,2.683,3.553],[x+.17,2.764,3.545],.017,'rubber');
    for (const y of [2.553,3.46]) rounded('Window track',.056,.059,1.57,'rubber',side*1.185,y,2.54,.022);
    for (const z of [1.805,2.97,3.278]) rounded('Side mullion',.055,.928,.052,'rubber',side*1.19,3,z,.02);
    rounded('Door glass',.065,.9,1.47,'glass',side*1.187,3,2.54,.028);
    rounded('Door reveal',.032,.85,1.55,'oil',side*1.222,1.955,2.49,.015);
    rounded('Door skin',.04,.82,1.52,'saffron',side*1.225,1.955,2.49,.018);
    rounded('Door handle',.075,.06,.24,'chrome',side*1.264,2.23,1.97,.025);
    for (const y of [1.6,2.3]) box('Door pinstripe',.016,.029,1.51,'teal',side*1.25,y,2.49);
    label('ALL INDIA',.114,'teal',side*1.256,1.88,2.5,side*Math.PI/2);
    for (const z of [1.946,3.035]) {
      const lotus = paintedPanel(.268,.317,0);
      const uv = lotus.getAttribute('uv');
      for (let i=0; i<uv.count; i++) uv.setX(i,.014+uv.getX(i)*.147);
      mesh('Door lotus',lotus,'enamel',side*1.253,1.934,z).rotation.y = side*Math.PI/2;
    }
    for (const y of [1.68,2.23]) rounded('Door hinge',.06,.13,.066,'chrome',side*1.255,y,3.238,.023);
    for (let i=0; i<2; i++) {
      rounded('Cab step',.34,.062,.51,'oil',side*1.17,.79+i*.32,1.51,.025);
      box('Step edge',.035,.04,.5,'chrome',side*1.34,.79+i*.32,1.51);
    }
    rod('Step bracket',[side*1.1,.76,1.45],[side*1.1,1.48,1.45],.046,'black');
    pipe('Mirror bracket',[[side*1.17,3.38,3.31],[side*1.46,3.44,3.42],[side*1.56,3.35,3.45],
      [side*1.56,2.72,3.45],[side*1.23,2.62,3.31]],.02,'chrome');
    rounded('Mirror housing',.262,.465,.112,'rubber',side*1.56,3.07,3.45,.052).rotation.y = side*.27;
    rounded('Mirror glass',.23,.424,.026,'mirror',side*1.545,3.07,3.389,.012).rotation.y = side*.27;
    rounded('Blind spot mirror',.23,.137,.09,'rubber',side*1.56,2.75,3.45,.044);
    rounded('Convex glass',.208,.112,.03,'mirror',side*1.56,2.75,3.401,.014);
  }
  rounded('Centre post',.105,1.01,.12,'saffron',0,3.01,3.449,.033).rotation.x = -.1;
  rounded('Window divider inlay',.076,.803,.039,'teal',0,3.01,3.513,.016).rotation.x = -.1;
  for (const side of [-1,1]) {
    rod('Visor brace',[0,3.225,3.539],[side*.204,3.492,3.568],.024,'red');
    for (const y of [1.487,2.33,2.434]) {
      box('Coachline',.434,.014,.012,'gold',side*.963,y,3.573);
    }
    for (const x of [.728,1.197]) {
      rounded('Lamp trim',.017,.77,.02,'gold',side*x,1.915,3.565,.008);
    }
    rounded('Corner skirt',.22,.233,.363,'teal',side*1.07,1.291,1.516,.039);
    rod('Guard support',[side*1.11,.655,-.388],[side*1.11,1.343,-.388],.039,'oil');
    rod('Guard support',[side*1.11,.655,.84],[side*1.11,1.343,.84],.039,'oil');
  }
  rod('Post trim',[0,2.56,3.57],[0,3.48,3.472],.019,'gold');
  rod('Steering column',[-.57,2.4,3.07],[-.57,2.665,2.91],.04,'black');
  mesh('Steering wheel',new T.TorusGeometry(.21,.021,7,32),'rubber',-.57,2.665,2.91).rotation.x = -1.1;
  rod('Wheel spoke',[-.78,2.665,2.91],[-.36,2.665,2.91],.02,'rubber');
  for (const x of [-.79,-.57,-.35]) {
    cyl('Dashboard gauge',.078,.021,'chrome',x,2.53,2.926).rotation.x = Math.PI/2;
    cyl('Instrument dial',.065,.026,'black',x,2.53,2.92).rotation.x = Math.PI/2;
    rod('Needle',[x,2.53,2.9],[x-.034,2.56,2.9],.004,'red');
  }

  // Perforated pressed-metal grille with real openings over a recessed radiator.
  rounded('Radiator',1.39,.91,.08,'rubber',0,1.915,3.502,.035);
  const grille = new T.Shape();
  grille.moveTo(-.67,-.445); grille.lineTo(.67,-.445);
  grille.lineTo(.67,.445); grille.lineTo(-.67,.445); grille.closePath();
  for (let row=0; row<11; row++) {
    const y = -.37+row*.061;
    for (const x of [-.45,0,.45]) {
      const slot = new T.Path();
      slot.absarc(x+.17,y,.018,-Math.PI/2,Math.PI/2,false);
      slot.absarc(x-.17,y,.018,Math.PI/2,Math.PI*1.5,false);
      slot.closePath();
      grille.holes.push(slot);
    }
  }
  const fascia = new T.ExtrudeGeometry(grille,{
    depth:.023,bevelSize:.003,bevelThickness:.003,bevelSegments:1,curveSegments:4
  });
  const faceUv = fascia.getAttribute('uv');
  const vertices = fascia.getAttribute('position');
  for (let i=0; i<vertices.count; i++) {
    faceUv.setXY(i,.5+vertices.getX(i)/1.36,.5+vertices.getY(i)/.91);
  }
  mesh('Pressed grille',fascia,'saffron',0,1.915,3.56);
  label('TATA',.118,'black',0,2.196,3.596);
  const badge = mesh('Raised oval badge',new T.TorusGeometry(.121,.014,8,40),'chrome',0,1.86,3.62);
  badge.scale.x = 1.47;
  for (const side of [-1,1]) {
    pipe('Badge wings',[[side*.152,1.91,3.623],[side*.045,1.89,3.63],[side*.013,1.76,3.625]],.016,'chrome');
    const x = side*.963;
    rounded('Headlamp carrier',.534,.91,.18,'teal',x,1.918,3.472,.085);
    for (let i=0; i<4; i++) rounded('Intake slot',.375,.032,.028,'black',x,2.084+i*.06,3.56,.012);
    rounded('Lamp gasket',.474,.34,.09,'black',x,1.813,3.58,.044);
    rounded('Reflector bezel',.412,.278,.08,'chrome',x,1.813,3.62,.038);
    rounded('Rectangular headlamp lens',.345,.21,.046,'white',x,1.813,3.664,.021);
    for (let i=-6; i<=6; i++) box('Lens flute',.004,.187,.005,'chrome',x+i*.024,1.813,3.689);
    rounded('Amber indicator',.32,.084,.05,'orange',x,1.563,3.592,.022);
    for (let i=0; i<5; i++) box('Indicator prism',.006,.068,.006,'gold',x-.112+i*.056,1.563,3.62);
  }
  rounded('Steel bumper',2.62,.34,.3,'teal',0,1.218,3.579,.06);
  rounded('Bumper rub strip',2.64,.062,.305,'rubber',0,1.092,3.6,.028);
  rounded('Bumper lower lip',2.55,.083,.29,'red',0,1.008,3.57,.035);
  rounded('Registration frame',.833,.232,.071,'black',0,1.246,3.733,.025);
  box('Registration plate',.789,.19,.016,'gold',0,1.246,3.777);
  label('RJ 14 GA 1986',.093,'black',0,1.202,3.789);
  for (const side of [-1,1]) {
    label(side<0?'शुभ':'यात्रा',.102,'cream',side*.651,1.192,3.74);
    for (const y of [1.182,1.31]) cyl('Plate screw',.01,.012,'chrome',side*.37,y,3.789).rotation.x = Math.PI/2;
    rounded('Fog lamp frame',.31,.185,.09,'black',side*1.054,1.237,3.725,.042);
    rounded('Fog reflector',.246,.123,.05,'chrome',side*1.054,1.237,3.765,.024);
    rounded('Fog glass',.208,.085,.025,'gold',side*1.054,1.237,3.79,.012);
    for (let i=0; i<8; i++) {
      const diamond = box('Bumper inlay',.043,.043,.016,i%2?'cream':'gold',side*(.494+i*.094),1.012,3.721);
      diamond.rotation.z = Math.PI/4;
    }
    for (const x of [.454,.859,1.246]) cyl('Bumper bolt',.023,.035,'chrome',side*x,1.237,3.731).rotation.x=Math.PI/2;
  }
  for(const side of [-1,1]) {
    box('Cargo side',.12,2.05,5.35,'steel',side*1.24,2.50,-1.48);
    const panel = mesh('Painted side panels',new T.PlaneGeometry(5.32,2),'sides',side*1.304,2.5,-1.48);
    panel.rotation.y = side*Math.PI/2;
    for(let i=0;i<=5;i++) {
      const z = 1.2-i*1.07;
      box('Cargo vertical stake',.15,2.18,.068,'steel',side*1.31,2.50,z);
      for(const y of [1.58,2.5,3.44]) {
        const bolt = cyl('Stake bolt',.024,.019,'chrome',side*1.39,y,z);
        bolt.rotation.z = Math.PI/2;
      }
    }
    for(const y of [1.46,3.57]) box('Cargo border rail',.2,.11,5.55,'gold',side*1.28,y,-1.48);
    box('Side underrun rail',.1,.1,1.58,'cream',side*1.23,.65,.19);
    rounded('Fuel tank',.48,.53,1.22,'chrome',side*.92,.984,.21,.12);
    for(const z of [-.2,.61]) rounded('Tank strap',.502,.552,.068,'black',side*.92,.984,z,.033);
    const arch = new T.Shape();
    arch.absarc(0,0,.786,0,Math.PI,false);
    arch.absarc(0,0,.68,Math.PI,0,true);
    arch.closePath();
    const fender = new T.ExtrudeGeometry(arch,{depth:.35,bevelEnabled:true,bevelThickness:.012,bevelSize:.014,bevelSegments:2,curveSegments:24});
    mesh('Wheel arch',fender,'teal',side*.975,wheelCenterHeight,frontAxleZ).rotation.y = side*Math.PI/2;
    for (const z of [frontAxleZ, rearAxleZ]) {
      const width = z === frontAxleZ ? .41 : .76;
      const x = side*(halfTrack - (z === frontAxleZ ? 0 : .18));
      box('Mudflap',width,.81,.036,'rubber',x,.608,z-.68);
      if (z === rearAxleZ) mesh('Stop marking',new T.PlaneGeometry(.43,.42),'flap',x,.48,z-.702).rotation.y = Math.PI;
    }
    for (const z of [middleAxleZ,rearAxleZ]) {
      for(let leaf=0; leaf<4; leaf++) {
        const length = 1.08-leaf*.153;
        const spring = mesh('Leaf spring',new T.BoxGeometry(.112,.023,length,1,1,10),'oil',side*.519,.7+leaf*.025,z);
        const vertices = spring.geometry.getAttribute('position');
        for (let i=0; i<vertices.count; i++) vertices.setY(i,vertices.getY(i)+.46*vertices.getZ(i)**2);
        spring.geometry.computeVertexNormals();
      }
      for(const end of [-.5,.5]) box('Spring hanger',.23,.172,.091,'black',side*.618,.932,z+end);
    }
  }
  for (const z of [frontAxleZ,middleAxleZ,rearAxleZ]) {
    rod('Axle',[-1.08,wheelCenterHeight,z],[1.08,wheelCenterHeight,z],.096,'oil');
    if (z !== frontAxleZ) {
      mesh('Differential',new T.SphereGeometry(.243,20,14),'oil',0,wheelCenterHeight,z).scale.x = 1.28;
    }
  }
  rod('Drive shaft',[0,wheelCenterHeight,rearAxleZ],[0,.77,1.57],.074,'oil');
  pipe('Exhaust',[[.48,.85,1.55],[.48,.65,.12],[.5,.53,-.41],[1.23,.49,-.55]],.062,'oil');
  box('Cargo front bulkhead',2.5,2.1,.12,'red',0,2.5,1.22);
  box('Rear tailgate',2.54,2.1,.13,'steel',0,2.5,-4.17);
  mesh('Painted tailgate',new T.PlaneGeometry(2.32,1.96),'tailgate',0,2.51,-4.241).rotation.y = Math.PI;
  for(const y of [1.485,3.54]) box('Gate cross rail',2.66,.09,.14,'steel',0,y,-4.25);
  for(const side of [-1,1]) {
    const x = side*1.224;
    box('Tailgate stake',.128,2.18,.16,'steel',x,2.5,-4.25);
    box('Reflector',.057,.46,.018,'gold',x,2.38,-4.34);
    for(const y of [1.68,3.3]) {
      box('Gate latch',.19,.16,.055,'black',x,y,-4.35);
      rod('Latch handle',[x,y+.065,-4.42],[x,y-.19,-4.42],.021,'chrome');
      rod('Latch pin',[x-.09,y,-4.39],[x+.09,y,-4.39],.033,'steel');
    }
    for(const y of [1.5,1.96,2.75,3.09,3.53]) {
      cyl('Rivet',.022,.022,'chrome',x,y,-4.337).rotation.x = Math.PI/2;
    }
    const hinge = side*.79;
    box('Hinge strap',.108,.24,.04,'steel',hinge,1.59,-4.28);
    rod('Lower hinge',[hinge-.13,1.47,-4.35],[hinge+.13,1.47,-4.35],.048,'chrome');
    rounded('Rear light housing',.54,.205,.18,'black',side*.96,1.285,-4.27,.025);
    rounded('Tail lamp',.23,.14,.066,'red',side*.98,1.285,-4.38,.028);
    rounded('Turn signal',.105,.14,.066,'gold',side*1.16,1.285,-4.38,.024);
    rounded('Reverse lens',.105,.14,.066,'cream',side*.79,1.285,-4.38,.024);
    box('Underride support',.12,.42,.15,'steel',side*.77,.94,-4.12);
  }
  box('Rear registration plate',.82,.19,.04,'gold',0,1.28,-4.33);
  label('RJ 14 GA 1986',.094,'black',0,1.236,-4.354,Math.PI);
  box('Rear bumper',2.62,.19,.21,'black',0,.87,-4.27);
  mesh('Bumper chevrons',new T.PlaneGeometry(2.56,.14),'chevrons',0,.87,-4.379).rotation.y = Math.PI;
  // Cloth tension follows the tie spacing, with tighter folds around the ends.
  const profile = new T.Shape();
  profile.moveTo(-1.27,3.48); profile.lineTo(-1.27,3.89);
  profile.quadraticCurveTo(-1.24,4.12,-.87,4.18);
  profile.quadraticCurveTo(0,4.36,.87,4.18);
  profile.quadraticCurveTo(1.24,4.12,1.27,3.89);
  profile.lineTo(1.27,3.48);profile.closePath();
  const tarpGeo = new T.ExtrudeGeometry(profile,{depth:5.3,steps:80,bevelEnabled:false,curveSegments:8});
  const cloth = tarpGeo.getAttribute('position');
  for (let i = 0; i < cloth.count; i++) {
    const x = cloth.getX(i), y = cloth.getY(i), z = cloth.getZ(i);
    const full = Math.sin((z - .07) * Math.PI / .645) ** 2;
    const folds = Math.sin(24*x + 4*y + z) * .024 + Math.sin(38*x - 7*y) * .014;
    const hem = T.MathUtils.smoothstep(y,3.48,3.8);
    const end = Math.exp(-Math.min(z,5.3-z)*5);
    cloth.setXYZ(i, x*(1 + hem*(.028*full + .008*Math.sin(z*21))),
      y + hem*(.074*full + (.32+.68*full)*(folds + .029*Math.sin(4*z+x))),
      z + end*(folds + .045*Math.sin(y*10 + x*3)));
  }
  tarpGeo.computeVertexNormals();
  mesh('Continuous canvas tarpaulin',new T.BufferGeometry().copy(tarpGeo),'green',0,0,-4.13);
  materials.green.roughness=.98;materials.green.metalness=0;
  // Crossed end ties hook into the outer stakes, clear of the painted mural.
  for (const side of [-1, 1]) {
    const knots = [
      [side*1.25,3.3,-4.415], [side*.98,3.62,-4.28], [0,3.93,-4.23],
      [-side*.81,4.19,-4.21], [-side*.92,4.23,-4.06]
    ];
    const tie = new T.CatmullRomCurve3(knots.map(v => new T.Vector3(...v)));
    mesh('Rear tie',new T.TubeGeometry(tie,32,.015,6,false),'rope',0,0,0);
  }
  for(let i=0;i<9;i++) {
    const z=1.10-i*.645;
    const points=[[-1.4,3.02,z-.18],[-1.30,3.5,z],[-1.30,3.91,z],[-1.15,4.13,z],[-.87,4.22,z],[0,4.31,z],[.87,4.22,z],[1.15,4.13,z],[1.30,3.91,z],[1.30,3.5,z],[1.4,3.02,z+.18]];
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    mesh('Continuous tied cargo rope',new T.TubeGeometry(curve,64,.018,6,false),'rope',0,0,0);
  }
  // Arched fairing and inset painted header behind the rolled visor.
  const crown = new T.Shape();
  crown.moveTo(-1.26,0);
  crown.quadraticCurveTo(-1.25,.46,-.85,.485);
  crown.quadraticCurveTo(0,.565,.85,.485);
  crown.quadraticCurveTo(1.25,.46,1.26,0);
  crown.closePath();
  const fairing = new T.ExtrudeGeometry(crown,{depth:1.46,bevelThickness:.027,bevelSize:.026,bevelSegments:3});
  mesh('Roof crown',fairing,'teal',0,3.627,1.99);
  mesh('Painted permit',paintedPanel(1.98,.346,1),'enamel',0,3.847,3.482);
  rounded('Rolled visor',2.6,.107,.54,'red',0,3.517,3.541,.048);
  rounded('Brass lip',2.58,.037,.045,'gold',0,3.486,3.809,.017);
  rounded('Header frame',1.99,.417,.113,'steel',0,4.361,2.975,.045);
  mesh('Goods carrier board',paintedPanel(1.918,.371,0),'enamel',0,4.36,3.036);
  for(const side of [-1,1]) {
    pipe('Luggage rack',[[side*.958,4.13,2.084],[side*.958,4.34,2.12],[side*.958,4.34,2.96]],.027,'chrome');
    for(const z of [2.3,2.57,2.85]) rod('Rack upright',[side*.958,4.075,z],[side*.958,4.34,z],.015,'chrome');
    const horn = mesh('Horn bell',new T.CylinderGeometry(.113,.037,.55,24),'chrome',side*1.146,4.202,2.89);
    horn.rotation.x=Math.PI/2;
    cyl('Horn opening',.093,.01,'black',side*1.146,4.202,3.167).rotation.x=Math.PI/2;
    rod('Horn bracket',[side*1.146,3.919,2.775],[side*1.146,4.202,2.775],.031,'chrome');
    for(let i=0; i<12; i++) {
      const x = side*(1.14+.05*Math.cos(i*2.4));
      const y = .65+.045*Math.cos(i);
      rod('Bumper fringe',[side*1.14,1.02,3.648],[x,y,3.67+.045*Math.sin(i*2.4)],.009,'rubber');
    }
    for(let i=0; i<23; i++) {
      const t = i/22, x = side*(.04+1.11*t);
      const y = 2.561-.185*Math.sin(t*Math.PI);
      const bloom = mesh('Marigold',new T.IcosahedronGeometry(.039,1),i%6<2?'gold':'orange',x,y,3.624);
      const vertices = bloom.geometry.getAttribute('position');
      for (let j=0; j<vertices.count; j++) {
        const p = new T.Vector3().fromBufferAttribute(vertices,j);
        p.multiplyScalar(1+.2*Math.sin(p.x*460+p.y*277+p.z*600+i));
        vertices.setXYZ(j,p.x,p.y,p.z);
      }
      bloom.geometry.computeVertexNormals();
    }
  }
  for(const x of [-1.12,-.56,0,.56,1.12]) {
    rounded('Marker base',.106,.06,.04,'black',x,3.542,3.811,.018);
    rounded('Roof marker lamp',.084,.042,.025,'gold',x,3.542,3.836,.012);
  }
  return truck;
}
