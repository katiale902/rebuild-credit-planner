const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../debt-quest.js');

test('money uses integer cents and rejects invalid decimal, negative and oversized input', () => {
  assert.equal(Q.cents('10.01'), 1001);
  for (const value of ['-1','1.001','1e5','', '100000001','Infinity']) assert.throws(() => Q.cents(value));
});
test('payment reduces remaining balance exactly and does not permit overpayment', () => {
  let s = Q.addDebt(Q.empty(), 'Example loan', 10003, 'loan');
  s = Q.pay(s, s.debts[0].id, 5001, '2026-12-30');
  assert.deepEqual(Q.summary(s), {remaining:5002, paid:5001, bills:0, cleared:0, checkIns:1});
  assert.throws(() => Q.pay(s,s.debts[0].id,5003,'2026-12-30'));
  s = Q.pay(s,s.debts[0].id,5002,'2026-12-31');
  assert.equal(Q.summary(s).cleared,1);
  assert.equal(Q.summary(s).paid,10003);
});
test('recurring bills do not increase debt, removed debts do not inflate progress', () => {
  let s = Q.addDebt(Q.empty(),'Example card',10000,'card');
  s = Q.pay(s,s.debts[0].id,1000,'2026-12-30');
  s = Q.addBill(s,'Example utility',4500);
  assert.equal(Q.summary(s).bills,4500);
  s = Q.remove(s,'debts',s.debts[0].id);
  assert.equal(Q.summary(s).remaining,0);
  assert.equal(Q.summary(s).paid,0);
});
test('legacy migration preserves debt balances and bills but does not invent payment events', () => {
  const s = Q.fromLegacy({debts:[{name:'Example card',type:'Credit Card',startingBalance:100,balance:70}],bills:[{name:'Example bill',amount:20}]});
  assert.equal(Q.summary(s).paid,3000);
  assert.equal(Q.summary(s).checkIns,0);
  assert.equal(Q.summary(s).bills,2000);
  assert.equal(s.goal,0);
});
test('versioned storage rejects invalid amounts and malformed debt history', () => {
  const s = Q.addDebt(Q.empty(),'Example',1000,'other');
  assert.deepEqual(Q.validate(JSON.parse(JSON.stringify(s))),s);
  assert.throws(()=>Q.validate({...s, goal:-1}));
  assert.throws(()=>Q.validate({...s, debts:[{...s.debts[0],payments:[{amount:1001,date:'2026-12-30'}]}]}));
});
test('duplicate check-in dates are counted only once', () => {
  let s = Q.addDebt(Q.empty(),'Example',1000,'other');
  s=Q.pay(s,s.debts[0].id,100,'2026-12-30');
  s=Q.pay(s,s.debts[0].id,100,'2026-12-30');
  assert.equal(Q.summary(s).checkIns,1);
});
test('legacy import rejects inconsistent balance instead of silently discarding it', () => {
  assert.throws(()=>Q.fromLegacy({debts:[{name:'Example',startingBalance:10,balance:11}],bills:[]}));
});
test('no unsafe or impossible payment dates are accepted', () => {
  const s=Q.addDebt(Q.empty(),'Example',1000,'other');
  assert.throws(()=>Q.pay(s,s.debts[0].id,100,'2026-02-30'));
});
test('dashboard routes match section order and references load external scripts', () => {
  const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
  const nav=html.match(/<nav class="app-nav"[\s\S]*?<\/nav>/)[0];
  const ids=[...nav.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
  assert.ok(ids.includes('debt-quest'));
  const order=ids.map(id=>html.indexOf('id="'+id+'"'));
  assert.ok(order.every((p,i)=>p>=0&&(!i||p>order[i-1])));
  assert.ok(html.indexOf('src="debt-quest.js"')<html.indexOf('src="debt-quest-ui.js"'));
  assert.equal(new Set([...html.matchAll(/\bid="(quest-[^"]+)"/g)].map(m=>m[1])).size,[...html.matchAll(/\bid="(quest-[^"]+)"/g)].length);
});
