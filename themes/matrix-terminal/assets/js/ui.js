'use strict';
const byId = id => document.getElementById(id);
const labels = JSON.parse(byId('labels').textContent);
const {state, change, options, reduced} = displayPrefs;

function syncControls() {
  for (const [key,value] of Object.entries(state)) {
    if (typeof value === 'boolean') byId(key).checked = value;
    else byId(key).value = value;
  }
  byId('motion').disabled = reduced.matches;
  if (reduced.matches) byId('motion').checked = false;
}
byId('settings').hidden = false;
syncControls();
window.addEventListener('displaychange', syncControls);
for (const key of Object.keys(state))
  byId(key).onchange = e => change(key, options[key] ? e.target.value : e.target.checked);

for (const menu of document.querySelectorAll('.bar details')) {
  document.addEventListener('click', e => {
    if (!menu.contains(e.target)) menu.open = false;
  });
  menu.onkeydown = e => {
    if (e.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  };
}

for (const block of document.querySelectorAll('article .highlight, article pre')) {
  if (block.matches('pre') && block.closest('.highlight')) continue;
  // Unlabelled fences directly inside quotes are prose notes.
  if (block.matches('blockquote > pre') && block.querySelector(':scope > code:not([class])')) continue;
  const code = block.querySelector('td:last-child pre') || block.querySelector('pre') || block;
  const button = document.createElement('button');
  button.className = 'copy';
  button.textContent = labels.copy;
  button.onclick = async () => {
    const clean = code.cloneNode(true);
    clean.querySelectorAll('.ln,.lnt').forEach(n => n.remove());
    try {
      await navigator.clipboard.writeText(clean.textContent);
      button.textContent = labels.copied;
    } catch { button.textContent = labels.failed; }
    setTimeout(() => button.textContent = labels.copy, 2000);
  };
  block.before(button);
}

document.addEventListener('DOMContentLoaded', () => {
  window.renderMathInElement?.(byId('main'));
  if (!window.PhotoSwipe) return;
  const root = document.querySelector('.pswp');
  const links = [...document.querySelectorAll('figure a[data-width]')];
  const items = links.map(a => ({src:a.href, w:+a.dataset.width, h:+a.dataset.height}));
  links.forEach((link,index) => {
    link.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const viewer = new PhotoSwipe(root, null, items, {
        index, history:false, showAnimationDuration:0, hideAnimationDuration:0
      });
      root.querySelectorAll('button').forEach(b => b.onclick = () => viewer[b.dataset.action]());
      viewer.listen('destroy', () => {
        for (const sibling of root.parentElement.children) sibling.inert = false;
        link.focus();
      });
      for (const sibling of root.parentElement.children) if (sibling !== root) sibling.inert = true;
      viewer.init();
    };
  });
});
