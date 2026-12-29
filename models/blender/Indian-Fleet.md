# Roadways | Indian fleet

[Open the Blender scene](Indian-Fleet.blend) · [Fleet render](Indian-Fleet.png) · [National 5763 close-up](National-5763.png) · [Sources and credits](../visual-assets.md)

The Blender 5.3 scene is an editable model library and lighting reference. Each numbered collection holds one vehicle or attachment. The National is the closed display cab. The game uses an open body plus a separately assembled interior. The studio omits occupants and runtime decals on the procedural vehicles. The renders show Cycles lighting. Use the game for the final judgement on reflections, wetness and exposure.

## Work from the driving camera outwards

1. **Choose the collection and scale.** Use metres. In the studio the vehicles point towards negative X. Traffic mesh coordinates before the display rotation face Blender negative Y, corresponding to game positive Z. Restore local coordinates before export. Keep each hub centred on its axle. Dimensions below come from the game and its meshes. Verify against manufacturer drawings before claiming a specific production variant.
2. **Block the silhouette.** Set axle centres and contact patches before shaping the body. Use Mirror for the symmetric shell, then split out fuel fillers, wipers, the right-hand controls and lettering. Check wheel clearance in profile. Inspect the opposite side as well as the camera side.
3. **Model the parts in the order below.** Keep the high-resolution source separate from the export. Use hard edges at panel breaks. Apply scale before Bevel, use Harden Normals, then Weighted Normal with Keep Sharp on hard panels. Use one segment on tiny fittings, two on trim and three on close cab corners. Preserve smooth tyre and glass curvature. The supplied traffic meshes are triangulated derivatives with imported normals. These modifier suggestions apply to new or rebuilt parts.
4. **Unwrap and bake.** Preserve the primary UVs of existing atlas artwork. On new parts place seams under sills, behind pillars, at tread shoulders and on the inside of rails. Use straight strips for long rails, cylindrical unwraps for rims and separate planar islands for lettering. Allocate more texels to controls, reflective trims and signs. Keep text readable on both sides. For a unique bake create a separate non-overlapping UV set, average island scale and pad by at least 8 pixels at 1K or 16 at 2K. Use a matching triangulation on the cage and export. Bake tangent normals in OpenGL orientation and bake ambient occlusion separately from directional light. Check seams at half and quarter resolution.
5. **Shade and weather.** Start with the material recipes below. Place defects where contact, sun or runoff explain them. View the result in grazing sunlight, flat daylight and rain. Keep headlights, glass, registration plates and mirror faces readable.
6. **Reduce for distance.** Duplicate the near assembly before simplifying. Remove underside bolts, then thin interior trim, then hidden faces. Keep the roof contour, glazing boundary, axle centres and light positions. Use Decimate only on isolated curved meshes, protecting UV borders and wheel groups. Compare the two silhouettes from front, side and rear.
7. **Export and inspect.** Follow the engine contract below. Reopen the final GLB, inspect materials at mip levels, spin every wheel through a revolution, test the two LODs and check the cab camera and mirrors. Compare frame time and memory on the target phones. The browser and device checks remain outstanding.

## Asset cards

The counts below are measured triangle counts per assembly before occupants, runtime lights or other attachments. Budgets are recommended upper limits for future revisions. Texture sizes are recommended maxima per asset or shared sheet, excluding shared surface maps.

| Asset | Current near / far | Recommended near / far | Texture budget |
| --- | ---: | ---: | --- |
| National body, 10.7 m | 74,314 in GLB before runtime removals | 80k / 30k | 2K atlas, 2K cabin materials, 1K cabin on phones |
| National single / dual wheel | 8,572 / 12,548 per near assembly | 9k single or 13k dual / 1.5k distant | Share the body atlas |
| Ambassador, 4.20 m | 12,298 / 3,524 | 13k / 4k | 2K |
| Hatchback, 4.15 m | 6,808 / 2,600 | 8k / 3k | 1.5K |
| Saloon, 4.20 m | 10,999 / 3,489 | 12k / 4k | 1K |
| MPV, 4.15 m | 7,450 / 2,600 | 8k / 3k | 1.5K |
| Bus, 10.49 m | 8,530 / 6,491 | 10k / 4k | 1K |
| Cargo truck, 9.00 m | 18,000 / 6,050 | 20k / 7k | 2304 × 1536 |
| Motorcycle, 2.02 m | 14,983 / 5,411 | 15k / 5.5k | 1.5K |
| Tractor, 3.30 m | 14,000 / 3,500 | 15k / 4k | 2K |
| Auto-rickshaw | 8,120 / 1,512 | 9k / 2k | Shared 1024 × 512 |
| Farm trolley | 5,600 / 774 | 6k / 1k | Shared 1024 × 512 |
| Drawbar trailer, 8.4 m body | 12,034 / 3,418 in library | 13k / 4k | Shared 1024 × 512 |

The three garage options share the National shell. Four single and six dual near assemblies contribute 109,576 triangles when all ten wheels are near. The game uses simplified wheel geometry beyond 17 m and removes chassis detail beyond 18 m. The National has no complete distant body mesh. The drawbar trailer currently uses its near mesh in game. The bus far mesh exceeds the proposed target.

| Asset | Build sequence and modifiers | UVs, finish and wear |
| --- | --- | --- |
| National cab and load | Set the five axle stations from CONFIG, form the split screen, then separate doors, roof crown and tailgate. Array ribs at the cargo bays. Use Cloth on a duplicate cover and bake its folds before reducing. | Keep the cab sign, tailgate and side lettering unique. Use enamel and oxidised steel. Add runoff just below hinges and dust behind the wheels. Keep the screen clear inside the wiper arcs. |
| National chassis, wheels and lights | Sweep the rails, place leaf packs, revolve the tyre profile with Screw, then array lug nuts. Model reflector bowls behind fluted lenses. Preserve separate steering and rolling pivots. | Unwrap the tread as a strip and the rim as concentric islands. Keep tread peaks clean and dust the sidewall. Put fine optical ribs in a normal map and keep the bulb emissive. |
| Cab interior and mirrors | Build from eye position (-0.55, 2.56, 4.06) in game metres. Separate the two mirror faces, seat suspension, pedals and gear lever. Use Curve for seals and piping. | Orient fabric grain along each bolster. Wear the seat lip, crank grip and pedal ridges. Use dark plastic under the dash. Retain live mirror targets. |
| Ambassador | Mirror the rounded wings, roll the roof into the C pillar and bevel bumpers separately. | Seam under the waist strip. Keep enamel distinct from chrome. Add small pits on the bumper and dust along the sill. |
| Hatchback | Set the axles, form the short rear overhang, then separate the tailgate gap and rear glass. Use a two-segment bevel on the shoulder. | Keep the rear lamp cluster on one island. Give the lower plastic a rougher finish and concentrate road film below the hatch. |
| Saloon | Shape the beltline, boot and roof as continuous curves. Mirror the shell before cutting the doors. | Keep hood reflections continuous. Use lacquer with restrained orange peel and fine grit at the rear arch. |
| MPV | Establish the taller roof, sliding-door rail and rear pillars. Array window seals and bevel the lower step. | Align the rail UV to a straight strip. Use black polymer at the step, faint hand polish around handles and vertical rain tracks. |
| Bus | Space the axles first, array the window bays and isolate the folding door. Keep the wheel hubs independent of the skirt. | Repeat window trim and preserve the route board as a unique island. Streak below window drains and dull the entry step. |
| Cargo truck | Build the three-axle ladder frame, place the dual tyres inside the sideboards, then array the stake pockets. | Give each painted board a consistent grain direction. Expose primer at latch strikes and rust around fasteners. Keep mirrors outside the collision box. |
| Motorcycle | Set rake and wheelbase, sweep the fork tubes and exhaust, then position the rider at seat and grips. Use radial arrays for spokes. | Separate tank and fairing seams. Use painted tank, brushed exhaust and rough tyres. Add heat staining near bends and grease around the chain. |
| Tractor | Revolve unequal tyres, array chevron blocks, then form the fenders and bonnet. Keep the hitch aligned with the trolley. | Keep tread UVs directional. Dust the block valleys, polish step edges and use a heat-darkened exhaust. |
| Auto-rickshaw | Loft the shell over the three contact points, then add canopy, rubber surround, single wiper and mudflaps. Use Solidify on a source canopy. | Align the vinyl seam to the hood edge. Keep the plate on the shared sheet and add road spray low on the painted skirt. |
| Farm trolley | Place axle and drawbar, array posts, then form the hay mound with a low-resolution lattice. | Use a continuous top island for straw. Scratch paint near the latches and dust the underside. Keep the gate and its hinge silhouette in the near mesh. |
| Drawbar trailer | Start at the axle midpoint, build deck rails and tail hardware, roll the canvas shoulders and run Curve ropes to the tie points. | Tile canvas along the length. Darken compressed folds under ropes and polish the latch handles. The detachable support stand is a studio prop. |

## Material recipes

Use linear scalar values for roughness and metallic. These are starting points for authoring. The runtime varies them with surface wear and rain.

| Surface | Metallic | Roughness | Treatment |
| --- | ---: | ---: | --- |
| Enamel | 0 | 0.32–0.52 | Coat weight 0.35, coat roughness 0.24. Expose steel only in chips. |
| Chrome / stainless | 0.95–1 | 0.13–0.31 | Broaden highlights on handled areas. |
| Exposed steel / oxide | 0.9 / 0 | 0.43 / 0.82 | Dark reddish oxides in recesses. |
| Glazing | 0 | 0.05–0.10 | IOR 1.51. Use transmission for studio close-ups, low-opacity glass in the player cab and opaque reflective glazing on traffic. |
| Tyres and seals | 0 | 0.82–0.92 | Near-black albedo, subtle moulding, no clearcoat. |
| Grained plastic | 0 | 0.50–0.76 | Keep broad highlights on hard ridges. |
| Leather / woven cloth | 0 | 0.45–0.65 / 0.80–0.96 | Use the existing cabin normal and packed AO, roughness and metallic maps. |

## Engine contract

- Preserve the [source credits and conversions](../visual-assets.md). Use the existing local HDR images and author albedo in sRGB. Treat all masks and normals as linear data.
- Keep the National nodes named `Body`, `Single` and `Dual`. Preserve material names used for cab replacement and paint selection. Export the open driver space from the runtime variant. The closed studio cab would obscure the cockpit.
- The traffic GLBs use `near` and `far`, with `COLOR_0` for base colour and baked occlusion. The four `_FINISH` channels carry roughness, metallic, coat weight and tint weight. `_PIVOT` holds wheel centre Y, centre Z, radius and phase. Preserve the original alpha tint mask. Remove display transforms, secondary studio UVs, lights and collision proxies before re-export. A plain Blender export does not reproduce the custom meshopt packing.
- The studio's secondary `Finish` UVs repeat every 0.8 m. Overlap is intentional for this tile. In game, local projection saves a second UV stream. `fleet-finish.webp` stores normal XY in red and green and roughness variation in blue. The engine combines these with vertex material values and baked AO. This avoids duplicating five full-size textures for each traffic vehicle.
- `fleet-contact.webp` is a 384 × 768 linear contact atlas. Each 128 × 256 tile is a bottom-up projection of assembled geometry with broader shadows for higher surfaces. From the lower left the rows are hatchback, saloon, Ambassador / MPV, auto, motorcycle / bus, cargo truck, tractor with trolley. Allow 0.95 m extra width and 1.25 m extra length on the shadow plane. Rebake when axle spacing changes.
- Hidden `UCX_` boxes are simple reference colliders. The game uses its own dimensions in `src/data/vehicles.ts`, `src/config.ts` and the vehicle collision system. Keep all render geometry out of the collision pass.
