# Indian highway daylight

[Blender preview](Indian-Highway.png) · [Blender scene](Indian-Highway.blend) · [4K Radiance HDR](sunflowers_puresky_4k.hdr)

Open the scene with the HDR file beside it. The preview is a staged Cycles render with the National 5763, roadside businesses and the game's tree meshes. It uses an independently oriented world light and a simplified highway. The camera framing, lighting and terrain differ from the live simulator.

## Roadways

New saves start in Daylight. Use `?theme=daylight` to preview it on an existing save. Press T to cycle through Daylight, Monsoon, Night and Golden Hour. The Hindi and Marathi labels follow the selected language.

The sky is [Sunflowers (Pure Sky)](https://polyhaven.com/a/sunflowers_puresky), photographed by Sergej Majboroda and prepared by Jarod Guest under [CC0](https://polyhaven.com/license). The 4096 × 2048 HDR retains the full solar range. Its clouds are photographic and static. The lower hemisphere contains a blurred reflection fill intended to sit behind terrain.

- The displayed sky uses 4096 × 2048 WebP on desktop or 2048 × 1024 on coarse pointers. Both are derived from the same published tone-mapped panorama. Horizontal repeat wraps the longitude seam.
- A 1024 × 512 HDR probe provides indirect lighting. The solar disc is near longitude 36° and elevation 43° in the unrotated source. Three.js samples longitude from +X towards +Z. Keep the directional light aligned if the environment rotates.
- The runtime caps indirect probe values at 6 in linear units. Integrating the radiance above that cutoff over the 4K panorama gives approximately (5.26, 4.12, 2.31) in relative RGB units. The directional light uses this colour balance and the same exposure scale as the probe. The calibration uses relative lighting units.
- Height-dependent haze separates the terrain layers. Seasonal fog and tunnel dimming continue to act on the preset.

## NH 48 fork and basalt

[Fork preview](NH48-Fork.png) · [Editable fork scene](NH48-Fork.blend) · [Basalt library](Basalt.blend)

The fork scene shows the approach to Old Highway from Mumbai. It uses geometry from the simulator with simplified Cycles materials, approximated canvas artwork and a subset of the vegetation. Keep the 4K HDR beside the scene. The game builds its roads, signs and terrain from the route at runtime. Edits to this preview scene do not propagate to the game.

The four meshes in the basalt library supply the runtime stones. Export Shelf, Column, Fracture and Scree in that order to `src/world/basalt.json`. Each entry stores flat arrays of local vertex coordinates `vertices` in game axes (Blender X, Z, -Y) and triangulated face `indices`. Leave out the display translations. `Vegetation.ts` projects the existing rock scan onto each face and instances the meshes along the verge.

## Reuse in other engines

Use the original 2:1 radiance map for lighting. The compressed WebP files are display assets. Import the HDR as a latitude-longitude cubemap and keep the horizon level. Check the brightest direction after import because engine axes differ.

- **Unity HDRP** - assign the cubemap to the [HDRI Sky](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/create-an-hdri-sky.html) volume override and select HDRI Sky in Visual Environment.
- **Unreal Engine 5** - use the imported HDR cubemap with [HDRI Backdrop](https://dev.epicgames.com/documentation/unreal-engine/hdri-backdrop-visualization-tool-in-unreal-engine) for a preview. Its built-in Sky Light already supplies environment lighting. For a moving drive, keep sky projection centred on the camera and use the road geometry for the ground.

For shadowed sunlight, match the directional light to the visible sun and reduce the disc contribution in the indirect lighting probe. Verify exposure on neutral paint in open sunlight and tree shade. These are import notes. Native engine projects are not included.
