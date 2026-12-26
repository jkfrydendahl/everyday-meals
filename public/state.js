import {defaultSettings,validDate,localDate,addDays,archivePlan,generatePlan,inPeriod,swapScheduledMeals,missingRecipeIds,compatiblePrice,recipeRequirements,daysBetween,recipeById} from './planner.js?v=0.6.0';

// Schema 1 records remain valid. Newly added fields have non-destructive defaults.
export function freshState(){
  return {schema:1,settings:defaultSettings(),plan:[],pinned:[],checked:[],onHand:[],manual:[],snapshot:null,history:[]};
}
export function upgradeState(data){
  if(data?.schema!==1)return freshState();
  const settings={...data.settings,firstDinnerDate:data.settings.firstDinnerDate||data.settings.date};
  return {...data,settings,history:Array.isArray(data.history)?data.history:[]};
}
// The exact plan/history must survive catalogue updates. Never silently drop unknown IDs.
export function stateMissingRecipeIds(state){
  return missingRecipeIds([...(state.plan||[]),...(state.history||[]).flatMap(week=>week.recipes)]);
}
export function availablePrices(state,date=state.settings.date,snapshot=state.snapshot){
  return [...(snapshot?.offers||[]),...state.manual].map(compatiblePrice).filter(o=>o&&inPeriod(o,date));
}
export function validateScheduleDates(date,firstDinnerDate){
  if(!validDate(date)||!validDate(firstDinnerDate))throw Error('Choose valid shopping and dinner dates.');
  if(date>firstDinnerDate)throw Error('The shopping date must be on or before the first dinner.');
}
export function nextWeekDates(state,today=localDate()){
  const start=addDays(state.settings.firstDinnerDate,7);
  const firstDinnerDate=start>today?start:today;
  const nextShopping=addDays(state.settings.date,7),shopping=nextShopping>today?nextShopping:today;
  return {date:shopping>firstDinnerDate?firstDinnerDate:shopping,firstDinnerDate};
}
export function validateNextWeek(state,dates){
  validateScheduleDates(dates.date,dates.firstDinnerDate);
  if(!state.plan.length)throw Error('Generate your first meal plan before starting a new week.');
  if(dates.firstDinnerDate<=addDays(state.settings.firstDinnerDate,state.plan.length-1))throw Error('The next plan must start after your current scheduled dinners.');
}
export function advanceWeek(state,dates,snapshot=null,seed=Date.now()){
  validateNextWeek(state,dates);
  const settings={...state.settings,...dates};
  const history=archivePlan(state.history, state.settings.firstDinnerDate,state.plan);
  const nextSnapshot=snapshot??state.snapshot;
  const plan=generatePlan(settings,availablePrices(state,settings.date,nextSnapshot),seed,[],history);
  return {...state,settings,history,plan,snapshot:nextSnapshot,pinned:[],checked:[],onHand:[]};
}
export function moveDinner(state,from,to){
  return {...state,plan:swapScheduledMeals(state.plan,from,to)};
}

// An at-home mark acknowledges the entire amount required at the time it is set.
// Increased or removed requirements need a fresh confirmation; never omit the increase.
export function reconcileOnHand(marks,before,after){
  return marks.filter(id=>after[id]>0&&before[id]>=after[id]);
}
export function requirementsFor(state){return recipeRequirements(state.plan,state.settings.people);}
export function todayDinner(state,today=localDate()){
  const index=daysBetween(state.settings.firstDinnerDate,today);
  return Number.isInteger(index)&&index>=0&&index<state.plan.length?recipeById(state.plan[index]):null;
}
export function clearHistory(state){return {...state,history:[]};}
