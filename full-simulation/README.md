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
to supply demanded thrust; shaft power and fuel burn are not solved. Tail pitch
and yaw display moments and exhaust direction; aircraft attitude/translation are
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
