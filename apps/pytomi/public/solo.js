'use strict';
// Соло-ігри зі словами. Дані — solo.json і stress.json; спільні функції — з app.js.
let SOLO=null;
const wod=()=>W[(dayNum()*7919)%BASE];
const VOW='аеєиіїоуюя';
function report(word){const b=btn('⚑ Помилка в слові',async()=>{if(!init){b.textContent='Повідомити можна в Telegram';return}b.disabled=true;
  try{await api('ticket/create',{type:'word',word,text:''});b.textContent='Дякую, перевіримо'}catch(e){b.textContent=e.message==='dup'?'Ти вже повідомляв про це слово':e.message==='limit'?'Ліміт: 3 повідомлення на добу':'Не надіслано'}});return b}
function wordday(){const w=wod();screen(el('p','Слово дня'),card(el('h1',stressed(w[0])),el('p',w[1]),el('p',w[2]),origin(w[0])),say(w[0]),report(w[0]),back())}
async function games(){if(!SOLO)try{SOLO=await(await fetch('solo.json')).json()}catch(e){return screen(card(el('p','Не вдалося завантажити. Спробуй ще раз.')),back())}
 const rec=k=>(S.solo||{})[k]?` · рекорд ${S.solo[k]}`:'';
 screen(el('h2','Ігри зі словами'),nav('fire','Наголос'+rec('stress'),stressGame),nav('map','Зайве слово'+rec('odd'),oddGame),nav('duel','Заміни запозичення'+rec('loan'),loanGame),
  nav('plus','Склади слово'+rec('build'),buildGame),nav('idea','Спільний корінь'+rec('root'),rootGame),nav('play','Три життя'+rec('lives'),livesGame),nav('star','Скриня слів',chest),back())}
// Одне запитання з варіантами. after — пояснення після відповіді.
function quiz(label,head,options,right,after,done,word){const list=el('div'),more=el('div');list.style.cssText=more.style.cssText='display:grid;gap:10px';
 for(const o of options){const b=btn(o,()=>{const ok=o===right;[...list.children].forEach((x,i)=>{x.disabled=true;if(options[i]===right)x.className='ok'});if(!ok)b.className='no';const next=done(ok);
   more.append(card(...after()),word?report(word):'',btn('Далі',next,'main'));more.lastChild.scrollIntoView({block:'nearest',behavior:'smooth'})});list.append(b)}
 screen(el('p',label),card(...head),list,more)}
function finishGame(key,title,c,n,again,missed=[]){S.solo=S.solo||{};const best=S.solo[key]||0;if(c>best)S.solo[key]=c;S.points+=c;if(n>=5){streak();S.best=Math.max(S.best,S.streak)}save();
 if(init&&n)sending=api('score',{correct:Math.min(c,20),total:Math.max(1,Math.min(n,20)),log:[]}).catch(()=>{});
 screen(el('h2',title),card(el('h1',key==='lives'?String(c):`${c} з ${n}`),el('p',c>best?'Новий рекорд.':`Рекорд: ${Math.max(best,c)}`)),
  missed.length&&card(el('b','Варто повторити'),...missed.map(t=>el('p',t))),btn('Ще раз',again,'main'),btn('Інші ігри',games),back())}
function series(key,title,items,render,again){let i=0,c=0;const missed=[];if(!items.length)return games();
 (function step(){render(items[i],`${title} · ${i+1} з ${items.length}`,(ok,note)=>{if(ok)c++;else missed.push(note);return()=>{if(++i<items.length)step();else finishGame(key,title,c,items.length,again,missed)}})})()}

// 1. Наголос: ті самі літери, наголос на різних голосних.
function accents(w){const plain=w.toLowerCase(),at=[...plain].map((ch,i)=>VOW.includes(ch)?i:-1).filter(i=>i>=0);return at.map(i=>w.slice(0,i+1)+'́'+w.slice(i+1))}
function stressGame(){const pool=W.filter(w=>ST[w[0]]&&accents(w[0]).includes(ST[w[0]]));
 series('stress','Наголос',mix(pool).slice(0,10),(w,label,done)=>{const right=ST[w[0]],others=mix(accents(w[0]).filter(x=>x!==right)).slice(0,3),opts=accents(w[0]).filter(x=>x===right||others.includes(x));
  quiz(label,[el('p','Де наголос?'),el('h1',w[0]),el('p',w[1])],opts,right,()=>[el('b',right),el('p',w[2]),say(w[0])||''],ok=>done(ok,right),w[0])},stressGame)}
// 2. Зайве слово.
function oddGame(){series('odd','Зайве слово',mix(SOLO.odd).slice(0,10),([same,odd,why],label,done)=>quiz(label,[el('p','Яке слово зайве за значенням?')],mix([...same,odd]),odd,
 ()=>[el('b',`Зайве: ${odd}`),el('p',why[0].toUpperCase()+why.slice(1)+'.'),...same.map(n=>{const w=W.find(x=>x[0]===n);return el('p',w?`${n} — ${w[1]}`:n)})],ok=>done(ok,`${same.join(', ')} — зайве ${odd}`),odd),oddGame)}
// 3. Запозичення → питомий відповідник.
function loanGame(){series('loan','Заміни запозичення',mix(SOLO.loan).slice(0,10),([loan,own],label,done)=>{const kind=t=>pos([t]),others=mix(SOLO.loan.map(x=>x[1]).filter(t=>t!==own&&kind(t)===kind(own)));
  const opts=[own,...others,...mix(SOLO.loan.map(x=>x[1]).filter(t=>t!==own&&!others.includes(t)))].slice(0,4);
  quiz(label,[el('p','Яким питомим словом замінити?'),el('h1',loan)],mix(opts),own,()=>[el('b',`${loan} → ${own.toLowerCase()}`)],ok=>done(ok,`${loan} → ${own.toLowerCase()}`),own)},loanGame)}
// 4. Скласти слово з літер за тлумаченням.
function buildGame(){const pool=W.filter(w=>/^[а-щьюяєіїґ']{4,9}$/i.test(w[0])&&w[3]<=S.level);
 series('build','Склади слово',mix(pool).slice(0,8),(w,label,done)=>{const target=w[0].toLowerCase();let letters=mix([...target]);if(letters.join('')===target)letters.reverse();
  const out=el('h1'),tiles=el('div'),more=el('div'),typed=[];tiles.className='tiles';more.style.cssText='display:grid;gap:10px';let over=false,hinted=false;
  const draw=()=>out.textContent=[...target].map((_,i)=>typed[i]?typed[i].textContent:'·').join(' ');
  const end=ok=>{over=true;out.textContent=stressed(w[0]);[...tiles.children].forEach(x=>x.disabled=true);tools.hidden=true;const next=done(ok&&!hinted,w[0]);
   more.append(card(el('b',ok?(hinted?'Складено з підказкою':'Правильно'):'Це слово: '+w[0]),el('p',w[2])),report(w[0]),btn('Далі',next,'main'))};
  for(const ch of letters){const b=btn(ch,()=>{if(over)return;typed.push(b);b.disabled=true;draw();if(typed.length===target.length){if(typed.map(x=>x.textContent).join('')===target)end(true);else{out.classList.add('wrong');setTimeout(()=>{out.classList.remove('wrong');clear()},700)}}});tiles.append(b)}
  const clear=()=>{if(over)return;while(typed.length)typed.pop().disabled=false;draw()};
  const tools=el('div');tools.style.cssText='display:grid;gap:10px';
  tools.append(btn('⌫ Стерти літеру',()=>{const b=typed.pop();if(b&&!over)b.disabled=false;draw()}),btn('Підказка: перша літера',()=>{hinted=true;clear();[...tiles.children].find(x=>x.textContent===target[0]).click()}),btn('Здаюся',()=>end(false)));
  draw();screen(el('p',label),card(el('p',w[1]),out),tiles,tools,more)},buildGame)}
// 5. Спільний корінь: три родичі й одне співзвучне слово з іншої родини.
function rootGame(){series('root','Спільний корінь',mix(SOLO.root).slice(0,8),([kin,odd,why],label,done)=>quiz(label,[el('p','Яке слово не з цієї родини?')],mix([...kin,odd]),odd,
 ()=>[el('b',`Чужинець у родині: ${odd}`),el('p',why[0].toUpperCase()+why.slice(1)+'.'),el('p',`Родичі: ${kin.join(', ').toLowerCase()}.`)],ok=>done(ok,`${odd}: ${why}`),odd),rootGame)}
// 6. Три життя: слова дедалі складніші, гра до третьої помилки.
function livesGame(){let lives=3,c=0,n=0;const used=new Set(),missed=[];
 (function step(){const lv=n<5?1:n<15?2:3;let pool=W.filter(w=>w[3]===lv&&!used.has(w));if(!pool.length)pool=W.filter(w=>!used.has(w));
  if(!pool.length||!lives)return finishGame('lives','Три життя',c,n,livesGame,missed);
  const w=mix(pool)[0];used.add(w);n++;
  ask(w,`Три життя · ${'♥'.repeat(lives)}${'♡'.repeat(3-lives)} · рахунок ${c}`,(ok,ms)=>{if(ok)c++;else{lives--;missed.push(`${w[0]} — ${w[1]}`)}learn(w,ok,ms);save();return step})})()}
// 7. Скриня: міцно вивчені слова (3+ правильні повтори) за темами.
const solid=n=>S.srs[n]&&S.srs[n].b>=3;
function themeList(){const used=new Set(Object.values(SOLO.themes).flat());return[...Object.entries(SOLO.themes),['Інші слова',W.map(w=>w[0]).filter(n=>!used.has(n))]]}
function chest(){const all=W.filter(w=>solid(w[0])).length;
 screen(el('h2','Скриня слів'),card(el('h1',`${all} з ${W.length}`),el('p','Слово потрапляє в скриню після кількох правильних повторів у різні дні.')),
  ...themeList().map(([t,list])=>btn(`${t} · ${list.filter(solid).length}/${list.length}`,()=>shelf(t))),btn('← Назад',games),back())}
function shelf(t){const list=themeList().find(x=>x[0]===t)[1],got=list.filter(solid);
 screen(el('h2',t),card(el('p',`Зібрано ${got.length} з ${list.length}.`)),t!=='Інші слова'&&btn('Тренувати цю тему',()=>drill(t),'main'),...got.map(n=>btn(n,()=>wordInfo(n))),btn('← Назад',chest),back())}
function drill(t){const list=themeList().find(x=>x[0]===t)[1],words=mix(list.filter(n=>!solid(n))).concat(mix(list.filter(solid))).slice(0,10).map(n=>W.find(w=>w[0]===n)).filter(Boolean);
 series('theme',t,words,(w,label,done)=>ask(w,label,(ok,ms)=>{learn(w,ok,ms);save();return done(ok,`${w[0]} — ${w[1]}`)}),()=>drill(t))}

games=under(leave(games),()=>modes());wordday=under(wordday,()=>home());
stressGame=under(stressGame,()=>games());oddGame=under(oddGame,()=>games());loanGame=under(loanGame,()=>games());buildGame=under(buildGame,()=>games());rootGame=under(rootGame,()=>games());livesGame=under(livesGame,()=>games());chest=under(chest,()=>games());shelf=under(shelf,()=>chest());drill=under(drill,()=>chest());
