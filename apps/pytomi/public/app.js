'use strict';
const T=window.Telegram&&Telegram.WebApp,init=(T&&T.initData)||'';
if(T){T.ready();T.expand()}
const user=init?T.initDataUnsafe.user:null;
const startParam=(init&&T.initDataUnsafe.start_param)||new URLSearchParams(location.search).get('start')||'';
const KEY='ps.v1.u'+(user?user.id:'web');
const THEMES=[['sonyah','Сонях'],['ihrovyi','Ігровий'],['nich','Нічне небо'],['vyshyvka','Вишиванка'],['petrykivka','Петриківка'],['drukarnia','Друкарня'],['plakat','Плакат'],['piksel','Піксель'],['klitynka','Клітинка'],['hazeta','Газета'],['zimiatyi','Зім’ятий папір'],['rvanyi','Рваний папір'],['kraft','Крафт'],['perhament','Пергамент'],['doshka','Крейдяна дошка'],['lon','Льон']];
const LEVELS=['','Початківець','Знавець','Мовар'],GAP=[1,3,7,21,60];
let S={level:0,theme:'klitynka',points:0,streak:0,last:'',freeze:'',srs:{},dial:{},lit:[0,0],title:'',lv:{},hist:{},unk:{},sum:null,best:0,duels:0,tours:0,flash:0,hidden:false,team:'',tourWeek:'',ws:{},times:[],anon:false,remind:false,updated:0},W=[],DL=[],bot='',sending=Promise.resolve();
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const day=(shift=0)=>new Date(Date.now()+shift*864e5).toLocaleDateString('en-CA',{timeZone:'Europe/Kyiv'});
const dayNum=()=>Math.floor(Date.parse(day())/864e5);
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
async function api(path,data={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({initData:init,sp:startParam,...data})});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);return j}
let timer;
const sendState=()=>api('state',{state:JSON.stringify(S),anon:S.anon,remind:S.remind,last:S.last,streak:S.streak,hidden:S.hidden,team:S.team});
function save(){if(W.length)S.sum=summary();S.updated=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}document.documentElement.dataset.t=S.theme;
 if(init){clearTimeout(timer);timer=setTimeout(()=>sendState().catch(()=>{}),600)}}
function el(tag,text,cls,on){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;if(on)e.onclick=on;return e}
const btn=(t,on,cls)=>{const b=el('button',t,cls,on);b.type='button';return b};
const row=(a,b,me)=>{const r=el('div',null,'row'+(me?' me':''));r.append(el('span',a),el('b',b));return r};
// Каскадна поява: номер елемента задає затримку (не більше 8 кроків).
function screen(...n){const list=n.filter(Boolean);let i=0;for(const e of list){const inner=e.tagName==='DIV'&&!e.className?[...e.children]:null;if(inner)for(const c of inner)c.style.setProperty('--i',Math.min(i++,8));else e.style.setProperty('--i',Math.min(i++,8))}
 document.getElementById('app').replaceChildren(...list);navBar();scrollTo(0,0)}
let up=null;
const back=()=>btn('← На головну',home);
function card(...n){const c=el('div',null,'card');c.append(...n);return c}

// Власні лінійні іконки; колір береться з теми.
const ICONS={play:'M8 5l11 7-11 7z',duel:'M4 8h13l-4-4M20 16H7l4 4',map:'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 8v4',chart:'M5 20v-7M12 20V5M19 20v-11',star:'M12 3l2.7 5.8 6.3.8-4.600 4.300 1.2 6.100L12 17l-5.600 3 1.2-6.100L3 9.600l6.300-.8z',
 friends:'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM3 20c0-8 12-8 12 0M17 5a3 3 0 010 6M18 14c2 1 3 3 3 6',plus:'M12 5v14M5 12h14',idea:'M9 18h6M10 21h4M12 3a6 6 0 00-3 11v1h6v-1a6 6 0 00-3-11z',settings:'M4 7h16M4 17h16M9 4v6M15 14v6',info:'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.500v.1',fire:'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-6 0 2 1 3 2 3 2-2 1-5 1-8z'};
function icon(name){const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ic ic-'+name);s.setAttribute('aria-hidden','true');p.setAttribute('d',ICONS[name]);p.setAttribute('pathLength','1');s.append(p);return s}
// Рідкісний морфінг: одна іконка за раз ненадовго стає образом «свого» сюжету. Для діалектів — місцевості.
const MORPHS={map:['M2 19L8 8l3 5 4-9 7 15H2','M4 21V11h4V8c0-3 4-3 4-6 0 3 4 3 4 6v3h4v10H4','M3 21V7h3v3h3V7h3v3h3V7h3v3h3V7v14H3'],
 duel:['M4 4l16 16-3-1-2 2-1-3L4 4M20 4L4 20l3-1 2 2 1-3L20 4'],chart:['M12 22V4M12 8L7 4M12 8l5-4M12 13L7 9M12 13l5-4M12 18l-5-4M12 18l5-4'],
 star:['M12 2l2 6 6-2-3 6 5 4-7 1-1 6-3-5-6 3 3-6-5-3 7-2 2-8'],friends:['M12 20C-4 10 6-1 12 7c6-8 16 3 0 13'],
 plus:['M12 12C6 2 18 2 12 12c10-6 10 6 0 0 6 10-6 10 0 0C2 18 2 6 12 12'],idea:['M12 2c-1 5 7 8 7 13a7 7 0 01-14 0c0-4 4-5 3-9 3 2 3 4 4-4']};
const N=90,path=d=>{const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);return p};
function points(d){const p=path(d),len=p.getTotalLength();return Array.from({length:N},(_,i)=>{const q=p.getPointAtLength(len*i/(N-1));return[q.x,q.y]})}
// Проміжний кадр; великі стрибки між точками — це розриви ліній, їх не з’єднуємо.
const frame=(a,b,t)=>{let last;return a.map((p,i)=>{const x=p[0]+(b[i][0]-p[0])*t,y=p[1]+(b[i][1]-p[1])*t,cmd=last&&Math.hypot(x-last[0],y-last[1])<2.5?'L':'M';last=[x,y];return cmd+x.toFixed(2)+' '+y.toFixed(2)}).join('')};
let morphing=false;
function morph(svg,name){const p=svg.firstChild,list=MORPHS[name],a=points(ICONS[name]),b=points(list[Math.random()*list.length|0]),IN=900,HOLD=1800;let start;morphing=true;svg.classList.add('morph');
 requestAnimationFrame(function step(now){start??=now;const t=now-start,end=t>=IN*2+HOLD||!svg.isConnected,k=t<IN?t/IN:t<IN+HOLD?1:Math.max(0,1-(t-IN-HOLD)/IN);
  if(end){p.setAttribute('d',ICONS[name]);svg.classList.remove('morph');morphing=false;return}p.setAttribute('d',frame(a,b,k*k*(3-2*k)));requestAnimationFrame(step)})}
// Випадкова пауза 30–90 с; тільки коли застосунок видно й рух не вимкнено в системі.
(function later(first){setTimeout(()=>{if(!morphing&&!document.hidden&&!matchMedia('(prefers-reduced-motion:reduce)').matches){const all=[...document.querySelectorAll('#app .ic')].map(s=>[s,Object.keys(MORPHS).find(n=>s.classList.contains('ic-'+n))]).filter(x=>x[1]);
  // діалекти трапляються частіше за інші
  const pick=Math.random()<.4&&all.find(x=>x[1]==='map')||all[Math.random()*all.length|0];if(pick)morph(...pick)}later()},first||30000+Math.random()*60000)})(12000+Math.random()*10000);
const deco=(e,name)=>{(e.tagName==='BUTTON'?e:e.firstChild).prepend(icon(name));return e};
const nav=(name,t,on,cls)=>deco(btn(t,on,cls),name);
function home(){
 if(!S.level)return screen(el('h1','Питомі слова'),card(el('p','Вчи рідні слова по 10 за раз.'),el('p','Грай із друзями й дізнайся, які говірки знаєш.'),el('p','Спершу тест: 12 запитань.')),btn('Почати тест',test,'main'),btn('Пропустити й обрати складність',()=>choose(1)),btn('Тема оформлення',themes));
 const due=W.filter(w=>S.srs[w[0]]&&S.srs[w[0]].due<=dayNum()).length,alive=S.last>=day(-1);
 screen(el('h1','Питомі слова'),levelRow(),S.title&&row('Статус',S.title),deco(row('Страйк',(alive?S.streak:0)+' дн.'),'fire'),row('Вивчено слів',Object.values(S.srs).filter(x=>x.b>=3).length+' з '+W.length),
  nav('play',due?`Грати · на повторення ${due}`:'Грати',()=>play(),'main'),nav('idea',`Слово дня: ${wod()[0]}`,()=>wordday()),nav('map','Режими',modes),nav('duel','Разом',together),nav('chart','Прогрес',progress),nav('settings','Ще',more))}
function modes(){screen(el('h2','Режими'),nav('star','Ігри зі словами',()=>games(),'main'),nav('map','Діалекти',dialects),nav('plus','Встав слово',()=>play({mode:'fill'})),nav('play','Бліц на час',()=>play({mode:'blitz'})),nav('star','Прикметники',()=>play({mode:'adj'})),back())}
function together(){screen(el('h2','Разом'),nav('duel','Дуель із другом',()=>lobby()),nav('play','Жива дуель',()=>live()),nav('star','Турнір тижня',()=>tournament()),nav('friends','Результати друзів',()=>board('week')),nav('chart','Я проти друзів',()=>versus()),nav('plus','Друзі',()=>friends()),back())}
function progress(){screen(el('h2','Прогрес'),levelRow(),row('Складність слів',LEVELS[S.level]),row('Очки',S.points),nav('chart','Моя статистика',stats),nav('star','Статуси',statuses),nav('fire','Досягнення',awards),back())}
function more(){screen(el('h2','Ще'),nav('plus','Запропонувати слово',suggest),nav('idea','Покращити гру',tickets),nav('settings','Налаштування',settings),nav('info','Про гру',about),back())}
const AWARDS=[['Перший крок','Зіграти перше коло',()=>S.lit[1],10],['Три дні поспіль','Страйк 3 дні',()=>S.best,3],['Тиждень','Страйк 7 днів',()=>S.best,7],['Місяць','Страйк 30 днів',()=>S.best,30],
 ['Знавець','Вивчити 50 слів',()=>Object.values(S.srs).filter(x=>x.b>=3).length,50],['Скарбник','Вивчити 200 слів',()=>Object.values(S.srs).filter(x=>x.b>=3).length,200],
 ['Мандрівник','Відповісти на 20 слів у кожному діалекті',()=>Math.min(...groups().map(g=>(S.dial[g]||[0,0])[1])),20],['Дуелянт','Зіграти 5 дуелей',()=>S.duels,5],['Турнірний боєць','Зіграти 3 турніри',()=>S.tours,3],['Блискавка','Бліц без помилок',()=>S.flash,1]];
function awards(){const l=AWARDS.map(([n,d,f,need])=>{const v=Math.min(need,f()||0);return card(el('b',`${v>=need?'★':'☆'} ${n}`),el('p',`${d} · ${v}/${need}`))});screen(el('h2','Досягнення'),...l,back())}
async function versus(){const list=el('div');screen(el('h2','Я проти друзів'),list,back());if(!init)return list.append(card(el('p','Доступно в Telegram.')));
 try{const r=await api('duel/versus');if(!r.list.length)list.append(card(el('p','Ще немає спільних дуелей.')));for(const x of r.list)list.append(card(el('b',x.name),el('p',`Перемоги ${x.win} · поразки ${x.loss} · нічиї ${x.draw}`)),btn(`Остання дуель із ${x.name}`,()=>showDuel(x.last)))}catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
// Жива дуель: лобі, спільний старт, рахунок суперників опитуванням сервера кожні 1,5 с.
let poll=0;const halt=()=>{clearTimeout(poll);poll=0;session++};let session=0;
const board2=r=>r.players.map((p,k)=>row(`${k+1}. ${p.name}`,`${p.correct} ✓ · ${p.done}/10`,p.me));
function watch(id,onData){const my=session;(async function tick(){try{const r=await api('live/state',{id});if(my!==session)return;if(onData(r)===false)return}catch(e){}if(my===session)poll=setTimeout(tick,1500)})()}
function live(){halt();screen(el('h2','Жива дуель'),card(el('p','Усі відповідають одночасно на ті самі 10 слів. До 8 гравців.')),btn('Створити кімнату',async()=>{if(!init)return;try{const r=await api('live/create',{words:pick(10).map(w=>w[0])});bot=r.bot;room(r.id)}catch(e){}},'main'),init?'':card(el('p','Працює в Telegram.')),back())}
async function room(id){halt();const list=el('div'),info=el('p','Заходимо…');list.style.cssText='display:grid;gap:8px';let go,invite;
 try{var r=await api('live/join',{id});bot=r.bot}catch(e){return screen(card(el('p',e.message==='started'?'Гра вже почалася.':e.message==='full'?'Кімната повна.':'Кімнати вже немає.')),btn('Нова кімната',live,'main'),back())}
 go=btn('Почати для всіх',async()=>{go.disabled=true;try{await api('live/start',{id})}catch(e){go.disabled=false}},'main');
 invite=btn('Запросити в кімнату',()=>{halt();share('live_'+id,'Жива дуель: заходь у лобі!');document.getElementById('app').prepend(btn('Повернутися в лобі',()=>room(id),'main'))});
 screen(el('h2',r.owner?'Твоє лобі':`Лобі: ${r.from}`),card(info),list,r.owner&&go,invite,back());
 const show=d=>{list.replaceChildren(...d.players.map(p=>row(p.name,p.me?'ти':'готовий',p.me)));info.textContent=d.wait==null?(d.owner?'Дочекайся друзів і тисни «Почати».':'Чекаємо, поки господар почне.'):'Старт!';if(d.owner)go.disabled=d.players.length<2;if(d.wait!=null){countdown(id,d);return false}};
 show(r);if(r.wait==null)watch(id,show)}
function countdown(id,d){halt();const my=session,n=el('h1','');screen(el('h2','Приготуйся'),card(n));const end=Date.now()+d.wait;(function t(){if(my!==session)return;const left=Math.ceil((end-Date.now())/1000);if(left>0){n.textContent=left;poll=setTimeout(t,200)}else liveRound(id,d.words)})()}
function liveRound(id,names){halt();const words=names.map(n=>W.find(w=>w[0]===n)).filter(Boolean),strip=el('div');strip.className='strip';let i=0,c=0,ms=0;
 const paint=r=>{strip.textContent=r.players.map(p=>`${p.me?'Ти':p.name} ${p.correct}/${p.done}`).join(' · ')};
 const send=()=>api('live/progress',{id,done:i,correct:c,ms}).then(paint).catch(()=>{});
 watch(id,paint);
 (function step(){ask(words[i],`Жива дуель · ${i+1} з ${words.length}`,(ok,took)=>{ms+=took;if(ok)c++;learn(words[i],ok,took);save();i++;send();return()=>i<words.length?step():finish()});document.getElementById('app').prepend(strip)})();
 async function finish(){halt();S.duels++;streak();save();const list=el('div'),info=el('p','');list.style.cssText='display:grid;gap:8px';screen(el('h2',`Твій рахунок: ${c} з ${words.length}`),card(info),list,btn('Нова кімната',live,'main'),back());await send();
  watch(id,r=>{list.replaceChildren(...board2(r));const all=r.players.every(p=>p.done>=words.length);info.textContent=all?`Переміг: ${r.players[0].name}`:'Чекаємо на інших…';return!all})}}
// Озвучення — голосом пристрою; кнопки немає, якщо українського голосу не знайдено.
const voice=()=>window.speechSynthesis&&speechSynthesis.getVoices().find(v=>/^uk/i.test(v.lang));
if(window.speechSynthesis)speechSynthesis.getVoices();
const say=t=>voice()&&btn('🔊 Вимовити',()=>{const u=new SpeechSynthesisUtterance(t);u.voice=voice();u.lang='uk-UA';speechSynthesis.cancel();speechSynthesis.speak(u)});
let OR={};const origin=w=>OR[w]?el('p',`Походження: ${OR[w]}.`,'origin'):'';
let ST={};const stressed=w=>ST[w]||w;
// Частини мови (pos.json) і співзвучні «пастки» (trick.json): три варіанти тієї ж частини мови, один із них — зі схожим словом, але іншим значенням.
let PS={},TR={};
const pos=x=>PS[x[0]]||(/(ти|тися)$/.test(x[0])?'v':/(ий|ій|їй)$/.test(x[0])&&x[0]!=='Вирій'?'a':'n');
const gist=x=>new Set((x[1].toLowerCase().match(/[а-щьюяєіїґ']{5,}/g)||[]).map(t=>t.slice(0,5)));
function distract(w,src){const out=[],seen=[gist(w)],fits=x=>x&&x!==w&&!out.includes(x)&&x[1]!==w[1]&&![...gist(x)].some(t=>seen[0].has(t));
 const add=x=>{out.push(x)};
 if(src===W&&Math.random()<.75){const t=mix((TR[w[0]]||[]).map(n=>W.find(x=>x[0]===n)).filter(fits))[0];if(t)add(t)}
 const trap=out[0],same=mix(src.filter(x=>pos(x)===pos(w)));
 for(const x of same){if(out.length===3)break;if(fits(x))add(x)}
 for(const x of mix([...W])){if(out.length===3)break;if(fits(x))add(x)}
 return{list:out,trap}}
// «Встав слово»: у прикладі ховаємо форму слова (збіг за основою).
function blank(w){const stem=w[0].toLowerCase().slice(0,Math.max(3,w[0].length-3)),m=(w[2].match(/[\p{L}'’-]+/gu)||[]).find(t=>t.toLowerCase().startsWith(stem));return m?w[2].replace(m,'_____'):null}
function askFill(w,label,done){const stop=stopwatch(),{list:wrong,trap}=distract(w,W),opts=mix([w,...wrong]),list=el('div'),after=el('div');list.style.cssText=after.style.cssText='display:grid;gap:10px';
 for(const o of opts){const b=btn(o[0],()=>{const ms=stop(),ok=o===w;[...list.children].forEach((x,i)=>{x.disabled=true;if(opts[i]===w)x.className='ok'});if(!ok)b.className='no';const next=done(ok,ms);after.append(card(el('b',`${stressed(w[0])} — ${w[1]}`),el('p',w[2]),origin(w[0]),!ok&&o===trap?el('p',`Пастка: це співзвучне слово «${trap[0]}».`):''),say(w[0])||'',report(w[0]),btn('Далі',next,'main'));after.lastChild.scrollIntoView({block:'nearest',behavior:'smooth'})});list.append(b)}
 screen(el('p',label),card(el('p','Яке слово пропущено? Форма в реченні може відрізнятися.'),el('h2',blank(w))),list,after)}
function choose(n,score){S.level=S.level||n;screen(el('h2',score==null?'Обери складність':`Тест: ${score} з 12`),card(el('p',score==null?'Складність можна змінити будь-коли.':`Пропоную складність «${LEVELS[n]}». Можна обрати інший.`)),...[1,2,3].map(k=>btn(LEVELS[k],()=>{S.level=k;save();home()},k===n?'main':'')))}

// Прихований таймер: час на відповідь без урахування згорнутого застосунку, не більше 60 с.
function stopwatch(){let sum=0,from=document.hidden?0:Date.now();const f=()=>{if(document.hidden){if(from)sum+=Date.now()-from;from=0}else if(!from)from=Date.now()};document.addEventListener('visibilitychange',f);
 return()=>{document.removeEventListener('visibilitychange',f);return Math.min(60000,sum+(from?Date.now()-from:0))}}
// «Довго» — відносно власного темпу: понад 1,6 медіани останніх 30 відповідей, але не менше 6 с.
function slowLimit(){const a=[...S.times].sort((x,y)=>x-y);return a.length<5?10000:Math.max(6000,a[a.length>>1]*1.6)}
// S.ws[ключ] = [показів, правильних, сумарний час, останній час, повільних, день, найкращий час правильної відповіді]
function record(key,ok,ms){const slow=ms>slowLimit(),x=S.ws[key]||[0,0,0,0,0,0,0];S.ws[key]=[x[0]+1,x[1]+(ok?1:0),x[2]+ms,ms,x[4]+(slow?1:0),dayNum(),ok?Math.min(x[6]||ms,ms):x[6]];S.times=[...S.times,ms].slice(-30);return slow}
const sec=ms=>(ms/1000).toFixed(1)+' с';
function wordList(){const rows=Object.entries(S.ws).map(([k,x])=>({k,x,hard:(x[0]-x[1]+x[4]*.5)/x[0],avg:x[2]/x[0]})).sort((a,b)=>b.hard-a.hard||b.avg-a.avg);
 screen(el('h2','Мої слова'),card(el('p',rows.length?`Слів: ${rows.length}. Спочатку найважчі.`:'Зіграй коло, і тут з’явиться статистика.')),...rows.slice(0,100).map(r=>btn(`${r.k.replace('d:','')} · ${r.x[1]}/${r.x[0]} · ${sec(r.avg)}`,()=>wordInfo(r.k))),btn('← Назад',stats),back())}
function wordInfo(k){const x=S.ws[k],d=k.startsWith('d:'),name=k.replace('d:',''),w=(d?DL:W).find(v=>v[0]===name),p=!d&&S.srs[name];
 screen(el('h2',name),w&&card(el('p',w[1])),row('Показів',x[0]),row('Правильно',`${x[1]} · ${Math.round(x[1]/x[0]*100)}%`),row('Середній час',sec(x[2]/x[0])),row('Останній час',sec(x[3])),row('Найшвидша правильна',x[6]?sec(x[6]):'—'),row('Довгих роздумів',x[4]),row('Востаннє',x[5]===dayNum()?'сьогодні':`${dayNum()-x[5]} дн. тому`),p&&row('Повтор',p.due<=dayNum()?'у черзі':`через ${p.due-dayNum()} дн.`),btn('← Назад',wordList),back())}
function ask(w,label,done,limit=0){const stop=stopwatch(),src=DL.includes(w)?DL:W;let clock;
 const {list:wrong,trap}=distract(w,src),opts=mix([w,...wrong]),list=el('div'),after=el('div');list.style.cssText=after.style.cssText='display:grid;gap:10px';
 for(const o of opts){const answer=timeout=>{clearTimeout(clock);const ms=stop(),ok=o===w;[...list.children].forEach((x,i)=>{x.disabled=true;if(opts[i]===w)x.className='ok'});if(!ok&&!timeout)b.className='no';
   const next=done(ok,ms);after.append(card(el('b',`${src===W?stressed(w[0]):w[0]} — ${w[1]}`),el('p',w[2]),src===W?origin(w[0]):'',!ok&&o===trap?el('p',`Пастка: це значення співзвучного слова «${trap[0]}».`):'',w[4]&&src===W?el('p',`Слово запропонував: ${w[4]}`):''),say(w[0])||'',report(w[0]),btn('Далі',next,'main'));after.lastChild.scrollIntoView({block:'nearest',behavior:'smooth'})};const b=btn(o[1],()=>answer(false));b.addEventListener('timeout',()=>answer(true));list.append(b)}
 const bar=limit&&el('div',null,'clock');if(bar)bar.style.animationDuration=limit+'s';
 screen(el('p',label),bar,card(el('p','Що означає слово?'),el('h1',w[0])),list,after);
 // Бліц: час вийшов — відповідь не зарахована.
 if(limit)clock=setTimeout(()=>{if(!list.isConnected)return;const k=opts.findIndex(o=>o!==w);list.children[k].dispatchEvent(new CustomEvent('timeout'))},limit*1000)}

function test(){let lv=2,i=0,score=0,sum=0;const used=new Set();S.tv={};
 (function step(){const w=mix(W.filter(x=>x[3]===lv&&!used.has(x)))[0];used.add(w);
  ask(w,`Тест рівня · ${i+1} з 12`,ok=>{const t=S.tv[w[3]]||[0,0];S.tv[w[3]]=[t[0]+(ok?1:0),t[1]+1];if(ok){score++;sum+=lv}lv=Math.max(1,Math.min(3,lv+(ok?1:-1)));return()=>{if(++i<12)step();else{const n=sum>=20?3:sum>=10?2:1;S.level=0;choose(n,score);S.level=0}}})})()}

let C={round:10,shift:0,hidden:[]};
function pick(size=C.round){const t=dayNum(),seen=w=>S.srs[w[0]],L=W.filter(w=>!C.hidden.includes(w[0].toLowerCase())),level=Math.max(1,Math.min(3,S.level+C.shift));
 const due=mix(L.filter(w=>seen(w)&&seen(w).due<=t)).slice(0,6),fresh=mix(L.filter(w=>!seen(w)));
 fresh.sort((a,b)=>Math.abs(a[3]-level)-Math.abs(b[3]-level));
 const rest=L.filter(w=>seen(w)&&seen(w).due>t).sort((a,b)=>seen(a).due-seen(b).due);
 return mix([...new Set([...due,...fresh,...rest])].slice(0,size))}
// Статуси відкриваються після NEED відповідей; напрям — той, де найвища точність.
const NEED=200,MIN=30,NAMES={'Наддніпрянин':'Наддніпрянин','Гуцульські':'Гуцул','Галицькі':'Галичанин','Закарпатські':'Закарпатець'};
const total=()=>S.lit[1]+Object.values(S.dial).reduce((a,x)=>a+x[1],0);
const scores=()=>[['Наддніпрянин',S.lit],...Object.entries(S.dial)].map(([k,[r,n]])=>({name:NAMES[k]||k,r,n,p:n?r/n:0}));
function retitle(){const best=scores().filter(x=>x.n>=MIN&&x.p>=.7).sort((a,b)=>b.p-a.p||b.n-a.n)[0];S.title=total()>=NEED&&best?best.name:''}
function statuses(){retitle();const left=NEED-total();
 screen(el('h2','Статуси'),card(el('h2',S.title||'Ще без статусу'),el('p',left>0?`До відкриття ще ${left} відповідей із ${NEED}.`:S.title?'Статус міняється разом з твоїми результатами.':`Потрібно ${MIN}+ відповідей і точність від 70% в одному напрямі.`)),
  ...scores().map(x=>row(x.name,x.n?`${Math.round(x.p*100)}% · ${x.n}`:'—',x.name===S.title)),card(el('p','Наддніпрянин — за основну базу слів, решта — за діалектні режими.')),back())}
// Статистика. lv — відповіді на слова, побачені вперше (міра попередніх знань); unk — тоді не вгадані.
function track(w,ok){const first=!S.srs[w[0]],t=dayNum(),h=S.hist[t]||(S.hist[t]=[0,0,0]);h[0]+=ok?1:0;h[1]++;
 if(first){const l=S.lv[w[3]]||[0,0];S.lv[w[3]]=[l[0]+(ok?1:0),l[1]+1];if(!ok)S.unk[w[0]]=1}
 else if(ok&&S.unk[w[0]]===1&&S.srs[w[0]].b>=1){S.unk[w[0]]=2;h[2]++}
 for(const k in S.hist)if(t-k>60)delete S.hist[k]}
// Оцінка: засвоєні з побачених + непобачені × частка знання за рівнем (з поправкою на вгадування 1 з 4).
function estimate(){const all=Object.values(S.lv).reduce((a,x)=>[a[0]+x[0],a[1]+x[1]],[0,0]);if(all[1]<10)return null;
 let n=0;for(const w of W){const p=S.srs[w[0]];if(p){if(p.b>0)n++;continue}const l=S.lv[w[3]],[r,t]=l&&l[1]>=5?l:all;n+=Math.max(0,(r/t-.25)/.75)}return Math.round(n)}
function period(from,to){const t=dayNum();return Object.entries(S.hist).filter(([k])=>t-k>=from&&t-k<to).reduce((a,[,h])=>[a[0]+h[0],a[1]+h[1],a[2]+h[2]],[0,0,0])}
function summary(){const w=period(0,7),unk=Object.values(S.unk);return{known:estimate(),learned:unk.filter(x=>x===2).length,unknown:unk.length,week:w[1],acc:w[1]?Math.round(w[0]/w[1]*100):null,fresh:w[2],streak:S.last>=day(-1)?S.streak:0}}
function stats(){const m=summary(),prev=period(7,14),diff=(a,b,u)=>b==null||a==null?'':` (${a>=b?'+':''}${a-b}${u})`,pa=prev[1]?Math.round(prev[0]/prev[1]*100):null;
 screen(el('h2','Моя статистика'),card(el('p','Імовірно знаєш слів'),el('h1',m.known==null?'—':`≈ ${m.known}`),el('p',m.known==null?'Потрібно щонайменше 10 нових слів.':`з ${W.length} у базі. Це оцінка, з відповідями вона точнішає.`)),
  row('Засвоєно з раніше незнаних',m.unknown?`${m.learned} з ${m.unknown} · ${Math.round(m.learned/m.unknown*100)}%`:'—'),
  row('Нових засвоєно за 7 днів',m.fresh+diff(m.fresh,prev[1]?prev[2]:null,'')),
  row('Точність за 7 днів',m.acc==null?'—':m.acc+'%'+diff(m.acc,pa,' п.')),
  row('Відповідей за 7 днів',m.week+diff(m.week,prev[1]||null,'')),
  card(el('p','У дужках — зміна проти попередніх 7 днів.')),btn('Статистика по словах',wordList),btn('Картинка результату',resultCard),btn('Порівняти з друзями',compare,'main'),back())}
const METRICS=[['known','Потенційно знає слів',''],['fresh','Нових засвоєно за тиждень',''],['acc','Точність за тиждень','%'],['week','Відповідей за тиждень',''],['streak','Страйк',' дн.']];
async function compare(){const list=el('div');list.style.cssText='display:grid;gap:10px';screen(el('h2','Я і друзі'),list,back());
 if(!init)return list.append(card(el('p','Порівняння працює в Telegram.')));
 try{save();await sendState();const {friends}=await api('compare');
  if(!friends.length)return list.append(card(el('p','Поки немає друзів зі статистикою. Запроси когось через «Результати друзів» або дуель.')));
  const me=summary();for(const [k,label,u] of METRICS){const others=friends.filter(f=>typeof f.sum[k]==='number');if(me[k]==null||!others.length)continue;
   const best=others.reduce((a,b)=>b.sum[k]>a.sum[k]?b:a),avg=Math.round(others.reduce((a,f)=>a+f.sum[k],0)/others.length),below=others.filter(f=>f.sum[k]<me[k]).length;
   list.append(card(el('b',label),el('p',`Ти: ${me[k]}${u} · друзі в середньому: ${avg}${u}`),el('p',`Найкращий із друзів: ${best.name}, ${best.sum[k]}${u}`),el('p',`Ти попереду ${below} з ${others.length}`)))}
  if(!list.children.length)list.append(card(el('p','Зіграй кілька кіл, щоб було що порівнювати.')))}
 catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
const MODES={classic:['Класика','10 слів без обмеження часу'],blitz:['Бліц','5 слів, по 8 секунд на кожне'],long:['Марафон','20 слів'],adj:['Прикметники','10 прикметників'],dial:['Діалекти','10 діалектних слів']};
const modeWords=m=>m==='fill'?mix(W.filter(blank)).slice(0,10):m==='blitz'?pick(5):m==='long'?pick(20):m==='adj'?mix(W.filter(x=>/(ий|ій)$/.test(x[0]))).slice(0,10):m==='dial'?mix(DL).slice(0,10):pick(10);
function lobby(){screen(el('h2','Дуель'),card(el('p','Обери режим. Спершу граєш ти, потім надсилаєш виклик: друг отримає ті самі слова.')),...Object.entries(MODES).map(([k,[n,d]])=>btn(`${n} · ${d}`,()=>play({duel:true,mode:k}),k==='classic'?'main':'')),btn('Мої дуелі',myDuels),btn('Друзі',friends),back())}
async function myDuels(){const list=el('div');screen(el('h2','Мої дуелі'),list,back());if(!init)return list.append(card(el('p','Дуелі зберігаються в Telegram.')));
 try{const r=await api('duel/mine');if(!r.duels.length)list.append(card(el('p','Дуелей ще немає.')));for(const d of r.duels)list.append(btn(`${d.mine?'Мій виклик':'Від: '+d.who} · ${(MODES[d.mode]||MODES.classic)[0]} · ${new Date(d.created).toLocaleDateString('uk-UA')} · гравців: ${d.n}`,()=>showDuel(d.id)))}catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
async function friends(path='list',id){const list=el('div');screen(el('h2','Друзі'),list,back());if(!init)return list.append(card(el('p','Друзі працюють у Telegram.')));
 try{const r=await api('friends/'+path,{id});bot=r.bot;list.append(card(el('p','Друг додається, коли відкриває твоє запрошення або дуель. Видалений не бачить твоїх результатів.')),btn('Додати: надіслати запрошення',()=>share('ref_'+r.me,'Додавайся в друзі: хто знає більше питомих слів?'),'main'));
  for(const f of r.friends){const b=btn(`${f.name} · видалити`,()=>{if(b.dataset.sure)friends('remove',f.id);else{b.dataset.sure=1;b.textContent=`${f.name} · натисни ще раз, щоб видалити`}});list.append(b)}
  if(!r.friends.length)list.append(card(el('p','Друзів поки немає.')));for(const f of r.removed)list.append(btn(`${f.name} · повернути`,()=>friends('restore',f.id)))}catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
// Турнір: усі грають однакові 10 слів тижня, одна спроба.
let BASE=0;
function weekWords(seed){let x=Number(seed)*2654435761>>>0;const rnd=()=>(x=Math.imul(x^x>>>15,2246822519)+374761393>>>0),idx=new Set();while(idx.size<10)idx.add(rnd()%BASE);return[...idx].map(i=>W[i])}
const TEAMS=['Наддніпрянщина','Галичина','Гуцульщина','Закарпаття'];
async function tournament(){const list=el('div');screen(el('h2','Турнір тижня'),list,back());if(!init)return list.append(card(el('p','Турнір працює в Telegram.')));
 try{await sending;const r=await api('tour/info');
  list.append(card(el('p','Однакові 10 слів для всіх. Одна спроба на тиждень.')),r.played?card(el('p','Цього тижня ти вже грав.')):btn('Грати турнір',async()=>{try{const s=await api('tour/start');play({tour:s.week})}catch(e){tournament()}},'main'),
   ...r.top.map((u,k)=>row(`${k+1}. ${u.name}`,`${u.correct}/10 · ${Math.round(u.ms/1000)} с`,u.me)),card(el('b','Командний залік тижня'),el('p',S.team?`Твоя команда: ${S.team}`:'Обери команду, і твої очки підуть їй.')),
   ...r.teams.map(t=>row(`${t.team} (${t.n})`,t.p,t.team===S.team)),btn(S.team?'Змінити команду':'Обрати команду',teams))}catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
function teams(){screen(el('h2','Команда'),...TEAMS.map(t=>btn(t,()=>{S.team=t;save();sendState().catch(()=>{}).then(tournament)},S.team===t?'main':'')),btn('Без команди',()=>{S.team='';save();tournament()}),back())}
// Картинка результату малюється на пристрої.
async function resultCard(){const css=getComputedStyle(document.documentElement),v=(n,d)=>css.getPropertyValue(n).trim()||d,c=document.createElement('canvas');c.width=1080;c.height=1350;const g=c.getContext('2d'),m=summary(),font=v('--head','serif');
 await document.fonts.ready;g.fillStyle='#f6f1e3';g.fillRect(0,0,1080,1350);g.strokeStyle='#c5d6e8';g.lineWidth=2;for(let i=0;i<1350;i+=54){g.beginPath();g.moveTo(0,i);g.lineTo(1080,i);g.moveTo(i,0);g.lineTo(i,1350);g.stroke()}
 const t=(s,y,size,color='#1f3a7a')=>{g.fillStyle=color;g.textAlign='center';g.font=`700 ${size}px ${font}, serif`;g.fillText(s,540,y,980)};
 t('Питомі слова',200,110);t(m.known==null?`${S.points}`:`≈ ${m.known}`,600,300);t(m.known==null?'очок':'слів я, ймовірно, знаю',720,64,'#33302a');if(S.title)t(S.title,880,100,'#b3261e');t(`Страйк: ${m.streak} дн. · очки: ${S.points}`,1020,54,'#33302a');t('А ти? t.me/'+(bot||'pytomislova_bot'),1230,56);
 const img=el('img');img.src=c.toDataURL('image/png');img.alt='Картинка результату';img.style.cssText='width:100%;border-radius:12px';
 const blob=await new Promise(r=>c.toBlob(r,'image/png')),file=new File([blob],'pytomi.png',{type:'image/png'}),can=navigator.canShare&&navigator.canShare({files:[file]});
 screen(el('h2','Мій результат'),img,card(el('p','Затисни картинку, щоб зберегти або переслати.')),can&&btn('Поділитися картинкою',()=>navigator.share({files:[file]}).catch(()=>{}),'main'),btn('Надіслати запрошення',()=>share('ref_'+(user?user.id:0),'Перебий мій результат у «Питомих словах».')),back())}
function learn(w,ok,ms=0){const slow=ms>0&&record(w[0],ok,ms);track(w,ok);S.lit=[S.lit[0]+(ok?1:0),S.lit[1]+1];retitle();const p=S.srs[w[0]]||{b:0};if(ok&&slow){p.b=Math.max(p.b,1);p.due=dayNum()+1}else{p.b=ok?Math.min(p.b+1,GAP.length):0;p.due=dayNum()+(ok?GAP[p.b-1]:1)}S.srs[w[0]]=p}
function streak(){const t=day();if(S.last===t)return;const week=Math.floor((dayNum()+3)/7);
 if(S.last===day(-1))S.streak++;else if(S.last===day(-2)&&S.freeze!==String(week)){S.streak++;S.freeze=String(week)}else S.streak=1;S.last=t}

function play({duel=false,join=null,mode='classic',tour='',rematch=''}={}){
 if(join)mode=join.mode||'classic';const dial=mode==='dial',src=dial?DL:W;
 const log=[];
 const words=tour?weekWords(tour):join?join.words.map(n=>src.find(w=>w[0]===n)).filter(Boolean):duel||mode!=='classic'?modeWords(mode):pick(C.round);let i=0,c=0,ms=0;const missed=[];
 if(!words.length)return home();
 (function step(){const t0=Date.now();(mode==='fill'?askFill:ask)(words[i],`${tour?'Турнір':join||duel?'Дуель':'Коло'} · ${i+1} з ${words.length}`,(ok,took)=>{ms+=Date.now()-t0;log.push([words[i][0],ok?1:0,took]);if(ok)c++;else missed.push(words[i][0]);if(dial){record('d:'+words[i][0],ok,took);const g=words[i][3],x=S.dial[g]||[0,0];S.dial[g]=[x[0]+(ok?1:0),x[1]+1]}else learn(words[i],ok,took);save();return()=>++i<words.length?step():end()},mode==='blitz'?8:0)})();
 function end(){S.points+=c;streak();S.best=Math.max(S.best,S.streak);if(duel||join)S.duels++;if(tour)S.tours++;if(mode==='blitz'&&c===words.length)S.flash=1;save();
  if(init)sending=api('score',{correct:c,total:words.length,log}).catch(()=>{});
  const info=el('div');info.style.cssText='display:grid;gap:10px';
  screen(el('h1',`${c} з ${words.length}`),card(el('p',`Час: ${Math.round(ms/1000)} с · страйк: ${S.streak} дн.`),el('p',missed.length?'Повторимо: '+missed.join(', '):'Без помилок.')),info,btn('Ще коло',()=>play(),'main'),btn('Картинка результату',resultCard),back());
  if(tour){sending=Promise.resolve(sending).then(()=>api('tour/finish',{correct:c,ms:Math.max(1000,ms)})).catch(()=>{});info.append(btn('Таблиця турніру',tournament))}
  if(!init){if(duel)info.append(card(el('p','Дуелі працюють у Telegram.')));return}
  const result={correct:c,ms:Math.max(1000,ms)};
  if(duel)api('duel/create',{words:words.map(w=>w[0]),mode,rematch,...result}).then(r=>{bot=r.bot;info.append(btn('Надіслати виклик другу',()=>share('duel_'+r.id,`Мій результат ${c} з ${words.length}. Перебий!`),'main'),btn('Хто відповів на виклик',()=>showDuel(r.id)))}).catch(()=>info.append(card(el('p','Не вдалося створити дуель.'))));
  if(join)api('duel/finish',{id:join.id,...result}).then(()=>showDuel(join.id)).catch(()=>info.append(card(el('p','Не вдалося зберегти результат дуелі.'))))}}
// Запрошення: Telegram-посилання або вебпосилання, яке відкривається з будь-якого месенджера.
const outside=u=>init&&T&&T.openLink?T.openLink(u):window.open(u,'_blank');
const webLink=param=>param.startsWith('live_')?`https://t.me/${bot}?start=${param}`:`${location.origin}/?${param.startsWith('duel_')?'duel':'ref'}=${param.replace(/^(duel|ref)_/,'')}${param.startsWith('ref_')&&user&&!S.anon&&!S.hidden?'&n='+encodeURIComponent(user.first_name||''):''}`;
function share(param,text){if(user&&!S.anon&&!S.hidden&&user.first_name)text=`${user.first_name}: ${text}`;const web=webLink(param),tgu=`https://t.me/${bot}?start=${param}`,msg=el('p','Вебпосилання відкривається в браузері з будь-якого месенджера.'),field=el('input');field.readOnly=true;field.value=web;field.setAttribute('aria-label','Посилання');
 const copy=async()=>{field.select();try{await navigator.clipboard.writeText(web);msg.textContent='Скопійовано. Встав у Viber, Signal, Messenger чи SMS.'}catch(e){msg.textContent='Виділи посилання й скопіюй вручну.'}};
 screen(el('h2','Надіслати другу'),card(msg),field,btn('Telegram',()=>T.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(tgu)}&text=${encodeURIComponent(text)}`),'main'),
  btn('Копіювати посилання',copy),btn('WhatsApp',()=>outside(`https://wa.me/?text=${encodeURIComponent(text+' '+web)}`)),navigator.share&&btn('Інші застосунки',()=>navigator.share({text,url:web}).catch(()=>{})),back())}
// Гість із браузера: грає дуель без Telegram, прогрес і очки не зберігаються.
const toTg=(param,label)=>bot&&btn(label,()=>outside(`https://t.me/${bot}?start=${param}`),'main');
function guestKey(){let k='';try{k=localStorage.getItem('ps.guest')||''}catch(e){}if(!k){k=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');try{localStorage.setItem('ps.guest',k)}catch(e){}}return k}
async function guestDuel(id){const key=guestKey();try{const d=await api('guest/get',{id,key});bot=d.bot;for(const w of d.extra)if(!W.some(x=>x[0]===w[0]))W.push(w);
  const name=el('input');name.placeholder='Твоє імʼя';name.maxLength=20;name.setAttribute('aria-label','Імʼя');const msg=el('p',`Виклик: ${d.words.length} слів. Без реєстрації.`);
  screen(el('h2','Питомі слова'),card(el('h2',`${d.from} викликає тебе`),msg),...d.results.map((r,k)=>row(`${k+1}. ${r.name}`,`${r.correct}/${d.words.length} · ${Math.round(r.ms/1000)} с`,r.me)),!d.played&&name,
   !d.played&&btn('Прийняти виклик',()=>{const n=name.value.trim();if(n.length<2)return msg.textContent='Впиши імʼя (від 2 літер).';guestRound(id,n,d.words.map(x=>(d.mode==='dial'?DL:W).find(w=>w[0]===x)).filter(Boolean),d.mode==='blitz'?8:0)},'main'),toTg('duel_'+id,'Відкрити гру в Telegram'),
   btn('Переслати цей виклик',()=>share('duel_'+id,'Перевір, скільки питомих слів ти знаєш.')))}
 catch(e){screen(card(el('p','Дуель не знайдено або вона застаріла.')))}}
function guestRound(id,name,words,limit){let i=0,c=0,ms=0;if(!words.length)return guestDuel(id);
 (function step(){ask(words[i],`Дуель · ${i+1} з ${words.length}`,(ok,took)=>{ms+=took;if(ok)c++;return async()=>{if(++i<words.length)return step();
  try{await api('guest/finish',{id,key:guestKey(),name,correct:c,ms:Math.max(1000,ms)});guestDuel(id)}catch(e){screen(el('h1',`${c} з ${words.length}`),card(el('p','Результат не збережено.')),btn('Назад',()=>guestDuel(id),'main'))}}},limit)})()}
async function welcome(ref){const who=(new URLSearchParams(location.search).get('n')||'').slice(0,24)||'Друг';try{bot=(await (await fetch('/health')).json()).bot}catch(e){}
 screen(el('h1','Питомі слова'),card(el('h2',`${who} запрошує тебе`),el('p','Кличе перевірити, хто знає більше питомих слів. Повна гра з дуелями та рейтингом працює в Telegram.')),toTg('ref_'+ref,'Грати в Telegram'),btn('Спробувати в браузері',home))}
async function showDuel(id){try{const d=await api('duel/get',{id});bot=d.bot;
 const [mn,md]=MODES[d.mode]||MODES.classic;screen(el('h2','Дуель'),card(el('h2',d.mine?'Твій виклик':`${d.from} викликає тебе`),el('b',mn),el('p',md+(d.played?'':'. Відповіді почнуться після кнопки.'))),...d.results.map((r,k)=>row(`${k+1}. ${r.name}`,`${r.correct}/${d.words.length} · ${Math.round(r.ms/1000)} с`,r.me)),!d.played&&btn('Прийняти виклик',()=>play({join:{id,words:d.words,mode:d.mode}}),'main'),d.played&&btn('Реванш',()=>play({duel:true,mode:d.mode,rematch:id}),'main'),d.played&&btn('Оновити',()=>showDuel(id)),back())}
 catch(e){screen(card(el('p','Дуель не знайдено.')),back())}}

async function board(period){const list=el('div');list.style.cssText='display:grid;gap:8px';const tabs=el('div',null,'two');
 tabs.append(btn('Тиждень',()=>board('week'),period==='week'?'main':''),btn('Увесь час',()=>board('all'),period==='all'?'main':''));
 const invite=btn('Запросити друга',()=>share('ref_'+user.id,'Хто знає більше питомих слів?'),'main');invite.hidden=true;
 screen(el('h2','Результати друзів'),tabs,list,invite,btn('Керувати друзями',()=>friends()),back());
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
  const stop=stopwatch(),box=el('div'),after=el('div');box.style.cssText=after.style.cssText='display:grid;gap:10px';
  for(const o of opts){const b=btn(rev?o[0]:o[1],()=>{const ms=stop(),ok=o===w;record('d:'+w[0],ok,ms);[...box.children].forEach((x,k)=>{x.disabled=true;if(opts[k]===w)x.className='ok'});if(!ok)b.className='no';
    const t=S.dial[w[3]]||[0,0];S.dial[w[3]]=[t[0]+(ok?1:0),t[1]+1];retitle();const n=now[w[3]]||[0,0];now[w[3]]=[n[0]+(ok?1:0),n[1]+1];if(ok)c++;save();
    after.append(card(el('b',`${w[0]} — ${w[1]}`),el('p',`${w[3]} говірки`)),btn('Далі',()=>++i<list.length?step():end(),'main'));after.lastChild.scrollIntoView({block:'nearest',behavior:'smooth'})});box.append(b)}
  screen(el('p',`Діалекти · ${i+1} з ${list.length}`),card(el('p',rev?'Яким діалектним словом це назвуть?':`Що означає слово? (${w[3].toLowerCase()})`),el('h1',rev?w[2]:w[0])),box,after,back())})();
 function end(){screen(el('h1',`${c} з ${list.length}`),...Object.entries(now).map(([g,[r,n]])=>row(g,`${r}/${n}`)),btn('Уся статистика',dialects,'main'),back())}}
const TYPES={word:'Помилка в слові',long:'Кола задовгі',short:'Кола закороткі',hard:'Заскладно',easy:'Залегко',bug:'Щось не працює',idea:'Ідея'},STATUS={open:'відкритий',done:'виконано',later:'відкладено',rejected:'відхилено'};
function tickets(){screen(el('h2','Покращити гру'),card(el('p','Обери тему. Коли набереться достатньо однакових зауважень, гра підлаштується.')),...Object.entries(TYPES).map(([k,n])=>btn(n,()=>ticket(k))),btn('Мої тікети',myTickets,'main'),back())}
function ticket(type){const w=el('input'),i=el('input'),msg=el('p','');w.placeholder='Яке слово';w.maxLength=30;w.setAttribute('aria-label','Слово');i.placeholder=['bug','idea'].includes(type)?'Опиши (від 10 символів)':'Коментар (необовʼязково)';i.maxLength=500;i.setAttribute('aria-label','Коментар');
 const send=btn('Надіслати',async()=>{if(!init)return msg.textContent='Тікети працюють у Telegram.';send.disabled=true;
  try{await api('ticket/create',{type,word:w.value,text:i.value});myTickets()}catch(e){send.disabled=false;msg.textContent='Не прийнято: перевір поля. Не більше 3 тікетів на добу, без повторів.'}},'main');
 screen(el('h2',TYPES[type]),type==='word'&&w,i,send,msg,btn('← Назад',tickets))}
async function myTickets(){const list=el('div');list.style.cssText='display:grid;gap:10px';screen(el('h2','Мої тікети'),list,btn('← Назад',tickets),back());
 if(!init)return list.append(card(el('p','Тікети працюють у Telegram.')));
 try{const r=await api('ticket/list');if(!r.tickets.length)list.append(card(el('p','Тікетів ще немає.')));
  for(const t of r.tickets)list.append(card(el('b',`#${t.id} ${TYPES[t.type]}${t.word?' «'+t.word+'»':''} · ${STATUS[t.status]}`),el('p',t.text),el('p',t.note||'')))}
 catch(e){list.append(card(el('p','Не вдалося завантажити.')))}}
const AMOUNTS=[25,50,100,250];
function donate(){const msg=el('p','Донат добровільний і нічого не відкриває: гра безкоштовна. Оплата зірками Telegram.');
 screen(el('h2','Підтримати'),card(msg),...AMOUNTS.map(a=>btn(`${a} ⭐`,async()=>{if(!init||!T.openInvoice||!T.isVersionAtLeast('6.1'))return msg.textContent='Донат працює в Telegram (онови застосунок).';
  try{const r=await api('donate',{amount:a});T.openInvoice(r.link,st=>{if(st==='paid')msg.textContent='Отримано. Дякую.';else if(st==='failed')msg.textContent='Оплата не пройшла.'})}catch(e){msg.textContent='Не вдалося створити рахунок.'}})),btn('← Назад',about),back())}
function about(){const block=(h,...l)=>card(el('b',h),...l.map(t=>el('p',t)));
 screen(el('h2','Про гру'),block('Питомі слова',`Гра на знання питомих українських слів і діалектів. У базі ${W.length} слів і ${DL.length} діалектних.`),
  block('Можливості','Тест рівня, щоденні кола, повторення з інтервалами, страйки й нагадування.','Дуелі та рейтинг друзів, статуси, діалектні режими.','Статистика по кожному слову, швидкість відповіді (прихований лічильник), порівняння з друзями.','Пропозиції слів, тікети покращень, 16 оформлень.'),
  block('Технології','Telegram Mini App і Bot API, чистий JavaScript, HTML, CSS.','Cloudflare Workers і база D1.'),
  block('Дані','Зберігаються імʼя з Telegram, прогрес, статистика відповідей і твої тікети. Анонімний режим ховає імʼя від інших.'),
  block('Джерела','Нові слова звірені з реєстром граматичного словника mphdict, ліцензія ODbL 1.0. Частина тлумачень — зі словника синонімів mphdict (ODbL 1.0), решта та приклади власні. Походження слів — етимологічна база mphdict (за ЕСУМ).'),
  block('Автор','Денис Чернобаєв · Bona Idea'),
  btn('bonaidea.pro',()=>T&&T.openLink?T.openLink('https://bonaidea.pro'):window.open('https://bonaidea.pro','_blank')),btn('Підтримати ⭐',donate,'main'),back())}
function suggest(){const i=el('input');i.placeholder='Слово';i.maxLength=30;i.setAttribute('aria-label','Нове слово');const msg=el('p','Напиши лише слово. Опис додамо після перевірки.');
 screen(el('h2','Запропонувати слово'),card(msg),i,btn('Надіслати',async()=>{const w=i.value.trim();if(!init)return msg.textContent='Пропозиції приймаються в Telegram.';
  if(W.some(x=>x[0].toLowerCase()===w.toLowerCase()))return msg.textContent='Таке слово вже є в грі.';
  try{await api('suggest',{word:w});i.value='';msg.textContent='Дякуємо, слово в черзі на перевірку.'}catch(e){msg.textContent=e.message==='limit'?'На сьогодні ліміт пропозицій вичерпано.':'Потрібне одне українське слово.'}},'main'),back())}
function settings(){const flip=(label,k,after)=>btn(`${label}: ${S[k]?'так':'ні'}`,()=>{S[k]=!S[k];save();after&&after();settings()});
 screen(el('h2','Налаштування'),btn('Тема оформлення',themes),btn(`Складність: ${LEVELS[S.level]}`,()=>choose(S.level)),btn('Пройти тест ще раз',test),flip('Анонімно в рейтингу','anon'),flip('Приховати мої результати','hidden'),btn('Друзі',()=>friends()),
  flip('Нагадування ввечері','remind',()=>{if(S.remind&&T&&T.requestWriteAccess&&T.isVersionAtLeast('6.9'))T.requestWriteAccess()}),back())}
function themes(){screen(el('h2','Оформлення'),...THEMES.map(([id,n])=>btn(n,()=>{S.theme=id;save();themes()},S.theme===id?'main':'')),back())}

// Навігація: «Назад» веде на рівень вище, «Меню» — на головну. У Telegram працює й системна кнопка «Назад».
function navBar(){const bar=document.getElementById('bar');bar.hidden=!up;if(up&&!bar.firstChild)bar.append(btn('‹ Назад',()=>up()),btn('☰ Меню',()=>home()));
 const bb=init&&T.BackButton&&T.isVersionAtLeast('6.1')&&T.BackButton;if(bb)up?bb.show():bb.hide()}
if(init&&T.BackButton&&T.isVersionAtLeast('6.1'))T.BackButton.onClick(()=>up&&up());
const under=(fn,parent)=>(...a)=>{up=parent;return fn(...a)};
// Перехід деінде зупиняє опитування живої кімнати.
const leave=fn=>(...a)=>{halt();return fn(...a)};
home=leave(home);together=leave(together);play=leave(play);
home=under(home,null);test=under(test,()=>home());choose=under(choose,()=>home());play=under(play,()=>home());showDuel=under(showDuel,()=>home());dialects=under(dialects,()=>modes());dialRound=under(dialRound,()=>dialects());
stats=under(stats,()=>progress());compare=under(compare,()=>stats());wordList=under(wordList,()=>stats());wordInfo=under(wordInfo,()=>wordList());statuses=under(statuses,()=>progress());board=under(board,()=>together());suggest=under(suggest,()=>more());
tickets=under(tickets,()=>more());ticket=under(ticket,()=>tickets());myTickets=under(myTickets,()=>tickets());settings=under(settings,()=>more());themes=under(themes,()=>S.level?settings():home());about=under(about,()=>more());donate=under(donate,()=>about());
live=under(live,()=>together());room=under(room,()=>live());countdown=under(countdown,()=>live());liveRound=under(liveRound,()=>live());modes=under(modes,()=>home());together=under(together,()=>home());progress=under(progress,()=>home());more=under(more,()=>home());awards=under(awards,()=>progress());versus=under(versus,()=>together());lobby=under(lobby,()=>together());myDuels=under(myDuels,()=>lobby());friends=under(friends,()=>together());tournament=under(tournament,()=>together());teams=under(teams,()=>tournament());resultCard=under(resultCard,()=>home());
share=under(share,()=>home());guestDuel=under(guestDuel,()=>home());guestRound=under(guestRound,id=>home());welcome=under(welcome,null);
(async()=>{document.documentElement.dataset.t=S.theme;
 try{[W,DL]=await Promise.all(['words.json','dialects.json'].map(async f=>(await fetch(f)).json()))}catch(e){return screen(card(el('p','Не вдалося завантажити слова. Онови сторінку.')))}
 BASE=W.length;S.best=Math.max(S.best,S.streak);
 fetch('origin.json').then(r=>r.json()).then(x=>OR=x).catch(()=>{});
 fetch('stress.json').then(r=>r.json()).then(x=>ST=x).catch(()=>{});
 fetch('pos.json').then(r=>r.json()).then(x=>PS=x).catch(()=>{});fetch('trick.json').then(r=>r.json()).then(x=>TR=x).catch(()=>{});
 if(init)try{const r=await api('session');bot=r.bot;if(r.config)C=r.config;for(const w of r.words)if(!W.some(x=>x[0]===w[0]))W.push(w);
  if(r.state){const old=JSON.parse(r.state);if(old.updated>S.updated)Object.assign(S,old)}document.documentElement.dataset.t=S.theme}catch(e){}
 const q=new URLSearchParams(location.search),gd=q.get('duel'),gr=q.get('ref');
 if(!init&&/^[a-f0-9]{12}$/.test(gd||''))return guestDuel(gd);if(!init&&/^\d{1,15}$/.test(gr||''))return welcome(gr);
 const m=/^(duel|live)_([a-f0-9]{12})$/.exec(startParam);if(m&&init)(m[1]==='live'?room:showDuel)(m[2]);else home()})();
