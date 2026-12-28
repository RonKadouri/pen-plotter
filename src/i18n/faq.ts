export interface Question {
  readonly question: string
  readonly answer: string
}

/** On the project page, and word for word in its structured data. */
export const FAQ: readonly Question[] = [
  {
    question: 'How do I turn a Bambu Lab A1 mini into a pen plotter?',
    answer: 'Print the mount and the pen carrier, clip the mount onto the print head in place of the white front cover, and put a STABILO point 88 in the carrier. Then open a drawing in the tool, save the G-code to the microSD card and run it on the printer. The first run is without the pen carrier, and the pen has to be parked before every run after that.',
  },
  { question: 'What do I need to print?', answer: 'The mount, the pen carrier and the test rings. The mount and carrier fit on one plate and use about 50 g of PLA or PETG.' },
  {
    question: 'Which pen does it use?',
    answer: 'A STABILO point 88, 0.4 mm, straight from the box. The carrier is shaped for this pen: its six sides and the black ring near the tip, which stops on a cone inside the carrier.',
  },
  { question: 'Do I need screws, springs or glue?', answer: 'No. The mount clips on and the carrier drops in.' },
  { question: 'Can I still use the A1 mini as a 3D printer?', answer: 'Yes. Pull the mount off, click the front cover back on, and print again.' },
  { question: 'How big can it draw?', answer: 'The drawing area is 160 by 164 mm. The tool has A6 and A5 sheets, the largest sheet, and custom sizes.' },
  { question: 'Which files can the tool open?', answer: 'SVG, PNG and JPG.' },
  {
    question: 'Can it draw a photo?',
    answer: 'Yes. A photo becomes hatching, dense in the dark and sparse in the light. A sketch becomes one line down the middle of each stroke, and a logo becomes its outline.',
  },
  { question: 'Are my files uploaded anywhere?', answer: 'No. The tool runs in your browser, and your files stay on your computer.' },
  {
    question: 'What should I do the first time?',
    answer: 'Run the height test with the pen carrier taken out, and check homing, the pause and Resume. Then run it with the pen on the paper, then the calibration file, then a drawing. Keep a finger on the stop button.',
  },
  {
    question: 'Why does the pen have to be parked before homing?',
    answer: 'During homing the nozzle goes down to the bed. Parked, the carrier’s rib sits in the notch on the sleeve’s rim and the tip is higher than the nozzle. The printer pauses after homing so you can lower the pen.',
  },
  {
    question: 'How do I get the file onto the printer?',
    answer: 'Save it for the microSD card and start it from the printer. The tool can also save a .3mf for Bambu Studio, but no pen file has run from Bambu Studio yet.',
  },
  { question: 'Does it work on the Bambu Lab A1?', answer: 'It hasn’t been tested. The kit was printed and fitted on an A1 mini only.' },
  { question: 'Is it free?', answer: 'Yes. The model is under CC BY-NC-SA 4.0, so you can print, change and share it with credit, but not for commercial use. The code is under the MIT licence.' },
]
