// Frosted surfaces share one tint from the topic map down to the dock.
export const threadGlass = {
  dark: {
    sheet: 'rgba(16,26,37,0.98)',
    fill: 'rgba(27,38,52,0.82)',
    edge: 'rgba(184,210,222,0.19)',
    shine: 'rgba(215,240,249,0.32)',
    selection: 'rgba(110,230,203,0.15)',
    selectedText: '#B2FFEA',
    lens: 'rgba(18,30,46,0.90)',
    sky: ['#10373E', '#131E35', '#302546'],
    fibers: ['#80F0D1', '#FFC398', '#C6B6FF', '#FFADC9'],
  },
  light: {
    sheet: 'rgba(244,250,249,0.98)',
    fill: 'rgba(255,255,255,0.82)',
    edge: 'rgba(49,91,103,0.20)',
    shine: '#FFFFFF',
    selection: '#D5F4EC',
    selectedText: '#005449',
    lens: 'rgba(255,255,255,0.93)',
    sky: ['#BEF2E9', '#E2F0FF', '#E8DBF8'],
    fibers: ['#006455', '#8F4010', '#5742A2', '#94315E'],
  },
} as const;
