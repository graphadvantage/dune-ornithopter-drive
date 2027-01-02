# Undercarriage manual joint study

Open [localhost:8000/undercarriage/](http://127.0.0.1:8000/undercarriage/) using
the existing local HTTP server. Local licensed assets under `meshes/` are needed.
The page is independent of the flight and eight-wing animation code.

- Full airframe reference, with original materials, is visible by default.
- 90 cataloged rigid components include the previously omitted inner tongues,
  bracket cheeks/back plates and fixed center-rib/guide geometry from `Fuz`.
- 19 sliders control the mirrored pairs, central ramp hinge and tail ramp kick plate. `F-R01 / F-L01`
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

`front-sliding-bars.js` attaches the existing paired mounting bars (`Fuz / 128`
and `129`) to F-R01 / F-L01. Each bracket remains rigid on its bar; both bars
translate aft along the fixed midline chassis element (`Fuz / 130`). The outer
chassis rails and upper central spine (`125–127`) also remain fixed. The same
0–0.5 m paired input carries the complete front branches, with no new slider,
geometry, baseline changes or automatic camera motion. Existing pose values
remain valid. Copied JSON includes `frontMountingBarsSlide`. Run
`node undercarriage/front-sliding-bars-check.mjs` for relative-fit and motion
checks.

`front-diagonal-actuators.js` corrects only the diagonal actuators: F-06 is
parented to the skid (F-05), and F-07 is parented to F-06. The F-R06/F-L06 slider
pivots each rigid actuator about its skid-mounted lower axle. Upper pin hardware
follows the free end; F-R07/F-L07 rotates that hardware locally without moving
the lower attachment. The upper end is unconstrained, with no length change or
automatic linkage solve. Aft braces F-08/F-09 are unchanged. All centers, axes,
mesh buffers, control values and the parked baseline are retained. Run
`node undercarriage/front-diagonal-actuators-check.mjs`.

`front-bracket-lift.js` adds **F-R10 / F-L10 — Front bracket lift** between
F-01 and F-02. It rotates the bracket cheeks/back plate and downstream gear
in place about the transverse horizontal (X) axis through the existing F-01
bracket locator.
Positive values lift both sides; the paired transverse axes use the same
angle on left and right. Range is exploratory
±180°, step 0.05°. The mounting bars retain translation-only ownership at F-01,
so bracket lift does not rotate the bars or the midline chassis. The existing
locator is used; no separately measured bearing or new geometry is invented.

`front-aft-braces.js` anchors F-08 to the front skid F-05 and carries the free
upper-seat locator F-09 under F-08. The existing lower-seat center and provisional
transverse axis are retained. F-08 pivots the brace from the skid; F-09 cannot
pull the lower end away. This corrects the previous upper-parented brace position
(including the old F-09 rest-angle influence on that brace); all other zero
frames and slider values are retained. Both ends are not constrained and no
closed linkage or strut length change is solved. Existing saved settings load
with F-10=0. `front-bracket-lift-check.mjs` verifies lift direction, fixed bars,
brace attachment through mixed inputs, rigid length, reset and JSON migration.

**Stow/Unstow landing gear** loads the supplied flight pose from
`poses/flight.json` and cycles all front **and rear** controls. The parked
endpoint remains the approved zero. Ramp, kick plate and anchors are independent
and retain their current values throughout gear motion; the camera is untouched.
Front stow first zeros any existing bracket lift, then moves the carriage aft to
0.45 m and the inner swivel to −90°, folds the lower gear, and finally lifts the
bracket to 14°. Small final swivel trims align the front link and main strut
with the midline in plan (F-R02 about −92.0271°, F-R03 about 112.4010°). Unstow
zeros lift before moving the carriage forward, then unfolds to the parked zero.
Rear joints interpolate to every supplied flight value and back to parked zero.
Buttons and manual controls are locked during a cycle, and copied settings show
the actual current pose. The exact original supplied flight export is retained.

Alignment is checked using the F-02→F-03 and F-03→F-04 center lines: right-side
cross-track error is below 0.002 mm; mirrored left source geometry retains up to
0.814 mm of cross-track error. The static catalog is not perfectly symmetric.
No measured pivots or axes are rewritten to hide that discrepancy. A full 3D
alignment would change bracket lift to about −4.74° and increase the front gear's
vertical envelope from roughly 0.84 m to 1.57 m, so the requested 14° lift is kept.

`front-strut-slides.js` constrains the diagonal-actuator and aft-brace upper
pins to hidden paths inside the main strut. The diagonal rail starts in the
lower third of the casing; the aft brace has a separate rail curving upward
toward the strut root. There is no visible rail mesh. Both lower attachments
remain fixed to their skid pivots, and the upper pin heads follow the strut's
orientation so they stay enclosed. The aft brace retains its original length.
The diagonal actuator telescopes its shaft by up to approximately 144 mm during
the supplied stow/unstow cycle; its pin heads and shaft cross-section are not
scaled. Only derived render buffers change; the source asset is untouched.
The constrained F-06/F-08 angles have no separate panel inputs. Saved pose
values, other joints, rear motion, ramp and camera settings are retained.
`front-strut-slides-check.mjs` samples both full transitions and checks enclosure,
connected endpoints, rigid aft-brace length, continuity and source preservation.
The earlier approximate `front-actuator-guides.js` fit remains only for legacy
pose compatibility; it does not control the active internal sliding paths.

Rear gear uses the prior simultaneous eased interpolation: every rear joint
moves from its current setting to the flight or parked endpoint over the full
cycle. The experimental drop-then-splay clearance phase has been removed.
Front sequencing, endpoints, ramp independence and camera behavior are unchanged.

The supplied **cargo-drop pose** is archived verbatim in `poses/cargo-drop.json`,
relative to `ramp-down-base-3`. Landing gear remains stowed, with H-01/H-02 at
0° (ramp and kick plate down), A-01/A-04 at 0° and A-03 at 20°, exactly as
provided. It is a separate named pose; it does not replace the parked zero or
flight export, or change the existing transition paths. Validate with
`node undercarriage/cargo-drop-check.mjs`.

**Cargo drop/close** now toggles a smooth transition to the supplied cargo-drop
pose and back to the closed flight ramp settings. If the landing gear is not
fully stowed, it runs the existing complete front/rear stow sequence first.
Ramp movement then lasts 4.5 seconds, with the kick plate held folded until
H-01 reaches −13° on opening, and folded to 130° by −13° on closing. The tail
hook stays at zero. Cargo A-03 stays at the supplied 20°; A-04 follows the
supplied open/closed settings. Gear remains stowed during ramp motion, and the
camera is unchanged. All motion buttons share the animation lock. Validate
with `node undercarriage/cargo-transition-check.mjs` (exact cargo endpoint,
closed endpoint, gear-first preparation and hook/kick-plate sequencing).

The cut ramp hull renders front faces only, matching the authored airframe's
surface convention. Opposing cut caps coincide at closure and no longer render
both front and back faces into the same depth. Fixed enclosing flanges use a
cloned, front-sided material with a small polygon depth bias to stabilize seams
against the surrounding airframe. Geometry, UVs, collision clearances and all
joint motions remain unchanged; the shared airframe material is not mutated.

The ramp's exposed aft end now has a closing face following its six-edge
contour, built as two bands (four triangles) so the existing bend and taper
are retained. It belongs only to the moving ramp and closes the opening left
at the kick-plate partition; the kick plate and source mesh remain untouched.
The geometry check verifies every aft-end edge is paired, with no open end
edges or duplicate cap faces.

The standalone viewport now uses logarithmic depth to improve close-surface
precision across its zoom range. Rejoined flanges retain their localized
polygon bias, with an equivalent small fragment-depth bias for logarithmic
rendering. This prevents the surrounding authored airframe from competing
with the rejoined flange surfaces. Shader compilation and the capped ramp
were checked in the browser; saved joint settings and all motion are retained.

The panel omits unused element inputs: upper-fastener spin F-R07/F-L07 and
locator-only aft-brace upper seat F-R09/F-L09. `element-inputs.js` determines
which controls affect structural mesh components, including parent joints such
as rear splay that own no mesh directly. The panel shows 19 paired/central
controls; the rig retains all 23 controls internally for saved poses, animation
and compatibility. Constraint-driven F-R06/F-L06 and F-R08/F-L08 angles are
also hidden. Joint markers and reference geometry remain available.
