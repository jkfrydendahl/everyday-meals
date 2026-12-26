import { ingredients, recipes, pantry } from './recipes.js?v=0.6.7';
import { addDays, money, recipeById, metrics, generatePlan, alternatives, quantity, inPeriod, validateOffer, eligible, isOfferPrice, PRICE_MAPPING_VERSION, MAX_TOTAL_TIME, recipeFamily, familyPreference, scaledQuantity, skuFor, localDate, compareShoppingItems } from './planner.js?v=0.6.7';
import {freshState,upgradeState,availablePrices,validateScheduleDates,newPlanDates,startNewPlan,moveDinner,stateMissingRecipeIds,requirementsFor,reconcileOnHand,todayDinner,clearHistory} from './state.js?v=0.6.7';
const LS='everyday-meals:v1';
let stored;try{stored=JSON.parse(localStorage.getItem(LS)||'null');}catch{}
let data=stored?.data?.schema===1?upgradeState(stored.data):freshState(), key=stored?.key||'', revision=stored?.revision||0, pending=Boolean(stored?.pending), serial=0;
let tab=['plan','shopping','recipes','settings'].includes(location.hash.slice(1))?location.hash.slice(1):'plan', recipeFilter='', recipeKind='all', busy=false, syncing=false, syncStatus=key?'Connecting':'On this device', offerStatus='', toastTimer, modalMode='';
const main=document.querySelector('#main'), modal=document.querySelector('#modal'), modalContent=document.querySelector('#modal-content');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const s=()=>data.settings;
const needsCatalogueUpdate=()=>stateMissingRecipeIds(data).length>0;
const currentOffers=(date=s().date)=>availablePrices(data,date);
let cachedMetrics;function getMetrics(){return cachedMetrics??=metrics(data.plan,s(),currentOffers());}
function save(){try{localStorage.setItem(LS,JSON.stringify({data,key,revision,pending}));}catch(e){toast('Could not save to this device. Storage may be full.');}}
function change(updater,{renderNow=true}={}){if(needsCatalogueUpdate()){render();toast('Update the app before changing your plan.');return false;}const previous=requirementsFor(data);updater(data);data.onHand=reconcileOnHand(data.onHand,previous,requirementsFor(data));serial++;cachedMetrics=null;pending=Boolean(key);save();if(renderNow)render();if(key)void sync();}
function toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),4500);}
function updateSync(status){if(needsCatalogueUpdate())status='Update needed';syncStatus=status;const el=document.querySelector('#sync-pill');el.classList.toggle('connected',Boolean(key)&&!pending&&status==='Shared household');el.classList.toggle('pending',Boolean(key)&&(pending||status!=='Shared household'));document.querySelector('#sync-text').textContent=status;}
async function request(method,body,usingKey=key){const res=await fetch('/api/household',{method,headers:{Authorization:`Bearer ${usingKey}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});let j;try{j=await res.json();}catch{throw Error('Shared storage unavailable');}if(!res.ok&&res.status!==409)throw Error(j.error||'Shared storage unavailable');return {status:res.status,...j};}
async function sync(){
  if(!key||syncing)return;if(pending&&needsCatalogueUpdate()){updateSync('Update needed');return;}syncing=true;const activeKey=key;const sentSerial=serial;updateSync(pending?'Saving…':'Connecting…');
  try {
    if(pending){const res=await request('PUT',{revision,data});if(key!==activeKey)return;
      if(res.status===409){if(res.data){data=upgradeState(res.data);revision=res.revision;pending=false;cachedMetrics=null;save();render();toast('Another device changed the plan first. Latest shared version loaded; please repeat your last change.');}else{revision=0;pending=true;}}
      else{revision=res.revision;if(sentSerial===serial)pending=false;save();}
    }else{const res=await request('GET');if(key!==activeKey)return;if(!pending&&res.revision>revision&&res.data){data=upgradeState(res.data);revision=res.revision;cachedMetrics=null;save();render();}}
    if(key===activeKey)updateSync(pending?'Saving…':'Shared household');
  }catch(e){if(key===activeKey)updateSync(pending?'Saved locally':'Sync unavailable');}
  finally{syncing=false;if(key===activeKey&&pending&&sentSerial!==serial)void sync();}
}
function randomKey(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');}
async function createHousehold(){if(key)return;key=randomKey();revision=0;pending=true;save();render();await sync();render();if(syncStatus==='Shared household')toast('Household created. Copy your key to your partner’s phone.');else toast('Household key saved locally. Use Sync now when the connection is available.');}
async function joinHousehold(joinKey){joinKey=joinKey.trim().toLowerCase();if(!/^[a-f0-9]{64}$/.test(joinKey)){toast('Enter the complete 64-character household key.');return;}try{const res=await request('GET',null,joinKey);if(!res.data)throw Error('No household found for this key.');key=joinKey;data=upgradeState(res.data);revision=res.revision;pending=false;cachedMetrics=null;save();updateSync('Shared household');render();toast(needsCatalogueUpdate()?'Household joined. Update the app to load all recipes.':'You are now connected to the shared plan.');}catch(e){toast(e.message);}}
function disconnect(){if(!confirm('Disconnect this device? Your current plan stays on this device. The other device is not affected.'))return;key='';revision=0;pending=false;save();updateSync('On this device');render();}
function switchTab(t){if(!['plan','shopping','recipes','settings'].includes(t))return;tab=t;location.hash=t;render();window.scrollTo(0,0);}
window.addEventListener('hashchange',()=>{let t=location.hash.slice(1);if(t!==tab&&['plan','shopping','recipes','settings'].includes(t)){tab=t;render();}});
function dateText(date){return new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
function offsetDate(date,i){let d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return{day:new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'}).format(d),num:d.getUTCDate(),month:new Intl.DateTimeFormat('en-GB',{month:'short',timeZone:'UTC'}).format(d)};}
function formatType(type){return type==='Fish'?'fish':type==='Vegetarian'?'vegetarian':['Pork','Beef'].includes(type)?'meat':'';}
function title(text,sub='',actions='',eyebrow=''){return `<div class="hero"><div>${eyebrow?`<p class="eyebrow">${esc(eyebrow)}</p>`:''}<h1>${esc(text)}</h1>${sub?`<p>${esc(sub)}</p>`:''}</div>${actions?`<div class="hero-actions">${actions}</div>`:''}</div>`;}
const button=(text,act,value='',cls='')=>`<button type="button" class="btn ${cls}" data-act="${act}" data-value="${esc(value)}">${esc(text)}</button>`;
const action=(text,act,value='',selected=false)=>`<button type="button" class="action ${selected?'selected':''}" data-act="${act}" data-value="${esc(value)}">${esc(text)}</button>`;
const shoppingQuantity=b=>b.weightBased?'approx. '+quantity(b.packs*b.size,b.unit):b.packs+' × '+quantity(b.size,b.unit);
const weightRate=b=>b.weightBased?' · '+money(Math.round(b.price*1000/b.size*100)/100)+'/kg':'';
const sourceLabel=b=>b.source==='Mixed offers'?'Mixed prices':b.source==='Above offer limit'?'Above offer limit':b.source==='REMA'?'Offer':b.source==='REMA campaign'?'Campaign':b.source==='Manual'?'Manual offer':b.source==='REMA regular'?'REMA price':'Estimate';
const purchaseText=p=>shoppingQuantity(p)+(p.source==='Estimate'?'':' · '+p.product+(skuFor(p)?' (SKU '+skuFor(p)+')':''))+weightRate(p)+' · '+money(p.cost)+' · '+sourceLabel(p);
const purchaseDetails=b=>b.purchase.map(p=>'<div class="purchase-part">'+esc(purchaseText(p))+'</div>').join('');
function renderToday(){
  const r=todayDinner(data);
  const basket=r?new Map(getMetrics().basket.map(b=>[b.ingredientId,b])):null;
  return '<div class="aside-card today-card"><h3>Today’s ingredients</h3>'+(r?
    '<p>'+s().people+' servings · quantities needed, not whole packs</p><div class="aside-list">'+[...r.items].sort((a,b)=>compareShoppingItems(ingredients[a.id],ingredients[b.id])).map(x=>{
      const item=basket.get(x.id),badge=isOfferPrice(item)?' <span class="tag">'+esc(sourceLabel(item))+'</span>':'';
      return '<div class="aside-item"><span class="today-ingredient-name">'+esc(ingredients[x.id].name)+badge+'</span><strong>'+esc(quantity(scaledQuantity(x,s().people),ingredients[x.id].unit))+'</strong></div>';
    }).join('')+'</div><p class="muted today-pantry">Plus pantry basics from the recipe.</p>':
    '<p>No dinner scheduled for today.</p>')+'<div class="divider"></div>'+button('Open shopping list','tab','shopping')+'</div>';
}
function summary(m){const ratio=m.total/s().budget;return `<div class="summary"><div class="metric primary"><div class="metric-label">Estimated basket</div><div class="metric-value">${money(m.total)}</div><div class="progress ${ratio>1?'warning':''}"><span style="width:${Math.min(100,ratio*100)}%"></span></div><div class="metric-caption">of ${money(s().budget)} budget ${ratio>1?'· over target':''}</div></div><div class="metric"><div class="metric-label">Active time</div><div class="metric-value">${m.average}<small> min</small></div><div class="metric-caption">average / dinner</div></div><div class="metric"><div class="metric-label">Offer ingredients</div><div class="metric-value">${m.offerCount}</div><div class="metric-caption">${m.regularCount} regular · ${m.estimateCount} estimated</div></div></div>`;}
function priceDetails(){
  if(busy||!data.plan.length)return [];
  const m=getMetrics(),details=[];
  details.push(m.estimateCount?`${m.estimateCount} basket item${m.estimateCount===1?' uses':'s use'} fallback estimates (${m.basket.filter(b=>b.source==='Estimate').map(b=>b.name).join(', ')}).`:'All basket items have catalogue or manual prices.');
  if(m.offerCount)details.push(`Savings vs known non-offer packs: ${money(m.offerSavings)}${m.uncomparedOffers?`; ${m.uncomparedOffers} offer ingredient(s) without a non-offer price comparison`:''}.`);
  return details;
}
function renderPriceDetails(){
  const details=priceDetails();
  return details.length?'<div class="divider"></div><div class="price-details">'+details.map(detail=>'<p>'+esc(detail)+'</p>').join('')+'</div>':'';
}
function notice(compact=false){
  const actual=currentOffers(),snapshot=data.snapshot;
  const matches=new Set(actual.filter(x=>x.source!=='Manual').map(x=>x.ingredientId)).size;
  const manual=actual.filter(x=>x.source==='Manual').length;
  const availableDeals=new Set(actual.filter(isOfferPrice).map(x=>x.ingredientId)).size;
  const fetchedAt=Date.parse(snapshot?.fetchedAt),stale=snapshot&&Date.now()-fetchedAt>6*60*60*1000;
  // The compact status uses catalogue freshness, not the household's shopping date.
  const compactSummary=compact&&!busy&&!offerStatus&&Number.isFinite(fetchedAt)&&(snapshot.date===s().date||matches>0)&&['full','offers-only'].includes(snapshot.catalogueMode);
  let status;
  if(busy)status='Checking REMA 1000 prices and offers…';
  else if(offerStatus)status=offerStatus;
  else if(compactSummary){
    const [year,month,day]=localDate(new Date(fetchedAt)).split('-');
    status=`${day}.${month}.${year.slice(-2)} · ${matches} match${matches===1?'':'es'} · ${availableDeals} offer${availableDeals===1?'':'s'}`;
    if(snapshot.catalogueMode==='offers-only')status+=' · partial';
    if(stale||snapshot.date!==s().date)status+=' · cached';
  }
  else if(snapshot?.catalogueMode==='full'&&snapshot.date===s().date&&!stale)status=`REMA catalogue: ${matches} ingredient matches for ${dateText(s().date)}.`;
  else if(snapshot?.catalogueMode==='offers-only'&&snapshot.date===s().date&&!stale)status='Full catalogue unavailable; using a partial REMA price list.';
  else if(matches)status='Using cached REMA prices valid for the selected date.';
  else if(manual)status='Using manually imported offers.';
  else status='No matched catalogue prices for the selected date.';
  if(!compactSummary&&!busy&&actual.length)status+=compact?` ${availableDeals} on offer.`:` ${availableDeals} matched offer ingredient${availableDeals===1?'':'s'} available.`;
  if(!compact){const details=priceDetails();if(details.length)status+=' '+details.join(' ');}
  return `<div class="notice ${compact?'plan-price-notice ':''}${!actual.length?'warn':''}"><span class="notice-copy">${esc(status)}</span><button type="button" class="btn secondary small" data-act="refresh" ${busy?'disabled':''}>${busy?'Checking…':'Refresh prices'}</button></div>`;
}
function mealCard(id,index){const r=recipeById(id);if(!r)return '';const d=offsetDate(s().firstDinnerDate,index);const deals=r.items.filter(i=>getMetrics().basket.find(b=>b.ingredientId===i.id&&isOfferPrice(b))).length;return `<article class="meal"><div class="meal-date ${formatType(r.type)}"><div class="day">${d.day}</div><div class="date-number">${d.num}</div><div class="day">${d.month}</div></div><div class="meal-content"><div class="meal-head"><button class="meal-name" data-act="recipe" data-value="${r.id}">${esc(r.name)}</button><span class="tag ${formatType(r.type)}">${r.type}</span></div><div class="meta">${r.variantOf?'<span class="tag neutral">Variant</span>':''}<span>${r.active} min active</span><span>·</span><span>${r.total} min total</span>${deals?`<span class="tag">${deals} deal${deals===1?'':'s'}</span>`:''}</div><div class="meal-footer">${action('View recipe','recipe',r.id)}${action('Swap','swap',r.id)}${data.plan.length>1?action('Move','move',r.id):''}${action(data.pinned.includes(r.id)?'Pinned':'Pin','pin',r.id,data.pinned.includes(r.id))}${action(familyPreference(s().favorite,r.id)?'♥':'♡','favorite',r.id,familyPreference(s().favorite,r.id))}</div></div></article>`;}
function renderPlan(){const m=getMetrics();return title('This week’s meals',`${s().dinners} dinners · ${s().people} servings · shop ${dateText(s().date)}`,(data.plan.length?button('Regenerate','regenerate')+button('New plan','new-plan','','secondary'):button('New plan','new-plan')+button('Preferences','tab','settings','secondary')),'YOUR HOUSEHOLD')+summary(m)+notice(true)+(data.plan.some(id=>{const r=recipeById(id);return r.active>s().active||r.total>s().total;})?`<div class="notice warn"><span class="notice-copy">Some planned meals exceed your time limits. These meals stay in your plan; automatic recommendations use your saved limits.</span>${button('Preferences','tab','settings','secondary small')}</div>`:'')+`<div class="plan-grid"><section><div class="button-row" style="justify-content:space-between;margin-bottom:12px"><h2 class="section-title" style="margin:0">Dinner plan</h2>${button('History'+(data.history.length?' ('+data.history.length+')':''),'history','','secondary small')}</div>${data.plan.length?`<div class="cards">${data.plan.map(mealCard).join('')}</div>`:`<div class="empty"><h2>Let’s plan dinner</h2><p>Generate a week from your favourites, preferences and current offers.</p>${button('New plan','new-plan')}</div>`}</section><aside class="side">${renderToday()}<div class="aside-card"><h3>Simple by design</h3><p>Recipes use a mix of fish, meat, beans and vegetables. Full-pack quantities reduce repeated shopping. Pantry basics are assumed to be on hand.</p>${renderPriceDetails()}${button('Manage offers','tab','settings','secondary')}</div></aside></div>`;}
function renderShopping(){const m=getMetrics(),need=m.basket.filter(b=>!data.onHand.includes(b.key)),done=need.filter(b=>data.checked.includes(b.key)).length,checkout=need.reduce((n,b)=>n+b.cost,0);const groups=[...new Set(m.basket.map(b=>b.category))];return title('Shopping list',`REMA 1000 · ${done} of ${need.length} items checked`,button('Copy list','copy-list')+button('Meal plan','tab','plan','secondary'))+`<div class="summary"><div class="metric primary"><div class="metric-label">Estimated checkout</div><div class="metric-value">${money(checkout)}</div><div class="metric-caption">Excludes items marked at home</div></div><div class="metric"><div class="metric-label">To buy</div><div class="metric-value">${need.length-done}</div><div class="metric-caption">remaining items</div></div><div class="metric"><div class="metric-label">At home</div><div class="metric-value">${m.basket.length-need.length}</div><div class="metric-caption">not in checkout</div></div></div><div class="shopping-header"><span class="muted">Buy the listed packages; compatible sizes may be combined. Weight-based quantities are approximate. Estimates are fallback prices.</span>${button('Clear checks','clear','','secondary small')}</div>${groups.length?groups.map(g=>`<section class="shopping-group"><h3>${esc(g)}</h3>${m.basket.filter(b=>b.category===g).map(b=>{const on=data.onHand.includes(b.key),checked=data.checked.includes(b.key);return `<div class="shopping-row ${checked?'checked':''} ${on?'onhand':''}"><input type="checkbox" id="check-${b.key}" data-check="${b.key}" ${checked?'checked':''} ${on?'disabled':''}><label for="check-${b.key}"><div class="product-name">${esc(b.name)} ${'<span class="tag '+(isOfferPrice(b)?'':'neutral')+'">'+sourceLabel(b)+'</span>'}</div><div class="quantity">Need ${quantity(b.qty,b.unit)}${purchaseDetails(b)}</div></label><div class="cost">${on?'At home':money(b.cost)}${action(on?'Buy instead':'At home','on-hand',b.key,on)}</div></div>`}).join('')}</section>`).join(''):'<div class="empty">Generate a meal plan to create your shopping list.</div>'}<section class="aside-card"><h3>Pantry basics</h3><p>${pantry.map(esc).join(' · ')}. Add these yourself if you are running low.</p></section>`;}
function renderRecipes(){const list=recipes.filter(r=>(recipeKind==='all'||recipeKind==='convenience'&&r.convenience||recipeKind==='favorite'&&familyPreference(s().favorite,r.id)||recipeKind===r.type)&&(`${r.name} ${r.type} ${r.items.map(i=>ingredients[i.id].name).join(' ')}`).toLowerCase().includes(recipeFilter.toLowerCase()));return title('Recipe collection',`${recipes.filter(r=>!r.variantOf).length} family recipes · ${recipes.filter(r=>r.variantOf).length} ingredient variants. Favourites and exclusions apply to all versions of a meal.`)+`<div class="toolbar"><input type="search" aria-label="Search recipes" placeholder="Search meals or ingredients" id="search-recipes" value="${esc(recipeFilter)}"><select id="recipe-kind" aria-label="Recipe category" style="width:auto"><option value="all">All recipes</option>${[['favorite','Favourites'],['convenience','Convenience meals'],['Chicken','Chicken'],['Fish','Fish'],['Vegetarian','Vegetarian'],['Pork','Pork'],['Beef','Beef']].map(([v,n])=>`<option value="${v}" ${recipeKind===v?'selected':''}>${n}</option>`).join('')}</select></div><div class="cards recipe-grid">${list.map(r=>`<article class="recipe-tile"><span class="tag ${formatType(r.type)}" style="align-self:flex-start">${r.type}</span><button class="meal-name" data-act="recipe" data-value="${r.id}">${esc(r.name)}</button><div class="meta">${r.active} min active · ${r.total} min total${r.variantOf?' · Variant':''}</div><div class="meal-footer">${action(familyPreference(s().favorite,r.id)?'♥ Favourite':'♡ Favourite','favorite',r.id,familyPreference(s().favorite,r.id))}${action(familyPreference(s().avoided,r.id)?'Excluded':'Exclude','avoid',r.id,familyPreference(s().avoided,r.id))}</div></article>`).join('')}</div>${!list.length?'<div class="empty">No recipes match this filter.</div>':''}`;}
function field(label,name,value,min,max,step=1){return `<div class="field"><label for="${name}">${esc(label)}</label><input id="${name}" name="${name}" type="number" min="${min}" max="${max}" step="${step}" value="${value}" required></div>`;}
function renderSettings(){const manual=data.manual;return title('Your preferences','Make the plan work for your household.')+`<div class="settings-grid"><section class="settings-card"><h2>Meal planning</h2><form id="preferences"><div class="fields">${field('Servings per dinner','people',s().people,1,8)}${field('Dinners per week','dinners',s().dinners,3,7)}${field('Basket budget (DKK)','budget',s().budget,150,3000,10)}${field('Max active time (min)','active',s().active,10,30)}${field('Max total time (min)','total',s().total,15,MAX_TOTAL_TIME)}<div class="field date-field"><label for="date">Shopping date</label><input type="date" id="date" name="date" value="${esc(s().date)}" required></div><div class="field date-field"><label for="first-dinner-date">First dinner date</label><input type="date" id="first-dinner-date" name="firstDinnerDate" value="${esc(s().firstDinnerDate)}" required></div></div><p>Recommended limits: 30 min active and 45 min total. Increase total time for slow oven meals such as a whole chicken. Active time includes preparation and hands-on cooking; total includes heating and waiting. Estimates are for one cook making four portions. New plan defaults to today and saves the chosen dates here. Saving different dinner counts or time limits regenerates the current plan; changing dates only reschedules it. When both change, prices are refreshed first.</p><button class="btn" type="submit">Save preferences</button></form></section><section class="settings-card"><h2>Shared household</h2><p>Keep one plan and shopping list on both phones. Your private household key acts as a password; only share it with your partner.</p>${key?`<p>Status: <strong>${esc(syncStatus)}</strong></p><div class="button-row">${button('Copy household key','copy-key')}${button('Show key','show-key','','secondary')}${button('Sync now','sync','','secondary')}</div><div id="key-reveal" hidden class="key-box">${esc(key)}</div><div class="divider"></div>${button('Disconnect this device','disconnect','','danger small')}`:`<div class="button-row">${button('Create household','create-household')}</div><div class="divider"></div><form id="join"><div class="field"><label for="join-key">Have a household key?</label><input type="text" id="join-key" name="key" required placeholder="Paste household key" autocomplete="off" autocapitalize="none" spellcheck="false"></div><p style="margin-top:8px">Joining replaces this device’s local plan with the shared one.</p><button class="btn secondary" type="submit">Join household</button></form>`}</section><section class="settings-card"><h2>REMA 1000 prices</h2><p>Advertised offers and regular catalogue prices matched to your shopping date. The interface is unofficial; store prices and availability can differ. Unmatched pack sizes use marked fallback estimates.</p>${notice()}<div class="button-row">${button('Add manual offer','manual')}${button('Import JSON','import','','secondary')}<a class="btn secondary" href="https://shop.rema1000.dk/?filters=avisvare" target="_blank" rel="noopener noreferrer">Open tilbudsavis</a></div><div class="divider"></div><h3>Manual offers (${manual.length})</h3>${manual.length?manual.map(o=>`<div class="swap-item"><div><b>${esc(o.product)}</b><small>${quantity(o.size,o.unit)} · ${money(o.price)} ${o.until?'· until '+esc(o.until):''}</small></div>${button('Remove','remove-offer',o.id,'secondary small')}</div>`).join(''):'<p style="margin-top:8px">No manually added offers.</p>'}</section><section class="settings-card"><h2>About</h2><p>Everyday Meals is an independent family meal planner, not affiliated with REMA 1000. Prices and cooking times are estimates; verify offers, product availability and food labels in store.</p><p><a href="https://github.com/jkfrydendahl/everyday-meals/blob/main/docs/recipe-timings.md" target="_blank" rel="noopener noreferrer">Cooking time methodology and recipe comparisons</a>.</p><p>Install on your home screen for offline access to your saved plan. A connection is required to fetch new prices and sync with your household.</p><p>Version 0.6.7</p></section></div>`;}
function render(){
  cachedMetrics=null;
  if(needsCatalogueUpdate()){
    if(modal.open)modal.close();
    main.innerHTML=title('Update needed','This household contains recipes not available in this device’s app version.')+
      `<section class="settings-card"><p>Your saved plan, shopping checks and household connection are intact. Connect to the internet and reload the app to load the latest recipe catalogue.</p><div class="button-row">${button('Reload app','reload-app')}${key?button('Sync now','sync','','secondary'):''}</div></section>`;
  }else main.innerHTML=({plan:renderPlan,shopping:renderShopping,recipes:renderRecipes,settings:renderSettings}[tab])();document.querySelectorAll('.navigation button').forEach(b=>b.dataset.value===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));updateSync(syncStatus);}
function regenerate(){if(busy){toast('Wait for the current price check to finish.');return;}if(needsCatalogueUpdate()){render();return;}try{const p=generatePlan(s(),currentOffers(),Date.now(),data.pinned,data.history);change(d=>{d.plan=p;d.pinned=d.pinned.filter(id=>p.includes(id));d.checked=[];d.onHand=[];});toast('Plan regenerated. Shopping list updated.');}catch(e){toast(e.message);}}
async function fetchPriceSnapshot(date){
  const res=await fetch(`/api/offers?date=${encodeURIComponent(date)}&v=${PRICE_MAPPING_VERSION}`);const j=await res.json();
  if(!res.ok)throw Error(j.error||'REMA prices unavailable');
  if(!Array.isArray(j.offers)||j.date!==date||j.mappingVersion!==PRICE_MAPPING_VERSION)throw Error('Unexpected price response');
  return j;
}
async function refreshOffers({initial=false}={}){
  if(busy||needsCatalogueUpdate())return;busy=true;offerStatus='';const date=s().date,previous=data,stamp=serial,activeKey=key;render();
  try{
    const j=await fetchPriceSnapshot(date);
    if(s().date!==date||data!==previous||key!==activeKey||needsCatalogueUpdate())return;
    change(d=>{d.snapshot=j;if(initial&&!d.plan.length)d.plan=generatePlan(d.settings,availablePrices(d,d.settings.date,j),Date.now(),[],d.history);},{renderNow:false});
    if(!initial)toast('Prices refreshed. Regenerate to plan around current offers.');
  }catch(e){
    offerStatus='Could not refresh REMA prices. Valid cached and manual prices remain available.';
    if(initial&&!data.plan.length&&data===previous&&serial===stamp&&key===activeKey){try{change(d=>{d.plan=generatePlan(d.settings,currentOffers(),Date.now(),[],d.history);},{renderNow:false});}catch{}}
    if(!initial)toast(e.message);
  }finally{busy=false;render();}
}
function openModal(html,mode){modalMode=mode;modal.dataset.mode=mode;modalContent.innerHTML=html;if(!modal.open)modal.showModal();}
function dialogHead(h){return `<div class="dialog-top"><h2 id="modal-title">${esc(h)}</h2><button class="close" data-act="close" aria-label="Close">×</button></div>`;}
function showMove(id){
  const recipe=recipeById(id);if(!recipe||!data.plan.includes(id))return;
  openModal(dialogHead('Move dinner')+`<p class="muted">Move ${esc(recipe.name)} to another scheduled day. The two dinners will exchange dates; the shopping list stays the same.</p>${data.plan.map((other,index)=>other===id?'':`<div class="swap-item"><div><b>${esc(dateText(addDays(s().firstDinnerDate,index)))}</b><small>${esc(recipeById(other).name)}</small></div>${button('Move here','move-select',id+'|'+other,'small')}</div>`).join('')}`,'move');
}
function showHistory(){
  openModal(dialogHead('Meal history')+`<p class="muted">Previous plans are saved when you start a new plan. Meals planned in the last 14 days are less likely to repeat.</p>${data.history.length?`<div class="button-row history-actions">${button('Clear history','clear-history','','secondary small')}</div><div class="history-scroll" tabindex="0" aria-label="Previous meal plans">`+data.history.map(w=>`<section class="aside-card history-week"><h3>${esc(dateText(w.startDate))} – ${esc(dateText(addDays(w.startDate,w.recipes.length-1)))}</h3><div class="aside-list">${w.recipes.map((id,i)=>`<div class="history-meal"><span>${esc(offsetDate(w.startDate,i).day)} ${offsetDate(w.startDate,i).num} ${esc(offsetDate(w.startDate,i).month)}</span><strong>${esc(recipeById(id)?.name||id)}</strong></div>`).join('')}</div></section>`).join('')+'</div>':'<div class="empty">No previous plans yet. Start a new plan to save this one.</div>'}`,'history');
}
function removeHistory(){
  if(!data.history.length||!confirm('Clear previous meal plans and reset recent-meal preferences for this household? Your current plan, pins, shopping list and settings will stay unchanged.'))return;
  change(d=>Object.assign(d,clearHistory(d)));showHistory();modalContent.querySelector?.('[data-act="close"]')?.focus();toast('Meal history cleared.');
}
function showNewPlan(){
  if(busy){toast('Wait for the current price check to finish.');return;}
  const dates=newPlanDates();
  openModal(dialogHead('New plan')+`<p class="muted">${data.plan.length?'Replace your current plan (including any remaining dinners), save it to history and check prices for the new shopping date. Pins, shopping checks and at-home marks reset.':'Check prices for your shopping date and generate your dinner plan.'}</p><form id="new-plan-form"><div class="fields"><div class="field date-field"><label for="new-shopping-date">Shopping date</label><input id="new-shopping-date" name="date" type="date" value="${esc(dates.date)}" required></div><div class="field date-field"><label for="new-first-dinner-date">First dinner date</label><input id="new-first-dinner-date" name="firstDinnerDate" type="date" value="${esc(dates.firstDinnerDate)}" required></div></div><div class="button-row" style="margin-top:15px"><button class="btn" type="submit">Generate new plan</button>${button('Cancel','close','','secondary')}</div></form>`,'new-plan');
}
async function createNewPlan(dates){
  if(busy)return;
  try{validateScheduleDates(dates.date,dates.firstDinnerDate);}catch(e){toast(e.message);return;}
  const previous=data,stamp=serial,activeKey=key;busy=true;offerStatus='';modal.close();render();
  let snapshot=null,failed=false;
  try{snapshot=await fetchPriceSnapshot(dates.date);}catch{failed=true;}
  try{
    // Do not replace a plan if another device or another action changed it during price retrieval.
    if(data!==previous||serial!==stamp||key!==activeKey){toast('Your plan changed while prices were loading. Please start the new plan again.');return;}
    const hadPlan=data.plan.length>0,next=startNewPlan(data,dates,snapshot);
    change(d=>Object.assign(d,next),{renderNow:false});
    if(failed)offerStatus='Could not refresh REMA prices. Valid cached and manual prices remain available.';
    toast(failed?'New plan generated with available prices. Refresh prices when connected.':hadPlan?'New plan ready. Previous plan saved to history.':'New plan ready.');
  }catch(e){toast(e.message);}
  finally{busy=false;render();}
}
function showRecipe(id){const r=recipeById(id);if(!r)return;openModal(dialogHead(r.name)+`<div class="meta"><span class="tag ${formatType(r.type)}">${r.type}</span>${r.active} min active · ${r.total} min total · ${s().people} servings</div>${r.variantOf?'<p class="muted" style="margin-top:10px">Ingredient variant of '+esc(recipeById(r.variantOf).name)+'. The ingredients and method below are for this version.</p>':''}<h3 class="section-title" style="margin-top:20px">Ingredients</h3><ul class="ingredient-list">${r.items.map(x=>`<li><span>${esc(ingredients[x.id].name)}</span><strong>${quantity(scaledQuantity(x,s().people),ingredients[x.id].unit)}</strong></li>`).join('')}</ul><p class="muted" style="font-size:12px">Plus pantry basics. Scale cooking vessels and batches for larger portions.</p><h3 class="section-title" style="margin-top:20px">Method</h3><ol class="steps">${r.steps.map(t=>`<li>${esc(t)}</li>`).join('')}</ol><p class="muted recipe-note">Tiderne er skøn for én person i køkkenet og fire portioner, inkl. klargøring, opvarmning og tilberedning. Optøning og opvask er ikke medregnet. Følg pakkens anvisninger, og tilbered retten, til den er færdig.</p>${r.tip?`<div class="notice">${esc(r.tip)}</div>`:''}${recipes.some(x=>x.id!==id&&recipeFamily(x.id)===recipeFamily(id))?`<h3 class="section-title">Other versions</h3><div class="button-row">${recipes.filter(x=>x.id!==id&&recipeFamily(x.id)===recipeFamily(id)).map(x=>button(x.name,'recipe',x.id,'secondary small')).join('')}</div>`:''}<div class="button-row">${button(familyPreference(s().favorite,id)?'♥ Favourite':'♡ Add to favourites','favorite',id,'secondary')}${button('Close','close')}</div>`,'recipe');modal.dataset.recipe=id;}
const SWAP_PAGE_SIZE=12;
let swapTarget='',swapQuery='',swapLimit=SWAP_PAGE_SIZE;
function swapWarnings(r){
  const warnings=[];
  if(r.active>s().active||r.total>s().total)warnings.push('Exceeds your time limits');
  if(familyPreference(s().avoided,r.id))warnings.push('Excluded from automatic plans');
  return warnings;
}
function swapUnavailable(id,r){
  if(id===r.id)return 'Current dinner';
  if(data.plan.some(other=>other!==id&&recipeFamily(other)===recipeFamily(r.id)))return 'Already planned (or another version)';
  return '';
}
function swapRow(id,r){
  const unavailable=swapUnavailable(id,r),warnings=swapWarnings(r);
  return `<div class="swap-item"><div><b>${esc(r.name)}</b><small>${esc(r.type)} · ${r.active} min active · ${r.total} min total${r.id!==id&&recipeFamily(r.id)===recipeFamily(id)?' · Ingredient variant':''}</small>${unavailable?`<small>${esc(unavailable)}</small>`:warnings.length?`<small class="swap-warning">${esc(warnings.join(' · '))}</small>`:''}</div>${unavailable?'<button type="button" class="btn small" disabled>Choose</button>':button('Choose','swap-select',id+'|'+r.id,'small')}</div>`;
}
const swapCatalogue=[...recipes].sort((a,b)=>a.name.localeCompare(b.name,'da-DK'));
function renderSwapResults(){
  const terms=swapQuery.trim().toLocaleLowerCase('da-DK').split(/\s+/).filter(Boolean);
  const matches=swapCatalogue.filter(r=>{
    const searchable=`${r.name} ${r.type} ${r.items.map(i=>ingredients[i.id].name).join(' ')}`.toLocaleLowerCase('da-DK');
    return terms.every(term=>searchable.includes(term));
  });
  const result=document.querySelector('#swap-results'),count=document.querySelector('#swap-count');
  count.textContent=`${matches.length} recipe${matches.length===1?'':'s'}${matches.length>swapLimit?` · showing ${swapLimit}`:''}`;
  result.innerHTML=matches.slice(0,swapLimit).map(r=>swapRow(swapTarget,r)).join('')||'<p class="muted">No recipes match your search.</p>';
  const more=document.querySelector('#swap-more');
  more.hidden=matches.length<=swapLimit;
}
function showSwap(id){
  const current=recipeById(id);if(!current||!data.plan.includes(id))return;
  const variants=eligible(s()).filter(r=>r.id!==id&&recipeFamily(r.id)===recipeFamily(id)&&!swapUnavailable(id,r));
  const choices=[...variants,...alternatives(data.plan,id,s(),currentOffers(),data.history).filter(r=>!variants.some(v=>v.id===r.id))].slice(0,8);
  swapTarget=id;swapQuery='';swapLimit=SWAP_PAGE_SIZE;
  openModal(dialogHead('Swap dinner')+`<p class="muted">Replace ${esc(current.name)}.</p><section class="swap-section"><h3 class="section-title">Recommended swaps</h3>${choices.map(r=>swapRow(id,r)).join('')||'<p class="muted">No replacements match your preferences.</p>'}</section><section class="swap-section"><h3 class="section-title">Search all recipes</h3><div class="field"><label for="swap-search">Recipe name, ingredient or category</label><input id="swap-search" type="search" placeholder="Search ${recipes.length} recipes" autocomplete="off" aria-controls="swap-results"></div><p id="swap-count" class="muted swap-count" role="status"></p><div id="swap-results"></div><div id="swap-more" class="swap-more">${button('Show more','swap-more','','secondary small')}</div></section>`,'swap');
  renderSwapResults();
}
function selectSwap(value){
  const [id,replacement]=value.split('|'),r=recipeById(replacement);
  if(!modal.open||modalMode!=='swap'||id!==swapTarget||!data.plan.includes(id)||!r||swapUnavailable(id,r)){
    toast('This replacement is no longer available.');return;
  }
  const warnings=swapWarnings(r);
  if(warnings.length&&!confirm(`${r.name}: ${warnings.join('; ')}. Choose this dinner anyway?`))return;
  change(d=>{d.plan=d.plan.map(x=>x===id?replacement:x);d.pinned=d.pinned.filter(x=>x!==id);d.checked=[];});
  modal.close();toast('Dinner swapped. Shopping checks reset.');
}
function showManual(){openModal(dialogHead('Add a manual offer')+`<form id="manual-form"><div class="fields"><div class="field full"><label for="manual-ing">Ingredient</label><select name="ing" id="manual-ing">${Object.entries(ingredients).map(([id,i])=>`<option value="${id}">${esc(i.name)} (${i.unit})</option>`).join('')}</select></div><div class="field full"><label for="prod">Product name</label><input type="text" id="prod" name="product" maxlength="100" required placeholder="As listed in the flyer"></div>${field('Pack size','size',400,1,50000)}<div class="field"><label for="price">Package price (DKK)</label><input type="number" name="price" id="price" min="0.01" max="2000" step="0.01" required></div><div class="field date-field"><label for="from">Valid from</label><input type="date" name="from" id="from" value="${esc(s().date)}" required></div><div class="field date-field"><label for="until">Valid until</label><input type="date" name="until" id="until" value="${esc(s().date)}" required></div></div><p class="muted" id="manual-help">Pack size in grams (g), as shown for the selected ingredient.</p><button class="btn" type="submit" style="margin-top:15px">Save offer</button></form>`,'manual');}
function showImport(){openModal(dialogHead('Import offers')+`<p class="muted">Paste a JSON array from a trusted source. Prices are per pack; size uses g, ml or pcs. An import replaces the manual offer list only, not the live catalogue.</p><form id="import-form"><textarea aria-label="Offer JSON" name="json" placeholder='[{"ingredientId":"chicken","product":"Kyllingebrystfilet","size":450,"unit":"g","price":35,"from":"${esc(s().date)}","until":"${esc(s().date)}"}]' required style="margin-top:12px"></textarea><details style="margin:12px 0"><summary>Supported ingredient IDs</summary><p class="muted" style="font-size:12px">${Object.entries(ingredients).map(([id,i])=>`${id} (${i.unit})`).join(', ')}</p></details><button class="btn" type="submit">Import manual offers</button></form>`,'import');}
async function copyText(text){try{await navigator.clipboard.writeText(text);}catch{const el=document.createElement('textarea');el.value=text;el.setAttribute('readonly','');document.body.appendChild(el);el.select();const ok=document.execCommand('copy');el.remove();if(!ok)throw Error('Could not copy automatically.');}}
function copyList(){const m=getMetrics();const rows=m.basket.filter(b=>!data.onHand.includes(b.key));const msg=`REMA 1000 shopping list · ${s().date}\n`+rows.map(b=>`${data.checked.includes(b.key)?'✓':'☐'} ${b.name} — ${b.purchase.map(purchaseText).join('; ')} (need ${quantity(b.qty,b.unit)})`).join('\n')+`\n\nEstimated checkout: ${money(rows.reduce((a,b)=>a+b.cost,0))}\nPantry: ${pantry.join(', ')}`;void copyText(msg).then(()=>toast('Shopping list copied.')).catch(e=>toast(e.message));}
function toggle(arr,element){return arr.includes(element)?arr.filter(x=>x!==element):[...arr,element];}
// All dynamic content is escaped before it enters the DOM. Delegated actions preserve focus across screens.
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.value;if(needsCatalogueUpdate()&&!['reload-app','sync','tab'].includes(act)){render();return;}switch(act){case'reload-app':void reloadApp();break;case'tab':switchTab(v);break;case'regenerate':if(data.checked.length&&!confirm('Regenerate this plan and reset your shopping checks?'))break;regenerate();break;case'new-plan':showNewPlan();break;case'history':showHistory();break;case'clear-history':removeHistory();break;case'move':showMove(v);break;case'move-select':{const[a,c]=v.split('|');try{const moved=moveDinner(data,a,c);change(d=>{d.plan=moved.plan;});modal.close();toast('Dinner moved. Shopping list unchanged.');}catch(e){toast(e.message);}break;}case'refresh':void refreshOffers();break;case'recipe':showRecipe(v);break;case'close':modal.close();break;case'swap':showSwap(v);break;case'swap-select':selectSwap(v);break;case'swap-more':if(modal.open&&modalMode==='swap'){swapLimit+=SWAP_PAGE_SIZE;renderSwapResults();}break;case'favorite':change(d=>{const family=recipeFamily(v),was=familyPreference(d.settings.favorite,v);d.settings.favorite=d.settings.favorite.filter(x=>recipeFamily(x)!==family);if(!was)d.settings.favorite.push(family);d.settings.avoided=d.settings.avoided.filter(x=>recipeFamily(x)!==family);});if(modal.open&&modalMode==='recipe'){modal.close();showRecipe(v);}break;case'avoid':change(d=>{const family=recipeFamily(v),was=familyPreference(d.settings.avoided,v);d.settings.avoided=d.settings.avoided.filter(x=>recipeFamily(x)!==family);if(!was)d.settings.avoided.push(family);d.settings.favorite=d.settings.favorite.filter(x=>recipeFamily(x)!==family);});toast(familyPreference(s().avoided,v)?'Excluded from future plans.':'Available for future plans.');break;case'pin':change(d=>{d.pinned=toggle(d.pinned,v);});break;case'on-hand':change(d=>{d.onHand=toggle(d.onHand,v);d.checked=d.checked.filter(x=>x!==v);});break;case'clear':change(d=>{d.checked=[];});break;case'copy-list':copyList();break;case'create-household':void createHousehold();break;case'copy-key':void copyText(key).then(()=>toast('Private household key copied.')).catch(e=>toast(e.message));break;case'show-key':document.querySelector('#key-reveal').hidden=!document.querySelector('#key-reveal').hidden;break;case'sync':void sync().then(()=>{render();toast(syncStatus);});break;case'disconnect':disconnect();break;case'manual':showManual();break;case'import':showImport();break;case'remove-offer':change(d=>{d.manual=d.manual.filter(o=>o.id!==v);});break;}});
document.addEventListener('change',e=>{if(needsCatalogueUpdate())return;const t=e.target;if(t.matches('[data-check]')){change(d=>{d.checked=t.checked?[...new Set([...d.checked,t.dataset.check])]:d.checked.filter(x=>x!==t.dataset.check);});}if(t.id==='recipe-kind'){recipeKind=t.value;render();}if(t.id==='manual-ing'){const i=ingredients[t.value];document.querySelector('#size').value=i.size;document.querySelector('#manual-help').textContent=`Pack size in ${i.unit}, as shown for ${i.name}.`;} });
document.addEventListener('input',e=>{if(e.target.id==='swap-search'&&modal.open&&modalMode==='swap'){swapQuery=e.target.value;swapLimit=SWAP_PAGE_SIZE;renderSwapResults();return;}if(e.target.id==='search-recipes'){recipeFilter=e.target.value;const cursor=e.target.selectionStart;render();const i=document.querySelector('#search-recipes');i.focus();try{i.setSelectionRange(cursor,cursor);}catch{}}});
async function savePreferences(next){
  validateScheduleDates(next.date,next.firstDinnerDate);
  if(next.active>next.total)throw Error('Active time cannot exceed total time.');
  if(busy){toast('Wait for the current price check to finish, then save preferences again.');return;}
  const dateChanged=next.date!==s().date;
  const planChanged=next.dinners!==s().dinners||next.active!==s().active||next.total!==s().total;
  const servingsChanged=next.people!==s().people;
  const regenerate=planChanged&&data.plan.length;
  const previous=data,stamp=serial,activeKey=key;let snapshot=data.snapshot,failed=false;
  if(dateChanged&&regenerate){
    busy=true;offerStatus='';render();
    try{snapshot=await fetchPriceSnapshot(next.date);}catch{failed=true;}
    if(data!==previous||serial!==stamp||key!==activeKey){
      busy=false;render();toast('Your plan changed while prices were loading. Please save preferences again.');return;
    }
  }
  try{
    const newPlan=regenerate?generatePlan(next,availablePrices(data,next.date,snapshot),Date.now(),data.pinned,data.history):data.plan;
    change(d=>{d.settings=next;d.plan=newPlan;d.snapshot=snapshot;d.pinned=d.pinned.filter(x=>newPlan.includes(x));if(dateChanged||servingsChanged||planChanged)d.checked=[];});
    if(failed)offerStatus='Could not refresh REMA prices. Valid cached and manual prices remain available.';
    toast(failed?'Preferences saved using available prices. Refresh when connected.':'Preferences saved.');
  }finally{busy=false;render();}
  if(dateChanged&&!regenerate){offerStatus='';void refreshOffers();}
}
document.addEventListener('submit',e=>{if(needsCatalogueUpdate()){e.preventDefault();render();return;}const form=e.target;if(!['preferences','join','manual-form','import-form','new-plan-form'].includes(form.id))return;e.preventDefault();const f=new FormData(form);try{if(form.id==='preferences'){const next={...s(),people:Number(f.get('people')),dinners:Number(f.get('dinners')),budget:Number(f.get('budget')),active:Number(f.get('active')),total:Number(f.get('total')),date:String(f.get('date')),firstDinnerDate:String(f.get('firstDinnerDate'))};void savePreferences(next).catch(e=>toast(e.message));}else if(form.id==='new-plan-form'){void createNewPlan({date:String(f.get('date')),firstDinnerDate:String(f.get('firstDinnerDate'))});}else if(form.id==='join'){void joinHousehold(String(f.get('key')));}else if(form.id==='manual-form'){const id=String(f.get('ing')),i=ingredients[id];const offer=validateOffer({ingredientId:id,product:String(f.get('product')),size:Number(f.get('size')),price:Number(f.get('price')),unit:i.unit,from:String(f.get('from')),until:String(f.get('until'))});change(d=>{d.manual=[...d.manual.filter(o=>o.id!==offer.id),offer];});modal.close();toast('Manual offer saved. Generate a week to use it.');}else{const list=JSON.parse(String(f.get('json')));if(!Array.isArray(list)||list.length>100)throw Error('Provide a JSON array of up to 100 offers.');const offers=list.map(validateOffer);change(d=>{d.manual=offers;});modal.close();toast(`${offers.length} manual offers imported.`);}}catch(e){toast(e.message);}});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});
render();save();
(async()=>{if(key){await sync();render();}if(needsCatalogueUpdate())return;if(data.snapshot?.mappingVersion!==PRICE_MAPPING_VERSION||!data.snapshot?.catalogueMode||Date.now()-Date.parse(data.snapshot.fetchedAt)>6*60*60*1000||data.snapshot.date!==s().date){await refreshOffers({initial:!data.plan.length});}else if(!data.plan.length)regenerate();})();
let renderedDay=localDate();function checkDay(){const today=localDate();if(today!==renderedDay){renderedDay=today;if(tab==='plan')render();}}
setInterval(()=>{if(document.visibilityState==='visible'){checkDay();if(key)void sync();}},20000);window.addEventListener('focus',()=>{checkDay();if(key)void sync();});window.addEventListener('online',()=>{if(key)void sync();});
// A fresh navigation and versioned modules avoid Safari's stale HTTP/PWA asset graph.
async function reloadApp(){
  try{const registration=await navigator.serviceWorker?.getRegistration();if(registration)await registration.update();}catch{}
  const url=new URL(location.href);url.searchParams.set('refresh',Date.now().toString());location.replace(url.href);
}
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
  window.addEventListener('focus',()=>{navigator.serviceWorker.getRegistration().then(r=>r?.update()).catch(()=>{});});
}
