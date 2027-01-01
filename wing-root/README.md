# Wing / Root — standalone geometry study

Open **http://127.0.0.1:8000/wing-root/** using the repository's existing `python3 -m http.server 8000 --bind 127.0.0.1` server. No build, external requests, or package installation is required. This directory is independent of the simulator; the root `index.html` and all existing model code are unchanged.

The model represents a single 10m wing and its root attachment. One **stow/unstow slider** rotates the complete wing around the vertical pin between the two clevis cheeks. At 90° of fold the ball then rolls 50° about the fore-aft axis, tipping the joint down and the trailing edge up. Past about 55° the cowl would meet the simulator's drive rollers. The wing has no feather pivot of its own: in flight the ball feathers it. Intermediate angles remain where set, for inspecting partially folded configurations. The Stow/Unstow button demonstrates the same motion over three seconds. This is a geometry demonstration, with no flight dynamics or aerodynamic calculation.

OrbitControls: drag to rotate, Shift + drag or right-drag to pan, wheel to zoom; touch uses one finger to orbit and two to pan/pinch. Camera buttons show the complete wing, root, joint, wingtip, or top view. Folding does not reset the camera. **Fit** frames the current complete model. Material, clay, X-ray, edge, grid, and annotation controls support visual inspection.

## Geometry matched to the references

- Drive ball (0.323m radius) inside a cowl whose shape is measured from the rotor in `../meshes`: a 0.40m-radius dome that runs into a straight cone, with a mouth lip and rounded axial recesses. Ball, cowl and clevis move together; the fold pin is **0.74m** from the ball's centre, clear of the cowl.
- The cowl's rear section is a separate cover. The jet-wing simulator takes it off, because its drive rollers sit where the cover would be.
- Upper/lower clevis cheeks with real lightening openings; central hinge pin, thrust washers, and moving tongue. Separate hollow, rounded upper and lower shroud covers conceal the cheeks and pin caps, leaving the middle side gap open for articulation, as in `wing-root-closeup.png`.
- Narrow, bevelled root arm with layered caps, recessed side reinforcement and 72 transverse ribs.
- Straight main leading edge, long root-to-blade flare, slightly cambered carbon shell and transverse panel seams.
- Constant 0.40m main chord; outer 15% transitions to a 0.20m tip chord.
- Carbon-fiber blade length **8.94m**, from 1.06m outboard of the root pivot to the 10.00m tip, including its overlap with the metal root arm. The inspector measures this from the actual blade mesh bounds.
- Separate outer trailing-edge rail, a genuine through-slot over the outer span, and a closed tip bridge. The opening is geometry, not a painted stripe.

The fixed 10m length and 0.40/0.20m chords follow the project brief. Other dimensions, thicknesses, materials, and concealed bearing details are reconstructed from image proportions. The supplied renderings do not establish manufacturing dimensions or structural capacity. The clevis pivot is placed at the visible pin; source mesh objects can replace the reconstructed parts later without connecting this study to the existing solver.

The lifting wing's planform area is **3.16275m²** per wing: **3.31575m²** inside the blade's outer outline, less **0.15300m²** of open trailing-edge slot. The narrow outer rail is included; mechanical root hardware is excluded. The UI computes this from the actual blade and rail triangle projections and shows **3.163m²**. This is planform area, not the sum of the upper and lower skin areas. The wing starts at 1.06m from the hinge, following the reference's long mechanical root arm. Free-standing spline trim along the trailing edge and tip was removed; the actual solid rail and tip bridge define those edges.

Material labels follow the requested construction: **wing mount, wing root and joint — aluminum or titanium; wing — carbon fiber**. The inspector lists all four components, and viewport annotations identify the materials on the corresponding parts. This visual material schedule is independent of the structural sizing below.

## Blade structure and simulator properties

`structure.js` holds the blade's thickness, airfoil, layup and materials. It has no dependencies, so the jet-wing simulator can import `wingProperties()` and `sectionAt(x)` alongside the mesh. Span, chord, area and slot are unchanged.

- **Thickness:** 92mm inside the arm, 112mm where the blade leaves it, 122mm at 2.6m, 92mm at 5m and 18mm at the tip. It was 26–32mm.
- **Airfoil:** elliptic nose, flat top from 20% to 52% chord, thin tail. The flat top keeps the spar caps at full depth.
- **Internal spar:** two lengthwise carbon caps, 40mm thick where the blade leaves the arm, thinning inside the arm to make room for the duct, and tapering out by the tip, joined by two shear webs. Skins are ±45° carbon over a honeycomb core. X-ray view shows the spar.

| Property | Value |
| --- | --- |
| Blade mass, including bleed duct and vents | 94kg |
| Root arm mass (hollow titanium, 25mm walls assumed) | 70kg |
| Inertia about the fold pin, both parts | 2,212kg·m² |
| First flatwise bending mode | 4.6Hz |

Peak air load, 2,420kg per wing from the simulator's full climb, uses at most 93% of the caps' assumed 450MPa repeated-bending limit from 1.7m outward. Within the arm the two parts share the load. **Flapping inertia is not covered:** at the simulator's current stroke it exceeds that limit by roughly 20–35 times, and the current stroke would need to slow to about 2Hz. Clevis, pin, bearing and actuator strength, skin buckling, bonded joints and aerodynamic drag of the thicker section are not analysed.

## Bleed air and pivoting tip vents

Two turbofans supply compressor bleed air, cooled by fan air in a heat exchanger. Fan air alone would be cooler but, at about 1.6–4bar, could push only about 15–87kg of thrust per wing through this duct. The bleed air enters at the back of the ball and runs through the ball, fold joint, root arm and spar to two vents in the tip cutout. Titanium is assumed throughout.

- **Vents:** one along each straight run of the cutout, 6.17–8.48m and 8.52–9.94m, parallel to its edge. Each is a tube recessed in a cove in the blade edge. The blade tail is thickened there, without changing its chord. Both turn together, 80° up or down from straight aft. The cutout and outer rail remain open.
- **Shut-off valve:** the fold pin swells into a fixed barrel with a 60 × 56mm window, inside the moving eye. Folding turns the eye's solid wall across the window. The path narrows steadily and is shut from about 62° of fold, so a stowed wing is always shut off.
- **Duct:** 30–69cm² from the joint to the vents, between the spar caps, then short galleries through the blade tail.
- **Nozzles:** 0.75mm throat along both vents, 28cm² in total.

The page has an exhaust direction control, a valve readout and animated streamlines. Negative angles point the exhaust down, which pushes the tip up. Streamline curvature, colour and length are illustrative. X-ray shows the duct in orange, turning grey past the joint when the valve shuts.

A rough estimate for 275kg of thrust per wing is 4.4kg/s of air supplied at about 11bar and 180°C. That is about 35kg/s for eight wings. Not modelled: the flexible feed needed behind the moving ball. Not analysed: pin and eye strength with the larger bore, heat next to the carbon caps, seals, vent actuator loads, blade twist from the vents, and exhaust striking the outer rail when pointed nearly straight aft.

## Image review

All 15 supplied `reference-images` files were reviewed along with the three close-ups there. The images are not in the repository; the on-page reference viewer shows all 18 when the folder is present and hides itself when it is not. The older `wing.png` was also used to check the planform and slot extent.

| Reference | Geometry observation |
| --- | --- |
| `wing-root.png` | Narrow root arm, blade flare, straight leading edge and panel proportions |
| `wing-root-closeup.png` | Hollow flared socket, separate clevis cheeks, pivot, overlapping arm caps and transverse ribs |
| `wing-tip-closeup.png` | Actual open trailing-edge slot, narrow perimeter rail, taper and terminal bridge |
| `08a01f3d66.jpg` | Underside proportions and deployed root attachments |
| `126e069204.jpg` | Front elevation and visible root hardware |
| `2326d8d1f0.jpg` | Side elevation and thin blade sections |
| `3b761979c5.jpg` | Main blade continuity in front three-quarter view |
| `3cb0ce295d.jpg` | Rear three-quarter root-arm and cap geometry |
| `457b590097.jpg` | Wireframe outline and outer tip rails |
| `5b13211f62.jpg` | Close side context for socket, clevis and wingroot |
| `5bf4341d0b.jpg` | Rear view of matching root assemblies |
| `6b4c10dc62.webp` | Complete deployed blade proportions |
| `c0ede6de28.jpg` | Feathered in-flight context |
| `c27090aa16.jpg` | Wireframe of aft-folded wings |
| `caa56f5f26.jpg` | Socket opening and neck outline in wireframe |
| `cc21b41447.jpg` | Top view of root flare, panel seams and open tip rails |
| `da2e53417f.jpg` | Full blade planform and socket proportions |
| `f8e6802269.jpg` | Exposed underside of clevis and root arm |

The shortened names above follow the common `ornithopter-futuristic-helicopter-with-two-propellers-3d-model-` prefix in `../reference-images/`.

## Files and verification

- `model.js`: isolated, metre-scaled geometry and root pivot hierarchy.
- `structure.js`: blade sections, materials, bleed duct, valve and vent sizes, load check and simulator properties.
- `viewer.js`: scene, lighting, OrbitControls, camera presets, folding control and reference viewer.
- `index.html`, `styles.css`: standalone responsive interface.
- `vendor/`: local Three.js r161 and the same MIT-licensed OrbitControls used by the main app, copied without modifying the originals.
- `check.mjs`: geometry checks using actual Three.js, without a browser.

Run `node wing-root/check.mjs` to check finite geometry, exact span/chord dimensions, the open tip slot and solid rail, 19 folding positions, cowl shape and ball fit, wing-to-cowl clearance, spar and arm fit, peak air-load margin, bleed duct fit, valve closure, vent alignment and clearance, and restoration of original materials.
