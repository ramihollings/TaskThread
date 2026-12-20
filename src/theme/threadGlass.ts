// Shared translucent layers stay readable over the light at the top of Thread pages.
export const threadGlass = {
  dark: {
    fill: 'rgba(31,41,59,0.72)',
    edge: 'rgba(187,214,255,0.18)',
    shine: 'rgba(220,239,255,0.28)',
    selection: 'rgba(164,200,255,0.18)',
    selectedText: '#EAF5FF',
  },
  light: {
    fill: 'rgba(255,255,255,0.72)',
    edge: 'rgba(75,109,158,0.21)',
    shine: '#FFFFFF',
    selection: '#E0EDFF',
    selectedText: '#183E86',
  },
};
