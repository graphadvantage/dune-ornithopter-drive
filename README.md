# Dune Ornithopter Drive — 3-DOF Spherical Friction Wing Actuator

An interactive 3D CAD and physics simulation (`index.html`) exploring a high-frequency, low-inertia **three-wheel friction-driven spherical ball joint** engineered to produce the dynamic variable-pitch figure-8 flapping kinematics of an Arrakeen ornithopter.

[https://graphadvantage.github.io/dune-ornithopter-drive/](https://graphadvantage.github.io/dune-ornithopter-drive/)


## Literary & Cinematic Inspiration

* **Frank Herbert's *Dune* (1965):** In Herbert's novel, ornithopters (*'thopters*) are described as agile, insect-like craft that *"hum softly on standby like a somnolent insect,"* capable of sustained wingbeat flight, hovering, rapid vectoring, and folding their articulated blades against the hull (*"snicked in to beetle stubs"*) during high-speed dives.
* **Denis Villeneuve's *Dune* (2021) & *Dune: Part Two* (2024):** The films bring this concept to life with four-winged dragonfly-inspired blades oscillating at high frequencies to hover, dash, and brake in mid-air. See the official Warner Bros. Entertainment clip: [Duncan Steals Ornithopter | Dune Movie Clip](https://packaged-media.redd.it/odl7430rwwu71/pb/m2-res_518p.mp4?m=DASHPlaylist.mpd&var=sgpssan&v=1&e=1798671600&s=4266c1f6fe74a6d9173247ff3a626b7519ceddc4).

---

## Mechanical Architecture

1. **3-DOF Spherical Ball Joint:** Three orthogonal friction rollers contact a central hard-anodized sphere mounted directly to the composite wing spar—eliminating intermediate crank arms, pushrods, and swashplates to minimize reciprocating mass at the wing root.
2. **Wheel-Driven Figure-8 & Dynamic Feathering:**
   * **Flap & Sweep Rollers:** Driven at a 2:1 frequency ratio with phase offset to trace a closed figure-8 (Lissajous) stroke path.
   * **Dynamic Pitch Roller:** Coupled tangentially to the sphere's surface velocity to pitch the blade open during power strokes and feather it edge-on to minimize drag during recovery strokes.
3. **Spring-Preloaded Voice Coil Actuators (VCAs):**
   * **Zero-Current Cruise:** Mechanical preload springs hold baseline clamping force with zero standby power draw or coil heating.
   * **High-G Clamping Spike:** Forward coil current increases normal force during high-thrust dashes or gust loads.
   * **Millisecond Stroke-Reversal Indexing:** Reverse coil current overcomes spring preload for 2–3 ms at stroke dead-center to micro-lift a roller and advance its contact patch, preventing fretting wear.
4. **Closed-Loop Phase Correction:** A 3-axis Hall effect sensor paired with a diametric magnet inside the sphere tracks real-time 3D wing orientation to correct micro-slippage.

---

## GitHub Pages Deployment

This package is ready to host directly on **GitHub Pages** with zero build steps:

```text
dune-ornithopter-drive/
├── index.html      # Standalone interactive 3D WebGL CAD & physics simulation
├── README.md       # Project overview, lore inspiration, and architecture
└── context.md      # Complete engineering design session transcript
```

1. Create a new GitHub repository and upload `index.html`, `README.md`, and `context.md` to the root branch (`main`).
2. Open **Settings → Pages**, select **Deploy from a branch** (`main` / `/root`), and click **Save**.
3. Your interactive 3D simulation will be live at `https://<username>.github.io/<repository>/`.
