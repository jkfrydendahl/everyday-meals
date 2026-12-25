import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {metrics,buildBasket,defaultSettings,PRICE_MAPPING_VERSION} from '../public/planner.js';
import {freshState,stateMissingRecipeIds,upgradeState} from '../public/state.js';

test('unavailable recipe IDs cannot silently produce a partial basket or throw a native TypeError',()=>{
  const settings=defaultSettings(),plan=['lemon-chicken','future-recipe'];
  const result=metrics(plan,settings,[]);
  assert.deepEqual(result.missingRecipeIds,['future-recipe']);
  assert.deepEqual(result.basket,[]);
  assert.equal(result.total,null);
  assert.equal(result.average,null);
  assert.throws(()=>buildBasket(plan,4,[],settings.date),/Update the app/);
  const state={...freshState(),plan,checked:['chicken'],pinned:['future-recipe'],history:[{startDate:'2026-12-01',recipes:['another-future-recipe','future-recipe']}]};
  const upgraded=upgradeState(state);
  assert.deepEqual(stateMissingRecipeIds(upgraded),['future-recipe','another-future-recipe']);
  assert.deepEqual(upgraded.plan,plan);
  assert.deepEqual(upgraded.pinned,state.pinned);
  assert.deepEqual(upgraded.checked,state.checked);
  assert.deepEqual(stateMissingRecipeIds({...state,plan:['lemon-chicken','knorr-lasagne-cabbage'],history:[]}),[]);
});

test('release version is in the entrypoint, each module import and offline precache',()=>{
  const version=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url))).version;
  const read=name=>fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
  for(const [name,paths] of [['index.html',['/app.js','/styles.css']],['app.js',['./recipes.js','./planner.js','./state.js']],['planner.js',['./recipes.js']],['state.js',['./planner.js']]]){
    const text=read(name);for(const path of paths)assert.ok(text.includes(path+'?v='+version),name+': '+path);
  }
  assert.ok(read('sw.js').includes("VERSION='"+version+"'"));
  const vercel=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url)));
  assert.equal(vercel.functions['api/*.js'].includeFiles,'public/recipes.js','Vercel must include versioned catalogue module in both API bundles');
  for(const path of ['app.js','planner.js','recipes.js','state.js','styles.css'])assert.ok(read('sw.js').includes("'"+path+"'"),path);
});

// Run against the actual app entrypoint with a small DOM stub rather than spying on internals.
test('joining, refreshing and synchronizing across catalogue versions preserves the exact household',async()=>{
  const state=freshState(),key='a'.repeat(64),nodes=new Map(),handlers={},requests=[];
  state.plan=['lemon-chicken','tuna-pasta','chickpea-curry'];state.checked=['chicken'];
  state.snapshot={date:state.settings.date,fetchedAt:new Date().toISOString(),mappingVersion:PRICE_MAPPING_VERSION,catalogueMode:'full',offers:[]};
  const node=selector=>{
    if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',open:false,dataset:{},classList:{toggle(){},add(){},remove(){}},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});
    return nodes.get(selector);
  };
  let saved=JSON.stringify({data:state,key:'',revision:0,pending:false});
  let response={revision:2,data:{...state,plan:['lemon-chicken','knorr-lasagne-cabbage','future-recipe'],pinned:['future-recipe'],checked:['chicken','milk']}};
  const mocks={
    localStorage:{getItem(){return saved},setItem(_,v){saved=v}},
    document:{querySelector:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>handlers[name]=fn,visibilityState:'visible'},
    window:{addEventListener(){},scrollTo(){}},
    location:{hash:'#settings',protocol:'http:',href:'http://localhost/#settings',replace(){}},
    FormData:class{get(n){return n==='key'?key:null}},
    fetch:async(url,options)=>{requests.push({url,method:options?.method});return {status:200,ok:true,json:async()=>response}},
    setInterval:()=>0,setTimeout:()=>0,clearTimeout:()=>{}
  };
  const old=Object.fromEntries(Object.keys(mocks).map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  for(const [name,value] of Object.entries(mocks))Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const click=(act,value='')=>handlers.click({target:{closest:()=>({dataset:{act,value}})}});
  try{
    await import('../public/app.js?test=join-stale-catalogue');
    await settle();
    assert.match(node('#main').innerHTML,/placeholder="Paste household key"/);
    handlers.submit({target:{id:'join'},preventDefault(){}});
    await settle();
    assert.match(node('#main').innerHTML,/Update needed/);
    const joined=JSON.parse(saved);
    assert.equal(joined.key,key);
    assert.equal(joined.revision,2);
    assert.equal(joined.pending,false);
    assert.deepEqual(joined.data.plan,response.data.plan);
    assert.deepEqual(joined.data.checked,response.data.checked);
    assert.deepEqual(joined.data.pinned,response.data.pinned);
    assert.doesNotMatch(node('#main').innerHTML,/Estimated basket/);
    click('generate');
    assert.deepEqual(JSON.parse(saved).data.plan,response.data.plan);
    assert.ok(requests.every(r=>r.method!=='PUT'));
    // A compatible newer shared revision is accepted without replacing it with a new generated plan.
    response={revision:3,data:{...state,plan:['knorr-lasagne-cabbage','salmon-potatoes-fresh-broccoli','pork-tacos'],checked:['milk']}};
    click('sync');await settle();
    assert.match(node('#main').innerHTML,/Shared household/);
    click('tab','plan');
    assert.match(node('#main').innerHTML,/Knorr lasagne med oksekød/);
    click('tab','shopping');
    assert.match(node('#main').innerHTML,/Mælk naturel/);
    assert.deepEqual(JSON.parse(saved).data.plan,response.data.plan);
    assert.deepEqual(JSON.parse(saved).data.checked,['milk']);
    assert.ok(requests.every(r=>r.method!=='PUT'));
  }finally{
    for(const [name,descriptor] of Object.entries(old)){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});

test('PWA home-screen name uses Everyday Meals on all platforms',()=>{
  const read=name=>fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name,'Everyday Meals');
  assert.equal(manifest.short_name,manifest.name);
  assert.match(read('index.html'),/<meta name="apple-mobile-web-app-title" content="Everyday Meals">/);
  const vercel=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url)));
  assert.ok(vercel.headers.some(rule=>rule.source==='/manifest.webmanifest'&&rule.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('must-revalidate'))));
});
