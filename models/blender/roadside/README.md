# Highway services and vegetation

Open [Services](Services.blend) or [Vegetation](Vegetation.blend) with the repository layout intact. Both scenes use the daylight HDR from `models/environment`. The previews use Blender Cycles lighting.

[Station](Highway-Station.png) · [Night](Highway-Night.png) · [Chai stall](Highway-Chai.png) · [Dhaba](Highway-Dhaba.png) · [Grove](Highway-Grove.png)

## Services

The game loads `public/models/roadside.glb` once. Keep the three parent names and reset the display offsets to zero for export. Local Blender -Y faces the road. A metre in Blender is a metre in the simulator.

- **Fuel** contains the entire 14 × 12 m station. The pump islands sit at X ±3.4 m. The office and islands match the solid areas in `src/world/RoadObstacles.ts`. The forecourt includes a concrete texture and baked lamp illumination. The game draws the stop name and configured fuel price. SamplePrices is for the preview only.
- **Chai** and **Dhaba** contain the additions to the existing shops. Export only the matching Paint, Metal and Light meshes under each parent. The base shop models and their hand-painted signs still load from `chai.glb` and `dhaba.glb`.
- Exclude cameras, ground and example labels. Keep vertex colours, UVs and emissive materials. The game shares the meshes across stops and retains the procedural fallback.

## Vegetation

The game instances the 35 named meshes in `public/models/vegetation.glb`. Preserve local coordinates, UVs, vertex colours and custom normals. Remove the display translations before export. Include the hidden Far meshes and only one Grass tuft. Exclude the preview field, duplicate tufts, lights and camera. The game supplies the bark and foliage scans from `public/surfaces`, so the runtime GLB only needs geometry and vertex attributes.

Neem and Gulmohar each have a second silhouette. Banyan has prop roots, Palm has separate fronds and fruit, and Shrub and Scrub occupy different patches. `src/world/Vegetation.ts` switches the near and far meshes using the distances in `src/config.ts`. Grass and blossoms appear within the detail distance.
