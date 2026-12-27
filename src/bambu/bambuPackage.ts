import { strToU8, zipSync } from 'fflate'
import { md5 } from 'js-md5'
import { FILAMENT, NOZZLE, PRINTER_MODEL, STUDIO_SETTINGS, STUDIO_VERSION } from './studioSettings'

/**
 * Bambu Studio does not open a plain G-code file that feeds no filament, so it cannot send one to the printer. It does
 * open its own format for a sliced plate, a zip file with the G-code in it, and sends that as it is.
 */
export interface PackageInput {
  readonly title: string
  /** Goes in byte for byte, so what was checked is what runs. */
  readonly gcode: string
  readonly seconds: number
  /** PNG files of the drawing on the bed. */
  readonly picture: Uint8Array
  readonly smallPicture: Uint8Array
}

const GCODE = 'Metadata/plate_1.gcode'
const PICTURE = 'Metadata/plate_1.png'
const SMALL_PICTURE = 'Metadata/plate_1_small.png'
const PLATE = 'Metadata/plate_1.json'
const MODEL = '3D/3dmodel.model'

const XML = '<?xml version="1.0" encoding="UTF-8"?>'
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006'
const BAMBU = 'http://schemas.bambulab.com/package/2021'
const MICROSOFT = 'http://schemas.microsoft.com/3dmanufacturing'

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escapeXml = (text: string): string => text.replace(/[&<>"]/g, (character) => ENTITIES[character])

const contentTypes = `${XML}
<Types xmlns="${PACKAGE}/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="png" ContentType="image/png"/>
 <Default Extension="gcode" ContentType="text/x.gcode"/>
</Types>`

const relationships = (targets: readonly (readonly [target: string, type: string])[]): string => `${XML}
<Relationships xmlns="${PACKAGE}/relationships">
${targets.map(([target, type], i) => ` <Relationship Target="/${target}" Id="rel-${i + 1}" Type="${type}"/>`).join('\n')}
</Relationships>`

const metadata = (values: Readonly<Record<string, string | number>>): string =>
  Object.entries(values).map(([key, value]) => `    <metadata key="${key}" value="${value}"/>`).join('\n')

/** A 3MF file has to have a model. This one is empty. */
const emptyModel = (title: string): string => `${XML}
<model unit="millimeter" xml:lang="en-US" xmlns="${MICROSOFT}/core/2015/02" xmlns:BambuStudio="${BAMBU}">
 <metadata name="Application">BambuStudio-${STUDIO_VERSION}</metadata>
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <metadata name="Title">${escapeXml(title)}</metadata>
 <resources>
 </resources>
 <build/>
</model>`

const plateSettings = `${XML}
<config>
  <plate>
${metadata({ plater_id: 1, plater_name: '', locked: 'false', gcode_file: GCODE, thumbnail_file: PICTURE, top_file: PICTURE, pick_file: PICTURE, pattern_bbox_file: PLATE })}
  </plate>
</config>`

/** The hundredth of a gram stands for no filament at all. Bambu Studio has never been tried with a plate that weighs nothing. */
const sliceInfo = (seconds: number): string => `${XML}
<config>
  <header>
    <header_item key="X-BBL-Client-Type" value="slicer"/>
    <header_item key="X-BBL-Client-Version" value="${STUDIO_VERSION}"/>
  </header>
  <plate>
${metadata({
  index: 1,
  extruder_type: 0,
  nozzle_volume_type: 0,
  printer_model_id: PRINTER_MODEL,
  nozzle_diameters: NOZZLE,
  timelapse_type: 0,
  prediction: Math.round(seconds),
  weight: 0.01,
  outside: 'false',
  support_used: 'false',
  label_object_enabled: 'false',
  filament_maps: 1,
})}
    <filament id="1" tray_info_idx="${FILAMENT.id}" type="${FILAMENT.type}" color="${FILAMENT.color}" used_m="0.01" used_g="0.01"/>
  </plate>
</config>`

const plate = {
  bbox_all: [0, 0, 180, 180],
  bbox_objects: [],
  bed_type: 'textured_plate',
  filament_colors: [FILAMENT.color],
  filament_ids: [0],
  first_extruder: 0,
  is_seq_print: false,
  nozzle_diameter: Number(NOZZLE),
  version: 2,
}

/** A checked G-code file, in the format that Bambu Studio opens and sends over the network. */
export function bambuPackage({ title, gcode, seconds, picture, smallPicture }: PackageInput): Uint8Array<ArrayBuffer> {
  const code = strToU8(gcode)
  const texts: Readonly<Record<string, string>> = {
    '[Content_Types].xml': contentTypes,
    '_rels/.rels': relationships([
      [MODEL, `${MICROSOFT}/2013/01/3dmodel`],
      [PICTURE, `${PACKAGE}/relationships/metadata/thumbnail`],
      [PICTURE, `${BAMBU}/cover-thumbnail-middle`],
      [SMALL_PICTURE, `${BAMBU}/cover-thumbnail-small`],
    ]),
    [MODEL]: emptyModel(title),
    'Metadata/_rels/model_settings.config.rels': relationships([[GCODE, `${BAMBU}/gcode`]]),
    'Metadata/model_settings.config': plateSettings,
    'Metadata/slice_info.config': sliceInfo(seconds),
    'Metadata/project_settings.config': JSON.stringify(STUDIO_SETTINGS, null, 4),
    [PLATE]: JSON.stringify(plate),
    [`${GCODE}.md5`]: md5(code).toUpperCase(),
  }
  return zipSync({
    ...Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, strToU8(text)])),
    [GCODE]: code,
    [PICTURE]: picture,
    [SMALL_PICTURE]: smallPicture,
  })
}
