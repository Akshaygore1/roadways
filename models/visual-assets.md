# Simulator surfaces

The base truck is exported from `National-5763-cab.blend` to `public/models/national-5763.glb`. The export contains a fixed `Body` and two reusable wheel groups, `Single` and `Dual`, centred on their hubs with the outer faces pointing toward -X. `src/vehicle/CarModel.ts` places the wheels, maps the baked finish and tailgate artwork, and connects the lights. The procedural truck in `src/vehicle/IndianTruck.ts` is the fallback if loading fails. The game loads its artwork, scans and panoramas locally from `public/surfaces/`.

The runtime model is `public/models/national-5763-open.glb`. This variant excludes the solid cab blocks, fixed glazing, old mirrors and door trim from the body index buffers. It preserves the original wheel nodes and atlas UVs. When re-exporting, keep the space between the sill and roof open for `CabShell.ts` and `Cockpit.ts`. The cockpit origin is the driver eye at (-0.55, 2.56, 4.06) metres, facing vehicle +Z. Retain the roof, cargo, grille and light assemblies.

At load time `CarModel.ts` drops the GLB's canvas, upper ropes, tail lamps and rear mudflaps. `Tarpaulin.ts` and `TruckTrim.ts` build their replacements in code, aligned to the existing rope rings and cargo rails. `Weathering.ts` adds dirt, chips, rust and rain in vehicle space, keyed by GLB material name.

The `cab/` folder contains [woven denim](https://polyhaven.com/a/denim_fabric) and [leather](https://polyhaven.com/a/leather_red_02) scans under the [Poly Haven CC0 license](https://polyhaven.com/license). Upholstery uses tangent-space normals and the red and green channels of packed ARM maps for occlusion and roughness. Fabric also uses sRGB colour. Desktop uses 2K WebP and coarse pointers and `?quality=low` use 1K WebP, both converted from the JPEGs beside them. The game no longer loads those JPEGs. The three 1K Radiance HDR panoramas provide environmental lighting and reflections alongside the WebP sky backgrounds.

The 2048 × 2048 sRGB atlas at `public/surfaces/national-5763.webp` contains Blender base colours and short-range ambient occlusion for the materials prefixed with `Baked `. Its UVs belong to the matching GLB. Update both assets together when re-exporting. Direct lighting, reflections and moving shadows remain dynamic.

The open truck's untextured trim and wheels and both detail levels of the eight traffic vehicles also carry contact shading in `COLOR_0`. Preserve this attribute when converting the models. To rebake from the original colours, cast 48 cosine-weighted hemisphere rays per vertex in Blender, offset 4 mm along the normal. For hits within 0.48 m, average the squared falloff `(1 - distance / 0.48)²` over all rays, counting misses as zero. Multiply linear RGB by `1 - 0.68 * average` and leave alpha unchanged. Bake the truck body and each wheel assembly separately, skipping atlas-shaded surfaces and lights.

## Scans and sky photographs

Daylight uses [Sunflowers (Pure Sky)](https://polyhaven.com/a/sunflowers_puresky) by Sergej Majboroda and Jarod Guest, CC0. See [Indian highway daylight](environment/README.md) for the HDR panorama, scene and real-time lighting setup.

[Poly Haven CC0 license](https://polyhaven.com/license). Source asset names match the filenames before the map suffix or extension. Colour maps are sRGB. OpenGL normal maps and roughness maps use linear data. Roughness scans are resized to 512 × 512 before WebP compression.

- [Asphalt 02](https://polyhaven.com/a/asphalt_02) provides normal and dry roughness maps beneath procedural road paint.
- [Rock Face 03](https://polyhaven.com/a/rock_face_03), [Grass Ground](https://polyhaven.com/a/grass_ground) and [Brown Mud 03](https://polyhaven.com/a/brown_mud_03) provide diffuse, normal and roughness maps.
- [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) and [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal) provide diffuse maps. Rusty Painted Metal also supplies roughness for truck paint.
- [Denim Fabric](https://polyhaven.com/a/denim_fabric) provides the woven surface normal and roughness maps.
- [Qwantani Sunset](https://polyhaven.com/a/qwantani_sunset_puresky), [Kloofendal Overcast](https://polyhaven.com/a/kloofendal_overcast_puresky) and [Qwantani Night](https://polyhaven.com/a/qwantani_night_puresky) provide the three tone-mapped panoramas.

## Original textures

Generated with the built-in image generation tool and compressed for the simulator. These are the final prompts.

### public/surfaces/rajasthan.webp

Create an original game texture, aspect 5:4 landscape. A full bleed flat diffuse texture of the painted rectangular metal tailgate of a real Indian Rajasthan highway goods truck. Straight-on orthographic front scan, filling every pixel with the painted steel, no outside background, vehicle parts, lamps, hardware, handles, frame, hinges or perspective. Very authentic hand-painted Indian truck art, aged slightly chipped vermilion red base, hairline scratches, sun-faded enamel, a little dusty soot at the bottom edges. Thin triple mustard yellow and turquoise ornamental pinstripe border. In the UPPER THIRD a symmetrical pair of beautifully hand-painted Indian peacocks in blue and teal facing a painted little pastoral scene of snowy mountains and a river in a circular medallion, flanked by colourful floral vines on warm red. In the middle band across the ENTIRE WIDTH, iconic very large perfectly legible hand-lettered bold cream block capitals with navy and teal 3D drop shadows spelling exactly "HORN OK PLEASE", with smaller yellow OK between HORN and PLEASE. Beneath it a thinner dark teal stripe with clear white hand lettering "USE DIPPER AT NIGHT". At the bottom a narrow ornamental folk-art border with colorful flowers and repeating triangles. No other words or numbers. Real-world Indian truck sign painters' craft and detail, handmade brush strokes with slight imperfections. Uniform neutral diffuse lighting without shiny reflections, physically believable paint surface, no vignetting.

### public/surfaces/dala.webp

Full bleed flat diffuse texture for the SIDE panel of a real Rajasthan highway Indian goods truck, landscape rectangle aspect ratio 2.6 to 1, wide format. Orthographic surface scan edge to edge, no perspective, no background, no outside objects, truck parts, wheels, hinges, or visible hardware. Slightly aged and scratched vermilion red painted metal. Authentic Indian hand-painted truck folk art. Composed of exactly FIVE identically sized upright red rectangular decorative panels, equal width, side by side in a single row with fine teal and mustard double pinstripe borders. A large intricate brightly painted symmetrical lotus flower motif centered on each rectangle, with green leaves and ivory vines arranged in a diamond pattern around it, blue teal yellow white and saffron details. Middle rectangle has a beautiful hand-painted colourful peacock instead. Small fine brush details, handmade and not digitally perfect, real sun-faded enamel and brushstrokes on dusty scuffed Indian truck, fine scratches. Repeating triangle trim at top and bottom, no typography, no text, no letters. Uniform neutral diffuse light, paint only, no glare or shadows.

### public/surfaces/neem.webp

A single realistic broadleaf tree foliage spray for a 3D game canopy alpha-card atlas. Square image, transparent background. Botanical photo cutout, isolated healthy lush dense Indian neem tree bough, side elevation, no ground, no sky, no trunk, no flowers. The thin brown woody branch enters at bottom center and divides into many spreading twigs covered with hundreds of small, beautifully detailed deep olive green compound leaves, leaf clusters fan out to fill the whole square in a dense wide irregular rounded cloud-like natural shape. Leafy all the way down to the base. Very dense interior (85% coverage), a few see-through gaps, feathery irregular silhouette with leaves jutting out. Restrained mid to dark natural greens, gently lighter at the tip, leaf veins. Pale diffuse overcast lighting, no cast shadow, no glow, no blur, no photographic bokeh, no white edges. Precise detailed alpha around all leaves. Only this one bough.

### public/surfaces/signwriting.webp

An original professional texture atlas for a game. SQUARE image divided edge to edge into FOUR horizontal painted rectangular banners stacked vertically, each precisely 25 percent of image height and entire image width. Zero space between the four strips. Every banner has its own thin straight border. Straight on, orthographic, no perspective, only painted surface, diffuse texture, even lighting. All four in authentic Indian hand-painted signwriter style on old, gently scuffed enamelled metal with vivid colours and brush texture, detailed artisan lettering with painted dimensional drop shadows.
FIRST TOP ROW: Indian truck cab crown sign, deep peacock teal with fine mustard line border, boldly and perfectly legibly hand-lettered "GOODS CARRIER" in warm ivory with vermilion dimensional shadow, symmetric traditional Indian painted red and gold lotus flower on both ends. Fit entire inscription with margins.
SECOND ROW: matching classic Indian truck sign in vermilion red with painted cream hand-lettered text "ALL INDIA PERMIT" and floral arabesques on the ends, yellow pinstripes.
THIRD ROW: A rustic Indian roadside eatery sign on rich saffron yellow, hand-painted deep red text "PUNJAB DHABA" occupying most of width and height, hand-painted Indian thali with naan at left and a little bowl of curry on the right, thin double red and green frame.
FOURTH BOTTOM ROW: Indian chai stall on brick red background, an Indian glass of steaming cutting chai on the left and a detailed silver kettle on the right, big friendly pale yellow signwriter lettering "RAJU CHAI" in between. Thin cream border. 
Make all text perfect. No extra lettering, no other words or numbers. The division lines at 25%, 50%, 75%. No surroundings.

## Traffic

The models in `public/models/traffic/` are adapted from these Sketchfab models, all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), downloaded from the Objaverse mirror. They were resized, simplified into `near` and `far` meshes, repacked into one texture each, and recoloured. The people were posed sitting. The auto-rickshaw and hay trolley are built in `src/traffic/TrafficModels.ts`.

- `ambassador`: [Hindustan Ambassador](https://sketchfab.com/3d-models/a84ef7126b2b43adb7b4b28a4d42e5fb) by rSquare
- `saloon`: [Kiri '10 - Low poly model](https://sketchfab.com/3d-models/7fd6e15785fa4aa9bfd6e31eb7c97ba6) by DanielZhabotinsky
- `hatchback, mpv`: [Generic passenger car pack](https://sketchfab.com/3d-models/20f9af9b8a404d5cb022ac6fe87f21f5) by comrade1280
- `motorcycle`: [pulsar 135 ls](https://sketchfab.com/3d-models/36d04d99171e4d59b540c25d8650dbd5) by EmanuelRestrepoVelez
- `bus`: [Generic Town Bus](https://sketchfab.com/3d-models/14fe03d792914d51b6c6250b393c44fd) by own.guest
- `truck`: [TATA 2515](https://sketchfab.com/3d-models/be4e08a68a0441f8a41619c3abd73a3a) by danieljorge435
- `tractor`: [Tractor](https://sketchfab.com/3d-models/278fc1e0516c401eba358d3aa2e55635) by le0tard
- `rider, driver, passenger`: [Indian Male Character](https://sketchfab.com/3d-models/a311adcb82a3457db16a548a8d261114) by Kalakar
