# Dune Ornithopter Drive — 3-DOF Spherical Friction Wing Actuator

An interactive 3D concept model of a three-wheel friction-driven spherical wing root, inspired by the insect-like ornithopters of *Dune*. Explore figure-8 flapping, automatic feathering, variable wing length, and semi-rigid wing deflection in a browser.

The app is a single HTML file with no build step. It combines a CAD-style assembly view with simplified kinematics and force estimates; it is an exploratory visualization rather than a validated flight or structural simulator.

<img src="screenshot.png" width="830" alt="ornithropter drive simulator" />

[Open the live demo](https://graphadvantage.github.io/dune-ornithopter-drive/)



## Literary & Cinematic Inspiration

- **Frank Herbert's *Dune* (1965):** Ornithopters (*'thopters*) are agile, insect-like craft that *"hum softly on standby like a somnolent insect."* Their articulated wings carry them through the skies of Arrakis, then fold against the hull—*"snicked in to beetle stubs"*—for a dive. That combination of flapping flight, variable wing attitude, and compact machinery is the starting point for this project.
- **Denis Villeneuve's *Dune* (2021) & *Dune: Part Two* (2024):** The films give the concept its dragonfly-like silhouette: rapidly beating blades, hovering, sudden dashes, and dramatic wing-folding dives. This model explores a small piece of that cinematic machinery: how a spherical friction drive might produce a wing's figure-8 motion and feathering. Watch: [Dune Ornithopters](https://packaged-media.redd.it/odl7430rwwu71/pb/m2-res_518p.mp4?m=DASHPlaylist.mpd&var=sgpssan&v=1&e=1798671600&s=4266c1f6fe74a6d9173247ff3a626b7519ceddc4).

The spice must flow.

## Run locally

Open [index.html](index.html) in a browser with WebGL support. Alternatively, run this command from the repository directory:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open [the local app](http://127.0.0.1:8000/).

An internet connection is required: the HTML imports React, Three.js, UI components, and fonts from external hosts. The app requires no package installation; Python is only needed for the optional local server.

## Controls and navigation

On desktop, controls appear in a right sidebar. On smaller portrait screens, the viewport and the single row of four telemetry metrics stay visible while the compact controls panel scrolls beneath them. Short landscape phones use a split view, with the simulation and metrics on the left and scrolling controls on the right. Slider values stay beside their tracks. Swipe vertically over the panel to scroll, or drag a slider horizontally to adjust it.

| Control | Range or options | Default | Behavior |
| --- | --- | --- | --- |
| Forward / Reverse | −1 to +1 pilot demand | 0 | Share of the fastest balanced flight available in that direction, negative for reverse. The value slot displays the computed speed over ground in m/s. |
| Climb / Descend | −1 to +1 pilot demand | 0 | Share of the fastest balanced climb or descent, negative for descent. The value slot displays the computed rate in m/s. |
| Flap frequency | 0–60 Hz | Automatic (0.5 Hz and up) | The slider tracks the computed operating rate. Moving it manually fixes the frequency, bypasses the tip-speed limit, and lets sweep size carry the load instead: higher frequency means a smaller sweep. Editing a pilot input, wing length, or tip limit restores automatic control. Playback retains its original slow-motion timing formula. |
| Wing length | 1–10 m | 1 m | Physical length of one wing, measured from its root attachment to its tip. The main chord stays 0.40 m; the outer 15% tapers to 0.20 m. Longer wings use a smaller stroke angle, because tip travel is limited in metres. The vehicle's weight scales with wing area. |
| Wing tip speed limit | 0–340 m/s | 340 m/s | Automatic control stays inside this limit over the full cycle. Low limits support less weight, shown in the viewport. Zero stops automatic flapping. The information tooltip reads “speeds > 340 m/s are supersonic”. Thrust is an uncapped output. |
| CAD view | Assembly, Cutaway, Top gimbal | Assembly | Changes the camera preset; Cutaway makes selected assembly and wing materials translucent. |
| Show airflow | On / off | On | Shows or hides the transparent airflow surface and its velocity legend. Its preference is retained while stowed. |
| Stow wing / Unstow wing | On / off | Off | Folds to 85° aft with the wing above the spar, retaining wing length. Shares the airflow row with a separating empty column. |
| Play / Pause | Viewport button | Autoplay on | Starts or pauses the animated wing cycle. |
| Fullscreen | Button to the right of Play / Pause | Off | Expands only the simulation viewport; the icon changes to collapse it back to normal. |

Both directional sliders have a center detent and a **Hover** button that returns that input to zero. Full hover requires both inputs to be zero. Feather pitch is automatic and has no separate slider.

Playback starts automatically. Play / Pause remains available in both normal and fullscreen views and is disabled while stowing or stowed.

Stow and unstow each take three seconds with smooth easing. Stow first feathers the wing upward for one second, then folds the spar along a meridian for two seconds; unstow reverses that sequence before hover motion resumes. There is no new hinge. The original carriage, spring, housing-indicator, and wheel-spin code follows the selected pose without modification. Flight controls are disabled during the fold and while stowed. Unstow centers both pilot inputs and clears the manual frequency override; wing length, tip limit, and airflow preference are retained.

The camera angle, manual pan, and zoom at either toggle click remain unchanged throughout the transition and afterward. Manual camera gestures remain available. An explicit flight-control edit or camera preset can resume normal automatic framing; background solver results do not recenter the held view.

### Pilot controls and computed flight outputs

The vehicle has **eight wings, 5,500 kg empty and 8,500 kg at maximum takeoff weight** (`vehicleModel`), the upper end of a six-to-eight-seat craft between a UH-1Y and a UH-60. The controller designs for takeoff weight. Shorter wings carry proportionally less, by area, standing for a smaller vehicle with smaller jets. In every steady flight condition the wings and jets together must equal that weight plus the resistance of moving through the air. Resistance uses the legacy empirical curve at its fixed 8 Hz reference, so raising flap frequency does not raise it.

**Tilting turbine jets give 3,600 kg of continuous thrust.** The size is an assumption, not a value from the books or films; fuel use is not modeled. They run at full thrust, straight up in hover, climb and descent. As speed builds they tilt toward the direction of flight to cancel up to 80% of drag, easing into a 70° limit so they always keep some lift. The wings overcome the rest. Top level speed uses about 37° on a 10 m wing.

Each 10 m wing then carries about 610 kg in hover and 700 kg at top level speed. Two trims satisfy the two wing balances. Stroke strength (flap frequency, or sweep size when frequency is fixed manually) sets the size of the force; blade angle splits it between lift and thrust. The controller finds the fastest flight in the requested direction that balances inside the tip-speed limit, and the sliders choose a share of that speed, so speed grows smoothly from hover. Power is an output: as for helicopters, it dips at moderate speed and rises steeply near top speed. Shallow dives are faster than level flight. Steeper ones are limited to the speed where the wings slow to 0.5 Hz, because the model has no air brakes or gliding wing.

A rigid-wing search finds each balance, then the coupled elastic model corrects it to within 0.5% using 128 phase samples. Peak tip speed is checked at 1,024 phases with a 2% margin. If the tip-speed limit is too low to hover at takeoff weight, the controller carries the weight it can, keeping a reserve for maneuvering that grows to 30% as the limit drops. A manual frequency too slow to lift the vehicle does the same. The viewport shows **Weight supported**, in red below 100%. That share includes the jets, so it reads 42% with the wings stopped.

The solver runs in a separate worker that carries its own small math helpers instead of importing Three.js, so it also works from `file://`. It precomputes forward, climb, and descent limits in the background. Reverse mirrors forward. Speed limits, supported weight, and the last 32 completed input settings are cached in localStorage under a signature derived from the model code and geometry. Revisited settings return immediately by lookup, including after a reload; new slider positions reuse the direction's top speed. Model changes invalidate the cache. Missing, corrupt, or unavailable storage falls back to computation. Where workers are unavailable, a cancelable fallback yields between short numerical chunks; the animation loop never runs a flight-solver search.

The speed readouts remain heuristic, no-wind equilibrium estimates, not a simulated aircraft trajectory. Every wing is treated alike: interference between wings, body pitch, and stability are not modeled, and the drag curve and motor rating are not calibrated.

- **Fullscreen:** use the standard expand/collapse icons beside Play / Pause. The control panel stays outside fullscreen. Where native fullscreen is unavailable, the viewport fills the browser window instead; use the collapse button or Escape to return.
- **Orbit:** left-drag with a mouse or drag with one finger.
- **Pan:** Shift + left-drag or right-drag with a mouse; move two fingers together on touchscreens.
- **Zoom:** scroll with a mouse or trackpad, middle-drag, or pinch with two fingers.
- **Centering:** the camera frames the complete swept assembly, wing, and wingtip trace while preserving your manual pan offset and relative zoom. Centering waits for 300 ms of quiet after control changes and after a changed final solver result. Unchanged results and animation phases do not trigger new centering. Automatic tracking pauses during a gesture. The airflow surface is excluded from both centering and automatic zoom, so it may extend beyond the viewport. Zoom out manually to inspect more of the wake.
- **Camera presets:** selecting a CAD view resets pan, orbit, and zoom to that preset.
- **Source code:** the centered GitHub icon at the bottom of the controls opens this repository in a new tab. It sits at the bottom of the desktop sidebar and follows the controls as a scrollable row on mobile.

Navigation uses Three.js r161 OrbitControls with damping. Its MIT-licensed source is included in the HTML alongside the matching Three.js import, keeping the app's single-file workflow.

### Jet-wing mode

**Flight mode → Jet wing** replaces fast flapping with jet lift, blown wings and slow flapping, using the 10 m wing from [`wing-root`](wing-root/README.md) with its real mass, stiffness and load limit. Two turbofans are assumed to supply whatever thrust is needed.

- **Hover:** tilting body jets carry most of the weight and the tip vents the rest. The vents give at most 275 kg per wing.
- **Cruise:** from about 62 m/s the blown wings carry all of it. Forward speed is capped at 120 m/s, reverse at 20 m/s and climb or descent at 10 m/s, because flutter is not modeled.
- **Balanced flex:** the vents turn through the stroke, exhaust up at the top and down at the bottom, to cancel the bending that flapping causes. The purple ring marks where that bending is zero, about 5 m out. Automatic flapping runs as fast as the vents can fully balance: about 0.6 Hz in hover and 1.7 Hz in cruise. Turn off **Balance flex** to compare.
- **Tail nozzle:** a 400 kg jet on a 7 m boom turns up to 30° for pitch and yaw. The model reports its turning moments; it does not rotate the craft.
- **Streamlines** show the direction and strength of the vent exhaust. The panel shows a section through a vent and the tail nozzle from the side and above.

Flapping runs in real time here. **Blade load** is the highest bending in the cycle against the spar's assumed repeated-bending limit; above 100% the blade would not last. Forces are quasi-steady. Jet sizes, drag, blown lift (coefficient 1.4) and the 7 m hover stroke are design assumptions. Blade twist, edgewise loads, flutter and fuel use are not modeled.

The flight model is `wing-root/jet-wing.js`. The page holds a generated copy: run `node wing-root/embed.mjs` after editing it or `structure.js`.

## Reading the visualization

### Wingtip trace and marker

The closed figure-8 trace is colored by estimated stroke contribution:

| Color | Meaning |
| --- | --- |
| Green | Power: the blade helps carry the vehicle's weight and overcome drag. |
| Yellow | Recovery: nearly unloaded, under 12% of the cycle's peak force. |
| Red | Braking: the blade works against the required force. |

The reference is the total force the wing must supply: up against its share of the weight, plus forward against drag, less what the jets provide. It is not the net-thrust arrow, which shows only the increment beyond hover. Measured against direction of travel alone, a descending aircraft would show its whole lifting stroke as braking. A balanced automatic setting normally shows no red.

The classification includes the local aeroelastic bend, sweep slope, and twist at a representative span station (72% of wing span). Automatic feathering uses that same section and local airflow: recovery targets zero AoA, with the spar leading and the wing trailing. Powered AoA is weighted toward useful reaction; excessive pitch is reduced when it would brake instead of helping the requested direction. Reverse flight mirrors the sweep and turns the blade around. Near stroke reversals, nearly spanwise flow can make the target AoA unattainable by pitch alone; the blade keeps its leading edge upstream.

Colors are recalculated when flight settings change, rather than assigned to fixed halves of the cycle. Both lobes can contain useful power portions; their colors reflect estimated force rather than an assumption that one entire lobe is power and the other recovery.

The wingtip marker matches the trace color at its current phase, including the interpolated color transitions. The trace stays approximately 2.25 CSS pixels wide on desktop and 3 pixels on phones. The marker has an enlarged base size and a minimum screen size to remain visible when zoomed out.

### Airflow surface

A transparent, animated surface spans the wing's outer region and extends into the wake. Its shape reflects the modeled relative flow, wing motion, induced flow, and tip-vortex effects. Wake length is set in display units from wing size, with modest bounded changes for speed and frequency. Velocity determines flow direction and color instead of multiplying the mesh's extent. Tip-vortex strength blends smoothly across the outer span.

The field uses the same physical spar velocities as the kinematics model, rather than differences between playback frames. Pausing, frame rate, and changing slider settings therefore do not introduce artificial velocity spikes. The airflow remains excluded from camera centering and framing; it can extend beyond the viewport, and manual zoom remains available.

The **blue → violet → hot-pink** scale is ranged internally across the current surface: blue marks its slowest estimated flow and hot pink its fastest. It shows relative variation within that frame, so the same color does not imply the same absolute speed at different settings or phases. A uniform field stays blue.

This surface is procedurally generated; the app does not solve a fluid-dynamics field.

### Force convention and telemetry

The **Net thrust** readout is the estimated directional increment relative to neutral hover. Hover therefore reads **0.0 kg** and hides the arrow while the wing continues to generate modeled supporting lift and root loads. The figure is the vehicle's total drag per wing, including the part the jets overcome.

The arrow represents the **reaction force imparted to the air**, opposite the computed flight velocity. The equal and opposite force acts on the wing. Forward flight maps to world −Z and climb to world +Y; the arrow uses the opposite vector, including for diagonal flight.

The viewport shows **Jet lift** (the upward part of the thrust), **Jet tilt** (0° is straight up, positive forward), **Weight supported**, **Wing tip speed** and **Wing root load** at the lower left; the relative-airflow legend remains at the lower right. Values use bold black text. Wing tip speed turns bold red strictly above **340 m/s**. It is the instantaneous air-relative speed of the wingtip marker, including configured forward/climb velocity and elastic motion, expressed at the physical flap frequency. Pausing freezes inspection of that operating phase; the slow visualization playback does not reduce the reported physical speed. The separate automatic tip-speed control checks the peak over the entire cycle; manual frequency override bypasses that limit.

The viewport and telemetry panel also show instantaneous **Wing root load**, **Stroke angle**, **Feather pitch**, and an **Indexed roller** indicator. The roller indicator identifies the pod with the greatest modeled drive authority. Force labels use estimated kilogram-force equivalents, displayed as `kg` with one decimal place. Internal calculations remain in grams; this formatting does not change force or load calculations.

### Sphere orientation rings

Three perpendicular rings rotate with the sphere. Each color identifies the axis perpendicular to its plane:

| Axis | Color |
| --- | --- |
| X | Red |
| Y | Green |
| Z | Blue |

The sphere is displayed without the socket collar from the earlier concept model.

## Mechanical concept and model scope

The design aims to produce flap, sweep, and feathering motion at a spherical wing root with few intermediate linkages:

- **Three friction-roller pods** surround the sphere at 120° intervals with angled wheel axes. The sphere carries the wing spar directly.
- **Figure-8 motion** combines a flapping component with a sweep component at twice its frequency. Automatic pitch varies between powered and feathered portions of the stroke, including reverse-flow and descent behavior.
- **Travel limited in metres:** the wingtip moves about 7 m in hover, tightening toward 4.5 m in fast forward or reverse flight. More speed therefore comes from flap frequency.
- **Trimmed blade angle:** about 49° in hover and 18° at top level speed on a 10 m wing, steepest in descent. The controller solves for it rather than following a preset curve. The blade eases in as the airflow becomes able to lift. The air drawn through the stroke is assumed to be at least 30% of peak stroke speed; that share is tuned so the blade turns over gradually at stroke reversal, not measured.
- **Carbon wing mass** is built up from the drawn planform and spar: a tapered tube with an assumed 6 mm wall, two 1.2 mm skins, a foam core, ribs and a 10% joint allowance. That gives about 3.7 kg at 1 m and 35 kg at 10 m. Swing energy counts against actuator power, assuming an elastic root returns 95% of it. The assumptions are in `wingMassModel`; the model does not check whether the wing survives its loads.
- **Leaning stroke:** near hover the stroke moves down and forward by about 44°, producing lift without pushing the vehicle. It stands nearly upright by 20 m/s, as in birds. The 2:1 Lissajous phase relationship is the same at every setting; its fore-aft width narrows from 27% to 12% of the stroke. Reverse flight mirrors the shape; crossing hover swings the wing to the mirrored pose over 0.45 s.
- **Power/recovery timing** changes traversal speed along that same spatial curve: the powered half takes about 57% of a cycle and unloaded recovery about 43%. The full-cycle frequency stays at the computed operating frequency or the manual override. The phase mapping is smooth, and velocity estimates include its changing rate. The downstroke is always the powered half, including in descent.
- **Spring-backed voice-coil carriages** illustrate normal-force control and roller lift-off. The hardware concept uses spring preload for baseline grip and added coil force for higher loads.
- **A relatively stiff carbon-fiber concept wing** has a coupled bending/twist response and a smaller in-plane bending mode. Deflections come from a mass–stiffness–damping model driven by nominal aerodynamic pressure, spar acceleration, and feathering acceleration. Bending induces passive twist; inertia and prior loading still matter during feathered recovery. The underlying Lissajous spar motion stays prescribed.

The structural model solves `M q̈ + C q̇ + K q = load`, with symmetric bending/twist coupling and positive stiffness and damping. It uses an implicit Newmark integrator and retains displacement, velocity, and acceleration through ten preceding cycles before caching the settled response. Smooth periodic interpolation supplies the same deformation to the rendered wing, feathering calculation, airflow geometry, trace, and framing queries. Playback speed, pause, and query order do not advance a separate structural state.

The intended behavior is modest composite flex, not fabric-like flapping. Regression checks across sampled 2–30 Hz, 1–10 m wing length, flight directions, and force limits verify bending below 3% of span, in-plane flex below 1%, and elastic twist below 4°. These are observed bounds in the test grid, not hard clamps or structural strength limits. Root feathering can rotate much farther than the small elastic twist.

Mass, stiffness, damping, span scaling, and load gains are relative concept parameters, not measured carbon-fiber laminate properties. Loads are linearized about the nominal rigid motion; the model does not solve a fully coupled fluid–structure field. Changing settings selects a newly settled periodic cycle, so startup and between-setting structural transients are not simulated.

The research informs behavior rather than supplying a direct calibration:

- [Tobalske et al., *Three-dimensional kinematics of hummingbird flight* (2007)](https://pubmed.ncbi.nlm.nih.gov/17575042/) motivates smooth changes in kinematics, local-relative-flow AoA, and distinguishing aerodynamic support from stroke direction. Our feathered recovery and 57/43 timing remain design assumptions, rather than measured hummingbird behavior.
- [Sivasankaran et al., *An experimental study of elastic properties of dragonfly-like flapping wings* (2017)](https://doi.org/10.1016/j.cja.2017.02.011) motivates directional stiffness, coupled bending/twist, and structural response around reversal. Its insect/plastic-wing measurements are not substituted for carbon-fiber material properties.

Sphere orientation is prescribed by the kinematics; roller spin and engagement are derived from the sphere's surface motion. The app does not solve motor torque, frictional contact, or slip dynamics. Dynamic clamping and Hall-sensor feedback remain hardware/control design goals, rather than implemented closed-loop systems.

**Optional wear-management idea:** periodically unload and re-index each roller to a different angular position so repeated strokes use different parts of its circumference, distributing wear more evenly. This is an interesting refinement, not a requirement of the drive concept; the app does not implement a periodic re-indexing schedule.

Wing length now has a physical calibration: 3.25 scene units represent one metre. This preserves the existing rendered proportions and camera behavior while expressing spar velocities in metres per second and structural excitation in consistent physical length units. The illustrated pivot-to-attachment offset is about 0.40 m on this scale; the length slider measures the wing beyond that attachment.

The blade-like wing has a 0.40 m main chord, a short root transition, and a linear taper to 0.20 m chord over the final 15% of the span. The root transition widens from 0.08 m to 0.40 m over 0.12 m. Main and tip widths stay fixed as length changes; only the span and the length of its outer 15% taper change. Mesh stations explicitly include both transitions, so the taper does not disappear or stretch incorrectly at long spans. Ribs match the main chord, and the light-blue upper surface and original blue underside remain attached to the wing through pitch and elastic deformation.

The projected area is approximately 0.366 m² at 1 m length and 3.83 m² at 10 m length. The legacy empirical force curve scales with this actual planform area, including both transitions, instead of length alone. The pilot controller uses that curve at 8 Hz as its resistance reference. The legacy empirical coefficients use the previous 1 m tapered-wing area (approximately 0.18968 m²) as a normalization baseline, so widening the blade increases the estimate. This baseline is not a measured aerodynamic calibration. Flight-speed and frequency coefficients remain empirical; the calculation does not integrate airfoil lift/drag or validate achievable flight thrust.

At 50 m/s forward, 10 m/s climb, 30 Hz, and 10 m wing length, the legacy area-scaled empirical force formula estimates approximately 188.0 kg; this is a formula reference, rather than a prediction of the controller’s solved output. The app does not model compressibility, dynamic stall, or structural failure.

The force and load calculations remain heuristic. Thrust is an output, and root load combines the modeled blade force with the legacy inertial term. Neither readout is a structural breaking-load prediction; in particular, the inertial share of root load is a legacy estimate far below what the modeled wing mass implies. Deflections, force magnitudes, and trace classifications are not calibrated against a physical prototype.

## Project files and checks

```text
dune-ornithopter-drive/
├── index.html                      # App, rendering, controls, and model
├── README.md                       # Current usage and model documentation
├── context.md                      # Earlier design-session transcript
└── tests/
    ├── airflow-mesh.test.mjs        # Bounded geometry, stable sampling, smooth tips
    ├── aeroelastic-dynamics.test.mjs # Coupling, stiffness, damping, history, bounds
    ├── camera-navigation.test.mjs   # Persistent pan, relative zoom, presets, cleanup
    ├── framing-debounce.test.mjs    # Quiet-period centering and unchanged-result stability
    ├── pilot-cache.test.mjs         # Persistent lookups, model invalidation, storage fallback
    ├── gait-limits.test.mjs         # Compact fast flight, blade angle, wing mass and inertia
    ├── pilot-math.test.mjs          # Import-free worker math, finite stopped-wing pose
    ├── pilot-search.test.mjs        # Dense tip-speed checks, smooth blade motion, bounded cache
    ├── force-direction.test.mjs     # Unchanged legacy model checks
    ├── pilot-controls.test.mjs      # Pilot inputs, output readouts, override, tooltip, stow UI
    ├── jet-wing.test.mjs            # Jet-wing force balance, vents, tail, embedded copy
    ├── pilot-flight.test.mjs        # Weight, drag and jet balance, smooth speed
    ├── pilot-worker.test.mjs        # Shared worker/fallback kernel, cancellation, disposal
    ├── preserved-animation.test.mjs # Byte-for-byte checks against committed motion code
    ├── stow-motion.test.mjs         # Fixed fold orientation, sequence, easing, kg formatting
    ├── stroke-aerodynamics.test.mjs # Feathering, mirrored forces, trace colors
    ├── wing-tip-speed.test.mjs      # Physical units, flight vector, overspeed values
    ├── wing-planform.test.mjs       # Fixed chord, root transition, 15% tip taper
    ├── stroke-timing.test.mjs       # Lissajous shape, power dwell
    └── kinematics-harness.mjs       # Offline model loader and rotation checks
```

[context.md](context.md) records the earlier design discussion, including superseded choices. The current app and this README describe the implemented behavior.

With Node.js installed, run the model regression checks from the repository directory:

```sh
node --test tests/*.test.mjs
```

These checks exercise force direction and limits, 63,000 stroke samples across flight settings, spar-leading recovery, forward/reverse symmetry, trace colors, consistent Lissajous geometry across 2–30 Hz and 1–10 m wing length, faster recovery, coupled static equilibrium, energy conservation/dissipation, structural load history, and stiff-wing deformation bounds, the expanded ±50 m/s forward/reverse and ±10 m/s climb/descend envelope, and airflow geometry bounds, repeatable sampling, tip-vortex continuity, and fixed-chord planform dimensions and area, area-dependent thrust scaling, and physical tip-speed telemetry. They also verify the pilot-control adapter, computed speed readouts, automatic/manual frequency behavior, independently sampled tip limits, weight and drag balance across sampled slider settings, smooth speed from hover, persistent cache reloads and invalidation, debounced centering, worker/fallback equivalence, cancellation, stow sequence and camera hold, and unchanged carriage/model/trace/airflow code against commit `669ac11`, apart from the gait formulas, blade-angle command and trace reference that carry the vehicle's weight. They run without a browser or CDN dependency. They do not validate aircraft performance or the aerodynamic/structural model.
