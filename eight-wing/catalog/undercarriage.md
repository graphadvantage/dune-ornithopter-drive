# Undercarriage pivot catalog

Survey of the supplied **ground-rest** mesh on `takeoff-landing`. Source geometry and production poses/animations are unchanged. A separate manual posing page uses the catalog.

Open the separate [manual posing page](../../undercarriage/) at
[localhost:8000/undercarriage/](http://127.0.0.1:8000/undercarriage/).
It shows the original gear, selectable components, pin axes and confidence markers.
The [JSON catalog](undercarriage.json) contains full measurements, source hashes,
component bounds, detected circular features and proposed parent relationships.
The `/undercarriage/` page provides manual 1-DoF posing controls; it does not solve collisions or closed linkage constraints automatically.

## Coordinate frame

- X: aircraft right; Y: upward; nose: −Z; aft: +Z.
- Coordinates below are **physical metres relative to the airframe datum**, before
  either aircraft's scene translation. They are not ground-height coordinates.
- Fuselage length: 22.86 m; the scene's grid spacing is 1 m.
- `centerLocal` in JSON uses the original CAD coordinates; multiply by
  `metresPerLocalUnit` for the coordinates below. Axis vectors are unitless.
- Front left/right geometry was checked against the reflected vertices: maximum
  discrepancy is under 0.1 mm physical (source OBJ quantization). Left front
  locators use the verified reflection of the right-side survey.
- R/L match source objects `nose_gear_R` / `nose_gear_L`. An axis and its negative
  describe the same hinge; actuation signs and motion limits remain unset.

## Coverage and confidence

All **75 connected components** of `nose_gear_R`, `nose_gear_L`, `Back_Gear` and
`apparel`, plus **14 Fuz guide/mount components**, were inventoried. The welded kick plate is split into one additional rigid part
(90 total). There are **40 catalog locations**, including the two linked slide entries. These are not 40 mechanically independent degrees of freedom: paired caps/rings belong
to common axes, fasteners may be fixed, and several attachment seams are unresolved.


| Classification | Locations | Meaning |
| --- | ---: | --- |
| authored_hinge | 1 | Original FBX pivot corroborated by the ramp edge. |
| hardware_pin | 2 | Visible cylindrical pin; exact moving-part assignment unconfirmed. |
| inferred_attachment | 14 | Fastener midpoint or square-ended attachment estimate; not a solved hinge. |
| measured_pin | 18 | Round pin, sleeve, hole or half-round seat measured from the mesh. |
| user_confirmed_hinge | 3 | User-identified piano hinge at the measured inboard slope transition. |
| user_confirmed_slide | 2 | User-described coupled fore/aft carriage slide; visible bracket geometry located. |

Circular features are detected from coplanar vertices on full rings or arcs of
at least 149°. Survey precision is not a manufacturing tolerance. The source
contains skewed caps/sleeves and imperfectly aligned bearing centers.

## Front skids and legs

Catalog v2 inserts the omitted mounting chain: **F-R01 / F-L01** are the paired
sliding brackets; **02** are the inner tongue swivels; the old **01** sleeves
are now **03**. Existing front IDs shift by two, recorded as `previousId` in JSON.
The upper/lower cheeks and back plates are extracted from Fuz components
134–136 / 138–140; tongues/outer forks are 133 / 137. Fixed guide/rib components
125–130 are shown separately. R/L slide values are synchronized as one shared
U-shaped carriage; no hidden bridge or piston mesh has been invented.

Each side has a near-vertical chassis sleeve, a large canted forward-leg upper
pin, a lower half-round leg seat, a diagonal link with paired attachment
fasteners, and an aft forked brace. The forward-leg transverse pins are canted
about **20° from X** in the ground-rest pose. Using global X for these pivots
would change the source geometry's intended articulation.

The diagonal-link attachments are located from paired fasteners, while the
brace has square-ended seats with no circular axle. Those attachment estimates
are listed separately and must be resolved before they become animation pivots.

The front gear's sleeve normals and sleeve cap-center line differ by roughly
3°. The adjacent upper round seat and large pin are also offset vertically by
about 16 mm physical. These are source-mesh discrepancies; this survey did not
move or straighten them.

### Front carriage slide

The user-specified motion is aft, **+Z**, approximately **0.5 m** (half of a 1 m
grid square). This remains an approximate requested travel, not a measured safe
end stop. The JSON includes measured guide/mount envelopes from `Fuz`.

The moving front assembly includes the selected chassis-side swivel fittings
from `Fuz`, as well as both front gear objects. Fixed center-rib/guide components
remain in place. The two slide controls are synchronized; exact rail-stop contact
still needs a pose solve before animation.

## Rear skids and legs

Each side has a ramp-side transverse hub, a near-vertical mounting sleeve, a
short upper clevis pin and a larger main-leg upper pin. The canted main-leg pins
are approximately **15° from X**. The mount spans components in **both**
`apparel` and `Back_Gear`, so the source object names are not a complete
mechanical hierarchy.

The lower ankle/knuckle and shoe interface are faceted attachments without
separately modeled round pins. They are cataloged as unresolved locators, with
**null axes**, rather than being assigned arbitrary pivot axes. Their eventual
motion may be coupled or fixed; the static mesh alone does not establish that.

## Ramp, ground supports and anchor spikes

`H-01` is the original FBX `apparel` pivot at the ramp's forward lower edge.
Its transverse X axis follows the modeled edge, approximately 13 mm physical
from that edge line. This is the ramp-closing hinge, distinct from all the
rear-gear hubs attached farther aft on the ramp.

There are two pointed anchor spikes with support legs and two hooked anchor spikes. The hooked
spikes have round holes on a **common X-axis cross-shaft** (`apparel / 32`).
Their two markers locate each spike on the same shaft; they do not imply two
non-coaxial hinges. Each pointed anchor spike also has two visible transverse
cross-pins. The forward cross-pin remains a hardware observation. The user identified the
A-R03/A-L03 assembly pivot as the **same axle as A-R01/A-L01**; A-03 therefore
uses that shared shaft center and X axis, rather than the visible aft foot pin.
Both controls are parented directly to the main ramp so support-leg movement
cannot displace the shared axle. The pointed spikes, their support legs and pins
use related copper tones in the posing page, separated by motion owner. The upper support-leg seats are square-ended and
unresolved.

The remaining long rails, reinforcements, covers, tabs and tip fittings are
included in the inventory. A nearby fastener or cosmetic seam does not by
itself establish another movable joint.

## In-flight reference and other formats

The supplied flight reference
`reference-images/ornithopter-futuristic-helicopter-with-two-propellers-3d-model-c0ede6de28.jpg`
shows front skids tucked lengthwise beneath the nose and close to the belly,
with exposed leg hardware. It supports the target folded silhouette. A single
oblique image does not establish exact angles, hidden pivots, slide travel, or
ramp linkage sequence. Ground-rest side, underside, and front reference renders
were also compared.

- **Original FBX:** retains useful object-level pivots but no internal gear-joint
  nodes. Its ramp pivot corroborates the mesh edge.
- **Optimized FBX / DAE:** retain named static assemblies with generic origins;
  DAE contains no animations or skin controllers. They provide no finer rig.
- **Blender:** 17 objects including camera/light, 15 meshes, no armature or
  action blocks. No additional bone rig was found.
- **STL exports:** flattened surfaces in a different export frame/scale, without
  joint names or pivot metadata. They were not imported over the current mesh.
- **BIP:** this file is a **KeyShot scene**, not a Biped skeletal animation.
  Its named gear groups/transforms agree with the original FBX; no finer
  articulation hierarchy was identified.
- **MAX:** the native compound file is present, but no native 3ds Max reader is
  installed; its scene/rig was not inspected.

## Joint and attachment locations

Centers are shown to 1 mm for convenient comparison, not as a claim of 1 mm
mechanical accuracy. Unknown axes are deliberately left unresolved.

| ID | Location | Center X, Y, Z (m) | Axis X, Y, Z | Classification | Source components |
| --- | --- | --- | --- | --- | --- |
| F-R01 | Sliding carriage bracket R | 0.259, -1.890, -2.383 | 0.000, 0.000, 1.000 | user_confirmed_slide | Fuz / 134; Fuz / 135; Fuz / 136 |
| F-R02 | Inner tongue swivel R | 0.392, -1.893, -2.383 | 0.000, 0.998, -0.060 | measured_pin | Fuz / 133; Fuz / 134; Fuz / 135 |
| F-R03 | Chassis swivel sleeve R | 0.656, -1.934, -2.390 | -0.000, 0.999, -0.049 | measured_pin | nose_gear_R / 2; nose_gear_R / 10 |
| F-R04 | Forward leg upper pin R | 1.700, -2.647, -5.187 | 0.940, 0.000, 0.341 | measured_pin | nose_gear_R / 1; nose_gear_R / 2; nose_gear_R / 3 |
| F-R05 | Forward leg lower round seat R | 1.792, -2.856, -5.440 | 0.940, -0.000, 0.342 | measured_pin | nose_gear_R / 0; nose_gear_R / 1 |
| F-R06 | Diagonal actuator lower pin R | 1.513, -3.122, -4.682 | 0.940, 0.000, 0.342 | inferred_attachment | nose_gear_R / 4; nose_gear_R / 5; nose_gear_R / 6 |
| F-R07 | Diagonal actuator upper pin R | 1.416, -2.662, -4.417 | 0.940, 0.000, 0.342 | inferred_attachment | nose_gear_R / 7; nose_gear_R / 8; nose_gear_R / 6 |
| F-R08 | Aft brace lower seat R | 1.308, -3.093, -4.120 | unresolved | inferred_attachment | nose_gear_R / 9; nose_gear_R / 0 |
| F-R09 | Aft brace upper seat R | 1.050, -2.397, -3.411 | unresolved | inferred_attachment | nose_gear_R / 9; nose_gear_R / 2 |
| F-L01 | Sliding carriage bracket L | -0.235, -1.890, -2.383 | 0.000, 0.000, 1.000 | user_confirmed_slide | Fuz / 138; Fuz / 139; Fuz / 140 |
| F-L02 | Inner tongue swivel L | -0.369, -1.893, -2.383 | 0.000, 0.998, -0.060 | measured_pin | Fuz / 137; Fuz / 138; Fuz / 139 |
| F-L03 | Chassis swivel sleeve L | -0.656, -1.934, -2.390 | 0.000, 0.999, -0.049 | measured_pin | nose_gear_L / 2; nose_gear_L / 10 |
| F-L04 | Forward leg upper pin L | -1.700, -2.647, -5.187 | -0.940, 0.000, 0.341 | measured_pin | nose_gear_L / 1; nose_gear_L / 2; nose_gear_L / 3 |
| F-L05 | Forward leg lower round seat L | -1.792, -2.856, -5.440 | -0.940, -0.000, 0.342 | measured_pin | nose_gear_L / 0; nose_gear_L / 1 |
| F-L06 | Diagonal actuator lower pin L | -1.513, -3.122, -4.682 | -0.940, 0.000, 0.342 | inferred_attachment | nose_gear_L / 4; nose_gear_L / 5; nose_gear_L / 6 |
| F-L07 | Diagonal actuator upper pin L | -1.416, -2.662, -4.417 | -0.940, 0.000, 0.342 | inferred_attachment | nose_gear_L / 7; nose_gear_L / 8; nose_gear_L / 6 |
| F-L08 | Aft brace lower seat L | -1.308, -3.093, -4.120 | unresolved | inferred_attachment | nose_gear_L / 9; nose_gear_L / 0 |
| F-L09 | Aft brace upper seat L | -1.050, -2.397, -3.411 | unresolved | inferred_attachment | nose_gear_L / 9; nose_gear_L / 2 |
| B-R01 | Ramp-side transverse hub R | 0.585, -2.184, 2.111 | 1.000, -0.001, -0.028 | measured_pin | apparel / 14; apparel / 16; apparel / 12 |
| B-R02 | Near-vertical rear swivel R | 0.660, -2.271, 2.111 | 0.001, 1.000, -0.026 | measured_pin | apparel / 18; Back_Gear / 11 |
| B-R03 | Short upper clevis pin R | 0.657, -2.399, 2.111 | 0.974, -0.002, 0.227 | measured_pin | Back_Gear / 9 |
| B-R04 | Main rear leg upper pin R | 0.740, -2.401, 1.783 | 0.968, -0.006, 0.251 | measured_pin | Back_Gear / 7; Back_Gear / 5 |
| B-R05 | Rear lower knuckle R | 1.281, -2.957, -0.261 | unresolved | inferred_attachment | Back_Gear / 3; Back_Gear / 5 |
| B-R06 | Rear skid/knuckle interface R | 1.309, -3.164, -0.360 | unresolved | inferred_attachment | Back_Gear / 3; Back_Gear / 1 |
| B-L01 | Ramp-side transverse hub L | -0.585, -2.184, 2.111 | 1.000, -0.000, 0.028 | measured_pin | apparel / 13; apparel / 15; apparel / 11 |
| B-L02 | Near-vertical rear swivel L | -0.661, -2.271, 2.112 | -0.000, 1.000, -0.026 | measured_pin | apparel / 17; Back_Gear / 10 |
| B-L03 | Short upper clevis pin L | -0.657, -2.399, 2.111 | 0.974, 0.001, -0.227 | measured_pin | Back_Gear / 8 |
| B-L04 | Main rear leg upper pin L | -0.740, -2.401, 1.783 | 0.968, 0.006, -0.251 | measured_pin | Back_Gear / 6; Back_Gear / 4 |
| B-L05 | Rear lower knuckle L | -1.281, -2.957, -0.261 | unresolved | inferred_attachment | Back_Gear / 2; Back_Gear / 4 |
| B-L06 | Rear skid/knuckle interface L | -1.309, -3.164, -0.360 | unresolved | inferred_attachment | Back_Gear / 2; Back_Gear / 0 |
| H-01 | Landing ramp main hinge | -0.000, -1.600, -1.712 | 1.000, 0.000, 0.000 | authored_hinge | apparel / 0 |
| H-02 | Tail ramp kick plate | 0.000, -2.528, 5.667 | -1.000, 0.000, 0.000 | user_confirmed_hinge | apparel / 41 |
| A-R01 | Hooked anchor spike hinge R | 0.638, -2.712, 3.569 | 1.000, 0.000, 0.000 | measured_pin | apparel / 26; apparel / 32 |
| A-R02 | Pointed support foot forward cross-pin R | 0.523, -3.090, 2.782 | 1.000, 0.000, 0.000 | hardware_pin | apparel / 20; apparel / 22 |
| A-R03 | Anchor spike R | 0.638, -2.712, 3.569 | 1.000, 0.000, 0.000 | user_confirmed_hinge | apparel / 20; apparel / 34; apparel / 24; apparel / 32 |
| A-R04 | Anchor spike support leg R | 0.587, -2.279, 2.948 | unresolved | inferred_attachment | apparel / 24; apparel / 0 |
| A-L01 | Hooked anchor spike hinge L | -0.638, -2.712, 3.569 | 1.000, 0.000, 0.000 | measured_pin | apparel / 25; apparel / 32 |
| A-L02 | Pointed support foot forward cross-pin L | -0.523, -3.090, 2.782 | 1.000, 0.000, 0.000 | hardware_pin | apparel / 19; apparel / 21 |
| A-L03 | Anchor spike L | -0.638, -2.712, 3.569 | 1.000, 0.000, 0.000 | user_confirmed_hinge | apparel / 19; apparel / 33; apparel / 23; apparel / 32 |
| A-L04 | Anchor spike support leg L | -0.600, -2.279, 2.948 | unresolved | inferred_attachment | apparel / 23; apparel / 0 |

## Complete component inventory

Component IDs are per named object, welded at 0.0001 local units and sorted by
minimum Z then first vertex. The inspector verifies counts and first-vertex
identities against the catalog before displaying labels. UV/normal splits can
increase vertex counts without creating another mechanical component.

| Object | Component | Description | Vertices |
| --- | ---: | --- | ---: |
| Fuz | 125 | right fixed chassis rail | 20 |
| Fuz | 126 | left fixed chassis rail | 20 |
| Fuz | 127 | fixed central spine/rib | 84 |
| Fuz | 128 | right fixed lower guide | 26 |
| Fuz | 129 | left fixed lower guide | 26 |
| Fuz | 130 | fixed lower center rib | 44 |
| Fuz | 133 | right inner-swivel tongue and outer fork | 156 |
| Fuz | 134 | right sliding bracket upper cheek | 48 |
| Fuz | 135 | right sliding bracket lower cheek | 48 |
| Fuz | 136 | right sliding bracket back plate | 45 |
| Fuz | 137 | left inner-swivel tongue and outer fork | 156 |
| Fuz | 138 | left sliding bracket upper cheek | 48 |
| Fuz | 139 | left sliding bracket lower cheek | 48 |
| Fuz | 140 | left sliding bracket back plate | 45 |
| nose_gear_R | 0 | skid shoe and raised attachment seats | 296 |
| nose_gear_R | 1 | forward lower leg/ankle link | 162 |
| nose_gear_R | 2 | main upper leg and chassis carriage | 520 |
| nose_gear_R | 3 | large transverse forward-leg pin | 302 |
| nose_gear_R | 4 | actuator lower outer fastener | 44 |
| nose_gear_R | 5 | actuator lower inner fastener | 44 |
| nose_gear_R | 6 | slender diagonal actuator/link | 152 |
| nose_gear_R | 7 | actuator upper outer fastener | 44 |
| nose_gear_R | 8 | actuator upper inner fastener | 44 |
| nose_gear_R | 9 | forked aft skid brace | 224 |
| nose_gear_R | 10 | chassis swivel sleeve | 56 |
| nose_gear_L | 0 | skid shoe and raised attachment seats | 296 |
| nose_gear_L | 1 | forward lower leg/ankle link | 162 |
| nose_gear_L | 2 | main upper leg and chassis carriage | 520 |
| nose_gear_L | 3 | large transverse forward-leg pin | 302 |
| nose_gear_L | 4 | actuator lower outer fastener | 44 |
| nose_gear_L | 5 | actuator lower inner fastener | 44 |
| nose_gear_L | 6 | slender diagonal actuator/link | 152 |
| nose_gear_L | 7 | actuator upper outer fastener | 44 |
| nose_gear_L | 8 | actuator upper inner fastener | 44 |
| nose_gear_L | 9 | forked aft skid brace | 224 |
| nose_gear_L | 10 | chassis swivel sleeve | 56 |
| apparel | 0 | ramp deck and perimeter | 320 |
| apparel | 1 | long under-deck rail | 122 |
| apparel | 2 | long under-deck rail | 122 |
| apparel | 3 | long side linkage | 114 |
| apparel | 4 | long side linkage | 114 |
| apparel | 5 | central ramp reinforcement | 186 |
| apparel | 6 | central ramp reinforcement | 186 |
| apparel | 7 | hub control lever | 100 |
| apparel | 8 | hub control lever | 100 |
| apparel | 9 | small fixed clip | 12 |
| apparel | 10 | small fixed clip | 12 |
| apparel | 11 | rear-gear hub bearing housing | 136 |
| apparel | 12 | rear-gear hub bearing housing | 136 |
| apparel | 13 | rear-gear hub ring | 265 |
| apparel | 14 | rear-gear hub ring | 265 |
| apparel | 15 | hub transverse pin/cap | 89 |
| apparel | 16 | hub transverse pin/cap | 89 |
| apparel | 17 | vertical rear-gear swivel sleeve | 69 |
| apparel | 18 | vertical rear-gear swivel sleeve | 69 |
| apparel | 19 | pointed anchor spike | 224 |
| apparel | 20 | pointed anchor spike | 224 |
| apparel | 21 | forward cross-pin of support foot | 64 |
| apparel | 22 | forward cross-pin of support foot | 64 |
| apparel | 23 | anchor spike support leg | 136 |
| apparel | 24 | anchor spike support leg | 136 |
| apparel | 25 | hooked ground anchor spike | 160 |
| apparel | 26 | hooked ground anchor spike | 160 |
| apparel | 27 | fixed mounting tab | 12 |
| apparel | 28 | fixed mounting tab | 12 |
| apparel | 29 | fixed mounting tab | 12 |
| apparel | 30 | fixed mounting tab | 12 |
| apparel | 31 | anchor cross-shaft support | 96 |
| apparel | 32 | anchor common cross-shaft | 352 |
| apparel | 33 | aft cross-pin of support foot | 64 |
| apparel | 34 | aft cross-pin of support foot | 64 |
| apparel | 35 | small fixed mounting clip | 112 |
| apparel | 36 | small fixed mounting clip | 112 |
| apparel | 37 | aft diagonal brace/cover | 103 |
| apparel | 38 | aft diagonal brace/cover | 103 |
| apparel | 39 | ramp tail fitting | 71 |
| apparel | 40 | ramp tail fitting | 71 |
| Back_Gear | 0 | skid shoe | 202 |
| Back_Gear | 1 | skid shoe | 202 |
| Back_Gear | 2 | lower ankle/knuckle link | 223 |
| Back_Gear | 3 | lower ankle/knuckle link | 223 |
| Back_Gear | 4 | main leg | 145 |
| Back_Gear | 5 | main leg | 145 |
| Back_Gear | 6 | large transverse main-leg pin | 313 |
| Back_Gear | 7 | large transverse main-leg pin | 313 |
| Back_Gear | 8 | short upper clevis and pin | 276 |
| Back_Gear | 9 | short upper clevis and pin | 276 |
| Back_Gear | 10 | vertical mount sleeve | 136 |
| Back_Gear | 11 | vertical mount sleeve | 136 |
| apparel | 41 | tail ramp kick plate | 44 |

## Tail ramp kick plate

`H-02` is a separate central control, parented to the main ramp hinge `H-01`.
Its transverse axis spans the full plate at the **inboard angular transition**
(upper seam: local Y −1.7925648, Z 4.0178111). The kick plate includes the first
angled panel and the thin aft panel through the trailing edge, not just the lip
beyond the ramp box. Positive degrees fold it upward; zero preserves the source
mesh. Its 30 existing triangles are partitioned from source `apparel / 0` into
rigid component `41`; the remaining deck is still component `0`. No triangle is
duplicated/removed, and the original vertices, UVs and normals remain unchanged.
The box frame and rear fittings beneath the plate remain with the main ramp.
Existing pose IDs and stored values are preserved; older JSON defaults `H-02`
to zero. `user_confirmed_hinge` distinguishes the described piano joint from an
FBX-authored transform; no unseen barrel hardware has been added.

## Manual pose controls

The `/undercarriage/` page supplies **21 controls**: one slider for each mirrored
left/right pair plus the central ramp hinge and kick plate. The front slide pair is synchronized.
Left rotations are computed from the reflected axial vector and the catalog's
axis orientation; a mirrored rotation may use the same or opposite numeric sign.
The full airframe is visible by default with its original surface materials.
Each pivot pair has a stable assembly color shared by its mesh components,
markers and slider swatch. Selecting a parent highlights all downstream moving
parts while retaining the child assembly colors. Every component is assigned to one rigid motion
owner; moving a parent carries its downstream parts. All-zero settings reproduce
the authored ground pose. Rotations never resize mesh components.

Circular axes use catalog measurements; unknown attachment axes use explicitly
marked **provisional** transverse axes. The manual tree is open at closure seats:
independently posing the sliders does not solve four-bar/actuator loop closure
or collisions. Use the markers and mesh seats to determine a consistent pose.
The copied JSON includes both sides' computed values, units, axes, parent
assignments and the mirror sign for each pair. Browser
storage preserves the current pose; Reset returns to the authored ground pose.

## Reproduce the survey

With the existing local prepared meshes present:

```sh
python3 eight-wing/tools/catalog-undercarriage.py
```

The script only reads source/prepared meshes and rewrites the two derived catalog
files. It does not prepare/reimport meshes or change any poses. Licensed assets
remain in the ignored `meshes/` and `reference-images/` folders.

Before implementing takeoff/landing: resolve the flagged square-ended
attachments and imperfectly coaxial sleeves, validate the front-slide rail stop,
and solve fold/closure angles and stops against the flight
reference. No timing, actuator waits, or takeoff/landing sequence has been introduced.
Manual sliders use exploratory +/-180 degree ranges and the approximate 0–0.5 m
slide range; these are not verified mechanical/collision limits. Unresolved axes
use explicitly marked provisional transverse axes in the posing page.
