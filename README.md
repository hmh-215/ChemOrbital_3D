# ChemOrbital 3D

An interactive 3D web app for General Chemistry. Build molecules from atomic and hybrid orbitals, turn and move them by hand, and see how the lobes overlap into σ, π and δ bonds.

**[Open the live demo](https://hmh-215.github.io/ChemOrbital_3D/)**

![Benzene in the editor](docs/screenshots/editor_benzene.jpg)

> [!NOTE]
> This is a teaching model, not a quantum chemistry calculation. Lobe shapes and geometries are idealized so that hybridization, σ and π bonds are easy to see. Orbital phase is left out on purpose.

## Colors

- **Red (σ):** hybrid lobes and s orbitals, which point along a bond.
- **Blue (π):** unhybridized p and d orbitals, which overlap side-on. One that points straight along a bond, like the p orbital of F in HF, makes a σ bond and turns red.

## Build a molecule

**Ethylene in four steps**

1. Choose the **Build** tool, pick **C** in the bottom bar and click the canvas.
2. Click one of its lobes. A second carbon bonds there; a preview shows where it will go.
3. Choose the **Bond** tool and drag from one carbon to the other. The single bond becomes double: both carbons turn sp², their p orbitals line up and the π cloud appears.
4. Click empty space to clear the selection, then click **Fill with H** in the panel.

| Tool | Key | What it does |
| :--- | :--- | :--- |
| Move | V | Drag an atom, or drag an arrow to move along one axis |
| Turn | R | Drag a ring to turn the atom and what is bonded to it in 15° steps. Hold Alt for 1° |
| Build | B | Click a lobe to attach an atom, or empty space to place one |
| Bond | L | Drag from atom to atom. Repeat for single, double, triple |
| Box | M | Drag a box to select. Shift+drag does this with any tool |

The bar with elements and orbitals appears only with the Build tool. Click an element again to go to its next orbital.

| Camera | Mouse |
| :--- | :--- |
| Change the angle | Right-drag with any tool, or drag empty space with the Turn tool |
| Move the view | Drag empty space with any tool except Turn and Box, or middle-drag |
| Zoom | Scroll |

![Turning an orbital](docs/screenshots/editor_turn.jpg)

## The Edit panel

It shows only what applies to the current selection, and every change applies to all selected atoms.

- **Orbital**: sp to sp³d², s, p and d orbitals, with shape outlines and nodal surfaces.
- **Restore ideal shape** appears when bond angles or lengths are off, or a π bond is broken. It swings the attached groups back onto the lobes and resets the bond lengths. Rings keep their shape.
- **Bond** (two atoms selected): none, single, double or triple, and the state of each overlap.
- Name, element, color and nucleus size.

**Advanced settings** is folded by default. It has buttons that turn the selection by 1°, 15° or 90°, and a slider for the length of each bond.

## Turn and move

- **Turning an atom carries everything bonded to it**, so lobes stay on their bonds. The X ring follows one of the atom's bonds (a π bond first) and twists only this side of it. In ethylene, a quarter twist breaks the π bond.
- **Moving an atom stretches its bonds**, and the orbitals at both ends turn to follow. A readout shows each length; 100% is the usual one.

Orbital size, opacity, back lobes and labels are in the **Display** menu.

## On a phone

| Gesture | Action |
| :--- | :--- |
| One finger | Drag a handle or a selected atom. On empty space, move the view, or change the camera angle with the Turn tool |
| Two fingers | Drag to change the camera angle, pinch to zoom, with any tool |
| Tap, hold an atom | Select it, add it to the selection |
| Double-tap | Center on an atom; on empty space, fit the view |
| Swipe the tab bar | Fold the panel down or up |

## Shortcuts

| Keys | Action |
| :--- | :--- |
| H C N O F P S | Build with that element. Press again for its next orbital |
| Shift+C | Build with chlorine |
| 1 2 3 4 5, 0 | sp, sp², sp³, sp³d, sp³d² on the selection, or hide the orbital |
| Shift+H | Fill with hydrogen |
| A | Restore the ideal shape |
| Arrow keys | Nudge atoms, or turn them with the Turn tool |
| Ctrl+click | Add to or remove from the selection |
| Double-click | Center on an atom. With Shift, select every atom of that element; add Ctrl to keep the current selection |
| Ctrl+A, Esc | Select all, select none |
| Ctrl+D, Del | Duplicate, delete |
| Ctrl+Z, Ctrl+Y | Undo, redo (100 steps) |
| Home, ? | Fit view, show shortcuts |

## Examples and links

The **Examples** tab groups them by topic:

- **Single bonds:** H₂, methane, water
- **Double and triple bonds:** ethylene, acetylene, O₂, CO₂, SO₂
- **Rings and sheets:** benzene, cyclohexane (chair and boat), graphene
- **More than four electron pairs:** PCl₅, SF₆
- **Atomic orbitals:** the five d orbitals

Open one directly with `?preset=`: `ch4`, `c2h4`, `c2h2`, `benzene`, `chair`, `boat`, `graphene`, `pcl5`, `sf6`, `so2`, `h2o` or `d`. Add `&mode=build` or `&mode=box` to start with that tool.

## Run it locally

There is no build step and nothing to install. The page uses JavaScript modules, so serve the folder instead of opening the file:

```
python -m http.server 8000
```

Then open <http://localhost:8000>. The tests run in the browser at <http://localhost:8000/tests/>.

## Code

| Folder | Role |
| :--- | :--- |
| `src/chemistry/` | Molecule data and rules: elements, orbitals, geometry, overlaps, formula. No drawing |
| `src/editor/` | `Editor` holds the state and every action; one action is one undo step. Also the examples |
| `src/scene/` | Three.js view, orbital meshes, handles and pointer input. Draws only when something changed |
| `src/ui/` | Tool bar, side panel and shortcuts |
| `src/core/` | Events and undo history |
| `css/` | `tokens.css` (colors, themes), `layout.css`, `controls.css` |
| `lib/` | Three.js r128 and OrbitControls, bundled for offline use |

To add an orbital, edit the table in `src/chemistry/orbitals.js`. To add an example, edit `src/editor/presets.js` and put it in one of the groups there.
