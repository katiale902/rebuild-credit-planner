/* Local, test-only debt ledger. All monetary amounts are integer USD cents. */
(function (root) {
  'use strict';
  const MAX = 10_000_000_000;
  const LIMIT = 200;
  const TYPES = ['card', 'loan', 'collection', 'other'];
  const KEY = 'rebuild-debt-quest-v1';
  function amount(n, positive = false) {
    if (!Number.isSafeInteger(n) || n < (positive ? 1 : 0) || n > MAX)
      throw new Error('Enter a valid amount up to $100,000,000.');
    return n;
  }
  function cents(value) {
    const raw = String(value).trim();
    if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(raw)) throw new Error('Enter dollars and up to two decimal places.');
    const [whole, fraction = ''] = raw.split('.');
    return amount(Number(whole) * 100 + Number(fraction.padEnd(2, '0')));
  }
  function title(value) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) throw new Error('Enter a name of 1–80 characters.');
    return value.trim();
  }
  function date(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Enter a valid date.');
    const parsed = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('Enter a valid date.');
    return value;
  }
  function empty() { return {version:1, goal:0, debts:[], bills:[]}; }
  function validate(s) {
    if (!s || s.version !== 1 || !Array.isArray(s.debts) || !Array.isArray(s.bills) ||
        s.debts.length > LIMIT || s.bills.length > LIMIT) throw new Error('Invalid tracker data.');
    const ids = new Set();
    function id(value) {
      if (!Number.isSafeInteger(value) || value < 1 || ids.has(value)) throw new Error('Invalid account reference.');
      ids.add(value); return value;
    }
    const debts = s.debts.map(d => {
      if (!d || !TYPES.includes(d.type) || !Array.isArray(d.payments) || d.payments.length > 2000)
        throw new Error('Invalid debt history.');
      const start = amount(d.start, true), prior = amount(d.prior);
      const payments = d.payments.map(p => ({amount:amount(p.amount,true), date:date(p.date)}));
      if (prior + payments.reduce((n,p)=>n+p.amount,0) > start) throw new Error('Payments exceed starting balance.');
      return {id:id(d.id),name:title(d.name),type:d.type,start,prior,payments};
    });
    const bills = s.bills.map(b => ({id:id(b.id),name:title(b.name),amount:amount(b.amount,true)}));
    return {version:1,goal:amount(s.goal),debts,bills};
  }
  function nextId(s) { return Math.max(0,...s.debts.map(d=>d.id),...s.bills.map(b=>b.id))+1; }
  function paid(d) { return d.prior + d.payments.reduce((n,p)=>n+p.amount,0); }
  function remaining(d) { return d.start - paid(d); }
  function addDebt(s,name,start,type) {
    return validate({...s, debts:[...s.debts,{id:nextId(s),name,type,start,prior:0,payments:[]}]});
  }
  function addBill(s,name,value) { return validate({...s,bills:[...s.bills,{id:nextId(s),name,amount:value}]}); }
  function pay(s,id,value,when) {
    amount(value,true); date(when);
    const target=s.debts.find(d=>d.id===id);
    if (!target || value>remaining(target)) throw new Error('Payment exceeds the tracked balance.');
    return validate({...s,debts:s.debts.map(d=>d.id===id?{...d,payments:[...d.payments,{amount:value,date:when}]}:d)});
  }
  function remove(s,collection,id) {
    if (!['debts','bills'].includes(collection)) throw new Error('Invalid collection.');
    return validate({...s,[collection]:s[collection].filter(d=>d.id!==id)});
  }
  function summary(s) {
    return {
      remaining:s.debts.reduce((n,d)=>n+remaining(d),0),
      paid:s.debts.reduce((n,d)=>n+paid(d),0),
      bills:s.bills.reduce((n,b)=>n+b.amount,0),
      cleared:s.debts.filter(d=>remaining(d)===0).length,
      checkIns:new Set(s.debts.flatMap(d=>d.payments.map(p=>p.date))).size
    };
  }
  function fromLegacy(input) {
    if (!input || !Array.isArray(input.debts) || !Array.isArray(input.bills) || input.debts.length>LIMIT || input.bills.length>LIMIT)
      throw new Error('Invalid legacy tracker data.');
    let s=empty();
    for (const d of input.debts) {
      const start=cents(d.startingBalance), balance=cents(d.balance);
      if (balance>start) throw new Error('Invalid legacy balance.');
      const raw=String(d.type).toLowerCase();
      const type=raw.includes('card')?'card':raw.includes('loan')?'loan':raw.includes('collection')?'collection':'other';
      s=addDebt(s,d.name,start,type);
      s.debts.at(-1).prior=start-balance;
    }
    for (const b of input.bills) {
      // Zero-cost bills were allowed by the old tracker.
      const value=cents(b.amount);
      if (value>0) s=addBill(s,b.name,value);
    }
    return validate(s);
  }
  const api={KEY,empty,cents,validate,addDebt,addBill,pay,remove,summary,paid,remaining,fromLegacy};
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.DebtQuest=api;
})(typeof globalThis==='object'?globalThis:this);
