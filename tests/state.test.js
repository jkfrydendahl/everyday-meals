import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recipes} from '../public/recipes.js';
import {addDays,daysBetween,archivePlan,recentMealWeights,generatePlan,metrics,alternatives,HISTORY_LIMIT,recipeFamily} from '../public/planner.js';
import {freshState,upgradeState,newPlanDates,validateScheduleDates,startNewPlan,availablePrices,moveDinner} from '../public/state.js';

const plan=['lemon-chicken','chicken-wraps','pork-tacos','tuna-pasta','chickpea-curry'];
const state=()=>({...freshState(),settings:{...freshState().settings,dinners:5,date:'2026-12-25',firstDinnerDate:'2026-12-27'},plan:[...plan],pinned:['lemon-chicken'],checked:['chicken'],onHand:['rice']});

test('older local and shared states receive a dinner date and empty history without losing plans or checks',()=>{
  const existing=state();delete existing.settings.firstDinnerDate;delete existing.history;
  const migrated=upgradeState(existing);
  assert.equal(migrated.settings.firstDinnerDate,existing.settings.date);
  assert.deepEqual(migrated.history,[]);
  assert.deepEqual(migrated.plan,existing.plan);assert.deepEqual(migrated.checked,existing.checked);assert.deepEqual(migrated.pinned,existing.pinned);
  assert.equal(existing.settings.firstDinnerDate,undefined);
});
test('calendar dates are date-only across months, years, leap days and DST',()=>{
  assert.equal(addDays('2026-12-31',1),'2027-01-01');
  assert.equal(addDays('2028-02-28',1),'2028-02-29');
  assert.equal(daysBetween('2026-03-28','2026-03-30'),2);
  assert.throws(()=>validateScheduleDates('2026-12-28','2026-12-27'));
  assert.throws(()=>validateScheduleDates('2026-02-30','2026-03-01'));
  assert.doesNotThrow(()=>validateScheduleDates('2026-12-25','2026-12-27'));
});
test('shopping offers apply to the shopping date, not the dinner start date',()=>{
  const d=state();
  d.manual=[{id:'date-test',ingredientId:'chicken',product:'Chicken',size:500,unit:'g',price:25,from:'2026-12-25',until:'2026-12-26',source:'Manual'}];
  assert.equal(availablePrices(d).length,1);
  assert.equal(availablePrices(d,d.settings.firstDinnerDate).length,0);
  assert.equal(metrics(d.plan,d.settings,availablePrices(d)).offerCount,1);
});
test('moving dinners changes only order and preserves shopping quantities, checks, pins and history',()=>{
  const before=state(),beforeMetrics=metrics(before.plan,before.settings,[]);
  const after=moveDinner(before,'lemon-chicken','tuna-pasta');
  assert.deepEqual(after.plan,['tuna-pasta','chicken-wraps','pork-tacos','lemon-chicken','chickpea-curry']);
  assert.deepEqual({...after,plan:before.plan},before);
  assert.deepEqual(metrics(after.plan,after.settings,[]),beforeMetrics);
  assert.throws(()=>moveDinner(before,'lemon-chicken','chicken-coconut'));
  assert.deepEqual(before.plan,plan);
});
test('history records only saved previous plans, deduplicates dates and retains the most recent 12',()=>{
  let h=[];
  for(let i=0;i<15;i++)h=archivePlan(h,addDays('2026-07-01',i*7),plan);
  assert.equal(h.length,HISTORY_LIMIT);
  assert.equal(h[0].startDate,addDays('2026-07-01',14*7));
  const before=h;
  h=archivePlan(h,h[0].startDate,['chicken-coconut']);
  assert.equal(h.length,HISTORY_LIMIT);
  assert.deepEqual(h[0].recipes,['chicken-coconut']);
  assert.deepEqual(before[0].recipes,plan);
});
test('history recency measures each scheduled dinner date, with stronger penalty for the last seven days',()=>{
  const recent=recentMealWeights([
    {startDate:'2026-12-20',recipes:['lemon-chicken']}, // 14 days ago
    {startDate:'2026-12-26',recipes:['tuna-pasta','pork-tacos']}, // 8 and 7 days ago
    {startDate:'2026-12-19',recipes:['chickpea-curry']}, // 15 days ago
    {startDate:'2027-01-04',recipes:['chicken-wraps']} // future
  ],'2027-01-03');
  assert.equal(recent.get('lemon-chicken'),28);
  assert.equal(recent.get('tuna-pasta'),28);
  assert.equal(recent.get('pork-tacos'),48);
  assert.equal(recent.has('chickpea-curry'),false);assert.equal(recent.has('chicken-wraps'),false);
});
test('new plan archives the old plan and resets only plan-specific selections',()=>{
  const before=state();const original=structuredClone(before);
  assert.deepEqual(newPlanDates('2026-12-25'),{date:'2026-12-25',firstDinnerDate:'2026-12-25'});
  const dates={date:'2027-01-01',firstDinnerDate:'2027-01-03'};
  const snapshot={date:dates.date,offers:[],fetchedAt:'2026-12-25T18:00:00Z',catalogueMode:'full'};
  const after=startNewPlan(before,dates,snapshot,42);
  assert.deepEqual(before,original);
  assert.equal(after.history.length,1);assert.deepEqual(after.history[0],{startDate:'2026-12-27',recipes:plan});
  assert.equal(after.plan.length,5);assert.deepEqual(after.pinned,[]);assert.deepEqual(after.checked,[]);assert.deepEqual(after.onHand,[]);
  assert.equal(after.settings.date,'2027-01-01');assert.equal(after.settings.firstDinnerDate,'2027-01-03');
  assert.deepEqual(after.snapshot,snapshot);
  assert.ok(after.plan.every(id=>!plan.includes(id)));
  assert.throws(()=>startNewPlan(before,{date:'2026-12-29',firstDinnerDate:'2026-12-28'}));
});
test('new plan can replace an ongoing or future schedule, or start with no previous plan',()=>{
  const before=state(),dates=newPlanDates('2026-12-28');
  const after=startNewPlan(before,dates,null,42);
  assert.deepEqual(after.history,[{startDate:before.settings.firstDinnerDate,recipes:before.plan}]);
  assert.equal(after.settings.date,dates.date);assert.equal(after.settings.firstDinnerDate,dates.firstDinnerDate);
  assert.equal(after.plan.length,before.settings.dinners);
  const fresh=startNewPlan(freshState(),dates,null,42);
  assert.deepEqual(fresh.history,[]);assert.equal(fresh.plan.length,fresh.settings.dinners);
});
test('offline new plan retains valid cached prices and never requires a live catalogue',()=>{
  const before=state();const oldSnapshot={date:'2026-12-25',offers:[],fetchedAt:'2026-12-25T18:00:00Z',catalogueMode:'full'};before.snapshot=oldSnapshot;
  const after=startNewPlan(before,{date:'2027-01-01',firstDinnerDate:'2027-01-03'},null,2);
  assert.equal(after.snapshot,oldSnapshot);assert.equal(after.plan.length,5);
});
test('previous recipes are discouraged, not prohibited when constraints leave few choices or a dinner is pinned',()=>{
  const before=state(),settings={...before.settings,date:'2027-01-01',firstDinnerDate:'2027-01-03',total:45},history=[{startDate:'2026-12-27',recipes:plan}];
  const next=generatePlan(settings,[],17,['lemon-chicken'],history);
  assert.ok(next.includes('lemon-chicken'));assert.ok(next.filter(id=>!plan.includes(recipeFamily(id))).length>=4);
  const restricted={...settings,avoided:recipes.filter(r=>!plan.includes(recipeFamily(r.id))).map(r=>r.id)};
  assert.deepEqual(new Set(generatePlan(restricted,[],17,[],history).map(recipeFamily)),new Set(plan));
  assert.ok(alternatives(next,next[0],settings,[],history).length>0);
});

test('timing update does not overwrite existing saved household limits or the current plan',()=>{
  const before=state();before.settings.active=15;before.settings.total=30;
  const after=upgradeState(before);
  assert.equal(after.settings.active,15);assert.equal(after.settings.total,30);
  assert.deepEqual(after.plan,before.plan);assert.deepEqual(after.checked,before.checked);
  assert.equal(after.settings.dinners,5);
  assert.equal(freshState().settings.active,30);assert.equal(freshState().settings.total,45);assert.equal(freshState().settings.dinners,7);
});
