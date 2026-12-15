export interface TrackColorTheme {
  id: string
  name: string
  baseHex: string
  rmsLight: string
  rmsMain: string
  rmsDark: string
  peakLight: string
  peakMain: string
}

export const TRACK_COLORS: TrackColorTheme[] = [
  {
    id: 'purple', name: 'Plum', baseHex: '#8a6b8f',
    rmsLight: 'rgba(170, 148, 174, 0.9)', rmsMain: 'rgba(138, 107, 143, 0.95)', rmsDark: 'rgba(89, 69, 92, 0.5)',
    peakLight: 'rgba(190, 173, 193, 0.35)', peakMain: 'rgba(138, 107, 143, 0.4)'
  },
  {
    id: 'blue', name: 'Steel', baseHex: '#4f7396',
    rmsLight: 'rgba(128, 154, 179, 0.9)', rmsMain: 'rgba(79, 115, 150, 0.95)', rmsDark: 'rgba(51, 74, 97, 0.5)',
    peakLight: 'rgba(158, 178, 197, 0.35)', peakMain: 'rgba(79, 115, 150, 0.4)'
  },
  {
    id: 'cyan', name: 'Teal', baseHex: '#4d8f96',
    rmsLight: 'rgba(126, 174, 179, 0.9)', rmsMain: 'rgba(77, 143, 150, 0.95)', rmsDark: 'rgba(50, 92, 97, 0.5)',
    peakLight: 'rgba(157, 193, 197, 0.35)', peakMain: 'rgba(77, 143, 150, 0.4)'
  },
  {
    id: 'emerald', name: 'Moss', baseHex: '#5c8c62',
    rmsLight: 'rgba(137, 172, 141, 0.9)', rmsMain: 'rgba(92, 140, 98, 0.95)', rmsDark: 'rgba(59, 91, 63, 0.5)',
    peakLight: 'rgba(165, 191, 168, 0.35)', peakMain: 'rgba(92, 140, 98, 0.4)'
  },
  {
    id: 'green', name: 'Olive', baseHex: '#7d8f4f',
    rmsLight: 'rgba(161, 174, 128, 0.9)', rmsMain: 'rgba(125, 143, 79, 0.95)', rmsDark: 'rgba(81, 92, 51, 0.5)',
    peakLight: 'rgba(183, 193, 158, 0.35)', peakMain: 'rgba(125, 143, 79, 0.4)'
  },
  {
    id: 'yellow', name: 'Brass', baseHex: '#b08a3e',
    rmsLight: 'rgba(198, 170, 116, 0.9)', rmsMain: 'rgba(176, 138, 62, 0.95)', rmsDark: 'rgba(114, 89, 40, 0.5)',
    peakLight: 'rgba(211, 190, 148, 0.35)', peakMain: 'rgba(176, 138, 62, 0.4)'
  },
  {
    id: 'orange', name: 'Clay', baseHex: '#b06a4e',
    rmsLight: 'rgba(198, 147, 127, 0.9)', rmsMain: 'rgba(176, 106, 78, 0.95)', rmsDark: 'rgba(114, 68, 50, 0.5)',
    peakLight: 'rgba(211, 173, 157, 0.35)', peakMain: 'rgba(176, 106, 78, 0.4)'
  },
  {
    id: 'red', name: 'Rust', baseHex: '#a85747',
    rmsLight: 'rgba(192, 134, 122, 0.9)', rmsMain: 'rgba(168, 87, 71, 0.95)', rmsDark: 'rgba(109, 56, 46, 0.5)',
    peakLight: 'rgba(207, 162, 153, 0.35)', peakMain: 'rgba(168, 87, 71, 0.4)'
  },
  {
    id: 'pink', name: 'Rose', baseHex: '#a87a72',
    rmsLight: 'rgba(192, 159, 153, 0.9)', rmsMain: 'rgba(168, 122, 114, 0.95)', rmsDark: 'rgba(109, 79, 74, 0.5)',
    peakLight: 'rgba(207, 181, 177, 0.35)', peakMain: 'rgba(168, 122, 114, 0.4)'
  },
  {
    id: 'slate', name: 'Slate', baseHex: '#6b7580',
    rmsLight: 'rgba(148, 155, 163, 0.9)', rmsMain: 'rgba(107, 117, 128, 0.95)', rmsDark: 'rgba(69, 76, 83, 0.5)',
    peakLight: 'rgba(173, 179, 185, 0.35)', peakMain: 'rgba(107, 117, 128, 0.4)'
  }
]
