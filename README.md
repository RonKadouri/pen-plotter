# Bambu Lab A1 mini pen plotter

Two printed parts and a STABILO point 88 turn a Bambu Lab A1 mini into a pen plotter. A tool that runs in the browser turns SVG, PNG and JPG files into G-code for it.

**Site and tool: [penplotter.net](https://penplotter.net/)**

![The mount and the pen carrier with a pen in it](https://penplotter.net/og.png)

- [Setup guide](https://penplotter.net/guide/): printing, fitting, first runs, height test and calibration
- [The model](https://penplotter.net/model/): how the parts fit together, and why
- [The tool](https://penplotter.net/tool/): files stay in your browser, nothing is uploaded

## Before you use it

- The kit was printed and fitted on an A1 mini only. It has not been tested on the A1.
- The tool can save a `.gcode` file for the microSD card and a `.3mf` for Bambu Studio. No pen file has run from Bambu Studio yet.
- The first run is without the pen carrier. The pen has to be parked before every run after that, because the printer homes first and the nozzle goes down to the bed.
- Keep the nozzle and the bed cold while the pen is in, and keep a finger on the stop button.

Follow the [setup guide](https://penplotter.net/guide/) in its order.

## Print the parts

The files are in [`public/models`](https://github.com/RonKadouri/pen-plotter/tree/source/public/models).

1. Print the mount and the test rings.
2. Slide the rings into the mount, and count the dots on the one that slides best.
3. Print the pen carrier with the same number of dots. `a1-mini-pen-carrier` without a number is the one with two dots.

The print settings are on the [model page](https://penplotter.net/model/).

## Branches

| Branch | What it holds |
|---|---|
| [`source`](https://github.com/RonKadouri/pen-plotter/tree/source) | The code, the model files and the tests |
| [`main`](https://github.com/RonKadouri/pen-plotter/tree/main) | The built site, as GitHub Pages serves it |

## Run it on your computer

You need Node.js 24 (24.15 or later) or 26.

```bash
git clone -b source https://github.com/RonKadouri/pen-plotter.git
cd pen-plotter
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Checks the types, then writes the site to `dist` |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests on the built site. Run `npx playwright install chromium` once before |
| `npm run lint` | Linter |

## Where things are

| Folder | What is in it |
|---|---|
| `src/import` | Reads SVG files and pictures and turns them into lines |
| `src/plan`, `src/gcode` | Orders the lines and writes the G-code |
| `src/validate` | The checks every file has to pass before it can be saved |
| `src/bambu` | Packs the G-code into a `.3mf` |
| `src/ui`, `src/i18n` | The pages and their words |
| `public/models` | The printable files |
| `scripts` | Makes the model sizes, drawings and pages that are generated |

## Licence

The model files are under [CC BY-NC-SA 4.0](public/models/LICENSE.txt): print, change and share them with credit, not for commercial use. The code is under the [MIT licence](LICENSE).

### Credits

The mount's outline and hook positions were measured from "Customizable Extruder Front Cover for Bambu A1/A1M" by VPrint on MakerWorld (CC BY-NC-SA 4.0).

What changed: the mount is a new part drawn from those measurements, with a holder for a pen. The pen carrier and the paper clips are my own design.

Designed and built by Ron Kadouri. Not affiliated with Bambu Lab or STABILO.
