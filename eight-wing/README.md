# Eight / Wing

Standalone CAD assembly at <http://127.0.0.1:8000/eight-wing/>. The existing application, `wing-root` CAD, and jet-wing simulator are unchanged. OrbitControls supports orbit, pan and zoom. Camera presets inspect the assembly, planform, front, side and roots. Stow/unstow takes three seconds and preserves the camera position; the slider also permits partial folding.

## Assets and scale

The supplied `Ornithopter.obj` was selected because it retains named objects, UVs, normals and material assignments. Unlike the STL, it allows all eight original `rotor*` wing/root objects to be removed exactly. The FBX provides the original mount and gear pivots. The source files are never modified.

The airframe uses **one uniform scale**, using **1.815×** the original carbon-span-matched preview size. The absolute OBJ scale is **0.5908155797** and fuselage length is **16.4302 m**. The reference cup opening radius is approximately **410.5 mm**. No axis is stretched independently. The complete WR-01 wing is imported unchanged from `../wing-root/model.js`: 10 m fold-pin-to-tip, 8.94 m carbon length, 0.40 m main chord, 0.20 m tip chord, 0.74 m ball-to-pin reach, including the strengthened spar, shrouded clevis, bleed duct and tip vents. Eight wings provide **25.302 m²** of blade/rail planform area.

All eight roots now use the measured socket locations and cants, replacing the earlier staggered mounts. Connector cylinders and backing disks have been removed. `tools/socket_fit.py` fits the circular rim arcs independently of vertices where the fuselage trims the socket. Fitting those trim edges as rim vertices incorrectly suggested oval rear sockets; this has been corrected. Lower socket axes tilt approximately 7° downward, upper forward axes 26.72° upward, and upper aft circular rim axes 13.63° upward. Source rounding produces small differences in fitted opening radius (approximately 410.5–414.0 mm).

All four left/right pairs now seat **concentrically with the exterior cup curvature**, replacing the earlier rim-plane and arbitrary-depth positions. `fit_exterior_curvature` in `tools/socket_fit.py` fits spherical patches in the original exterior `fuz` material, rejects interior/trim edges, and requires multiple axial levels. The same fitted sphere centre is mirrored across the airframe for each pair. The 400 mm root cowl and the cup exterior therefore share a centre; their different radii give parallel spherical curvature. Socket cant is preserved.

At the current scale, insertion depths from the rim planes are approximately 156.8 mm lower forward, 156.9 mm lower aft, 158.7 mm upper forward and 115.9 mm upper aft. Fit RMS errors are 0.02–0.10 mm. Rear upper centres also require about 5.2 mm of transverse correction to share the fitted curvature centre; the other corrections are below 0.4 mm. `manifest.json` records the fitted centres, radii, depths and errors. Seating is derived from those measurements; there is no independent `seats.js` override.

`tools/cup_clearance.py` trims only airframe surfaces inside the required 405 mm spherical root-clearance pockets, centred on those same seating centres. Existing surface UVs and normals are interpolated at cut edges. All eight seated roots pass exact triangle-surface intersection checks. Purchased originals, wing dimensions, resting cant, and gear/ramp poses are unchanged. The native synchronized wing-fold sequence is retained and still has a lower-pair overlap during stow, reported by `clearance.json` and the viewport. Revising that fold path remains a separate design step.

The complete airframe is now reimported in its **authored ground-resting pose**. Landing gear, `Back_Gear`, tail ramp (`apparel`) and cockpit doors have no extra rotations, offsets or retraction transforms. All surviving source vertices receive only the same uniform scale, Y-up translation and 180° world heading rotation. The previous artificial gear/ramp poses have been removed. The floor follows the lowest imported vertex. Gear and ramp articulation is deferred.

Fourteen original PBR maps supply fuselage, interior and canopy materials. Licensed source and derived assets remain in the already ignored `meshes/` directory; this page currently relies on those local files. Do not publish or force-add purchased assets without checking the applicable licence.

## Prepare and run

From the repository root:

```sh
python3 eight-wing/tools/prepare-assets.py
node eight-wing/seat-check.mjs
node eight-wing/check.mjs
```

The preparation script needs the supplied OBJ, FBX and `Textures.7z` in `meshes/`. It uses Python's standard library and macOS BSD `tar` with 7z support. It writes `meshes/eight-wing/airframe.json`, `manifest.json` and selected `PBR/` maps. It does not alter the purchased originals.

Use the existing server: `python3 -m http.server 8000 --bind 127.0.0.1`, serving the repository root. No bundler, external CDN or dependency installation is required.

## Verification

`node eight-wing/seat-check.mjs` tests every wing part against the airframe and retracted gear triangle surfaces in the resting pose. It only reports intersections; it never changes the curvature-derived seating positions.

`node eight-wing/check.mjs` samples up to 1,001 synchronized fold positions, stopping at an actual overlap. It verifies native wing-root articulation on both sides, root and fitted cup sphere centres coinciding, socket-aligned resting axes, removal of original rotor assemblies, gear pose flags, wing area and dimensions. Collision checks conservatively enclose every visible wing mesh and expand instanced ribs. Where bounds overlap, triangle BVH checks distinguish actual intersections from conservative-box overlap. A detected overlap writes a report and exits nonzero.

Separating-axis tests use oriented part bounds and bounding spheres. Nearby curved parts additionally project actual vertices onto separating directions. `surfaces.js` supplies triangle BVH checks, including two-sided triangle/edge intersections and coplanar vertex contact. This is sampled CAD clearance. Regenerate `clearance.json` after changing geometry, seating, gear pose or articulation.

The viewer batches the source CAD into its two rigid articulation frames and shares those buffers across eight wings (18 material batches per wing). This preserves geometry, materials, UVs and normals while reducing draw calls. The checker compares wing landmarks against the unmodified factory to verify the batched transforms. Run `node wing-root/check.mjs` for the original wing's detailed geometry checks.
