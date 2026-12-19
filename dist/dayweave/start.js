'use strict';
// ---------- delegated events ----------
function fire(e, kind) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const isForm = el.tagName === 'FORM';
  if (kind === 'submit' ? !isForm : isForm) return;
  if (kind === 'click' && /^(INPUT|SELECT)$/.test(el.tagName)) return;
  if ((kind === 'input' || kind === 'change') && !/^(INPUT|SELECT)$/.test(el.tagName)) return;
  if (kind === 'input' && (el.type === 'checkbox' || el.type === 'file')) return;
  if (kind === 'change' && el.type !== 'checkbox' && el.type !== 'color' && el.type !== 'file') return;
  const f = ACT[el.dataset.act]; if (f) f(el, e);
}
document.addEventListener('click', e => fire(e, 'click'));
document.addEventListener('submit', e => fire(e, 'submit'));
document.addEventListener('input', e => fire(e, 'input'));
document.addEventListener('change', e => fire(e, 'change'));
$('#scrim').addEventListener('click', closeSheet); $('#sheetX').addEventListener('click', closeSheet);
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
addEventListener('hashchange', () => { if (/^#(invite|reset)=/.test(location.hash)) boot(); });
HealthPanel.install();Schedule25.install();Planning.install();Assist.install();DWPlus.install();Together.install();Refine.install();Moments.install();ThemeGallery.install();Daily.install();Living.install();DWLook.install();
installSleep();
bindTimeline();
installDashboard();
window.dwStarting=true;
Edition.install();
boot().then(()=>window.dwBoot?.ready()).catch(e=>{console.error(e);window.dwBoot?.fail()});
