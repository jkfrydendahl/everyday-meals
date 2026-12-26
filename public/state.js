import {defaultSettings,validDate,localDate,archivePlan,generatePlan,inPeriod,swapScheduledMeals,missingRecipeIds,compatiblePrice,recipeRequirements,daysBetween,recipeById} from './planner.js?v=0.6.7';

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
// A new plan starts today by default, independent of the previous schedule.
export function newPlanDates(today=localDate()){
  return {date:today,firstDinnerDate:today};
}
export function startNewPlan(state,dates,snapshot=null,seed=Date.now()){
  validateScheduleDates(dates.date,dates.firstDinnerDate);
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
