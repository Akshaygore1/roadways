# Desi Roads | Rajasthan Express through the Western Ghats

Build one memorable bend first. A truck leaves dense shade, rounds a wet basalt cutting and sees a misty valley through a break in the trees. A yellow chevron and the bright edge of a guardrail lead the eye around the turn. The painted truck remains the strongest colour in the frame.

[Video reference](https://x.com/xevenbiswas/status/2133470953976078798) · 0:03–0:15 for roadside depth and wet highlights, 0:51–0:59 for the change from tree cover to open water and cliffs. Use the rhythm and lighting with original Indian scenery. Save the bridge and tunnel for a later route.

## Combined production sequence

The first complete drive starts behind the painted Rajasthan Express, passes a wet forest cutting, opens onto the valley and ends at a working roadside dhaba. Use one stretch to judge the truck, landscape and roadside buildings together. Later extend the trip through a tunnel, over a river and into a village.

| Milestone | Blender work | In-game review |
| --- | --- | --- |
| A. Establish scale | Four nature pieces from section 2 and a full-size cargo rear from section 7 | Compare the new rear against the current truck on the same bend. Check how the paint, canvas and basalt read together in rain. |
| B. Finish the bend | Expand to the 20 mountain pieces in section 3 | Complete the 660 m drive and wet surface pass in sections 1 and 5. |
| C. Give the drive a destination | Dhaba, chai stall and shared furniture from section 8 | Place the first stop at a suitable existing plot beyond the bend. Inspect the truck parked beside it. |
| D. Finish Rajasthan Express | Cab, running gear and cockpit | Check steering, lights, wheel motion, mirrors and driver visibility before tackling enclosed roads. |
| E. Extend the route | Tunnel, river crossing and village kits | Review the same drive from the cab, including the change from daylight to tunnel and back. |
| F. Populate the highway | Traffic, service areas and freight destinations | Start with parked vehicles. Enable moving traffic only after lane following and collision handling are ready. |

Apply section 4 to every export and section 6 at every milestone. Keep the existing truck and procedural assets available until each replacement passes its review.

## 1. First playable stretch

Target three consecutive 220 m chunks, roughly 24 seconds at 100 km/h. Choose a bend on the existing spline with rising ground on one side and a view on the other. Use actual sample distances for placement. Mirror the composition when the bend turns the other way. Keep the existing 9 m road, 3.5 m shoulders, grades, handling and camera settings.

| Approximate distance | Driver experience | Build and placement |
| --- | --- | --- |
| 0–220 m | Enter cool shade. The next turn is visible between trunks. | Stagger two rows of trees. Keep lower foliage sparse beside the road. Show one exposed rock group before the bend. |
| 220–440 m | Pass close to a dark rock cutting. Water catches the light along the road edge. | Embed overlapping cliff faces in the uphill bank. Add fern pockets and a shallow drain. Use the existing outer rail and place chevrons facing approaching traffic. |
| 440–660 m | The canopy opens onto pale, layered hills. | Reduce tall trees on the valley side, retain low grasses and frame the view with one leaning tree. Let the existing distant ranges show through. |

Start with a repeatable preview location. Record the route seed or control points, chunk indices, camera, theme and viewport for comparison. If the generated terrain lacks the required bank, choose a different stretch before changing terrain generation. Keep businesses accessible. A dhaba or chai stall can sit beyond the reveal using the current placement rules.

## 2. First Blender session

Create a new scene in `models/blender/ghats/ghats-kit.blend`. Leave any open artwork untouched. Model in metres. Make a non-exported collection with a 9 m road, both shoulders, a simple bank and a 2.62 m wide bumper proxy for scale. Use the game's chase view as the primary review angle and the driver view for sightlines.

1. **Basalt face A** · Start with a 10 × 3 × 5 m block. Cut an uneven stepped skyline, broad vertical fractures and a recessed ledge. Give the ends enough depth to overlap. Bury the bottom 0.5 m in the bank. Check the silhouette in flat grey before texturing.
2. **Split boulder A** · Shape a 1.6 m fallen fragment with the same fracture direction. Flatten the base, break one corner and check that a rotated copy reads as another stone.
3. **Fern A** · Build a 0.9 m fan of curved fronds. Use a small cutout atlas with tight outlines. Check it from above and at driver height.
4. **Canopy tree A** · Build a 12 m tree with an asymmetric crown, a forked trunk and open gaps between branch clusters. Try the existing neem texture first. Make a simplified crown for distance.
5. Arrange these four pieces across a 30 m bank. Review the scene from both driving directions. Export the four pieces and validate them in one chunk before producing variants.

**First decision point** · At driving speed, the cliff should read as one rock formation with a clear silhouette. If it looks like stacked blocks, change the shapes and overlaps before adding texture detail. If the vegetation hides the turn, move it uphill.

## 3. Mountain asset inventory

Twenty source variants including the first four. Counts exclude simplified meshes. Sizes and triangle limits are starting targets per variant, measured after triangulation.

| Export family | Count | Design variations | Near / far triangles |
| --- | ---: | --- | ---: |
| basalt_face | 3 | Stepped, fractured, low shelf, 8–14 m long | 2,000 / 350 |
| boulder | 4 | Split, slab, upright, rubble cluster, 0.5–2.5 m | 450 / 80 |
| canopy_tree | 3 | Forked, leaning, broad crown, 9–16 m tall | 3,500 / 500 |
| sapling | 2 | Straight and wind-bent, 3–6 m tall | 900 / 150 |
| shrub | 2 | Dense mound and open branching | 450 / 80 |
| fern | 2 | Upright and trailing | 180 / omit |
| grass | 2 | Short verge and tall seed heads | 90 / omit |
| drain | 1 | 2 m open concrete section with matching ends | 160 / omit |
| chevron | 1 | Reflective board and post with alternate arrow UVs | 120 / 24 |

Within the mountain kit, finish cliffs and trees first. A missing drain or chevron should never delay evaluating the landscape. Keep the existing spline-built rail so it follows turns and grades.

## 4. Blender to Three.js

- Use named objects such as `basalt_face_a_lod0` and `basalt_face_a_lod1`. Match origins across levels. Centre tree pivots at the trunk base, rock pivots at the intended soil line and drain pivots at the start joint.
- Apply rotation and scale. Export selected meshes as binary glTF with Y up. Verify the imported road-facing direction is +Z, dimensions match metres and no mirrored normals appear. Keep cameras, lights, reference geometry and sculpt sources out of exports.
- For the mountain kit, start with one pilot GLB under `public/models/ghats/`. Split the final kit into rock, foliage and roadside GLBs only if separate loading helps. Keep editable sources under `models/`.
- Reuse rock, bark and leaf maps listed in [visual-assets.md](visual-assets.md) where they fit. Use tiled rock UVs, darker damp seams and sparse moss on ledges. Bake fine crevices into normals. Avoid painted directional shadows. Use alpha testing for foliage and solid geometry for trunks.
- Target one material per rock and two per tree. Share materials across variants. Check imported material reuse before adding atlases. Start at 1024 px per new atlas. Reserve 2048 px for a cliff surface only if close views show a need.
- Use the GLTFLoader bundled with Three.js. Load each file once outside chunk construction. Keep current procedural scenery available while loading or after a reported failure. Swap at a reset or before the stretch enters view to prevent sudden changes.

## 5. Mountain scenery integration order

| Step | Existing code | Change and review gate |
| --- | --- | --- |
| 1. Establish baseline | `src/main.ts`, `src/config.ts` | Record frame times, draw calls, triangles, texture count and transferred bytes on the same stretch before changes. Keep preview choices reproducible. |
| 2. Place four pilot assets | `src/world/SplineChunk.ts`, `Vegetation.ts`, `RoadsidePlot.ts` | Use sampled tangent, lateral direction and ground height. Reject placements in shoulders, business plots, entrances and sign sightlines. Replace overlapping procedural plants. Check both chunk boundaries. |
| 3. Expand the kit | `Vegetation.ts`, `RoadManager.ts`, `SplineChunk.ts` | Seed placement by chunk and family. Group instances by mesh and material within each chunk. Keep heavy work spread across existing generator yields. Dispose chunk instance buffers on recycling. Keep shared geometry, materials and textures alive until the asset library is released. |
| 4. Shape the light | `Environment.ts`, `Ranges.ts` | Tune existing monsoon fog and sky so near trunks stay dark and distant ridges separate. Preserve golden and night modes. Check headlights against signs. |
| 5. Add wetness | `RoadManager.ts`, `Surface.ts`, `Textures.ts` | Extend existing wet colour and roughness changes with a continuous roughness mask. Keep wheel tracks broken and highlights stronger near low edges. Check marking contrast and texture continuity across chunks. Verify a visible sky highlight before adding reflection effects. |
| 6. Generalize | `TerrainUtils.ts`, `SplineChunk.ts`, `config.ts` | Select pockets by slope, curvature and available space. Alternate dense stretches with clearings. Keep the route playable on flatter ground with the existing vegetation. Avoid repeating the same three-chunk sequence indefinitely. |

## 6. Performance and review

Proposed targets, pending a baseline on named devices. Compare the same route and resolution after each pass. Measure a warmed 60-second drive plus a separate cold start.

| Measure | Desktop | Touch device |
| --- | --- | --- |
| Target frame rate | 60 fps | 30 fps |
| Target 95th percentile frame time | ≤ 20 ms | ≤ 40 ms |
| Starting near detail distance | 120 m | 65 m |
| Ground cover cutoff | 60 m | 30 m |
| Shadow casters | Nearby trunks, crowns and major rocks | Closest large silhouettes only |

Keep existing chunk visibility limits as outer bounds. Use distance bands within visible chunks to avoid switching a whole hillside at once. Aim for at most 2 MB of additional compressed pilot downloads. If performance drops, check foliage overdraw, shadow casters and draw calls before reducing silhouettes. Defer dynamic reflections, volumetric light and motion blur.

### Release checklist

- [ ] Compare entry, bend and reveal from chase and driver cameras in monsoon. Check golden and night at the bend. Review desktop and narrow layouts.
- [ ] Drive slowly and at cruise speed. Check lane visibility, shoulder clearance, floating rocks, terrain gaps, flickering leaves, discontinuous drains and sudden detail changes.
- [ ] Drive through at least 20 chunk transitions. Compare steady-state geometry and texture counts after warm-up. Reset and confirm that the same assets remain visible.
- [ ] Confirm the original scenery remains usable if a GLB fails to load. Verify weather switching restores dry surfaces.
- [ ] Run `npm run build` after implementation. Run Playwright or browser automation only when explicitly requested. Record results and any missed targets.

## 7. Rajasthan Express V2

Use the playable geometry in `src/vehicle/IndianTruck.ts` and dimensions in `src/config.ts` as the fit reference. The older JSON in `models/` predates the simulator materials. Keep an editable `models/blender/truck/rajasthan-express.blend` with separate collections for body, cargo, wheels, lights and interior.

| Build order | Model and texture work | Acceptance check |
| --- | --- | --- |
| Cargo rear, milestone A | Match the 2.54 × 2.10 m gate at local Z −4.17 m. Keep the 2.32 × 1.96 m painted inset. Build recessed hinges, latch bars, chain loops, reflectors and hanging mudflaps. | Existing `rajasthan.webp` lettering remains readable at the 11.6 m chase distance. Brake lamps remain unobstructed. |
| Tarpaulin and sides, milestone A | Drape canvas over uneven supports, pinch folds at anchors and bake a static low-poly shape. Model the main ropes and knot silhouettes. Reuse `dala.webp` on the side panels. | Ropes meet hooks, the tarp casts a clean silhouette and the camera clears the load. No runtime cloth simulation. |
| Chassis and wheels, milestone D | Model axle housings, differential, leaf springs, driveshaft, spare tyre, steps and tank. Build one front wheel and one dual rear assembly with hub-centred pivots. | Keep the 0.59 m rolling radius, 1.10 m half-track and axle Z positions 2.50, −1.35 and −2.66 m. Verify all six wheel groups roll and only the front pair steer. |
| Cab exterior, milestone D | Bevel the sheet metal, recess the windscreen, add seals, mirror arms, wipers, sun visor and hand-painted trim. Dust lower panels and expose metal sparingly at worn edges. | Check silhouettes from orbit and sightlines from the driver seat. Preserve the current headlight beams and brake response. |
| Cockpit, milestone D | Right-hand steering wheel, worn dash, gauge faces, pedals, gear lever, seat fabric and a small hanging ornament. Separate moving needles and wheel. | Review at the configured 2.97 m eye height and 0.55 m lateral offset. Keep the road and instruments readable at night. |

Start with 40–70k visible triangles for the player truck, including repeated wheels, and a 2048 px exterior atlas alongside existing artwork. Hide unseen interior detail in chase view. Keep the cab shell visible from outside. Measure incremental cost before adding live mirror views.

In `CarModel.ts`, retain ownership of steering and rolling pivots, brake materials and spotlights. Map exported nodes to those roles before batching static parts. Current lamp lookups use `Tail lamp` and `Rectangular headlamp lens`. Resolve distinct exported lamp names explicitly so both sides work. During milestone A, suppress only the procedural parts replaced by the cargo module. Compare the new truck against the same camera framing and physics before switching the default.

## 8. Roadside life and reusable buildings

Build one shared prop library in `models/blender/roadside/`. Use the existing road-facing +Z convention. Keep furniture grouped into small arrangements so a bench, counter and doorway feel deliberately placed. Preserve clear paths between the road, parking area and entrance.

| Set | Blender pieces | Placement and budget |
| --- | --- | --- |
| Punjabi dhaba | Plastered brick shell, corrugated awning, open kitchen, tandoor, painted fascia, woven charpais, tables, plastic chairs and water cooler | Fit the existing 14 × 12 m plot. Aim for 8–15k triangles including furniture. Keep the truck approach open. |
| Chai tapri | Timber counter, patched tin roof, kettle, biscuit jars, glasses, LPG cylinder, bench and a hand-painted tea board | Fit the 10 × 8 m plot. Aim for 3–6k triangles. Group small objects into a close-view counter mesh. |
| Shared roadside props | Crates, sacks, tyre stacks, barrels, buckets, shutters, shop signs and tarpaulin awnings | Target 50–800 triangles per prop with shared textures. Make two arrangements per business before building more shells. |
| Utilities and landmarks | Concrete poles, insulators, transformer, water tanks, small shrine, milestones and puncture shop | Generate sagging wires between pole anchors. Keep existing distance text and direction signs procedural. Avoid wires crossing entrances or hanging into traffic. |

Use `RoadsidePlot.ts` for clearances and grading, `RoadsideBusiness.ts` for assembly and its seed for variation. Keep the current five-chunk cadence initially. If a stop conflicts with the valley view, use the next suitable plot. Compare a drive-by at cruise speed with a parked close-up. Spend detail on the roofline and signage first, then objects visible from a stop.

## 9. Extend the reference drive

| Sequence | What to borrow from the clip | Original setting and implementation gate |
| --- | --- | --- |
| Forest approach, 0:03–0:15 | Alternating shadow, wet highlights and tyre mist | Add speed-dependent spray behind rear wheels in monsoon mode. Reuse a bounded particle pool. Stop emission at rest and on dry roads. Check the tailgate remains legible. |
| Tunnel, 0:45–0:51 | Repeating lamps and a bright exit | Build a hillside portal, short lining sections, kerbs, striped walls and emergency bays. Reserve the full span before terrain generation, clear vegetation and check roof clearance from chase view. Blend exposure at both portals and use emissive strips with a small set of nearby lights. |
| River bridge, around 0:27 | A break in the canopy and a strong structural silhouette | Model a local concrete deck, parapets, expansion joints, piers and optional cable towers. Reserve a gentle crossing, lower terrain under the deck, connect both approaches and keep only one drivable surface. Test rail joins and ground height over water. |
| Valley run, 0:51–0:59 | Layered hills and water visible from the cockpit | Frame a reservoir through trees. Add a waterfall only where a cliff and watercourse meet. Keep distant ridges simple and check the view in both directions. |
| Village and service stop | A quieter interval after the open road | Combine brick houses, shop shutters, boundary walls, rooftop tanks and temple details. Follow with a petrol canopy, pumps, air station and office on a dedicated larger plot. |

After these sections work independently, join them with an explicit span plan shared across chunks. Reserve portals, bridge abutments and service entrances before scattering props. Verify forward and reverse traversal, resets and chunk recycling at each transition.

## 10. Traffic, freight and finishing passes

1. Build a state transport bus, utility SUV, tractor with trailer, auto-rickshaw, motorcycle and two cargo body variations. Start with one parked bus and one truck at the dhaba on a separate pull-off. Target 5–12k triangles for a near traffic vehicle, simplified distant meshes and shared 1024 px textures.
2. Add moving traffic in a separate gameplay pass. Validate left-side lane placement, safe following gaps, truck braking, overtaking clearance and spawning outside the visible road before increasing density.
3. Create a toll plaza with approach markings, booths, barriers and overhead boards. Reserve widened road geometry first. Reuse warehouse walls, freight stacks, brick kilns and construction props for industrial destinations.
4. Compare golden, monsoon and night drives. Try subtle sun shafts in canopy gaps, contact shading beneath parked vehicles and restrained suspension movement. Keep each effect only if it improves visibility or depth within the measured frame budget. Review wheel-level camera framing from the clip around 0:33 as an optional photo angle.

**First release boundary** · Milestones A–C deliver the upgraded cargo rear, mountain bend and one complete stopping place. Record what shipped, measured costs and remaining gaps before starting the full cab and extended route.
