const { chromium } = require('playwright'); const fs=require('fs');
const [,,S,model,capArg]=process.argv; const cap=+capArg; const key=fs.readFileSync(process.env.OPENAI_KEY_FILE,'utf8').trim();
const price={'gpt-5.4-mini':[.75,.075,4.5],'gpt-6-luna':[.10,.01,.50]}[model];
const cases={
 anambra:["I live in Awka, Anambra. They cut my light but I paid my bill. I complained on 1 December 2026 and nothing has happened. What are my rights?"],
 enugu:["My prepaid meter in Enugu is reading wrong, I reported it on 10 December 2026. How long do they have, and who do I go to next?"],
 lagos:["EKEDC cut my light in Lagos even though I paid. Which rule covers me?"],
 ogun:["NEPA people give me crazy bill for Abeokuta, Ogun State. I no get meter. Wetin I fit do?","Write the letter to IBEDC for me."],
 oyo:["They cut my light in Ibadan, Oyo State, without any notice. Who do I complain to?"],
 mix:["My friend in Anambra says the company has 10 days to settle a complaint. I live in Kano. Is it the same for me? They cut my light."],
};
let cost=0,calls=0,stopped=false; const out=[];
(async()=>{const b=await chromium.launch();
const one=async([name,turns])=>{const ctx=await b.newContext({viewport:{width:1100,height:900}});const p=await ctx.newPage();const errs=[];
 await p.addInitScript(([m])=>{for(const [k,v] of [['nsweb-byok-tab-key','sk-relay'],['nsweb-byok-key','sk-relay'],['nsweb-byok-model',m],['nsweb-byok-router','https://api.openai.com/v1']])sessionStorage.setItem(k,v)},[model]);
 const tools=[];
 await p.route('https://api.openai.com/**',async r=>{const q=r.request();const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  if(cost>=cap){stopped=true;return r.fulfill({status:402,headers:cors,body:'{"error":{"message":"test budget reached"}}'})}
  const body=q.postDataJSON();if(!body)return r.fulfill({status:200,headers:cors,body:'{"data":[]}'});
  if(model==='gpt-6-luna')body.reasoning_effort='none';if(body.stream)body.stream_options={include_usage:true};calls++;
  const a=await fetch(q.url(),{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify(body)});const t=await a.text();
  if(!a.ok)errs.push(a.status+' '+t.slice(0,200));
  const u=[...t.matchAll(/"usage":(\{[^\n]*?\}\s*\}|\{[^\n]*?\})/g)].pop();
  if(u){const g=n=>+((u[1].match(new RegExp('"'+n+'":\\s*(\\d+)'))||[])[1]||0);const i=g('prompt_tokens'),c=g('cached_tokens'),o=g('completion_tokens');cost+=((i-c)*price[0]+c*price[1]+o*price[2])/1e6}
  for(const m of t.matchAll(/"name":"([a-z_]+)"/g))tools.push(m[1]);
  return r.fulfill({status:a.status,headers:{...cors,'content-type':a.headers.get('content-type')||'text/event-stream'},body:t})});
 await p.goto('http://localhost:8097/');await p.waitForFunction(()=>/agents are ready|could not/.test(document.querySelector('#assistant-status').textContent),null,{timeout:15000});
 const log=[];
 for(const t of turns){const n=await p.locator('#ns-msgs .ns-msg').count();await p.fill('#agent-app .ns-input',t);await p.keyboard.press('Enter');
  let last='',same=0;for(let k=0;k<90&&same<5;k++){await p.waitForTimeout(700);const s=await p.evaluate(()=>[...document.querySelectorAll('#ns-msgs .ns-msg.bot:not(.ns-turn-status)')].slice(-1)[0]?.innerText||'');const busy=await p.evaluate(()=>document.querySelector('.ns-inputbar')?.dataset.turnActive==='true');same=(!busy&&s===last&&await p.locator('#ns-msgs .ns-msg').count()>n+1)?same+1:0;last=s}
  log.push({t,reply:last})}
 out.push({name,log,tools:tools.join(' > '),case:await p.evaluate(()=>document.querySelector('#case h2')?.textContent||''),letter:await p.inputValue('#letter'),errs});await ctx.close()};
 const list=Object.entries(cases);const run=async()=>{while(list.length)await one(list.shift()).catch(e=>out.push({name:'?',err:e.message.slice(0,200)}))};
 await Promise.all([run(),run(),run(),run(),run(),run()]);await b.close();
 fs.writeFileSync(`${S}/states-${model}.json`,JSON.stringify(out,null,1));
 console.log(`#### ${model}: ${calls} calls, $${cost.toFixed(4)}${stopped?' STOPPED AT CAP':''}`);
 for(const o of out){console.log('\n== '+o.name,'|',o.tools||'','| case:',o.case,'|',(o.errs||[]).join(';')||'',o.err||'');for(const l of o.log||[])console.log('> '+l.t+'\n'+l.reply);if(o.letter)console.log('LETTER:',o.letter.slice(0,500))}
})()
