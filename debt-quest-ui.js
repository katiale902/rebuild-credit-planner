(() => {
  'use strict';
  const Q = window.DebtQuest;
  const $ = id => document.getElementById('quest-' + id);
  const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
  const dollars = cents => (cents/100).toFixed(2);
  const types = {card:'Credit card',loan:'Loan',collection:'Collection',other:'Other'};
  const status = text => { $('status').textContent=text; };
  const storageStatus = text => { $('storage-status').textContent=text; };
  let state = Q.empty(), selected = null, savedRaw = null, conflict = false;
  function element(tag, content, className) {
    const el=document.createElement(tag);
    if (content!==undefined) el.textContent=content;
    if (className) el.className=className;
    return el;
  }
  function button(label, action, secondary=false) {
    const el=element('button',label,secondary?'quest-secondary':undefined);
    el.type='button'; el.addEventListener('click',action); return el;
  }
  function progress(value,label) {
    const el=element('progress'); el.max=100; el.value=value; el.setAttribute('aria-label',label); return el;
  }
  function restore() {
    try {
      savedRaw=localStorage.getItem(Q.KEY);
      if(savedRaw!==null) {
        if(savedRaw.length>25_000_000) throw new Error('Saved tracker too large.');
        state=Q.validate(JSON.parse(savedRaw)); $('save').checked=true;
        storageStatus('Saved tracker restored from this browser.');
      }
    } catch {
      conflict=true; $('save').checked=false; $('save').disabled=true;
      storageStatus('Saved tracker could not be read. It has not been overwritten. Clear the saved copy or use another browser.');
    }
  }
  function persist() {
    if (!$('save').checked || conflict) return;
    try {
      if(localStorage.getItem(Q.KEY)!==savedRaw) {
        conflict=true; $('save').checked=false; $('save').disabled=true;
        storageStatus('Another tab changed the saved tracker. Reload to avoid overwriting it. Unsaved changes remain in this tab.');
        return;
      }
      const raw=JSON.stringify(state);
      localStorage.setItem(Q.KEY,raw); savedRaw=raw;
      storageStatus('Tracker saved on this device (unencrypted).');
    } catch {
      $('save').checked=false;
      storageStatus('Could not save; current entries remain in this tab. An older saved copy may still exist.');
    }
  }
  function change(next,message) { state=next; persist(); render(); status(message); }
  function attempt(fn) { try { fn(); } catch(e) { status(e.message || 'Could not complete that action.'); } }
  function localDate() {
    const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function cancelPayment() { selected=null; $('payment').reset(); $('payment').hidden=true; }
  function openPayment(debt) {
    selected=debt.id;
    $('payment-account').textContent=debt.name+' · '+money(Q.remaining(debt))+' remaining';
    $('payment').elements.amount.max=dollars(Q.remaining(debt));
    $('payment').elements.amount.value='';
    $('payment').hidden=false;
    $('payment').elements.amount.focus();
  }
  function render() {
    const totals=Q.summary(state);
    $('remaining').textContent=money(totals.remaining); $('paid').textContent=money(totals.paid);
    $('bills-total').textContent=money(totals.bills); $('cleared').textContent=String(totals.cleared);
    $('checkins').textContent=totals.checkIns+' distinct payment check-in '+(totals.checkIns===1?'day':'days')+' · no missed-day penalty';
    const pct=state.goal?Math.min(100,totals.paid/state.goal*100):0;
    $('progress').value=pct;
    $('progress-copy').textContent=state.goal?money(totals.paid)+' of '+money(state.goal)+' · '+pct.toFixed(1)+'% of goal'+(pct===100?' — goal reached!':''):"Set a goal when you're ready. No daily streak required.";
    $('goal-form').elements.goal.value=state.goal?dollars(state.goal):'';
    $('debts').replaceChildren();
    if(!state.debts.length) $('debts').append(element('p','No balances yet. Add a fictional balance to get started.','quest-empty'));
    for(const d of state.debts){
      const left=Q.remaining(d), paid=Q.paid(d), item=element('article',undefined,'quest-item');
      item.dataset.type=d.type; item.dataset.cleared=String(left===0);
      item.append(element('h4',d.name),element('p',types[d.type],'quest-meta'),element('p',money(left)+' remaining','quest-value'),
        progress(paid/d.start*100,d.name+' payoff progress'),element('p',money(paid)+' reduction'+(d.prior?' (includes imported prior reduction)':'')+(left===0?' · Balance cleared!':''),'quest-meta'));
      if(d.payments.length){
        const details=element('details'); details.append(element('summary','Recent payments ('+d.payments.length+' total)'));
        const list=element('ul');
        for(const p of d.payments.slice(-20).reverse()) list.append(element('li',p.date+' · '+money(p.amount)));
        details.append(list);
        if(d.payments.length>20) details.append(element('p','Most recent 20 shown. Export test tracker JSON for the full history.','quest-meta'));
        item.append(details);
      }
      const actions=element('div',undefined,'quest-actions');
      const pay=button('Log payment',()=>openPayment(d)); pay.disabled=left===0;
      pay.setAttribute('aria-label','Log payment for '+d.name);
      const remove=button('Remove',()=>{if(confirm('Remove this balance and its payment history from the tracker?')){
        if(selected===d.id) cancelPayment();
        change(Q.remove(state,'debts',d.id),'Balance removed. Progress recalculated.');
        $('add-debt').elements.name.focus();
      }},true); remove.setAttribute('aria-label','Remove '+d.name);
      actions.append(pay,remove); item.append(actions); $('debts').append(item);
    }
    $('bills').replaceChildren();
    if(!state.bills.length) $('bills').append(element('p','No monthly bills yet. Bills stay separate from debt.','quest-empty'));
    for(const b of state.bills){
      const item=element('article',undefined,'quest-item'); item.dataset.type='bill';
      const remove=button('Remove',()=>{if(confirm('Remove this monthly bill?')){
        change(Q.remove(state,'bills',b.id),'Bill removed.'); $('add-bill').elements.name.focus();
      }},true); remove.setAttribute('aria-label','Remove '+b.name);
      item.append(element('h4',b.name),element('p',money(b.amount)+' / month','quest-value'),remove); $('bills').append(item);
    }
  }
  $('goal-form').addEventListener('submit',e=>{e.preventDefault();attempt(()=>change(Q.validate({...state,goal:Q.cents(e.target.elements.goal.value)}),'Goal updated.'));});
  $('add-debt').addEventListener('submit',e=>{e.preventDefault();attempt(()=>{
    const f=e.target, v=f.elements; change(Q.addDebt(state,v.name.value,Q.cents(v.amount.value),v.type.value),'Balance added.'); f.reset(); v.name.focus();
  });});
  $('add-bill').addEventListener('submit',e=>{e.preventDefault();attempt(()=>{
    const f=e.target,v=f.elements; change(Q.addBill(state,v.name.value,Q.cents(v.amount.value)),'Monthly bill added.'); f.reset(); v.name.focus();
  });});
  $('payment').addEventListener('submit',e=>{e.preventDefault();attempt(()=>{
    const value=Q.cents(e.target.elements.amount.value), next=Q.pay(state,selected,value,localDate());
    cancelPayment(); change(next,'Payment recorded: '+money(value)+'. Nice work!'); $('status').setAttribute('tabindex','-1'); $('status').focus();
  });});
  $('payment-cancel').addEventListener('click',()=>{cancelPayment();$('add-debt').elements.name.focus();});
  $('save').addEventListener('change',()=>{
    if($('save').checked) { persist(); return; }
    try {
      if(localStorage.getItem(Q.KEY)!==savedRaw) throw new Error('Another tab changed the saved copy.');
      localStorage.removeItem(Q.KEY); savedRaw=null; storageStatus('Saved copy deleted; current entries remain in this tab.');
    } catch { storageStatus('Could not delete saved copy. Reload or clear it explicitly.'); }
  });
  window.addEventListener('storage',e=>{
    if(e.key===Q.KEY || e.key===null){
      conflict=true; $('save').checked=false; $('save').disabled=true;
      storageStatus('Saved tracker changed in another tab. Reload before saving again.');
    }
  });
  $('clear').addEventListener('click',()=>{
    if(!confirm('Clear this tracker and its saved browser copy? Old tracker data and credit planner entries will not be touched.')) return;
    try {
      localStorage.removeItem(Q.KEY); savedRaw=null; conflict=false; $('save').checked=false; $('save').disabled=false;
      cancelPayment(); state=Q.empty(); render(); storageStatus('Tracker and saved copy cleared.'); status('Tracker cleared.');
    } catch { storageStatus('Could not delete the saved tracker. Browser storage may be unavailable.'); }
  });
  function requireEmpty(){
    if(state.debts.length||state.bills.length||state.goal) throw new Error('Clear the current tracker before importing.');
    if(conflict) throw new Error('Reload or clear the saved copy before importing.');
  }
  $('legacy').addEventListener('click',()=>attempt(()=>{
    requireEmpty();
    if(!confirm('Import old local tracker balances and bills? No old data will be removed.')) return;
    const debts=localStorage.getItem('freedomDebts'),bills=localStorage.getItem('monthlyBills');
    if(debts===null&&bills===null) throw new Error('No old tracker found on this origin. Use a JSON transfer or enter fictional balances.');
    change(Q.fromLegacy({debts:JSON.parse(debts||'[]'),bills:JSON.parse(bills||'[]')}),'Old balances imported into this tab. Old data remains intact.');
  }));
  $('import').addEventListener('change',async e=>{
    const file=e.target.files[0]; e.target.value='';
    if(!file) return;
    try {
      requireEmpty();
      if(file.size>25_000_000) throw new Error('File is too large.');
      const raw=JSON.parse(await file.text());
      const next=raw?.version===1?Q.validate(raw):Q.fromLegacy(raw);
      requireEmpty();
      if(confirm('Import this test tracker into the empty ledger? No file will be uploaded.')){
        change(next,'Test tracker imported locally.');
      }
    } catch(error){ status(error.message||'Could not read tracker file.'); }
  });
  $('export').addEventListener('click',()=>{
    if(!confirm('Export an unencrypted test tracker JSON file? Keep it private.'))return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
    const a=element('a'); a.href=url; a.download='rebuild-debt-quest.json'; document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status('Tracker export requested.');
  });
  restore(); render();
})();
