# Roadways rendering and streaming plan

Use the [Western Ghats scene and review checklist](western-ghats-plan.md#6-performance-and-review) for visual comparisons. Preserve the truck silhouette, readable signs, lane markings, shoulder clearance and the view through bends. The targets below are provisional until measured on named devices.

| Measure | Desktop | Touch |
| --- | --- | --- |
| Sustained frame rate | 60 fps | 30 fps minimum, 60 where possible |
| 95th percentile frame interval | ≤ 20 ms | ≤ 40 ms |
| Steady-state memory | Geometry and texture counts stabilize over 20 transitions | Same |

## 1. Smooth streaming

- [x] Spread the 2,500 vegetation candidates per chunk over ten placement steps. Build instance buffers separately. Share one stored transform across multipart plants and reuse colour scratch space.
- [ ] Compare placement, instance packing, terrain normals and first render of a new chunk. Split the most expensive remaining stage if it causes visible spikes. Check forward travel, sudden reversal and reset before changing preload distance.
- [ ] Profile cold startup separately. Initial chunks still build synchronously. Check asset transfer, texture generation and shader compilation before choosing a loading strategy.

## 2. Establish a repeatable comparison

Once browser profiling is authorized, capture the same route control points, camera, theme, viewport, pixel ratio, device and refresh rate for both versions. Compare the pre-change and current builds on the same hardware. Run three warmed 60-second drives in chase view per theme, then a longer run spanning 20 chunk transitions. Record median, p95 and p99 frame intervals, worst transition, time to first drivable frame, draw calls, triangles and renderer geometry and texture counts. Record JS heap separately where available. Compare screenshots near the tapri, at the dhaba and along a forest bend.

## 3. Reduce distant work

- [ ] If foliage dominates, subdivide ground cover into short road sections and cull by distance to their bounds. Start at 60 m desktop and 30 m touch. Check drone and reverse views for popping and count extra draw calls.
- [ ] If shadows dominate, limit small casters first. Keep nearby crowns, major rocks and the truck. Group distant furniture separately from building shells and signs. Check night lighting at the stops.
- [ ] If pixel cost dominates on touch devices, trial slow resolution adjustments within existing pixel caps. Use sustained frame times and separate recovery thresholds to avoid oscillation. Keep HUD resolution unchanged.

## 4. Spend measured headroom on realism

Add a single forest bend with varied canopy depth, exposed basalt and broken shoulder vegetation. Compare it with the baseline before expanding. Then review contact shading under furniture, weathering and monsoon highlights. Keep each change only if it meets the frame and memory targets and preserves visibility. Defer extra reflection passes until measured headroom supports them.

Run the production build after each pass. Record regressions and device results here.

## Initial high-DPI profile

Apple M4, headless Chrome with Metal, production build, 1440 × 900 CSS pixels at device scale 2, golden theme, chase camera and autopilot. The profiling harness seeded Math.random with 712 using a 32-bit LCG (1664525, 1013904223). These are render-start intervals, sampled in five-second windows.

| 3D pixel budget | First 20 seconds | Window p95 range |
| --- | --- | --- |
| 2560 × 1440 | 886 frames, about 44 fps | 28.5–29.2 ms |
| 1920 × 1080 | 1,202 frames, about 60 fps | 20.4–20.6 ms |

The lower cap affects only the 3D canvas. The full 30-second follow-up covered 0.81 km and three streaming cycles. The longest interval was 21.5 ms. The 20 ms p95 goal remains slightly out of reach in most windows. This single comparison does not cover touch hardware, other weather, long-term memory or cold startup.
