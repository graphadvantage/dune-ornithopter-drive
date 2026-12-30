# Design & Engineering Session Transcript: Dune Ornithopter Drive

This document archives the complete iterative design conversation leading to the 3-DOF Spherical Friction Wing Drive architecture and interactive 3D CAD simulation.

---

### User
rc dune ornithopter

### Assistant
There isn't a widely sold, off-the-shelf **RC *Dune* ornithopter** that flaps its wings like the films—most commercial *Dune* ornithopters are static plastic model kits or die-cast replicas, while true RC versions are DIY builds or multirotor conversions.

* **Physics & hardware:** Small-scale flapping flight is physically possible, but custom RC *Dune* builds are tough with standard off-the-shelf flight controllers, and wing loads can overwhelm 3D-printed parts.
* **Workarounds:** Builders who want something that actually flies usually hide quadcopter/multirotor hardware inside a foam or composite fuselage rather than relying purely on articulated flapping wings.
* **Closest models & replicas:** Meng 1/72 Dune Harkonnen Ornithopter (DS-009), Meng 1/72 Dune Atreides Ornithopter (MGKDS007), Meng compact kits (MMS-014, MMS-011), and Master Replicas Dune Harkonnen Ornithopter die-cast display model.

---

### User
Ornithopter gear box would need to do a dynamic variable pitch figure 8 motion

### Assistant
To pull off the hovering, forward dash, and braking of a *Dune* dragonfly-style ornithopter, you need **three coupled degrees of freedom** per wing: flapping (stroke), feathering (pitch/twist), and sweeping (lead-lag) to trace a figure-8 path.

Three mechanical routes:
1. **Spatial Linkages + Passive Aeroelastic Pitch:** Spatial four-bar or crank-rocker linkage with a torsionally flexible wing root.
2. **Swashplate / Collective-Cyclic Hub:** Miniature helicopter swashplate linked to pitch horns on the wing roots for active thrust vectoring.
3. **Direct-Drive Servo / Dual-Motor Actuation:** Software-defined figure-8 phase offset and pitch curves via high-speed digital servos or brushless motors.

Key hurdles for a 4-wing *Dune* layout:
* **Tandem wake interaction:** Running rear wings 90°–180° out of phase prevents collisions and harvests vortex energy.
* **Counter-balancing:** Opposed wing phases or counter-rotating weights are required to tame fuselage vibration at 8–15 Hz.

---

### User
Seems like you could do a three wheel driven spherical ball joint attached directly to the wing to minimize parts

### Assistant
That describes a **3-DOF spherical parallel manipulator** driving the wing root directly, eliminating intermediate crank arms, pushrods, and swashplates to minimize rotating inertia at the wing root:

* **Wheel 1 & 2 (Flap + Sweep):** Driven at a **2:1 frequency ratio** with phase offset to trace a closed figure-8 (Lissajous) curve on the sphere.
* **Wheel 3 (Dynamic Pitch):** Driven at a **1:1 stroke frequency** (~90° out of phase) to twist the spar at stroke reversals for active feathering and thrust vectoring.
* **Engineering hurdles:** Traction vs. positive engagement, bending load isolation via a low-friction PTFE/Delrin outer retaining socket, and built-in mechanical reduction from small drive rollers against a larger sphere.

---

### User
Would have to operate with high frequency cycles to create enough lift - friction might be better than gearing.

### Assistant
At high flapping frequencies (15–30+ Hz), gear teeth suffer severe impact shock at every stroke reversal. Friction rollers act as a natural mechanical fuse with zero backlash and silent operation:

1. **Contact surfaces:** Hard-anodized Type III aluminum or nitride-coated sphere paired with high-durometer cast polyurethane (80A–90A Shore) drive rollers.
2. **Decoupling preload from structural loads:** Spring-loaded flexure mounts maintain normal force while a PTFE/Delrin outer socket absorbs lift and centrifugal loads.
3. **Closed-loop phase tracking:** A 3-axis Hall effect sensor (e.g., Melexis MLX90393) paired with a diametric magnet inside the sphere tracks real-time 3D wing orientation to correct micro-slip via Field-Oriented Control (FOC).

---

### User
I like the idea of self correcting wing pattern management, also the drive wheel pressure on the sphere should be dynamic, and allow for the drive wheel to be periodically lifted off the sphere and advanced to minimize (or at least distribute) worn spots

### Assistant
Adding **dynamic normal-force (preload) control** and **periodic roller indexing** solves fretting wear (flat-spotting rollers and grooving the sphere during narrow oscillatory strokes):

1. **Dynamic preload & lift-off:** Mounted on pivoted flexure arms actuated by voice coils or piezo stacks—reducing clamping force in cruise/hover, spiking normal force during high-G climbs/dashes, and dropping preload to zero for freewheel glide/autorotation.
2. **Indexing & wear distribution:**
   * **Rolling phase-shift:** Continuous micro-slip bias compensated in real time by the 3-axis Hall sensor.
   * **Stroke-reversal indexing:** 2–3 ms roller lift-off at top/bottom dead center (zero wing angular velocity) to rotate the roller to a fresh contact patch.
   * **Pre-flight/idle indexing:** Sequential sector rotation tracked in firmware.

---

### User
I like the fast voice solenoid better, it can be backed by a spring so there is positive non energized clamping force

### Assistant
A **spring-preloaded voice coil actuator (VCA)** provides fail-safe mechanical grip by default with zero standby power draw:

* **Zero Current (Cruise/Hover):** Mechanical preload spring provides steady-state normal force with zero coil heating.
* **Forward Current (High-G Spike):** Adds clamping force on top of the spring during aggressive maneuvers.
* **Reverse Current (Millisecond Lift-Off):** Opposes the spring for 1–2 ms at stroke dead-center to lift the roller clear of the sphere for wear-indexing.
* **Leverage & Flexures:** A 2:1–3:1 lever arm paired with a monolithic Grade-5 titanium or spring-steel flexure hinge eliminates pivot bearing brinelling under 20–30 Hz vibration.

---

### User
Can you make a CAD animation?

### Assistant
Generated an interactive 3D WebGL CAD animation of the three-wheel friction-driven spherical ball joint wing drive showing figure-8 wingtip motion, dynamic pitch oscillation, and spring-backed voice-coil roller lift-off indexing.

---

### User
Getting a loading error for the simulation try again (i had a vpn running)

### Assistant
Regenerated a fresh instance of the interactive 3D CAD simulation after VPN disconnection.

---

### User
This is nearly correct, except the wing is colliding with the assembly frame. Rotate the assembly into the YZ plane and leave the wing in it’s current correct and natural orientation

### Assistant
Rotated the drive assembly frame, rollers, and spring-backed voice-coil actuators into the YZ plane while preserving the wing's original orientation.

---

### User
Almost, you need to rotate the assembly by 180 about the Z axis (currently the wing is colliding with the closed base of the assembly)

### Assistant
Rotated the drive assembly 180° around the Z axis so the open socket face points toward the wing and the closed base sits cleanly behind the sphere.

---

### User
Add to the CAD controls 2 sliders: one for forward vs reverse, and one for climb vs descend, each should have a stop in the center for hover, this should be the default. The sweep pattern should accurately reflect these inputs. Use m/sec as units.

### Assistant
Added center-detented Forward/Reverse and Climb/Descend velocity sliders (in m/s, defaulting to 0 m/s hover) that tilt the figure-8 stroke plane, adjust sweep amplitude, and shift pitch asymmetry to match each flight vector.

---

### User
Add a low opacity net relative thrust arrow with the estimated thrust force in g. In hover there should be no thrust, the arrow should lengthen according to velocity and climb values

### Assistant
Added a low-opacity 3D net relative thrust vector arrow displaying estimated thrust in grams (hidden at 0 g in hover) scaling dynamically with Forward/Reverse and Climb/Descend velocities.

---

### User
Add some airflow streamlines, with a radio button “show airflow” increase the cycles limit to 30Hz.

### Assistant
Added toggleable 3D airflow streamlines ("Show Airflow") and increased the maximum flapping frequency limit to 30 Hz.

---

### User
Move the airflow toggle out of the canvas and to the slider panel

### Assistant
Moved the "Show Airflow" toggle control out of the 3D viewport overlay and placed it inside the main slider control panel.

---

### User
Couple of changes, on the thrust arrow show just the value, and double the font size. Also the thrust arrow should be reversed in direction (it is a force, not directional vector)

### Assistant
Reversed the net thrust arrow to point in the applied force direction, stripped the text label to show only the numeric value in grams, and doubled its font size.

---

### User
And move the position of the “hover” label to the center of the sliders, not the center of the panel.

### Assistant
Adjusted the slider row alignment for the "Hover" labels.

---

### User
Check the position “hover” still not correct with respect to the slider.

### Assistant
Placed the "Hover" label inside the slider track wrapper container so it centers strictly over the 50% midpoint of the range input track itself.

---

### User
Add another slider for wing length, do not increase the wing width, make the range 1x to 5x with the current dimensions being 1x

### Assistant
Added a Wing Length slider (1.0x to 5.0x, defaulting to 1.0x) scaling spanwise wing length while keeping chord width constant.

---

### User
How does pan work in this viewport?

### Assistant
Explained standard Three.js `OrbitControls` navigation: Right-click + drag (or Shift/Ctrl + Left-click + drag) to pan, Left-click + drag to orbit, and scroll wheel to zoom.

---

### User
Add a small pan control in the lower left, include aeroelastics, but assume the wing is made from a semi rigid material (not fabric)

### Assistant
Added a compact lower-left directional pan control and semi-rigid composite aeroelastic bending and torsional flex across the wing span.

---

### User
The pan control doesn’t work, too large. Instead just dynamically center the scene in the viewport

### Assistant
Removed the lower-left pan control pad and implemented automatic dynamic scene centering and camera target framing across all wing lengths.

---

### User
Better. Add a slider for Thrust Limit, let’s assume there is a force limit on the wing base (a failure limit), so as the wing length and flap frequency increases the flap pattern should become smaller so as not to exceed the thrust limit. The range should be between 0 and 1000g

### Assistant
Added a Thrust Limit slider (0 to 1000 g) representing a wing-root structural failure ceiling that dynamically scales down figure-8 stroke amplitude whenever frequency, wing length, or velocity settings would exceed the limit.

---

### User
Does this make sense in the real world?

### Assistant
Confirmed that amplitude modulation under high-frequency/high-span loads matches real-world dragonfly/hummingbird biomechanics and FWMAV control laws (since aerodynamic and inertial loads scale roughly with `(f * Phi * R^2)^2`), while noting three real-world caveats: inertial reversal loads dominating aerodynamic lift at 20–30 Hz, concentrated fretting wear during shallow strokes, and minimum effective stroke deadband.

---

### User
Make the max thrust limit 1600g and check the math on the summary thrust values, im seeing different numbers compared to the last version

### Assistant
Increased the Thrust Limit slider maximum to 1600 g and reconciled the baseline unclipped thrust calculation so values match prior behavior below the structural ceiling.

---

### User
Yes, put the wing root load value in the lower left of the viewport use a label and value in the same font size as the thrust metric. Make the airflow lines shorter and more meaningful, use a color scale from blue to hot pink to represent local velocity

### Assistant
Added a Wing Root Load readout in the lower-left viewport matching the thrust metric's font size, and refined the airflow streamlines to shorter wake traces colored from blue to hot pink by local airflow velocity.

---

### User
The wing root load seems to converge to the thrust limit with wing length. Check the math it should always be instantaneous and the result of all the other settings

### Assistant
Fixed the Wing Root Load calculation to compute live instantaneous dynamic load at each frame from wing angular acceleration and instantaneous aerodynamic force rather than converging to the static Thrust Limit.

---

### User
I feel like something is missing, wing length should also influence the pattern size at hover, correct?

### Assistant
Updated the simulation so increasing Wing Length inversely scales down angular stroke amplitude (`Phi ∝ R^-1.5`) during hover (0 m/s forward and climb velocities) to maintain constant hover lift equilibrium (`L ∝ R^3 * Phi^2 * f^2`).

---

### User
Adjust the length scaling of the airflow traces, they appear too long, reduce to 25% of current

### Assistant
Reduced airflow streamline trace length to 25% of its previous length while keeping the blue-to-hot-pink velocity gradient.

---

### User
I’m seeing wing root load is up to 50x the thrust, is this correct?

### Assistant
Explained that real-world peak root loads during high-frequency flapping sit around **3x to 15x** average thrust due to inertial reversal spikes and zero net hover thrust, whereas 50x was inflated by un-tapered tip mass and zero elastic energy recovery.

---

### User
Yes recalibrate the wing root load to be realistic for our basic simulation system here.

### Assistant
Recalibrated Wing Root Load to include composite spanwise mass taper and aeroelastic energy recovery at stroke reversals, bringing peak active root loads into a realistic ~4x–12x range relative to thrust.

---

### User
Ok how can i save or package this up for sharing with your nice animation and a readme.md description of the work?

### Assistant
Provided instructions for packaging `index.html` and `README.md` into a standalone project folder for GitHub Pages or ZIP distribution.

---

### User
Ok - before we do that lets increase the wing length limit to 10x

### Assistant
Increased the Wing Length slider maximum from 5.0x to 10.0x while maintaining constant chord width, hover stroke-amplitude inverse scaling, dynamic scene framing, and recalibrated composite root-load physics.

---

### User
Ok check the angle of attack for the recovery strokes vs the power strokes, it looks like this has become disconnected. The wing should orient to minimize drag on the recovery strokes and maximize thrust on the power strokes

### Assistant
Fixed the dynamic angle-of-attack coupling so the blade pitches into a high-thrust angle during power strokes and feathers edge-on to minimize drag during recovery strokes across all flight modes.

---

### User
Looks like it is simply flipping and not being oriented by the drive wheels

### Assistant
Coupled the wing's pitch and figure-8 trajectory directly to the tangential surface rotation of the central sphere driven by the three orthogonal friction rollers.

---

### User
Ok better. Don’t display AoA, revert to feather pitch as before

### Assistant
Removed the AoA display readout and reverted the pitch parameter back to Feather Pitch while keeping the coupled 3-wheel tangential sphere drive kinematics.

---

### User
Remove the feather pitch slider, i did not ask for that

### Assistant
Removed the Feather Pitch slider from the control panel, leaving wing feathering governed automatically by the coupled 3-wheel spherical drive.

---

### User
Put a title in the upper left of the viewport in a small font, no background “Dune Ornithopter Drive”

### Assistant
Added the small, background-free `"Dune Ornithopter Drive"` title in the upper-left corner of the 3D viewport.

---

### User
Remove the background of wing root load, put it in the lower left on a single line.

### Assistant
Removed the background container from the Wing Root Load readout and formatted its label and value on a single horizontal line in the lower-left corner.

---

### User
What is the breaking load for our wing root?

### Assistant
Explained that the simulation's structural failure ceiling is set dynamically by the **Thrust Limit slider (0–1600 g)**, and noted how real-world breaking thresholds depend on root bending moment (`M = F * r`), composite spar cross-section, and collar/roller clamping limits.
