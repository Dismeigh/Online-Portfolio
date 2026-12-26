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
  const f = ACT[el.dataset.act]; if(!f)return;
  if(kind!=='submit'&&kind!=='click')return f(el,e);
  if(el.dataset.pending){e.preventDefault();return}
  const result=f(el,e);
  if(result?.then){
    el.dataset.pending='1';el.setAttribute('aria-busy','true');
    result.catch(x=>toast(x.message||'Please try again.')).finally(()=>{delete el.dataset.pending;el.removeAttribute('aria-busy')});
  }
}
document.addEventListener('click', e => fire(e, 'click'));
document.addEventListener('submit', e => fire(e, 'submit'));
document.addEventListener('input', e => fire(e, 'input'));
document.addEventListener('change', e => fire(e, 'change'));
$('#scrim').addEventListener('click', closeSheet); $('#sheetX').addEventListener('click', closeSheet);
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
addEventListener('hashchange', () => { if (/^#(invite|reset)=/.test(location.hash)) boot(); });
HealthPanel.install();Planning.install();Assist.install();DWPlus.install();Together.install();Refine.install();Moments.install();ThemeGallery.install();Daily.install();Living.install();DWLook.install();
installSleep();
bindTimeline();
installDashboard();
window.dwStarting=true;
Edition.install();
boot().then(()=>window.dwBoot?.ready()).catch(e=>{console.error(e);window.dwBoot?.fail()});
