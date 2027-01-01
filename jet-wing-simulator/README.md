# Jet Wing Simulator

Jet lift, blown wings and slow flapping, using the 10 m wing from [`wing-root`](../wing-root/README.md) with its real mass, stiffness and load limit. It shows one wing and counts all eight in the force balance. It is separate from the flapping prototype in the project root.

The page loads local modules, so it needs a web server. Run `python3 -m http.server 8000 --bind 127.0.0.1` in the project root and open <http://127.0.0.1:8000/jet-wing-simulator/>.

Two turbofans are assumed to supply whatever thrust is needed.

- **Hover:** tilting body jets carry the weight. The vents, up to 275 kg per wing, are kept for balancing.
- **Cruise:** from about 62 m/s the blown wings carry all of it. Forward speed is capped at 120 m/s, reverse at 20 m/s and climb or descent at 10 m/s, because flutter is not modeled.
- **Balanced torque:** the wing always flaps, and the vents exist to lower the breaking loads that causes. They push against the blade's momentum, exhaust up at the top of the stroke and down at the bottom, so the tip drives the outer half of the wing and the root the inner half. The purple ring marks the balance point, about 5 m from the fold pin. Automatic flapping runs as fast as the vents can fully balance: about 1.1 Hz in hover and 1.7 Hz in cruise. There they cut root torque by about half, and peak blade load from 18% to 7% of its limit in hover and from 42% to 32% in cruise. Turn off **Balance flex** to compare.
- **Flapping adds no lift or thrust in this model.** At these slow rates it would be small beside the jets and wings.
- **Root and stowing:** the wing flaps about the ball's centre, 0.74 m inboard of the fold pin. **Stow wing** levels the ball, folds the wing 90° aft at the joint, then rolls the ball 50°, tipping the joint down and the trailing edge up. Past about 55° the cowl would meet the drive rollers. Folding also shuts off the bleed air.
- **Tail nozzles:** 400 kg of thrust turns up to 30° for pitch and yaw, 15.5 m behind the centre of gravity. That assumes a 75 ft craft balanced at its mean wing root, 7.3 m behind the nose. The model reports its turning moments; it does not rotate the craft.
- **Streamlines** show the direction and strength of the vent exhaust. The panel shows a section through a vent, and the tail from behind with its exhaust direction.

Flapping runs in real time here. **Blade load** is the highest bending in the cycle against the spar's assumed repeated-bending limit; above 100% the blade would not last. Forces are quasi-steady. Jet sizes, drag, blown lift (coefficient 1.4) and the 7 m hover stroke are design assumptions. Blade twist, edgewise loads, flutter and fuel use are not modeled.

`index.html` is the page and `jet-wing.js` the flight model. The wing on screen is the CAD model itself (`../wing-root/model.js`), with its turning vents and bleed duct, so CAD changes appear here too. The cowl's rear cover and the CAD ball are hidden because this page shows its own ball and drive rollers. Structure and vent sizes come from `../wing-root/structure.js`.

The browser console warns about multiple copies of Three.js. The second copy is loaded by the slider and switch library and is not used. Run `node --test tests/jet-wing.test.mjs` from the project root to check the model.
