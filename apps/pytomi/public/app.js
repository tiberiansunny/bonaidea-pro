'use strict';
const T=window.Telegram&&Telegram.WebApp,init=(T&&T.initData)||'';
if(T){T.ready();T.expand()}
const user=init?T.initDataUnsafe.user:null;
const startParam=(init&&T.initDataUnsafe.start_param)||new URLSearchParams(location.search).get('start')||'';
const KEY='ps.v1.u'+(user?user.id:'web');
const THEMES=[['sonyah','Сонях'],['ihrovyi','Ігровий'],['nich','Нічне небо'],['vyshyvka','Вишиванка'],['petrykivka','Петриківка'],['drukarnia','Друкарня'],['plakat','Плакат'],['piksel','Піксель'],['klitynka','Клітинка'],['hazeta','Газета'],['zimiatyi','Зім’ятий папір'],['rvanyi','Рваний папір'],['kraft','Крафт'],['perhament','Пергамент'],['doshka','Крейдяна дошка'],['lon','Льон']];
const LEVELS=['','Початківець','Знавець','Мовар'],GAP=[1,3,7,21,60];
let S={level:0,theme:'klitynka',points:0,streak:0,last:'',freeze:'',srs:{},dial:{},lit:[0,0],title:'',anon:false,remind:false,updated:0},W=[],DL=[],bot='',sending=Promise.resolve();
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const day=(shift=0)=>new Date(Date.now()+shift*864e5).toLocaleDateString('en-CA',{timeZone:'Europe/Kyiv'});
const dayNum=()=>Math.floor(Date.parse(day())/864e5);
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
async function api(path,data={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({initData:init,sp:startParam,...data})});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);return j}
let timer;
function save(){S.updated=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}document.documentElement.dataset.t=S.theme;
 if(init){clearTimeout(timer);timer=setTimeout(()=>api('state',{state:JSON.stringify(S),anon:S.anon,remind:S.remind,last:S.last,streak:S.streak}).catch(()=>{}),600)}}
function el(tag,text,cls,on){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;if(on)e.onclick=on;return e}
const btn=(t,on,cls)=>{const b=el('button',t,cls,on);b.type='button';return b};
const row=(a,b,me)=>{const r=el('div',null,'row'+(me?' me':''));r.append(el('span',a),el('b',b));return r};
function screen(...n){document.getElementById('app').replaceChildren(...n.filter(Boolean));scrollTo(0,0)}
const back=()=>btn('← На головну',home);
function card(...n){const c=el('div',null,'card');c.append(...n);return c}

function home(){
 if(!S.level)return screen(el('h1','Питомі слова'),card(el('p','Спершу короткий тест: 12 запитань. Складність підлаштовується під твої відповіді.')),btn('Почати тест',test,'main'),btn('Пропустити й обрати рівень',()=>choose(1)),btn('Тема оформлення',themes));
 const due=W.filter(w=>S.srs[w[0]]&&S.srs[w[0]].due<=dayNum()).length,alive=S.last>=day(-1);
 screen(el('h1','Питомі слова'),S.title&&row('Статус',S.title),row('Рівень',LEVELS[S.level]),row('Страйк',(alive?S.streak:0)+' дн.'),row('Очки',S.points),row('Вивчено слів',Object.values(S.srs).filter(x=>x.b>=3).length+' з '+W.length),
  btn(due?`Грати · на повторення ${due}`:'Грати',()=>play(),'main'),btn('Дуель із другом',()=>play({duel:true})),btn('Діалекти',dialects),btn('Статуси',statuses),btn('Результати друзів',()=>board('week')),btn('Запропонувати слово',suggest),btn('Налаштування',settings))}
function choose(n,score){S.level=S.level||n;screen(el('h2',score==null?'Обери рівень':`Тест: ${score} з 12`),card(el('p',score==null?'Рівень можна змінити будь-коли.':`Пропоную рівень «${LEVELS[n]}». Можна обрати інший.`)),...[1,2,3].map(k=>btn(LEVELS[k],()=>{S.level=k;save();home()},k===n?'main':'')))}

function ask(w,label,done){
 const adj=x=>/(ий|ій)$/.test(x[0])&&x[0]!=='Вирій';
 let pool=W.filter(x=>x!==w&&adj(x)===adj(w));
 const opts=mix([w,...mix(pool).slice(0,3)]),list=el('div'),after=el('div');list.style.cssText=after.style.cssText='display:grid;gap:10px';
 for(const o of opts){const b=btn(o[1],()=>{const ok=o===w;[...list.children].forEach((x,i)=>{x.disabled=true;if(opts[i]===w)x.className='ok'});if(!ok)b.className='no';
   const next=done(ok);after.append(card(el('b',`${w[0]} — ${w[1]}`),el('p',w[2])),btn('Далі',next,'main'));after.lastChild.scrollIntoView({block:'nearest'})});list.append(b)}
 screen(el('p',label),card(el('p','Що означає слово?'),el('h1',w[0])),list,after)}

function test(){let lv=2,i=0,score=0,sum=0;const used=new Set();
 (function step(){const w=mix(W.filter(x=>x[3]===lv&&!used.has(x)))[0];used.add(w);
  ask(w,`Тест рівня · ${i+1} з 12`,ok=>{if(ok){score++;sum+=lv}lv=Math.max(1,Math.min(3,lv+(ok?1:-1)));return()=>{if(++i<12)step();else{const n=sum>=20?3:sum>=10?2:1;S.level=0;choose(n,score);S.level=0}}})})()}

function pick(){const t=dayNum(),seen=w=>S.srs[w[0]];
 const due=mix(W.filter(w=>seen(w)&&seen(w).due<=t)).slice(0,6),fresh=mix(W.filter(w=>!seen(w)));
 fresh.sort((a,b)=>Math.abs(a[3]-S.level)-Math.abs(b[3]-S.level));
 const rest=W.filter(w=>seen(w)&&seen(w).due>t).sort((a,b)=>seen(a).due-seen(b).due);
 return mix([...new Set([...due,...fresh,...rest])].slice(0,10))}
// Статуси відкриваються після NEED відповідей; напрям — той, де найвища точність.
const NEED=200,MIN=30,NAMES={'Наддніпрянин':'Наддніпрянин','Гуцульські':'Гуцул','Галицькі':'Галичанин','Закарпатські':'Закарпатець'};
const total=()=>S.lit[1]+Object.values(S.dial).reduce((a,x)=>a+x[1],0);
const scores=()=>[['Наддніпрянин',S.lit],...Object.entries(S.dial)].map(([k,[r,n]])=>({name:NAMES[k]||k,r,n,p:n?r/n:0}));
function retitle(){const best=scores().filter(x=>x.n>=MIN&&x.p>=.7).sort((a,b)=>b.p-a.p||b.n-a.n)[0];S.title=total()>=NEED&&best?best.name:''}
function statuses(){retitle();const left=NEED-total();
 screen(el('h2','Статуси'),card(el('h2',S.title||'Ще без статусу'),el('p',left>0?`До відкриття ще ${left} відповідей із ${NEED}.`:S.title?'Статус міняється разом з твоїми результатами.':`Потрібно ${MIN}+ відповідей і точність від 70% в одному напрямі.`)),
  ...scores().map(x=>row(x.name,x.n?`${Math.round(x.p*100)}% · ${x.n}`:'—',x.name===S.title)),card(el('p','Наддніпрянин — за основну базу слів, решта — за діалектні режими.')),back())}
function learn(w,ok){S.lit=[S.lit[0]+(ok?1:0),S.lit[1]+1];retitle();const p=S.srs[w[0]]||{b:0};p.b=ok?Math.min(p.b+1,GAP.length):0;p.due=dayNum()+(ok?GAP[p.b-1]:1);S.srs[w[0]]=p}
function streak(){const t=day();if(S.last===t)return;const week=Math.floor((dayNum()+3)/7);
 if(S.last===day(-1))S.streak++;else if(S.last===day(-2)&&S.freeze!==String(week)){S.streak++;S.freeze=String(week)}else S.streak=1;S.last=t}

function play({duel=false,join=null}={}){
 const words=join?join.words.map(n=>W.find(w=>w[0]===n)).filter(Boolean):pick();let i=0,c=0,ms=0;const missed=[];
 if(!words.length)return home();
 (function step(){const t0=Date.now();ask(words[i],`${join?'Дуель':'Коло'} · ${i+1} з ${words.length}`,ok=>{ms+=Date.now()-t0;if(ok)c++;else missed.push(words[i][0]);learn(words[i],ok);save();return()=>++i<words.length?step():end()})})();
 function end(){S.points+=c;streak();save();
  if(init)sending=api('score',{correct:c,total:words.length}).catch(()=>{});
  const info=el('div');info.style.cssText='display:grid;gap:10px';
  screen(el('h1',`${c} з ${words.length}`),card(el('p',`Час: ${Math.round(ms/1000)} с · страйк: ${S.streak} дн.`),el('p',missed.length?'Повторимо: '+missed.join(', '):'Без помилок.')),info,btn('Ще коло',()=>play(),'main'),back());
  if(!init){if(duel)info.append(card(el('p','Дуелі працюють у Telegram.')));return}
  const result={correct:c,ms:Math.max(1000,ms)};
  if(duel)api('duel/create',{words:words.map(w=>w[0]),...result}).then(r=>{bot=r.bot;info.append(btn('Надіслати виклик другу',()=>share('duel_'+r.id,`Мій результат ${c} з ${words.length}. Перебий!`),'main'),btn('Хто відповів на виклик',()=>showDuel(r.id)))}).catch(()=>info.append(card(el('p','Не вдалося створити дуель.'))));
  if(join)api('duel/finish',{id:join.id,...result}).then(()=>showDuel(join.id)).catch(()=>info.append(card(el('p','Не вдалося зберегти результат дуелі.'))))}}
function share(param,text){const u=`https://t.me/${bot}?startapp=${param}`;T.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(text)}`)}
async function showDuel(id){try{const d=await api('duel/get',{id});bot=d.bot;
 screen(el('h2','Дуель'),...d.results.map((r,k)=>row(`${k+1}. ${r.name}`,`${r.correct}/${d.words.length} · ${Math.round(r.ms/1000)} с`,r.me)),!d.played&&btn('Прийняти виклик',()=>play({join:{id,words:d.words}}),'main'),d.played&&btn('Оновити',()=>showDuel(id)),back())}
 catch(e){screen(card(el('p','Дуель не знайдено.')),back())}}

async function board(period){const list=el('div');list.style.cssText='display:grid;gap:8px';const tabs=el('div',null,'two');
 tabs.append(btn('Тиждень',()=>board('week'),period==='week'?'main':''),btn('Увесь час',()=>board('all'),period==='all'?'main':''));
 const invite=btn('Запросити друга',()=>share('ref_'+user.id,'Хто знає більше питомих слів?'),'main');invite.hidden=true;
 screen(el('h2','Результати друзів'),tabs,list,invite,back());
 if(!init)return list.append(card(el('p','Рейтинг працює в Telegram.')));
 try{await sending;const r=await api('leaderboard',{period});bot=r.bot;invite.hidden=false;list.replaceChildren(...r.top.map((u,k)=>row(`${k+1}. ${u.name}${u.title?' · '+u.title:''}`,u.points,u.me)));if(!r.top.length)list.append(card(el('p','Ще немає результатів.')))}
 catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
const groups=()=>[...new Set(DL.map(x=>x[3]))];
function dialects(){const st=groups().map(g=>{const [r,n]=S.dial[g]||[0,0];return row(g,n?`${Math.round(r/n*100)}% · ${r}/${n}`:'ще не грав')});
 screen(el('h2','Діалекти'),...st,btn('Тест: суміш діалектів',()=>dialRound(),'main'),...groups().map(g=>btn(`Тренувати: ${g}`,()=>dialRound(g))),back())}
// У суміші слів порівну з кожного діалекту; через раз запитання зворотне: обрати діалектне слово.
function dialRound(only){const gs=only?[only]:groups(),per=only?10:4;
 const list=mix(gs.flatMap(g=>mix(DL.filter(x=>x[3]===g)).slice(0,per)));let i=0,c=0;const now={};
 (function step(){const w=list[i],rev=i%2===1,seen=new Set([w[2]]);
  const others=mix(DL.filter(x=>x!==w)).filter(x=>!seen.has(x[2])&&seen.add(x[2])).slice(0,3),opts=mix([w,...others]);
  const box=el('div'),after=el('div');box.style.cssText=after.style.cssText='display:grid;gap:10px';
  for(const o of opts){const b=btn(rev?o[0]:o[1],()=>{const ok=o===w;[...box.children].forEach((x,k)=>{x.disabled=true;if(opts[k]===w)x.className='ok'});if(!ok)b.className='no';
    const t=S.dial[w[3]]||[0,0];S.dial[w[3]]=[t[0]+(ok?1:0),t[1]+1];retitle();const n=now[w[3]]||[0,0];now[w[3]]=[n[0]+(ok?1:0),n[1]+1];if(ok)c++;save();
    after.append(card(el('b',`${w[0]} — ${w[1]}`),el('p',`${w[3]} говірки`)),btn('Далі',()=>++i<list.length?step():end(),'main'));after.lastChild.scrollIntoView({block:'nearest'})});box.append(b)}
  screen(el('p',`Діалекти · ${i+1} з ${list.length}`),card(el('p',rev?'Яким діалектним словом це назвуть?':`Що означає слово? (${w[3].toLowerCase()})`),el('h1',rev?w[2]:w[0])),box,after,back())})();
 function end(){screen(el('h1',`${c} з ${list.length}`),...Object.entries(now).map(([g,[r,n]])=>row(g,`${r}/${n}`)),btn('Уся статистика',dialects,'main'),back())}}
function suggest(){const i=el('input');i.placeholder='Слово';i.maxLength=30;i.setAttribute('aria-label','Нове слово');const msg=el('p','Напиши лише слово. Опис додамо після перевірки.');
 screen(el('h2','Запропонувати слово'),card(msg),i,btn('Надіслати',async()=>{const w=i.value.trim();if(!init)return msg.textContent='Пропозиції приймаються в Telegram.';
  if(W.some(x=>x[0].toLowerCase()===w.toLowerCase()))return msg.textContent='Таке слово вже є в грі.';
  try{await api('suggest',{word:w});i.value='';msg.textContent='Дякуємо, слово в черзі на перевірку.'}catch(e){msg.textContent=e.message==='limit'?'На сьогодні ліміт пропозицій вичерпано.':'Потрібне одне українське слово.'}},'main'),back())}
function settings(){const flip=(label,k,after)=>btn(`${label}: ${S[k]?'так':'ні'}`,()=>{S[k]=!S[k];save();after&&after();settings()});
 screen(el('h2','Налаштування'),btn('Тема оформлення',themes),btn(`Рівень: ${LEVELS[S.level]}`,()=>choose(S.level)),btn('Пройти тест ще раз',test),flip('Анонімно в рейтингу','anon'),
  flip('Нагадування ввечері','remind',()=>{if(S.remind&&T&&T.requestWriteAccess&&T.isVersionAtLeast('6.9'))T.requestWriteAccess()}),back())}
function themes(){screen(el('h2','Оформлення'),...THEMES.map(([id,n])=>btn(n,()=>{S.theme=id;save();themes()},S.theme===id?'main':'')),back())}

(async()=>{document.documentElement.dataset.t=S.theme;
 try{[W,DL]=await Promise.all(['words.json','dialects.json'].map(async f=>(await fetch(f)).json()))}catch(e){return screen(card(el('p','Не вдалося завантажити слова. Онови сторінку.')))}
 if(init)try{const r=await api('session');bot=r.bot;for(const w of r.words)if(!W.some(x=>x[0]===w[0]))W.push(w);
  if(r.state){const old=JSON.parse(r.state);if(old.updated>S.updated)Object.assign(S,old)}document.documentElement.dataset.t=S.theme}catch(e){}
 const m=/^duel_([a-f0-9]{12})$/.exec(startParam);if(m&&init)showDuel(m[1]);else home()})();
