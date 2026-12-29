// Full screen for the whole page. Safari on the iPhone only offers it for videos, a tip explains the way around that.
const root = document.documentElement;
const enter = root.requestFullscreen ?? root.webkitRequestFullscreen;
const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
const change = 'onfullscreenchange' in document ? 'fullscreenchange' : 'webkitfullscreenchange';
const active = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);

// Returns the function that switches it on and off.
// `onLeave`: called when it ends with Esc or a gesture instead of a button
export function setupFullscreen(onLeave) {
  const buttons = document.querySelectorAll('[data-fullscreen]');
  const tip = document.getElementById('fullscreen-tip');
  const possible = enter && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled);
  const iPhone = /iPhone|iPod/.test(navigator.userAgent);

  // Opened from the home screen of an iPhone, the game fills the screen already
  if (!possible && (!iPhone || navigator.standalone)) {
    for (const button of buttons) button.classList.add('hidden');
    return () => {};
  }

  let tipTimer = 0;
  const hideTip = () => tip.classList.add('hidden');
  const showTip = () => {
    tip.classList.remove('hidden');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTip, 8000);
  };
  tip.addEventListener('click', hideTip);

  let byButton = false;
  const toggle = () => {
    if (!possible) {
      if (tip.classList.contains('hidden')) showTip();
      else hideTip();
    } else {
      byButton = active();
      const done = byButton ? exit.call(document) : enter.call(root, { navigationUI: 'hide' });
      done?.catch(() => { byButton = false; }); // the browser may refuse
    }
  };
  document.addEventListener(change, () => {
    const on = active();
    for (const button of buttons) button.setAttribute('aria-pressed', String(on));
    if (!on && !byButton) onLeave();
    byButton = false;
  });
  for (const button of buttons) button.addEventListener('click', toggle);
  return toggle;
}
