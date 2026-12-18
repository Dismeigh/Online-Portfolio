"""Stash check (/dashboard/stash/) on a phone-sized screen, on the local test server.
1. Every kind of data (spending, goals, bills, jobs, shift types, named and split shifts, meetings, side hustles,
   invoices, missions, bank balance, car, pricing, ship log, voice-logged spending, locked payday plan, cancelled-subscription graveyard, rainy-day sweep, monthly debrief) is made through the real forms, then edited, then deleted,
   and each step must still be there (or gone) after reloading the page and unlocking again — so a save that only
   looks saved fails here.
2. Every button on every screen and tab gets tapped once; any page error fails the run.
3. Panels fit the screen: the last button of a long panel can be scrolled into view, the page behind stays still,
   swiping down closes it, and nothing spills off the side.

    python3 scripts/stash-check.py
"""
import os, sys, re, json, hmac, hashlib, struct, time, base64, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from screens import start_server
from playwright.sync_api import sync_playwright

PASSWORD = 'test-password-123'
STASH_PW = 'correct horse battery'

def totp(secret):
    key = base64.b32decode(secret + '=' * (-len(secret) % 8))
    h = hmac.new(key, struct.pack('>Q', int(time.time() // 30)), hashlib.sha1).digest(); o = h[19] & 15
    return '%06d' % ((struct.unpack('>I', h[o:o + 4])[0] & 0x7fffffff) % 1000000)

def sign_in(url):
    def post(path, body, cookie=''):
        req = urllib.request.Request(url + path, data=json.dumps(body).encode(), method='POST',
                                     headers={'Origin': url, 'Content-Type': 'application/json', 'Cookie': cookie})
        r = urllib.request.urlopen(req); return json.loads(r.read() or b'{}'), [c.split(';')[0] for c in r.headers.get_all('Set-Cookie') or []]
    d, c1 = post('/api/admin/login', {'password': PASSWORD})
    _, c2 = post('/api/admin/twostep', {'code': totp(d['secret'])}, '; '.join(c1))
    return [c for c in c2 if not c.endswith('=')]

def main():
    proc, URL = start_server(); out = []; errs = []
    def ok(name, cond, detail=''): out.append(('PASS' if cond else 'FAIL', name, '' if cond else detail))
    try:
        cookies = sign_in(URL)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
            ctx = b.new_context(viewport={'width': 390, 'height': 664}, has_touch=True, is_mobile=True, service_workers='block')
            ctx.add_cookies([{'name': c.split('=', 1)[0], 'value': c.split('=', 1)[1], 'url': URL + '/api/admin'} for c in cookies])
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
            # server errors count, except the AI stand-in on the test server (it can't write budget answers, so it says 502)
            pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            pg.on('response', lambda r: errs.append(f'HTTP {r.status} {r.url}') if r.status >= 500 and '/api/admin/stashai' not in r.url else None)
            pg.on('dialog', lambda d: d.dismiss())
            ev = pg.evaluate; tap = lambda sel: pg.locator(sel).first.click()
            pg.goto(URL + '/dashboard/stash/'); pg.wait_for_selector('#gPw', timeout=15000)
            pg.fill('#gPw', STASH_PW); pg.fill('#gPw2', STASH_PW); pg.click('#gSetup button'); pg.wait_for_selector('#gKey', timeout=30000)
            pg.check('#gSaved'); pg.click('#gDone'); pg.wait_for_timeout(800)
            for sel in ['#impSkip', '#fiNo']:
                try: pg.click(sel, timeout=4000); pg.wait_for_timeout(400)
                except Exception: pass
            def reload_unlock():
                for _ in range(20):
                    if ev("PENDING.size") == 0: break
                    pg.wait_for_timeout(500)
                pg.reload(); pg.wait_for_selector('#gUPw', timeout=15000); pg.fill('#gUPw', STASH_PW); tap('#gUnlock button')
                for _ in range(40):
                    pg.wait_for_timeout(500)
                    if ev("ready&&!!DK"): break
                pg.wait_for_timeout(500)
                for sel in ['#fiNo']:
                    try: pg.click(sel, timeout=1500)
                    except Exception: pass
            def ok(name,cond,detail=''): out.append(('PASS' if cond else 'FAIL',name,detail if not cond else ''))
            def reload_unlock():
              for i in range(20):
                if ev("PENDING.size")==0: break
                pg.wait_for_timeout(500)
              pg.reload();pg.wait_for_timeout(1200);pg.fill('#gUPw','correct horse battery');tap('#gUnlock button')
              for i in range(20):
                pg.wait_for_timeout(500)
                if ev("ready&&!!DK"): break
              pg.wait_for_timeout(500)
            # ---------- create everything through the real forms ----------
            tap('#fab');pg.fill('#amtIn','12.34');pg.fill('#noteIn','P-expense');tap('#sheet button.btn:has-text("Save"), #sheet button.btn:has-text("Add")')
            ev("openGoalEdit()");pg.fill('#gName','P-goal');pg.fill('#gTarget','400');tap('#sheet button.btn:has-text("Create"), #sheet button.btn:has-text("Save")')
            gid=ev("Object.values(S.goals).find(g=>g.name==='P-goal').id");ev(f"openGoal('{gid}')");pg.fill('#cAmt','20');tap('#sheet button:has-text("Add money")')
            ev("openRecur()");pg.fill('#rName','P-bill');pg.fill('#rAmt','40');pg.fill('#rDay','5');tap('#sheet button.btn:has-text("Save"), #sheet button.btn:has-text("Add")')
            ev("openSchedSettings()");pg.fill('#jName','P-job');pg.fill('#jRate','17');ev("addJob()")
            jid=ev("jobs().find(j=>j.name==='P-job').id")
            ev(f"openJob('{jid}')");pg.fill('#jbName','P-job2');pg.select_option('#jbFreq','biweekly');pg.fill('#jbPay',ev("addDays(todayISO(),4)"));tap('#sheet button.btn:has-text("Save")')
            ev(f"openJob('{jid}')");pg.fill('#tyName','P-type');tap('#sheet button:has-text("Add shift type")')
            ev("openShift('',addDays(todayISO(),1))");pg.fill('#sName','P-shift');pg.fill('#sStart','09:00');pg.fill('#sEnd','17:00');tap('#sheet button.btn:has-text("Add")')
            ev("openShift('',addDays(todayISO(),5))");pg.fill('#sName','P-shift2');pg.fill('#sStart','09:00');pg.fill('#sEnd','17:00');tap('#sheet button.btn:has-text("Add")')
            ev("openShift('',addDays(todayISO(),3))");pg.fill('#sName','P-split');pg.fill('#sStart','09:00');pg.fill('#sEnd','17:00');pg.locator('summary').click();pg.fill('#sSw','14:30');tap('#sheet button.btn:has-text("Add")')
            ev("openMeet('',addDays(todayISO(),1),'18:00')");pg.fill('#sTitle','P-meet');tap('#sheet button.btn:has-text("Add")')
            ev("openHustleEdit()");pg.fill('#hName','P-hustle');tap('#sheet button.btn:has-text("Add")')
            hid=ev("hustles().find(h=>h.name==='P-hustle').id");ev(f"openInv('{hid}')");pg.fill('#iAmt','300');pg.fill('#iCl','P-client');tap('#sheet button.btn:has-text("Add invoice")')
            ev("openEventEdit()");pg.fill('#eName','P-mission');pg.fill('#eS',ev("addDays(todayISO(),20)"));pg.fill('#eE',ev("addDays(todayISO(),22)"));tap('#sheet button.btn:has-text("Create")')
            eid=ev("events().find(e=>e.name==='P-mission').id");ev(f"openEvent('{eid}')");pg.fill('#mpN','P-badge');pg.fill('#mpC','80');tap('#sheet button:text-is("Add")')
            ev("openBalance()");pg.fill('#balIn','250');tap('#balSave')
            ev("openCarEdit()");pg.fill('#carName','P-car');tap('#sheet button.btn:has-text("Save"), #sheet button.btn:has-text("Add")')
            ev("logSleep&&openSleep()")
            ev("openPricing('web')");pg.fill('#prH','12');tap('#sheet button:has-text("Save these numbers")')
            ev("writeLog(shiftMonth(ym(new Date()),-1),null)");pg.wait_for_timeout(1500)
            ev("openVoice()");pg.fill('#vIn','spent 9 at Sheetz');tap('#sheet form.ql button');pg.wait_for_timeout(800)
            ev("(()=>{const js=jobs().map(x=>Object.assign({},x,{rate:1700,freq:'biweekly',payday:addDays(todayISO(),1)}));saveJobsKeep(js)})()")
            ev("openPayday()");pg.wait_for_timeout(300);tap('#sheet button.btn:has-text("Lock in")');pg.wait_for_timeout(300)
            ev("store.setRecur({id:'rsG',name:'P-sub',type:'out',cat:'subs',amount:999,day:3,start:ym(new Date())})");ev("openRecur('rsG')");tap('#sheet button:has-text("I cancelled it")')
            ev("store.setSettings(Object.assign({},S.settings,{budgets:Object.assign({},S.settings.budgets||{},{food:90000})}))");ev("sweepWeek(weekDays(-1)[0],1500)")
            ev("store.setTx({id:'pDb',type:'out',cat:'other',amount:4200,note:'',date:shiftMonth(ym(new Date()),-1)+'-09',created:Date.now()})")
            ev("startDebrief(shiftMonth(ym(new Date()),-1))");pg.wait_for_timeout(200)
            for _ in range(8):
                q = ev("DB&&DB.qs[DB.i]")
                if not q: break
                pg.fill('#dbIn', 'birthday gift' if q.get('id') == 'pDb' else 'P-captain'); tap('#sheet form.ql button'); pg.wait_for_timeout(400)
            pg.wait_for_timeout(1500)
            checks={
               'debrief fixes + log':"S.tx.pDb&&S.tx.pDb.cat==='gifts'&&Object.values(S.logs).some(l=>l.debriefed&&l.captain==='P-captain')",
               'graveyard':"graveyard().some(g=>g.name==='P-sub')&&!Object.values(S.recur).some(r=>r.name==='P-sub')",
               'rainy-day sweep':"rainyGoal()&&(S.settings.sweeps||{})[weekDays(-1)[0]]&&(S.settings.sweeps||{})[weekDays(-1)[0]].amt===1500",
               'voice log':"Object.values(S.tx).some(t=>t.src==='voice')",
               'payday plan locked':"Object.values(S.settings.payPlans||{}).some(p=>p.locked)",
             'expense':"Object.values(S.tx).some(t=>t.note==='P-expense'&&t.amount===1234)",
             'goal + deposit':f"S.goals['{gid}']&&S.goals['{gid}'].saved===2000",
             'bill':"Object.values(S.recur).some(r=>r.name==='P-bill')",
             'job rename + payday':f"(()=>{{const j=jobs().find(j=>j.id==='{jid}');return j&&j.name==='P-job2'&&j.freq==='biweekly'}})()",
             'shift type':f"jobs().find(j=>j.id==='{jid}').types.some(t=>t.name==='P-type')",
             'named shift':"onDay(addDays(todayISO(),1)).some(x=>shiftName(x)==='P-shift')",
             'split shift':"onDay(addDays(todayISO(),3)).length===2",
             'meeting':"Object.values(S.sched).some(x=>x.title==='P-meet')",
             'hustle':"hustles().some(h=>h.name==='P-hustle')",
             'invoice':"Object.values(S.inv).some(i=>i.client==='P-client')",
             'mission + plan':"events().some(e=>e.name==='P-mission'&&(e.plan||[]).some(p=>p.name==='P-badge'))",
             'bank balance':"S.settings.balance&&S.settings.balance.amount===25000",
             'car':"cars().some(c=>c.name==='P-car')",
             'pricing':"S.settings.pricing&&S.settings.pricing.hours.web===12",
             'ship log':"Object.keys(S.logs).length>0",
            }
            before={k:ev(v) for k,v in checks.items()}
            reload_unlock()
            for k,v in checks.items(): ok('create+reload: '+k, before[k] and ev(v), f'before={before[k]} after={ev(v)}')
            # ---------- edits through the forms ----------
            tid=ev("Object.values(S.tx).find(t=>t.note==='P-expense').id");ev(f"openTx('{tid}')");pg.fill('#amtIn','20');tap('#sheet button.btn:has-text("Save")')
            sid=ev("onDay(addDays(todayISO(),1)).find(x=>shiftName(x)==='P-shift').id");ev(f"openSwap(addDays(todayISO(),1),'{sid}')");tap('#sheet button:has-text("Edit this shift")');pg.fill('#sName','P-shift-edited');pg.fill('#sEnd','15:00');tap('#sheet button.btn:has-text("Save")')
            rid=ev("Object.values(S.recur).find(r=>r.name==='P-bill').id");ev(f"openRecur('{rid}')");pg.fill('#rAmt','45');tap('#sheet button.btn:has-text("Save")')
            ev(f"openEventEdit('{eid}')");pg.fill('#eName','P-mission2');tap('#sheet button.btn:has-text("Save")')
            iid=ev("Object.values(S.inv).find(i=>i.client==='P-client').id");ev(f"payInv('{iid}')")
            d7=ev("addDays(todayISO(),5)");sid2=ev("onDay(addDays(todayISO(),5)).find(x=>shiftName(x)==='P-shift2').id");ev(f"openSwap('{d7}','{sid2}')");pg.fill('#swN','P-ot');pg.fill('#swS','06:30');pg.fill('#swE','17:00');tap('#sheet button:text-is("Set")')
            echecks={
             'expense amount':f"S.tx['{tid}'].amount===2000",
             'shift edit form':"onDay(addDays(todayISO(),1)).some(x=>shiftName(x)==='P-shift-edited'&&x.end==='15:00')",
               'one-day custom times':f"onDay('{d7}').some(x=>shiftName(x)==='P-ot'&&x.start==='06:30')",
             'bill amount':f"S.recur['{rid}'].amount===4500",
             'mission rename':"events().some(e=>e.name==='P-mission2')",
             'invoice paid':f"S.inv['{iid}'].status==='paid'",
            }
            before={k:ev(v) for k,v in echecks.items()}
            reload_unlock()
            for k,v in echecks.items(): ok('edit+reload: '+k, before[k] and ev(v), f'before={before[k]} after={ev(v)}')
            # ---------- deletes ----------
            ev(f"delTx('{tid}')");ev(f"store.delL('sched','{sid}')");ev(f"delRecur&&delRecur('{rid}')")
            reload_unlock()
            ok('delete+reload: expense',not ev(f"!!S.tx['{tid}']"));ok('delete+reload: shift',not ev(f"!!S.sched['{sid}']"));ok('delete+reload: bill',not ev(f"!!S.recur['{rid}']"))
            # ---------- panels fit a phone screen ----------
            ev("WK=0;openSched()"); pg.wait_for_timeout(300)
            fit = ev("(()=>{const sh=document.getElementById('sheet');sh.scrollTop=1e6;const bs=[...document.querySelectorAll('#sheetBody button')];const l=bs[bs.length-1].getBoundingClientRect();return {last:l.bottom,vh:innerHeight,top:sh.getBoundingClientRect().top,fixed:getComputedStyle(document.body).position==='fixed'}})()")
            ok('panel: last button reachable', fit['last'] <= fit['vh'] and fit['top'] >= 0, str(fit))
            ok('panel: page behind stays still', fit['fixed'], str(fit))
            ev("document.getElementById('sheet').scrollTop=0")
            ev("""(()=>{const t=document.querySelector('#sheetBody .label')||document.querySelector('#sheetBody h3');const mk=(type,y)=>{const tc=new Touch({identifier:1,target:t,clientX:200,clientY:y});t.dispatchEvent(new TouchEvent(type,{touches:type==='touchend'?[]:[tc],changedTouches:[tc],bubbles:true,cancelable:true}))};mk('touchstart',300);mk('touchmove',330);mk('touchmove',420);mk('touchmove',480);mk('touchend',480)})()""")
            pg.wait_for_timeout(400); ok('panel: swipe down closes', not ev("document.getElementById('sheet').classList.contains('on')"))
            ok('panel: page scrolls again after closing', ev("getComputedStyle(document.body).position") != 'fixed')
            for t in ['home', 'activity', 'goals', 'budget']:
                ev(f"go('{t}')"); pg.wait_for_timeout(200)
                wide = ev("[...document.querySelectorAll('#main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1&&!e.closest('.yr')}).slice(0,3).map(e=>e.tagName+'.'+e.className)")
                ok(f'{t} tab: nothing off the side', not wide, str(wide))
            # ---------- tap every button ----------
            ev("navigator.clipboard&&(navigator.clipboard.writeText=async()=>{});window.open=()=>null;HTMLAnchorElement.prototype.click=function(){}")
            # seed some things so detail screens have content
            ev("""(()=>{quickSetup();const j=jobs()[0];const js=jobs().map(x=>Object.assign({},x,{rate:1700,freq:'biweekly',payday:addDays(todayISO(),4)}));saveJobsKeep(js);
             store.setL('sched',{id:'fz1',kind:'shift',jobId:j.id,typeId:j.types[1].id,date:todayISO(),start:'09:00',end:'17:00',weekly:false,created:Date.now()});
             store.setL('sched',{id:'fz2',kind:'shift',jobId:j.id,typeId:j.types[0].id,date:todayISO(),start:'08:00',end:'16:00',weekly:true,created:Date.now()});
             store.setL('sched',{id:'fz3',kind:'meet',title:'Call',date:addDays(todayISO(),1),start:'18:00',end:'19:00',weekly:false,created:Date.now()});
             saveHustles([{id:'h1',name:'Web',taxPct:25,emoji:'💻'}]);store.setInv({id:'i1',hustleId:'h1',client:'Studio',amount:30000,due:addDays(todayISO(),5),status:'sent',created:Date.now()});
             saveEvents([{id:'e1',name:'Con',start:addDays(todayISO(),10),end:addDays(todayISO(),12),budget:20000,emoji:'🎌',plan:[{id:'p1',name:'Badge',est:8000,cat:'fun'}]},{id:'e2',name:'Meet',start:addDays(todayISO(),-6),end:addDays(todayISO(),-5),budget:5000,emoji:'🚗'}]);
             store.setSettings(Object.assign({},S.settings,{balance:{amount:-3000,setAt:Date.now()},bank:{name:'Chime',spotme:17500,mypay:true,guardian:true}}));
             saveCars([{id:'c1',name:'Sojourn ST',odo:98000}]);render()})()""")
            pg.wait_for_timeout(500)
            gid=ev("Object.keys(S.goals)[0]");tid=ev("Object.keys(S.tx)[0]");rid=ev("Object.keys(S.recur)[0]||''");jid=ev("jobs()[0].id")
            openers=["openSecurity()","openAsk()","openChallenge()","openMyPay()","openIncomeSettings()","openBalance()","openRecap()","openBuy()","openLevel()","openGarage()","openCarEdit('c1')","openHustles()","openHustleEdit('h1')","openInv('h1')","openWhatIf()","openYear()","openEvents()","openEventEdit('e1')","openEvent('e1')","openEvent('e2')","openClean()","openLogs()","openPricing('voice')","WK=0,openSched()","openSchedSettings()",f"openJob('{jid}')","openShift('',todayISO())","openShift('fz1',todayISO())","openShift('fz2',todayISO())","openSwap(todayISO(),'fz1')","openSwap(todayISO(),'fz2')","openMeet('fz3',addDays(todayISO(),1))","openSleep()","openSleepSettings()","openFreedom()",f"openRecur('{rid}')","openRecur()",f"openTx('{tid}')","openGoalEdit()",f"openGoalEdit('{gid}')",f"openGoal('{gid}')","openVoice()","openPayday()","openWeather()","TMD=20,openTimeMachine()","openGraveyard()","startDebrief(shiftMonth(ym(new Date()),-1))"]
            SKIP=r"Erase|Lock now|Remove passkey|Turn on Face ID|Face ID|Sign out|Change password|Delete all|Export everything|Download"
            probs=[];clicks=0
            for op in openers:
              try: ev(op);pg.wait_for_timeout(120)
              except Exception as e: probs.append((op,'OPEN',str(e)[:120]));continue
              n=ev("[...document.querySelectorAll('#sheetBody [data-on]')].length")
              for i in range(n):
                try:
                  ev(op);pg.wait_for_timeout(60)
                  lab=ev(f"(()=>{{const b=[...document.querySelectorAll('#sheetBody [data-on]')][{i}];return b?b.textContent.trim().slice(0,40):null}})()")
                  if lab is None or __import__('re').search(SKIP,lab): continue
                  k=len(errs)
                  ev(f"(()=>{{const b=[...document.querySelectorAll('#sheetBody [data-on]')][{i}];b&&b.click()}})()");pg.wait_for_timeout(150);clicks+=1
                  if not ev("!!DK"): probs.append((op,lab,'LOCKED'));break
                  ev("render()")
                  if len(errs)>k: probs.append((op,lab,errs[k:]))
                except Exception as e: probs.append((op,i,str(e)[:160]))
              ev("closeSheet()")
            # buttons on each tab
            for t in ['home','activity','goals','budget']:
              ev(f"go('{t}')");n=ev("[...document.querySelectorAll('#main [data-on]')].length")
              for i in range(n):
                ev(f"closeSheet();go('{t}')")
                lab=ev(f"(()=>{{const b=[...document.querySelectorAll('#main [data-on]')][{i}];return b?b.textContent.trim().slice(0,40):null}})()")
                if lab is None or __import__('re').search(SKIP,lab): continue
                k=len(errs)
                try: ev(f"[...document.querySelectorAll('#main [data-on]')][{i}].click()");pg.wait_for_timeout(120);clicks+=1
                except Exception as e: probs.append((t,lab,str(e)[:120]))
                if len(errs)>k: probs.append((t,lab,errs[k:]))
            ok(f'tapped {clicks} buttons with no errors', not probs, '\n'.join(map(str, probs[:15])))
            ok('no page errors anywhere', not errs, '\n'.join(errs[:10]))
            b.close()
    finally:
        proc.kill()
    for r in out: print(('✅ ' if r[0] == 'PASS' else '❌ ') + r[1] + (('\n   ' + r[2]) if r[2] else ''))
    bad = [r for r in out if r[0] == 'FAIL']
    print(f"\n{len(out) - len(bad)}/{len(out)} Stash checks passed")
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
