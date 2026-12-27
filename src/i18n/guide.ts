import { site } from './site'
import { toolText } from './tool'

export type GuideId = 'need' | 'print' | 'fit' | 'pen' | 'first-runs' | 'measure' | 'draw' | 'start' | 'back'

export interface GuideSection {
  readonly id: GuideId
  readonly title: string
  readonly points: readonly string[]
}

const { files, firstRun } = site
const { heightTest, calibration, dialog, save } = toolText

/** Every word of the setup guide. What the tool or the project page already says is said in the same words. */
export const guide = {
  title: 'Setting up the A1 mini pen plotter',
  lead: 'From printing the parts to the first drawing, in the order to do it.',
  sections: [
    {
      id: 'need',
      title: 'What you need',
      points: ['A Bambu Lab A1 mini.', 'A STABILO point 88, 0.4 mm, straight from the box.', 'About 50 g of PLA or PETG.', 'Paper, and clips to hold it on the bed. The tool has A6 and A5 sheets, the largest sheet, and custom sizes.', 'The microSD card.'],
    },
    {
      id: 'print',
      title: 'Print the parts',
      points: [
        `Print the mount and the test rings first. Mount: ${files.mountPrint}. Test rings: ${files.ringsPrint}.`,
        'Slide the rings into the mount one by one. Count the dots on the one that slides best.',
        `Print the pen carrier with the same number of dots on its head. Pen carrier: ${files.carrierPrint}.`,
      ],
    },
    {
      id: 'fit',
      title: 'Fit the mount',
      points: [
        'Let the printer cool and switch it off before you change the cover.',
        'Take off the print head’s white front cover. The mount goes in its place.',
        'Put the top two hooks in first, then click in the bottom two. There’s nothing to screw, glue or drill.',
        'Keep the nozzle and the bed cold while the pen is in.',
      ],
    },
    {
      id: 'pen',
      title: 'Put in the pen',
      points: [
        'The very first run is without the pen carrier, so leave it out for now. This is how it goes in after that.',
        'Push the pen into the carrier until its black ring stops on the cone inside.',
        'Put the carrier into the mount from above.',
        'Park the pen: turn the carrier to the side, so that its rib sits in the notch on the sleeve’s rim. The tip is now higher than the nozzle.',
      ],
    },
    {
      id: 'start',
      title: 'Before you press start',
      points: [
        'Put the sheet where the tool shows it on the bed. The clips go at the left and right edges of the bed. If you clip a smaller sheet at its own edges, keep the drawing at least 10 mm from the clips.',
        ...dialog.steps,
      ],
    },
    { id: 'first-runs', title: firstRun.title, points: [...firstRun.steps.map(({ title, text }) => `${title}. ${text}`), 'Park the pen again after every one of these runs. Every run homes first.'] },
    {
      id: 'measure',
      title: 'Height test and calibration',
      points: [
        `Height test: ${heightTest.body}`,
        heightTest.watch,
        `${heightTest.how} Enter the number in the tool, and it saves the contact height.`,
        `Calibration file: ${calibration.body}`,
        `${calibration.order} Enter where the dot landed, and the tool corrects the pen’s offset.`,
      ],
    },
    {
      id: 'draw',
      title: 'Make a drawing',
      points: [
        'Open an SVG, PNG or JPG in the tool, or one of its templates and patterns.',
        'Choose the sheet, and set the size and place of the drawing on it.',
        `Every file is checked before it can be saved. Wait for “${save.passed}”`,
        `${save.actions.card}: put the file on the card itself, not inside a folder, and start it from the printer. Bambu Studio cannot open this one.`,
        `${save.actions.bambu}: ${dialog.untriedWay}`,
        ...dialog.ways.bambu,
      ],
    },
    {
      id: 'back',
      title: 'Back to printing',
      points: ['Let the printer cool and switch it off.', 'Pull the mount off, and click the white front cover back on. Nothing on the printer is changed for good.'],
    },
  ] satisfies readonly GuideSection[] as readonly GuideSection[],
  links: {
    model: 'Why the parts look like this',
    height: 'Open the height test',
    calibrate: 'Open the calibration file',
    tool: 'Open the tool',
  },
}
