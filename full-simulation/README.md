# Full simulation

Open [the full aircraft page](http://127.0.0.1:8000/full-simulation/) using the
existing project-root Python server on port 8000. No build step is needed.

One 22.86 m airframe carries eight copies of the finished WR-02, seated at the
same fitted socket centres and resting cants as `/eight-wing/`. The authored
PBR textures, folding joints, mounts, camber, piping and vectoring vents remain.
There are no separate comparison aircraft or drive-roller mechanisms.

The page imports the existing transition modules directly:

- Wing stow uses `eight-wing/assembly.js` and `stow-path.js`: aft joints fold,
  aft balls settle, forward joints fold, then forward balls settle. Unstow
  reverses that ordering. A 0.6 s leveling/resume blend surrounds the original
  3 s progress sweep; no camera operations occur during either transition.
  **Dive/glide**, directly above wing stow, uses the same ordered path with
  each folding joint limited to 75°; full stow remains exactly 90°. The modes
  are mutually exclusive. Turning either off unfolds and resumes hover.
  Switching directly between them eases the joint limit and Dive/glide alignment.
  Only the upper aft pair receives a small, mirrored ball rotation (about 5.6°)
  to make its spans parallel to the lower forward pair. This is incorporated directly into
  its original aft settling stage, preserves the seated ball centres and 75° joints,
  and fades out before full 90° stow. The upper aft pair reaches its approved
  final pose before the forward pairs operate, with no later alignment adjustment.
  Other wing pairs are unchanged. Tail pitch and yaw stay enabled in Dive/glide, including
  the transition into that mode; the existing full-stow locks are unchanged.
- Landing gear uses the approved zero and flight JSON, the same joint hierarchy,
  sliding bars, bracket lift and captured upper-pin paths as `/undercarriage/`.
  Its original staging, rear-leg timing and computed plan alignment are intact.
- Ramp uses the existing independent ramp motion, including the kick-plate
  threshold, anchor movement and zero tail-hook angle.
- Cargo uses the existing cargo transition, stowing gear first where required.
  The ramp hull partition, fixed enclosing flanges, narrowed kick plate, end cap
  and logarithmic-depth seam fix are retained. Original static gear meshes are
  replaced, not left beneath their moving copies.

The jet simulator supplies `solveJetWing` and `sampleJetWing` without changes.
The new panel carries its pilot controls, automatic/manual frequency, tip-speed
limit and tooltip, tail controls, balance-flex switch, exhaust toggle, metrics,
colored traces, purple balance rings, and vent/tail exhaust diagrams. Actual
WR-02 nozzle triangles are separated into their two existing pivot frames, so
the vents themselves rotate along with their streamlines. All eight wings share
one phase and are mirrored by the original socket wrappers.

WR-02 is longer than the jet simulator's 10 m reference wing. The visual adapter
reduces stroke/sweep angles to retain the reference tip excursion, and maps its
reference deflection over WR-02's span. The displayed instantaneous tip airspeed
is differentiated from this actual displayed tip motion. **Force, load, torque
and flight-speed analysis still use the unchanged eight-wing/10 m jet reference
model**, including its 8,500 kg craft assumption. The panel identifies that basis.
These numbers are a benchmark for the next full-scale analysis, not a validated
structural or power calculation for the 25.2244 m WR-02. Engines remain assumed
to supply demanded thrust; shaft power and fuel burn are not solved. Tail jet pitch
and yaw inputs specify exhaust-vector deflection, limited to ±20° per axis,
not aircraft attitude angles. They produce turning moments; aircraft attitude/translation are
not integrated, and takeoff/ground contact are not simulated.

OrbitControls supports orbit, zoom and right-drag/Shift-drag pan. Fit and camera
presets frame the assembly and complete wingtip sweeps, excluding exhaust.
Solver updates, transitions and resize do not recenter or reset manual pan.
The viewport alone can enter fullscreen, including an iOS browser-area fallback.
Portrait mobile keeps viewport and metrics fixed above the scrolling controls;
landscape mobile uses a narrower sidebar. Settings are independent of the source
CAD pages; existing pose/override local storage is neither read nor overwritten.

Run `node full-simulation/check.mjs` to compare gear/ramp/cargo frames against
the original rig, verify every stow pose, eight mirrored wing motions, sixteen
vents, finite directional samples, calibration and unchanged source mesh data.
Run `node --test tests/jet-wing.test.mjs` for the unchanged jet reference model.
The licensed local assets in `meshes/` are used in place, not copied or tracked.

Run `node full-simulation/wing-fold-check.mjs` to verify the 75° limit on all
eight joints, upper-aft/lower-forward parallel spans, seated ball centres,
unchanged other pairs and exact original 90° transforms.

Tail thrust vectoring is visible on the aircraft itself: six staggered streams
leave the two measured aft outlet faces. They share the wingtip exhaust's
orange-to-blue fading ribbons and moving dash timing. Pitch/yaw direction comes
directly from the existing tail-force output, with the exhaust pointing opposite
the force on the aircraft. Show exhaust hides both wingtip and tail traces;
pause freezes them in the deployed mode, and tail exhaust continues during wing
folding/dive/stow. Tail effects are excluded from camera framing. No tail mesh,
flight-force calculation, wing kinematic or hardware transition is changed.
Run `node full-simulation/tail-exhaust-check.mjs` to check mirrored starts,
attachment, force-opposed pitch/yaw direction, animation and exhaust visibility.

**Total thrust vector** optionally overlays an independent 3D inset with an
amber direction arrow, XYZ axes, resultant magnitude and signed components in
kg. It tracks the main viewing angle but occupies its own scene, so it cannot
intersect the aircraft, change framing or alter camera/kinematics. It is off by
default. The normalized arrow depicts direction; the numeric readout gives force.
The underlying resultant sums cycle-averaged body-jet, active wingtip-jet and tail-jet forces
from the existing solver, rather than adding engine magnitudes as scalars.
The displayed arrow and signed components use the project's reaction-on-air
convention: equal and opposite to this aircraft-side thrust resultant, not the
aircraft velocity direction. The scalar magnitude is unchanged.
Closed wingtip jets are excluded. Aerodynamic wing lift, drag and gravity are
separate forces and are not included in this jet-thrust resultant; it is not a
net-acceleration vector. It retains the existing 10 m reference analysis basis.
Run `node full-simulation/thrust-vector-check.mjs` for component sums, directional
signs, hover support, closed vents, tail vectoring and solver immutability.

Body-jet traces now leave the paired underslung nacelle vents shown in the
user's close-up. `body-exhaust.js` surveys the existing Fuz components beginning
at source vertices 9423/9615 and uses their aft outlet faces. The traces are
fixed straight aft (+Z in aircraft coordinates), not parallel to the rising
boom and not steered by pitch/yaw. They share the tail/wingtip exhaust styling,
Show exhaust switch and animation clock, with length/opacity driven by existing
body-jet magnitude. No nacelle geometry or articulation changes. This is a
nozzle-visualization addition: the reference solver's tilting-body-jet assumption
and its thrust-vector analysis remain unchanged pending the WR-02 flight model.
Run `node full-simulation/body-exhaust-check.mjs` for attachment, fixed aft
direction at all reference tilts, magnitude scaling, animation and visibility.

The page now starts in the approved flight pose: landing gear stowed, ramp
raised (including its folded kick plate), with wings deployed and flapping.
Startup applies the existing gear motion's saved stowed pose directly; all
subsequent gear/ramp/cargo transitions are unchanged. The grid keeps the original
parked ground height. Body nacelle stream origins have the same mirrored
three-level staggering as the tail streams, in addition to staggered dash phases;
their directions remain fixed straight aft.

The default flying pose now raises only the lower forward pair by **13.0455°**,
matching the upper pairs' **13.0939°** angular separation. `flying-pose.js`
derives this from the existing socket frames; socket cants and ball centres
remain fixed. The same baseline rotates that pair's flapping sweep, trace and
marker, while exhaust and flex inherit the wing frame as before. Leveling before
folding retains the raised baseline. Forward joints fold from that pose, then
the forward balls settle directly to their existing Dive/glide or full-stow
endpoints; unstow reverses the path and resumes flapping from the raised pose.
The upper aft Dive/glide alignment and original folded endpoints are retained.
Camera framing uses the rotated trace bounds; no transition recenters the camera.
Run `node full-simulation/flying-stagger-check.mjs` to verify equal upper/lower
separation, mirrored poses, seated centres and raised folding/return boundaries.
The existing flight reference force/velocity solver is unchanged.

Toggle rows use an empty 32 px middle column, including the Wingtip traces/Grid
row. Tail jet deflection controls now range from −20° to +20°. Full Simulation
passes that stop to the shared solver, so force/moment calculations and 3D tail
exhaust respect the same ±20° limit. The original
jet-wing page retains its 30° default through the optional solver parameter.
The rear-nozzle diagram's view box includes the complete 20° exhaust sweep.
