// Run before first paint. Ignore unavailable storage and invalid saved values.
const displayPrefs = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const options = {theme:['matrix','classic','crt'], quality:['auto','ultra','high','low','off']};
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('matrix-terminal')) || {}; } catch {}
  const state = {};
  for (const [key, choices] of Object.entries(options))
    state[key] = choices.includes(saved[key]) ? saved[key] : choices[0];
  state.motion = saved.motion !== false;
  state.phosphor = saved.phosphor !== false;

  function apply() {
    const data = document.documentElement.dataset;
    data.theme = state.theme;
    data.effects = state.phosphor && state.quality !== 'off' ? 'on' : 'off';
    data.animate = state.motion && !reduced.matches && state.quality !== 'off' ? 'yes' : 'no';
    window.dispatchEvent(new Event('displaychange'));
  }
  function change(key,value) {
    if (options[key] && !options[key].includes(value)) return false;
    state[key] = value;
    try { localStorage.setItem('matrix-terminal', JSON.stringify(state)); } catch {}
    apply();
    return true;
  }
  reduced.addEventListener?.('change', apply);
  apply();
  return {state,change,options,reduced};
})();
