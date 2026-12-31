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
| Forward / Reverse | −50 to +50 m/s | 0 m/s | Negative values select reverse; positive values select forward. Changes the stroke plane, sweep, feathering, and directional force. |
| Climb / Descend | −10 to +10 m/s | 0 m/s | Negative values select descent; positive values select climb. Descent reverses the power-stroke phase and feathering direction. |
| Flap frequency | 2–30 Hz | 8 Hz | Changes the modeled frequency used in kinematics and load estimates. Playback is slowed for inspection. |
| Wing length | 1–10× | 1× | Extends the span while preserving chord width. Longer wings reduce the angular stroke amplitude around hover and change the modeled deflections and loads. |
| Thrust limit | 0–1600 g | 450 g | Caps the estimated incremental directional force and reduces stroke amplitude when that estimate exceeds the limit. Zero suppresses the driven stroke. |
| CAD view | Assembly, Cutaway, Top gimbal | Assembly | Changes the camera preset; Cutaway makes selected assembly and wing materials translucent. |
| Show airflow | On / off | On | Shows or hides the transparent airflow surface and its velocity legend. |
| Play / Pause | Viewport button | Autoplay on | Starts or pauses the animated wing cycle. |
| Fullscreen | Button to the right of Play / Pause | Off | Expands only the simulation viewport; the icon changes to collapse it back to normal. |

Both directional sliders have a center detent and a **Hover** button that returns that input to zero. Full hover requires both inputs to be zero. Feather pitch is automatic and has no separate slider.

Playback starts automatically. Play / Pause remains available in both normal and fullscreen views.

- **Fullscreen:** use the standard expand/collapse icons beside Play / Pause. The control panel stays outside fullscreen. Where native fullscreen is unavailable, the viewport fills the browser window instead; use the collapse button or Escape to return.
- **Orbit:** left-drag with a mouse or drag with one finger.
- **Zoom:** scroll with a mouse or trackpad, or pinch with two fingers.
- **Centering:** the camera automatically centers and frames the assembly, wing, and wingtip trace. The airflow surface is excluded from both centering and automatic zoom, so it may extend beyond the viewport. Zoom out manually to inspect more of the wake.
- **Camera presets:** selecting a CAD view resets the orbit and zoom to that preset. There is no separate pan control.
- **Source code:** the centered GitHub icon at the bottom of the controls opens this repository in a new tab. It sits at the bottom of the desktop sidebar and follows the controls as a scrollable row on mobile.

## Reading the visualization

### Wingtip trace and marker

The closed figure-8 trace is colored by estimated stroke contribution:

| Color | Meaning |
| --- | --- |
| Green | Power: estimated force contributes in the reference direction. |
| Yellow | Recovery or near-neutral contribution, including low-force feathered motion. |
| Red | Braking: estimated force opposes the reference direction. |

During directional flight, the reference is the reaction-force arrow. During hover, the reference is supporting lift, so the trace still shows green power strokes and yellow recovery strokes even though net directional thrust is zero. Opposing lift contributions can still appear red.

The classification includes the local aeroelastic bend, sweep slope, and twist at a representative span station (72% of wing span). Automatic feathering uses that same section and local airflow: recovery targets zero AoA, with the spar leading and the wing trailing. Powered AoA is weighted toward useful reaction; excessive pitch is reduced when it would brake instead of helping the requested direction. Reverse flight mirrors the sweep and turns the blade around. Near stroke reversals, nearly spanwise flow can make the target AoA unattainable by pitch alone; the blade keeps its leading edge upstream.

Colors are recalculated when flight settings change, rather than assigned to fixed halves of the cycle. Both lobes can contain useful power portions; their colors reflect estimated force rather than an assumption that one entire lobe is power and the other recovery.

The wingtip marker matches the trace color at its current phase, including the interpolated color transitions. The trace stays approximately 2.25 CSS pixels wide on desktop and 3 pixels on phones. The marker has an enlarged base size and a minimum screen size to remain visible when zoomed out.

### Airflow surface

A transparent, animated surface spans the wing's outer region and extends into the wake. Its shape reflects the modeled relative flow, wing motion, induced flow, and tip-vortex effects.

The **blue → violet → hot-pink** scale is ranged internally across the current surface: blue marks its slowest estimated flow and hot pink its fastest. It shows relative variation within that frame, so the same color does not imply the same absolute speed at different settings or phases. A uniform field stays blue.

This surface is procedurally generated; the app does not solve a fluid-dynamics field.

### Force convention and telemetry

The **Net thrust** readout is the estimated directional increment relative to neutral hover. Hover therefore reads **0 g** and hides the arrow while the wing continues to generate modeled supporting lift and root loads.

The arrow represents the **reaction force imparted to the air**, opposite the configured flight velocity. The equal and opposite force acts on the wing. Forward flight maps to world −Z and climb to world +Y; the arrow uses the opposite vector, including for diagonal flight.

The viewport and telemetry panel also show instantaneous **Wing root load**, **Stroke angle**, **Feather pitch**, and an **Indexed roller** indicator. The roller indicator identifies the pod with the greatest modeled drive authority. Force labels use estimated gram-force equivalents, displayed as `g`, rather than acceleration multiples of gravity.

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
- **Consistent sweep geometry** keeps the same 2:1 Lissajous phase relationship across frequencies and wing lengths. Sweep size blends smoothly between three amplitude samples, favoring improved useful reaction per estimated actuator work while rejecting weak output. It does not select competing left/right timing patterns. Results are cached, and reverse uses the mirrored forward solution. Work includes a small profile-loss estimate and gives no credit for regenerative recovery; this tuning remains heuristic.
- **Power/recovery timing** changes traversal speed along that same spatial curve: the powered half takes about 57% of a cycle and unloaded recovery about 43%. The full-cycle frequency stays at the selected setting. The phase mapping is smooth, and velocity estimates include its changing rate. Descent reverses which half receives the longer power dwell.
- **Spring-backed voice-coil carriages** illustrate normal-force control and roller lift-off. The hardware concept uses spring preload for baseline grip and added coil force for higher loads.
- **A relatively stiff carbon-fiber concept wing** has a coupled bending/twist response and a smaller in-plane bending mode. Deflections come from a mass–stiffness–damping model driven by nominal aerodynamic pressure, spar acceleration, and feathering acceleration. Bending induces passive twist; inertia and prior loading still matter during feathered recovery. The underlying Lissajous spar motion stays prescribed.

The structural model solves `M q̈ + C q̇ + K q = load`, with symmetric bending/twist coupling and positive stiffness and damping. It uses an implicit Newmark integrator and retains displacement, velocity, and acceleration through ten preceding cycles before caching the settled response. Smooth periodic interpolation supplies the same deformation to the rendered wing, feathering calculation, airflow geometry, trace, and framing queries. Playback speed, pause, and query order do not advance a separate structural state.

The intended behavior is modest composite flex, not fabric-like flapping. Regression checks across sampled 2–30 Hz, 1–10× span, flight directions, and force limits verify bending below 3% of span, in-plane flex below 1%, and elastic twist below 4°. These are observed bounds in the test grid, not hard clamps or structural strength limits. Root feathering can rotate much farther than the small elastic twist.

Mass, stiffness, damping, span scaling, and load gains are relative concept parameters, not measured carbon-fiber laminate properties. Loads are linearized about the nominal rigid motion; the model does not solve a fully coupled fluid–structure field. Changing settings selects a newly settled periodic cycle, so startup and between-setting structural transients are not simulated. The nominal sweep-size search uses the rigid reference to remain responsive.

The research informs behavior rather than supplying a direct calibration:

- [Tobalske et al., *Three-dimensional kinematics of hummingbird flight* (2007)](https://pubmed.ncbi.nlm.nih.gov/17575042/) motivates smooth changes in kinematics, local-relative-flow AoA, and distinguishing aerodynamic support from stroke direction. Our feathered recovery and 57/43 timing remain design assumptions, rather than measured hummingbird behavior.
- [Sivasankaran et al., *An experimental study of elastic properties of dragonfly-like flapping wings* (2017)](https://doi.org/10.1016/j.cja.2017.02.011) motivates directional stiffness, coupled bending/twist, and structural response around reversal. Its insect/plastic-wing measurements are not substituted for carbon-fiber material properties.

Sphere orientation is prescribed by the kinematics; roller spin and engagement are derived from the sphere's surface motion. The app does not solve motor torque, frictional contact, or slip dynamics. Dynamic clamping and Hall-sensor feedback remain hardware/control design goals, rather than implemented closed-loop systems.

**Optional wear-management idea:** periodically unload and re-index each roller to a different angular position so repeated strokes use different parts of its circumference, distributing wear more evenly. This is an interesting refinement, not a requirement of the drive concept; the app does not implement a periodic re-indexing schedule.

The force and load calculations are heuristic. In particular, **Thrust limit caps the directional-force estimate, not the instantaneous wing-root load**. The displayed root load can exceed that setting; the app does not calculate a real breaking load or enforce a structural failure envelope. Deflections, force magnitudes, and trace classifications are not calibrated against a physical prototype.

## Project files and checks

```text
dune-ornithopter-drive/
├── index.html                      # App, rendering, controls, and model
├── README.md                       # Current usage and model documentation
├── context.md                      # Earlier design-session transcript
└── tests/
    ├── aeroelastic-dynamics.test.mjs # Coupling, stiffness, damping, history, bounds
    ├── force-direction.test.mjs     # Direction, hover, limiting, and magnitude checks
    ├── stroke-aerodynamics.test.mjs # Feathering, mirrored forces, sweep efficiency
    ├── stroke-timing.test.mjs       # Lissajous shape, power dwell, smooth settings
    └── kinematics-harness.mjs       # Offline model loader and rotation checks
```

[context.md](context.md) records the earlier design discussion, including superseded choices. The current app and this README describe the implemented behavior.

With Node.js installed, run the model regression checks from the repository directory:

```sh
node --test tests/*.test.mjs
```

These checks exercise force direction and limits, 63,000 stroke samples across flight settings, spar-leading recovery, forward/reverse symmetry, trace colors, sweep efficiency against the original sweep, consistent Lissajous geometry across 2–30 Hz and 1–10× span, faster recovery, continuity between adjacent control settings, coupled static equilibrium, energy conservation/dissipation, structural load history, and stiff-wing deformation bounds, and the expanded ±50 m/s forward/reverse and ±10 m/s climb/descend envelope. They run without a browser or CDN dependency. They do not validate the aerodynamic or structural model.
