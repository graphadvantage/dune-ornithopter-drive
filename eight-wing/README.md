# Eight / Wing

Standalone CAD assembly at <http://127.0.0.1:8000/eight-wing/>. The existing application, `wing-root` CAD, and jet-wing simulator are unchanged. OrbitControls supports orbit, pan and zoom. Camera presets inspect the assembly, planform, front, side and roots. Stow/unstow takes three seconds and preserves the camera position; the slider also permits partial folding.

## Assets and scale

The supplied `Ornithopter.obj` was selected because it retains named objects, UVs, normals and material assignments. Unlike the STL, it allows all eight original `rotor*` wing/root objects to be removed exactly. The FBX provides the original mount and gear pivots. The source files are never modified.

The scene is physically calibrated to an airframe length of **75 ft / 22.86 m**. `scene-scale.js` derives **1.4103683278 physical metres per local CAD unit** from the imported fuselage bounds. A single common parent scales the airframe, all eight wings, seated roots, and both comparison wings together. The grid remains in physical world coordinates, with **1 m squares**; comparison ruler ticks are spaced every **5 physical metres**.

The underlying OBJ import factor remains 0.5828436384 (1.79051× the initial preview). Local CAD geometry, relative proportions, concentric seating and deployed poses are preserved. Installation-specific stow stops use the same native ball and pin kinematics. The calibrated WR-01 instance measures **14.1037 m pin-to-tip**, with **12.6087 m carbon length**; the authored comparison carbon blade measures **22.5761 m**. Eight WR-01 blades provide **50.3292 m²** of calibrated planform area. The standalone source wing-root CAD remains unchanged.

All eight roots now use the measured socket locations and cants, replacing the earlier staggered mounts. Connector cylinders and backing disks have been removed. `tools/socket_fit.py` fits the circular rim arcs independently of vertices where the fuselage trims the socket. Fitting those trim edges as rim vertices incorrectly suggested oval rear sockets; this has been corrected. Lower socket axes tilt approximately 7° downward, upper forward axes 26.72° upward, and upper aft circular rim axes 13.63° upward. Source rounding produces small differences in fitted opening radius (approximately 571.2–576.0 mm in the calibrated scene).

All four left/right pairs now seat **concentrically with the exterior cup curvature**, replacing the earlier rim-plane and arbitrary-depth positions. `fit_exterior_curvature` in `tools/socket_fit.py` fits spherical patches in the original exterior `fuz` material, rejects interior/trim edges, and requires multiple axial levels. The same fitted sphere centre is mirrored across the airframe for each pair. The root cowl and cup exterior therefore share a centre; their different radii give parallel spherical curvature. Socket cant is preserved.

On the calibrated grid, insertion depths from the rim planes are approximately 218.2 mm lower forward, 218.2 mm lower aft, 220.8 mm upper forward and 161.2 mm upper aft. Physical fit RMS errors are about 0.03–0.13 mm. Rear upper centres also require about 7.2 mm of transverse correction; other corrections are below 0.5 mm. `manifest.json` records local CAD centres, radii, depths and errors; apply the shared scene calibration to obtain physical measurements. Seating is derived from those measurements; there is no independent `seats.js` override.

`tools/cup_clearance.py` trims only airframe surfaces inside the required 0.405-local-unit spherical root-clearance pockets (571.2 mm physical radius, around 564.1 mm physical-radius cowls), centred on those same seating centres. Existing surface UVs and normals are interpolated at cut edges. All eight seated roots pass exact triangle-surface intersection checks. Purchased originals, wing dimensions, resting cant, and gear/ramp poses are unchanged. The eight-wing installation now uses the staggered, clearance-limited path below; the standalone wing-root sequence remains unchanged.

The complete airframe is now reimported in its **authored ground-resting pose**. Landing gear, `Back_Gear`, tail ramp (`apparel`) and cockpit doors have no extra rotations, offsets or retraction transforms. All surviving source vertices receive only the same uniform scale, Y-up translation and 180° world heading rotation. The previous artificial gear/ramp poses have been removed. The floor follows the lowest imported vertex. Gear and ramp articulation is deferred.

Fourteen original PBR maps supply fuselage, interior and canopy materials. Licensed source and derived assets remain in the already ignored `meshes/` directory; this page currently relies on those local files. Do not publish or force-add purchased assets without checking the applicable licence.

## Prepare and run

From the repository root:

```sh
python3 eight-wing/tools/prepare-assets.py
node eight-wing/seat-check.mjs
node eight-wing/check.mjs
```

The preparation script needs the supplied OBJ, FBX and `Textures.7z` in `meshes/`. It uses Python's standard library and macOS BSD `tar` with 7z support. It writes `meshes/eight-wing/airframe.json`, `manifest.json`, `authored-wing.json` and selected `PBR/` maps. It does not alter the purchased originals.

Use the existing server: `python3 -m http.server 8000 --bind 127.0.0.1`, serving the repository root. No bundler, external CDN or dependency installation is required.

## Verification

`node eight-wing/seat-check.mjs` tests every wing part against the airframe and ground-rest gear triangle surfaces in the resting pose. It only reports intersections; it never changes the curvature-derived seating positions.

`node eight-wing/check.mjs` checks the measured geometry and native transforms at each pair’s installed angles, then samples WR-01 surface clearance. `node eight-wing/wr02-check.mjs` checks the WR-02 geometry and shared eight-wing buffers.

## Installed stow path

`stow-preset.js` preserves the latest user-supplied signed XYZ solution exactly (with the preceding solution retained as `previousStowPreset`), in cup-local degrees with Euler order **ZYX**. `stow-path.js` runs four ordered stages across the three-second animation:

1. Aft joints fold to 90° with their balls neutral.
2. Aft balls pivot to the saved XYZ settings; forward wings remain open.
3. Forward joints fold to 90° while aft wings hold their stowed pose.
4. Forward balls pivot to their saved XYZ settings.

Unstow reverses these stages: forward balls neutral, forward joints fully open, aft balls neutral, then aft joints open. The aft wings therefore cannot begin opening while their balls are still tilted. Each stage eases at its endpoints, with no inserted waits and no camera changes.

| Pair | Joint fold | X | Y | Z |
| --- | ---: | ---: | ---: | ---: |
| Lower forward | 90° | −1.3° | −2.9° | +11.5° |
| Lower aft | 90° | +1.0° | −2.8° | −31.8° |
| Upper forward | 90° | −1.5° | −3.4° | −3.9° |
| Upper aft | 90° | +1.6° | −1.8° | −21.6° |

The animation button selects the automatic preset even when Manual is active. Manual pose editing and its persisted settings remain available separately. Root centres, deployed socket cant, native joints and mesh geometry are unchanged.

`node eight-wing/stow-path-check.mjs` checks the exact supplied angles and phase order in both directions, including neutral-before-opening and fixed ball centres. `node eight-wing/stow-check.mjs` checks the full airframe/wing/ground path; `--blades-only` separately checks all wing pairs and the ground. Cup/aircraft-skin overlap has been accepted by the user as a limitation of this airframe mesh. The full-airframe checker continues to record raw contacts; it does not modify the user’s angles. Wing-to-wing and ground clearance are checked separately.

`swept-clearance.js` bounds all signed X/Y/Z ball rotations and hinge rotation over each interval, subdividing close intervals adaptively. Reports identify their scope and the exact rotations/phases checked. The viewer accepts a saved pass only when its configuration matches the current preset. `cup-stops-check.mjs` remains an alias for the full current-preset airframe check.

Separating-axis tests use oriented part bounds and bounding spheres. Nearby curved parts additionally project actual vertices onto separating directions. `surfaces.js` supplies triangle BVH checks, including two-sided triangle/edge intersections and coplanar vertex contact. This is sampled CAD clearance. Regenerate `clearance.json` after changing geometry, seating, gear pose or articulation.

The viewer batches the source CAD into its two rigid articulation frames and shares those buffers across eight wings (18 material batches per wing). This preserves geometry, materials, UVs and normals while reducing draw calls. The checker compares wing landmarks against the unmodified factory to verify the batched transforms. Run `node wing-root/check.mjs` for the original wing's detailed geometry checks.

## Pair rotation overrides

The sidebar provides four X/Y/Z slider sets, one for each mirrored left/right pair, applied to both aircraft. These are absolute signed rotations in the socket’s local frame, in degrees, using Euler order **ZYX**. They rotate about the existing ball centre; they do not translate the root or add a joint. X is roll about the outward socket axis, Y is forward/aft sweep, and Z raises/lowers the assembly.

Moving any slider activates **Manual** and holds all pair angles at their current values. The stow slider continues to operate the folding hinges. **Use automatic motion** restores the automatic ball poses at the current stow progress. Editing overrides never reframes the camera. The animation button returns to the saved automatic preset to run the ordered stow/unstow sequence.

The nominal tilt envelope comes from the measured circular cup rim, seating depth, lateral fit offset and cowl cone, with a 1 mm local rim margin. At the user’s request, the override envelope adds **15°** beyond that nominal limit: approximately 48.3–50.4° total tilt, depending on the pair. X spans **−195° to +195°**. Y and Z endpoints update together to respect the configured combined-tilt envelope. This is intentionally an exploratory range; the automatic path’s collision certificate does not apply to manual settings, which can exceed the cup edge or intersect other parts.

Values, Manual state and stow progress are saved to browser local storage (`eight-wing.pair-overrides.v1`) and restored after reload. The read-only **Current settings** JSON contains every pair’s exact X/Y/Z values, coordinate convention and fold progress; **Copy settings** exports the same snapshot. The assistant can read that visible field directly when the user finishes tuning, without requiring a screenshot or clipboard paste.

`node eight-wing/override-check.mjs` checks the extended ranges and Y/Z coupling, mirrored poses, fixed ball centres, preserved hinge motion, saved-setting round trips and exact restoration of automatic transforms.

## Authored wing comparison

The viewport includes one complete original `rotor003` wing/root assembly, extracted into the local `meshes/eight-wing/authored-wing.json`. No fuselage, gear, ramp or other original wings are included in this comparison asset. The extraction preserves source faces, normals, UVs and materials at the same uniform airframe scale; its ball-pivot datum is translated for presentation. A display-only rigid rotation levels the carbon midsurface with the grid about that datum; the underlying asset and WR-02 profile data remain unchanged.

A labelled comparison area behind the tail places it beside a static deployed WR-01 copy, with aligned ball-centre origins and a metre ruler. **Compare** frames the two wings; the inspector's **Show** switch hides the comparison area. On the calibrated 75 ft scene grid, the authored carbon blade is **22.5761 m**, versus **12.6087 m** for WR-01. Their displayed size difference is intentional; neither is normalized to the other. The comparison copies do not participate in assembly articulation or collision checks.

WR-02 occupies the third comparison row below WR-01. Its carbon outline and trailing cutout come from the authored skin in the same level reference frame used to display the original. Socket-to-tip span is **25.2244 m**, carbon length **22.6614 m**, and maximum chord approximately **1.1158 m**. The inboard blade tab extends approximately 84.6 mm to the mount back stop; socket-to-tip span is unchanged.

WR-02 uses a **level reference plane with the existing WR-01 aerodynamic camber**: `0.008 × local chord × sin(πu)`, scaled to the new chord. Thickness and vent lip follow the existing section law. The authored blade supplies outline and texture coordinates, not an aerodynamic section or a pitched Y blend. Subdivision is finer at the root shoulder and rounded tip to avoid uneven upper/lower interpolation. A 0.5 mm local minimum half-depth keeps the authored blunt perimeter closed rather than collapsing its side faces. This is a CAD comparison model; simulator math and structural analysis are unchanged.

WR-02 retains the centered fixed root/housing envelope and existing folding pin. Its **entire visible moving mount** is the authored rounded eye, sculpted shoulder, long arm, channels, ribs and fasteners. The WR-01 shoulder overlay is removed; native eye/tongue geometry remains inset as internal reinforcement, not as a substitute exterior. The ball and cowl are unchanged.

`wr02-mount.js` increases the Y depth by expanding the authored blade-thickness band to the full WR-02 wing section. Above and below that band, the original authored offsets are preserved. This restores the raised mount profile and its height above the blade rather than flattening its contours to WR-01 cap heights. The resulting mount assembly’s maximum calibrated Y thickness is approximately **271.8 mm**; the constant-height blade pocket remains **145.9 mm** around the full **141.6 mm** wing section. The back plate and cheeks use one continuous authored mount-body mesh, with its original side faces and texture charts retained across the former opening. The inserted blade intersects this solid seat. Separate cheek pads and segmented infill are removed. The spar side is widened by 25 mm local (35.3 mm calibrated), blended out from the unchanged joint. No extra thickness taper is introduced in the wing or pocket.

The authored moving eye is centered in the fixed root and meets both cheek faces with zero nominal Y gap. The mount uses the purchased mesh directly, including its tongue, bevels and texture charts. The eye receives one affine thickness correction with a smooth transition to the blade-band correction, bounded by the established Y envelope; per-point surface normalization and custom tongue primitives are removed. An exact section at the existing pivot preserves contact during interpolation. A 59.5 mm local-radius bore clears the existing pin/valve; inner valve-eye faces remain at ±0.028 local units. Native reinforcement stays 0.8 mm local inside the outer eye, avoiding a competing surface. Authored X/Z contours, rib/fastener UVs and exterior stand-off are regression checked. Existing pivots and articulation are unchanged. WR-02 tongue and authored mount-body normals are smoothed across duplicated triangle/UV vertices with a 50° crease threshold, retaining sharp edges, geometry and texture seams.

`authored-frame.js` supplies the shared rigid leveling transform; `authored-profile.js` measures real mesh sections. `assembly.js` adds part provenance to its existing material batches without changing source geometry. Both installed wing sets use the clearance-limited stow path; their deployed poses and the standalone WR-01 design are unchanged.

Run `node eight-wing/wr02-check.mjs` to verify scaled WR-01 camber at multiple chord/span positions, authored outline/cutout matching, a closed one-hole skin, retained internal parts, exact ball/cowl attributes, centered root dimensions, authored moving-mount contours/stand-off, pin-bore clearance and continuous mount side faces, and WR-01 isolation.

The wing has **no additional Y taper or reduced-depth root overlap**. Its original WR-01 root offset and thickness law are retained, along with the scaled aerodynamic camber. The mount is sized around the full wing section. The original perimeter rail remains as an inset reinforcement, and the obsolete WR-01 spline overlays remain removed.

WR-02 uses the purchased `int` PBR base-color, normal, roughness and metallic maps. The blade retains the authored per-face UV charts through subdivision, splitting only texture seams afterward. The mount uses its original authored UVs. Our unchanged ball/cowl surfaces receive triangle-wise atlas reprojection from the purchased root, without moving their geometry. Bleed piping, feed galleries and vectoring vents retain their original materials and colors. The checks cover cap clearance, UV ranges, PBR map identity, unchanged ball/cowl triangle positions/normals, and vent/piping colors.

Spar caps, shear webs and feed galleries use the same scaled WR-01 camber as the skin. Spar surfaces remain enclosed by the skin outboard and by the full-depth metal mount at the root overlap, instead of appearing through the exterior as dark patches. The procedural carbon weave and its bump map are absent from WR-02. Ball/cowl geometry, piping colors, and vectoring vent colors remain unchanged.

WR-02 rail cleanup: `wr02-rail.js` rebuilds the retained perimeter reinforcement using every authored spanwise breakpoint, including the terminal bend. The old five-station rail could bridge that bend and widen where the slot closed. The replacement stays at half the authored rail width and 2 mm local depth inside the visible authored perimeter, with end caps before the slot closures. New checks compare rail edges/width along both straight runs and assert the support stays inset between every authored breakpoint. Camber, vents, piping, WR-01 and the reference assembly are unchanged.

The viewer uses a logarithmic depth buffer to separate millimetre-spaced skin and internal structure across the full-airframe camera range. The previous standard depth buffer could make internal surfaces show through as a false woven pattern at a distance, even with the correct authored textures. Material descriptions (e.g. carbon-fiber construction) do not imply a visible weave finish; WR-02 uses only the authored PBR exterior. Camber, geometry and all shadow settings are unchanged by this rendering correction.

The southern WR-02 aircraft shares this corrected wing prototype at all eight original socket centres/cants. Its airframe copy remains on the ground plane; this root correction does not change the native articulation. `compileWing()` detaches per-part metadata from shared geometry userData, so the upper and lower shrouds retain distinct identities without changing the WR-01 source geometry.
