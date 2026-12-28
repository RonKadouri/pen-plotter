import { site } from './site'

/** Every word on the page about the model. */
export const model = {
  hero: {
    title: 'Two printed parts hold the pen',
    text: 'This kit turns a Bambu Lab A1 mini into a pen plotter. The mount takes the place of the front cover. The pen carrier drops into the mount, and the pen pushes into the carrier.',
    picture: 'The kit in drawing position: mount, pen carrier and pen',
  },
  line: {
    title: 'Three pieces on one line',
    text: 'The pen, the carrier and the mount all share one straight line, so the pen can only move along it.',
    picture: 'The three pieces pulled apart along one line: mount, pen carrier and pen',
    pieces: [
      { name: 'Mount', text: 'It clips onto the print head where the front cover was, and gives the pen a straight path to slide in.' },
      { name: 'Pen carrier', text: 'It slides up and down in the mount. It grips the pen and adds the weight that lets it draw.' },
      { name: 'Pen', text: 'A STABILO point 88, straight from the box. You don’t cut it, glue it or take it apart.' },
    ],
  },
  reasons: {
    title: 'Why it looks like this',
    text: 'Every odd shape on the model is there for a reason. These are the six that matter most.',
    hooks: {
      name: 'It uses the cover’s own hooks',
      text: 'The mount holds on with four hooks, in the same places as the ones on the cover. The top two go in first, then the bottom two click. There’s nothing to screw, glue or drill.',
      picture: 'The back of the mount, with its four hooks in orange',
    },
    lean: {
      name: 'The pen leans 20°',
      text: 'A straight pen would have to stand out in front of the whole holder. Leaning it brings the tip back under the mount, about 15 mm in front of the nozzle.',
      picture: 'Side view: the pen leans 20 degrees and its tip lands 15 mm in front of the nozzle',
    },
    weight: {
      name: 'Weight does the pressing',
      text: 'The carrier isn’t locked in place. It slides, and its own weight rests the pen on the paper. If the paper is a little higher in one corner, the pen rides up with it. That’s why the carrier prints solid: the plastic is the weight.',
      picture: 'Side view: the carrier slides up and down in the mount, and its weight rests the pen on the paper',
    },
    seat: {
      name: 'The pen always stops in the same place',
      text: 'There’s a cone inside the carrier. The pen goes in until the black ring near its tip lands on that cone, 19.2 mm from the point. A new pen stops where the last one did, so you can change color without measuring.',
      picture: 'Cut through the lower end: the ring of the pen rests on a cone inside the carrier, 19.2 mm above the tip',
    },
    grip: {
      name: 'Six sides hold six sides',
      text: 'The pen has six flat sides, so the hole has six too. A curved finger, printed as part of the carrier, presses the pen into the opposite corner and keeps it from turning.',
      picture: 'Cut across the carrier: a six-sided hole and a curved finger hold the six-sided pen',
    },
    bore: {
      name: 'It rests on two points',
      text: 'The hole in the mount is a rounded square standing on its corner. The round carrier can only touch it in four places, and because it leans, it settles on the front two. That’s what keeps it from rocking.',
      picture: 'Cut across the mount: the round carrier touches the hole at four places and rests on the front two, with its rib in the slot',
    },
  },
  gains: {
    title: 'What you get from it',
    parts: { figure: '2', name: 'parts to print', text: 'Both fit on one plate, and together they use about 50 g of filament.', picture: 'Both parts standing on one 180 mm print plate' },
    screws: { figure: '0', name: 'screws, springs or glue', text: 'The mount clips on and the carrier drops in. The only parts that bend are printed ones.' },
    height: { figure: '1', name: 'height to remember', text: 'The tip sits 12 mm below the nozzle, so every drawing starts from the same number.' },
    printer: { name: 'It’s still a 3D printer', text: 'Pull the mount off, click the front cover back on, and print again. Nothing on the printer is changed for good.' },
    rings: {
      name: 'It fits your printer, not just ours',
      text: 'Every printer makes parts a hair bigger or smaller. Four small test rings show which size slides best in your mount, before you spend filament on the carrier.',
      picture: 'Four small test rings, marked with one to four dots',
    },
  },
  details: {
    title: 'Details',
    rows: [
      { name: 'Printer', value: 'Bambu Lab A1 mini' },
      { name: 'Pen', value: 'STABILO point 88, 0.4 mm' },
      { name: 'Printed parts', value: 'Mount and pen carrier' },
      { name: 'Filament', value: 'About 50 g of PLA or PETG' },
      { name: 'Mount settings', value: site.files.mountPrint },
      { name: 'Carrier settings', value: site.files.carrierPrint },
      { name: 'Supports', value: 'Under the mount’s hooks only' },
      { name: 'Pen angle', value: '20°' },
      { name: 'Tip position', value: '12 mm below the nozzle, about 15 mm in front of it' },
    ],
  },
  small: {
    title: 'Small print',
    lines: [
      'Keep the nozzle and the bed cold while the pen is in. Let the printer cool and switch it off before you change the cover.',
      'The mount’s outline and hook positions were measured from “Customizable Extruder Front Cover for Bambu A1/A1M” by VPrint on MakerWorld. Original licence: CC BY-NC-SA 4.0.',
      'What changed: the mount is a new part drawn from those measurements, with a holder for a pen. The pen carrier and the paper clips are Ron Kadouri’s own design.',
      'This model is shared under the same licence, CC BY-NC-SA.',
      'Bambu Lab and STABILO are trademarks of their owners. This project isn’t connected to either company.',
    ],
  },
}
