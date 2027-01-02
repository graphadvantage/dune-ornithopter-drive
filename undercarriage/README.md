# Undercarriage manual joint study

Open [localhost:8000/undercarriage/](http://127.0.0.1:8000/undercarriage/) using
the existing local HTTP server. Local licensed assets under `meshes/` are needed.
The page is independent of the flight and eight-wing animation code.

- Full airframe reference, with original materials, is visible by default.
- 90 cataloged rigid components include the previously omitted inner tongues,
  bracket cheeks/back plates and fixed center-rib/guide geometry from `Fuz`.
- 22 sliders control the mirrored pairs, central ramp hinge and tail ramp kick plate. `F-R01 / F-L01`
  are the shared sliding carriage, `02` the inner swivels and `03` the outer
  sleeves. Subsequent front IDs were shifted by two.
- Rotational sliders use degrees; the front carriage slide uses physical metres.
  Mirror signs follow each pair's axial-vector orientation, rather than blindly
  negating every left-side angle.
- Zero is each joint's authored local rest setting. With all sliders at zero,
  joint deltas return to neutral. The corrected fixed spar units use the
  inspected −20° reference alignment described below; a new ground pose has
  not been defined. A child at zero still follows its actual parent.
- Parent motion carries downstream components. Source vertices are unchanged;
  every component is a rigid mesh with a single owner in the manual pose tree.
- Provisional axes and hardware assignments are marked. This is a manual pose
  study, with no automatic closed-linkage or collision solve. Exploratory slider
  ranges are not verified mechanical stops.
- The camera changes only through navigation, explicit Fit/view buttons, or
  assembly selection. Slider movement and Reset do not recenter it.
- Current settings are saved in browser storage. **Copy settings** exports the
  full JSON, including both sides' computed values and mirror signs; the
  read-only textarea lets an assistant read the live pose when asked.

See the [catalog](../eight-wing/catalog/undercarriage.md) and
[measurements/rig metadata](../eight-wing/catalog/undercarriage.json).
Regenerate them with `python3 eight-wing/tools/catalog-undercarriage.py`.

Validation: `node undercarriage/rig-check.mjs` checks the rest pose, paired axis
signs, metric slide propagation, fixed guides, parent pivots, all controls,
rigid component scales, reset and JSON persistence validation.

Authored-zero verification: `node undercarriage/authored-zero-check.mjs` compares
all 12,094 render vertices across 90 rigid components directly to the original OBJ,
then checks every slider's return to zero, mixed-history resets, parent-relative
neutral settings and a fresh reload from saved zeros.

The full-width tail ramp kick plate is **H-02** (violet), with its piano-hinge
axis at the **inboard angular transition**, ahead of the box frame's aft lip.
Positive degrees fold upward. Its 30 original faces are partitioned from
`apparel / 0` into rigid part `41`; source vertices and triangle coverage are
unchanged. H-02 follows H-01, has its own Reset, and is included in saved/copied
JSON. Existing saved poses keep all prior values and default only H-02 to zero.

Anchor-spike control A-R03 / A-L03 shares the exact shaft centers and transverse
axes of A-R01 / A-L01. Both pivot frames are parented to H-01 so moving the
support-leg control cannot move A-03 off the axle. Their angular settings remain
independent; zero still reproduces the authored geometry.

Angular sliders accept 0.05° steps (twice the previous input resolution), with
the requested single-decimal readout retained. Copied/saved JSON keeps the finer
values. The desktop sidebar is wider to provide longer slider tracks.

Choose **Airframe surface → Skinned / Mesh (wireframe)** to change the reference
hull appearance. Moving colored assemblies stay solid. This preference is saved
separately from the pose and does not move the camera.

The grey value box beside each slider is editable and always follows its value.
Click to type an override; the slider, mirrored partner and JSON update together.
Enter commits, Escape restores the value from when editing began, and Up/Down
adjust by the configured increment. Values stay within the slider's range.
Finer typed values retain their precision, including values between normal
slider steps. Invalid drafts revert to the last valid pose value on leaving
the field. Reset still affects only its own pair.

Orbit drags end on release outside the viewport, capture loss, window blur or
page hiding. A missed release also recovers on the next pointer move with no
buttons pressed. The cursor returns from grabbing to grab. Camera damping and
joint poses are unchanged. Run `node undercarriage/orbit-release-check.mjs` for
the shared OrbitControls pointer-lifecycle regression checks.

The old user-supplied landed pose has been discarded. `poses/landed.json` remains
an unused empty metadata placeholder. The active parked baseline is
`poses/zero-base.json`; ramp controls use the independent transition below.
The existing manual H-01/H-02 and anchor controls remain available.

The **two-cutout spars** are `apparel / 3` and `4` (previously called long side
linkages). `rear-spar-units.js` returns each spar and its complete B-01/B-02
rear-gear branch to a fixed airframe unit. Their exact world transforms at the
inspected H-01 = −20° reference are preserved, including every relative gap,
axis and orientation. The existing B-01/B-02 controls still articulate their
respective joints. Rotating the ramp no longer carries these airframe units.
B-R01/B-L01 attach directly to the airframe through a static reference transform;
no B-00 control, extra pivot, connecting link, extension or weld is added. The
original B-01 bearing hardware and downstream B-02 hierarchy are retained and
articulate normally on their existing axes. Only the short rear support spars
(`apparel / 7, 8`) stay fixed to the airframe at their zero alignment, alongside
the fixed two-cutout spars.

`ramp-hull.js` slices the true central hull from source `apparel / 0` and returns
the enclosing flange geometry to the fixed airframe reference group. It keeps
the hull within the inner faces of the two-cutout spars, with 5 mm source-frame
clearance (about 7.05 mm at the scene's physical calibration), then follows the
aft inner lip. Source surface area and interpolated texture coordinates are
preserved; new cut-edge faces are capped. The closed flange alignment uses the
same −20° reference as the fixed spars. The approved ramp-down pose is applied
separately as joint rest offsets.

The kick plate (`apparel / 41`, H-02), tail hook and spike assembly remain with
the moving ramp hull, with all their existing source geometry, joints and
parents. The aft integral mounting structure inside the hull is retained.
Only the new derived render buffers are split; source assets and the production
flight/eight-wing pages are unchanged. The original catalog remains an authored
survey; the active study applies this explicit correction at runtime.

The fixed enclosing flanges share the airframe's original material and the
**Airframe reference / Skinned / Mesh** controls. The component selector calls
the moving central piece **true recessed ramp hull**. Copied JSON includes
`rearSparUnitsFixed` and the corrected B-01 parent identities. Older experimental
poses are not reapplied automatically.

Run `node undercarriage/ramp-check.mjs` for the current surgery checks:
source-face area coverage, UV interpolation, capped finite geometry, clearance
between the spars, exact preservation of all reference transforms, independent
ramp movement and retained kick-plate/hook/spike attachments. The original
`rig-check.mjs` and `authored-zero-check.mjs` continue to verify the untouched
source survey and geometry. This is a scene/mesh ownership correction, not a
manufacturing-ready solid or a collision solution for future landing poses.

The current approved parked zero pose is stored in `poses/zero-base.json`.
The study applies its joint values as rest offsets, so all controls display zero
at that pose. Individual and global Reset return to this reference without
changing the camera. Source geometry, pivot axes, fixed spars and parent chains
are unchanged. Slider ranges shift by the rest offset to preserve the existing
absolute travel range. Copied settings identify `zeroReference: ramp-down-base-3`;
older absolute settings can be converted by `readPose`, but are not automatically
restored over the new default. Run `node undercarriage/zero-base-check.mjs` to
verify the exact pose, resets, independent axes and JSON conversion.

Rear skid leveling refines the zero pose using the existing B-03 through B-06
joint angles, with identical left/right control values. The previous approved
pose remains in `poses/zero-base-before-skid-leveling.json`. Airframe, spar,
B-01/B-02 mounting angles and front/ramp/anchor settings are unchanged. The
primary sole contact faces are leveled against the displayed ground plane;
source mesh asymmetry leaves approximately 0.06° of lateral tilt and under
0.1 mm of ground-height error. Curved skid ends are retained. No source mesh,
pivot axis or new degree of freedom is introduced.

`rear-leg-splay.js` adds one paired control **B-R07 / B-L07 — Main rear leg
splay**, after B-03 and before B-04. Its center is the existing short upper
clevis pin center. This is an additional proposed articulation, with its axis
along the clevis span and perpendicular to the existing transverse pin axis;
it is not another copy of the B-03 fold axis. Positive values spread both rear
legs outward. It carries the main leg, knuckle and skid, leaving the short
clevis, mounts, spars and other assemblies unchanged. The approved zero stance
is preserved exactly. The exploratory range is −90° to +90°, step 0.05°; collision
limits and structural stops are not inferred. Numeric entry, individual Reset,
mirroring and copied JSON work as for existing controls; old poses default the
new control to zero. Run `node undercarriage/rear-leg-splay-check.mjs`.

The latest parked stance comes from `poses/zero-base-request-v3.json` (the exact
user export, relative to base 2). `zero-base-v2.json` preserves that prior
reference; `zero-base-before-skid-leveling-v3.json` records the export converted
to absolute authored angles. `zero-base.json` adds only the symmetric B-03–B-06
leveling corrections and becomes **ramp-down-base-3**. B-07 splay remains at the
requested absolute −20.2° right / +20.2° left, and B-01/B-02 plus all front,
ramp and anchor settings remain unchanged. The study inserts the splay joints
before applying rest offsets, so splay is included correctly in the new zero.
Current sole-pad tilt is 0.02769° left / 0.02497° right; ground errors are
+0.0600 mm / −0.0585 mm. These are geometric contact checks, not a mass or
center-of-gravity analysis. `zero-request-check.mjs` verifies exact export
conversion; `zero-base-check.mjs` verifies the resulting zero and resets.

The kick plate's hinged/top end is narrowed to the true ramp width (0.6797 m),
blending back to its unchanged free edge. `kick-plate.js` derives this from the
same cut-width profile as `ramp-hull.js`. Thickness, hinge location, UVs and
triangle topology are retained; source assets are untouched.

**Raise/lower ramp** now runs a smooth 4.5-second cycle using `ramp.js`.
Raising takes H-01 from 0° to −20°, folding H-02 upward immediately and reaching
130° by H-01=−13°. Lowering holds H-02 at 130° until the ramp returns through
−13°, then unfolds it to zero. The hook, spike and support controls move with
the ramp (A-01 held at 0°, raised A-03=20°, A-04=20°, mirrored left/right), and return
fully to zero on ramp down. These are study poses, not a solved closed linkage.
The rear gear is attached to the airframe; transitions preserve all current
front/rear joint values and never adjust skid positions or the camera. The
Landed pose and Ramp down preset buttons are re-enabled for the current base.
`node undercarriage/ramp-transition-check.mjs` verifies both directions, timing,
independent rear gear, manual values, anchor reset and kick-plate geometry.
