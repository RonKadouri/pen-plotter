import type { PrinterId } from '../core/printers'

/** The version whose files these are like. Bambu Studio warns about files from a newer version than itself. */
export const STUDIO_VERSION = '02.09.02.65'
/** What Bambu Studio and the printer call the A1 mini. */
export const PRINTER_MODEL = 'N1'
export const NOZZLE = '0.4'
/** The filament the file asks for. It is only a label, because the file never feeds any, but there has to be one. */
export const FILAMENT = { id: 'GFA00', type: 'PLA', color: '#000000' } as const

/**
 * The least that Bambu Studio needs to open the file without a warning: which of its own presets to show.
 * It holds no start or end commands and no temperatures, so that nothing here could ever heat.
 */
export const STUDIO_SETTINGS = {
  version: STUDIO_VERSION,
  name: 'project_settings',
  from: 'project',
  printer_technology: 'FFF',
  printer_model: 'Bambu Lab A1 mini',
  printer_variant: NOZZLE,
  printer_settings_id: 'Bambu Lab A1 mini 0.4 nozzle',
  print_settings_id: '0.20mm Standard @BBL A1M',
  filament_settings_id: ['Bambu PLA Basic @BBL A1M'],
  filament_ids: [FILAMENT.id],
  filament_type: [FILAMENT.type],
  filament_colour: [FILAMENT.color],
  filament_diameter: ['1.75'],
  filament_map: ['1'],
  nozzle_diameter: [NOZZLE],
  printable_area: ['0x0', '180x0', '180x180', '0x180'],
  printable_height: '180',
  curr_bed_type: 'Textured PEI Plate',
  gcode_flavor: 'marlin',
  // One for the process, one for the filament and one for the printer: nothing differs from Bambu's own.
  different_settings_to_system: ['', '', ''],
  inherits_group: ['', '', ''],
} as const

/** A package names one printer, and only one for the A1 mini was ever opened in Bambu Studio. */
export const canSendFromBambuStudio = (printer: PrinterId): boolean => printer === 'a1-mini'
