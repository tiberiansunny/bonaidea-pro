import subprocess,json,time,hmac,hashlib,urllib.parse,urllib.request,threading,os,signal,tempfile
from http.server import BaseHTTPRequestHandler,HTTPServer
from playwright.sync_api import sync_playwright
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
sent=[]
class M(BaseHTTPRequestHandler):
    def do_POST(s):
        b=s.rfile.read(int(s.headers.get('content-length',0)));sent.append((s.path.split('/')[-1],json.loads(b or '{}')))
        s.send_response(200);s.end_headers();s.wfile.write(b'{"ok":true,"result":{"username":"testbot"}}')
    def log_message(*a):pass
threading.Thread(target=HTTPServer(('127.0.0.1',8799),M).serve_forever,daemon=True).start()
open('.dev.vars','w').write('BOT_TOKEN=123:test\nTG_API=http://127.0.0.1:8799\nAPP_URL=http://127.0.0.1:8798\nADMIN_IDS=1\n')
w=subprocess.Popen(['npx','-y','wrangler@4','dev','--local','--port','8798','--persist-to',tempfile.mkdtemp()],stdout=open('/tmp/w.log','w'),stderr=subprocess.STDOUT,start_new_session=True)
B='http://127.0.0.1:8798';K=hmac.new(b'WebAppData',b'123:test',hashlib.sha256).digest()
def init(uid,sp=''):
    d={'auth_date':str(int(time.time())),'user':json.dumps({'id':uid,'first_name':f'U{uid}'})}
    if sp:d['start_param']=sp
    d['hash']=hmac.new(K,'\n'.join(f'{a}={d[a]}' for a in sorted(d)).encode(),hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(d)
def page(br,uid,sp='',errs=None):
    g=br.new_page(viewport={'width':390,'height':844})
    g.on('pageerror',lambda e:errs.append(str(e)))
    js='window.Telegram={WebApp:{ready(){},expand(){},openTelegramLink(u){window.shared=u},isVersionAtLeast(){return false},initDataUnsafe:%s,initData:%s}}'%(json.dumps({'user':{'id':uid},'start_param':sp}),json.dumps(init(uid,sp)))
    g.route('https://telegram.org/**',lambda r:r.fulfill(body=js,content_type='application/javascript'));g.goto(B);return g
def rounds(g,n):
    for i in range(n):g.locator('#app > div button').first.click();g.get_by_role('button',name='Далі',exact=True).click()
def post(p,body,h={}):
    try:return json.load(urllib.request.urlopen(urllib.request.Request(B+p,json.dumps(body).encode(),{'content-type':'application/json',**h})))
    except urllib.error.HTTPError as e:return e.code
try:
    for _ in range(90):
        try:urllib.request.urlopen(B+'/health');break
        except Exception:time.sleep(2)
    errs=[]
    with sync_playwright() as p:
        br=p.chromium.launch();a=page(br,1,errs=errs)
        a.get_by_role('button',name='Почати тест').click();rounds(a,12)
        a.locator('button.main').click();a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Дуель із другом').click();a.get_by_role('button',name='Класика').click();rounds(a,10)
        a.get_by_role('button',name='Надіслати виклик другу').click();a.get_by_role('button',name='Telegram',exact=True).click();duel=urllib.parse.unquote(urllib.parse.unquote(a.evaluate('window.shared'))).split('start=')[1].split('&')[0]
        a.wait_for_timeout(1500)
        st=a.evaluate("JSON.parse(localStorage.getItem('ps.v1.u1'))");assert st['streak']==1 and len(st['srs'])==10,st
        b=page(br,2,duel,errs);b.get_by_role('button',name='Прийняти виклик').click();rounds(b,10);b.wait_for_selector('text=U1')
        print('duel:',b.inner_text('#app').replace('\n',' | '))
        b.get_by_role('button',name='← На головну').click()
        if b.get_by_role('button',name='Почати тест').count():b.get_by_role('button',name='Пропустити й обрати складність').click();b.locator('button.main').click()
        b.get_by_role('button',name='Разом').click();b.get_by_role('button',name='Результати друзів').click();b.wait_for_selector('text=U1');print('board:',b.inner_text('#app').replace('\n',' | '))
        b.get_by_role('button',name='← На головну').click();b.get_by_role('button',name='Ще').click();b.get_by_role('button',name='Запропонувати слово').click();b.fill('input','крижма');b.get_by_role('button',name='Надіслати').click();b.wait_for_selector('text=в черзі')
        n=[m for m in sent if 'Пропозиція' in m[1].get('text','')];assert n
        sec=hashlib.sha256(b'pytomi-webhook:123:test').hexdigest()[:48]
        up={'message':{'from':{'id':1},'chat':{'id':1,'type':'private'},'text':'/add 1 Полотно для хрещення | Дитину загорнули в крижмо. | 3'}}
        assert post('/bot',up)==403
        post('/bot',up,{'x-telegram-bot-api-secret-token':sec})
        s=post('/api/session',{'initData':init(2)});assert s['words'][0][0]=='Крижма',s
        assert post('/api/score',{'initData':init(1),'correct':50,'total':10})==400
        assert post('/api/session',{'initData':'hash=0'})==401
        a.reload();a.get_by_role('button',name='Ще').click();a.get_by_role('button',name='Налаштування').click();a.get_by_role('button',name='Тема оформлення').click()
        names=a.locator('#app button').all_inner_texts()[:-1];assert len(names)==16
        for i,nm in enumerate(names):
            a.get_by_role('button',name=nm,exact=True).click();a.get_by_role('button',name='← На головну').click();a.get_by_role('button',name='Грати').click();a.wait_for_timeout(700);a.screenshot(path=f'/tmp/th{i:02}.png')
            a.reload();a.get_by_role('button',name='Ще').click();a.get_by_role('button',name='Налаштування').click();a.get_by_role('button',name='Тема оформлення').click()
        a.reload();a.get_by_role('button',name='Режими').click();a.get_by_role('button',name='Діалекти').click();a.get_by_role('button',name='Тест: суміш діалектів').click()
        for i in range(12):a.locator('#app > div button').first.click();a.get_by_role('button',name='Далі',exact=True).click()
        a.get_by_role('button',name='Уся статистика').click();a.screenshot(path='/tmp/dial.png');print(a.inner_text('#app').replace('\n',' | '))
        assert sum(v[1] for v in a.evaluate("JSON.parse(localStorage.getItem('ps.v1.u1')).dial").values())==12
        a.get_by_role('button',name='← На головну').click()
        a.evaluate("S.lit=[180,200];save()");a.get_by_role('button',name='Прогрес').click();a.get_by_role('button',name='Статуси').click();assert 'Наддніпрянин' in a.inner_text('#app');a.screenshot(path='/tmp/st.png');a.get_by_role('button',name='☰ Меню').click();a.evaluate("S.lv={1:[9,10],2:[7,10],3:[5,10]};S.dial={'Гуцульські':[8,12]};save();home()");a.get_by_role('button',name='Рівень мови').click();t=a.inner_text('#app');assert 'B2' in t and 'гуцульські' in t,t;a.screenshot(path='/tmp/lvl.png',full_page=True)
        a.wait_for_timeout(1500);a.get_by_role('button',name='← На головну').click();a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Результати друзів').click();a.wait_for_selector('text=U1 · Наддніпрянин')
        b.reload();b.wait_for_timeout(1500);b.evaluate("save()");b.wait_for_timeout(1500)
        a.get_by_role('button',name='← На головну').click();a.get_by_role('button',name='Прогрес').click();a.get_by_role('button',name='Моя статистика').click();assert '≈' in a.inner_text('#app');a.screenshot(path='/tmp/stat.png',full_page=True)
        a.get_by_role('button',name='Порівняти з друзями').click();a.wait_for_selector('text=Найкращий із друзів');a.screenshot(path='/tmp/cmp.png',full_page=True)
        a.reload();a.get_by_role('button',name='Ще').click();a.get_by_role('button',name='Покращити гру').click();a.get_by_role('button',name='Кола задовгі').click();a.get_by_role('button',name='Надіслати').click();a.wait_for_selector('text=відкритий')
        for u in (2,3):post('/api/ticket/create',{'initData':init(u),'type':'long','text':''})
        assert post('/api/ticket/create',{'initData':init(3),'type':'long','text':''})==409
        cmd=lambda t:post('/bot',{'message':{'from':{'id':1},'chat':{'id':1,'type':'private'},'text':t}},{'x-telegram-bot-api-secret-token':sec})
        cmd('/analyze');assert post('/api/session',{'initData':init(2)})['config']['round']==8
        post('/api/ticket/create',{'initData':init(2),'type':'idea','text':'Додати звук до відповідей'})
        i=post('/api/ticket/list',{'initData':init(2)})['tickets'][0]['id'];cmd(f'/later {i} пізніше')
        assert post('/api/ticket/list',{'initData':init(2)})['tickets'][0]['status']=='later'
        a.reload();a.get_by_role('button',name='Ще').click();a.get_by_role('button',name='Покращити гру').click();a.get_by_role('button',name='Мої тікети').click();a.wait_for_selector('text=виконано');a.screenshot(path='/tmp/tk.png')
        a.get_by_role('button',name='← На головну').click();assert a.evaluate("pick().length")==8
        r=a.evaluate("(()=>{S.times=Array(10).fill(2000);const w=W[W.length-1];delete S.srs[w[0]];delete S.ws[w[0]];learn(w,true,30000);const s=[S.srs[w[0]].due-dayNum(),S.ws[w[0]][4]];learn(w,true,1500);return [...s,S.srs[w[0]].b]})()");assert r==[1,1,2],r
        a.get_by_role('button',name='Прогрес').click();a.get_by_role('button',name='Моя статистика').click();a.get_by_role('button',name='Статистика по словах').click();a.locator('#app button').first.click();assert 'Середній час' in a.inner_text('#app');a.screenshot(path='/tmp/word.png')
        n=len(sent);cmd('/words');assert 'Найважчі' in sent[-1][1]['text'],sent[n:]
        a.reload();a.get_by_role('button',name='Ще').click();a.get_by_role('button',name='Про гру').click();assert 'Денис' in a.inner_text('#app');a.screenshot(path='/tmp/about.png',full_page=True)
        post('/api/donate',{'initData':init(2),'amount':50});assert any('createInvoiceLink' in m[0] for m in sent),sent[-3:]
        assert post('/api/donate',{'initData':init(2),'amount':7})==400
        hook=lambda u:post('/bot',u,{'x-telegram-bot-api-secret-token':sec})
        hook({'pre_checkout_query':{'id':'q','currency':'XTR','total_amount':50,'invoice_payload':'donate:50','from':{'id':2}}});assert sent[-1][1]['ok'] is True
        hook({'message':{'from':{'id':2},'chat':{'id':2,'type':'private'},'successful_payment':{'total_amount':50,'telegram_payment_charge_id':'c1'}}})
        cmd('/refund 1');assert any('refundStarPayment' in m[0] for m in sent)
        did=post('/api/duel/create',{'initData':init(1),'words':['Глек','Тин','Гай'],'correct':2,'ms':5000})['id']
        gst=br_new=a.context.browser.new_page(viewport={'width':390,'height':844});gst.on('pageerror',lambda e:errs.append(str(e)));gst.route('https://telegram.org/**',lambda r:r.fulfill(body='',content_type='application/javascript'));gst.goto(B+'/?duel='+did)
        gst.fill('input','Гість Оля');gst.screenshot(path='/tmp/guest.png');gst.get_by_role('button',name='Прийняти виклик').click();rounds(gst,3);gst.wait_for_selector('text=Гість Оля (гість)')
        assert any('Гість Оля' in m[1].get('text','') for m in sent)
        assert post('/api/guest/finish',{'id':did,'key':'x','name':'ab','correct':1,'ms':2000})==400
        assert len(post('/api/duel/get',{'initData':init(1),'id':did})['results'])==2
        gst.goto(B+'/?ref=1');gst.wait_for_selector('text=Грати в Telegram')
        a.reload();a.wait_for_selector('text=Разом');a.evaluate("bot='testbot';share('duel_%s','x')"%did);a.screenshot(path='/tmp/share.png');a.get_by_role('button',name='Telegram',exact=True).click();assert 't.me' in a.evaluate("window.shared")
        a.reload();a.wait_for_selector('text=Разом');a.wait_for_timeout(1200);d0=a.evaluate("document.querySelector('.ic-map path').getAttribute('d')")
        a.evaluate("morph(document.querySelector('.ic-map'),'map')");a.wait_for_timeout(1700);a.screenshot(path='/tmp/morph.png');assert a.evaluate("document.querySelector('.ic-map path').getAttribute('d')")!=d0
        a.wait_for_timeout(2600);assert a.evaluate("document.querySelector('.ic-map path').getAttribute('d')")==d0
        a.reload();a.wait_for_selector('text=Разом');assert not a.is_visible('#bar')
        a.get_by_role('button',name='Прогрес').click();a.get_by_role('button',name='Моя статистика').click();a.get_by_role('button',name='Статистика по словах').click();a.get_by_role('button',name='‹ Назад').click();assert 'Імовірно' in a.inner_text('#app');a.screenshot(path='/tmp/bar.png')
        a.get_by_role('button',name='☰ Меню').click();assert not a.is_visible('#bar')
        hook({'message':{'from':{'id':5},'chat':{'id':5,'type':'private'},'text':'/start duel_'+did}});assert sent[-1][1]['reply_markup']['inline_keyboard'][0][0]['web_app']['url'].endswith('?start=duel_'+did)
        k=page(a.context.browser,5,'',errs);k.goto(B+'/?start=duel_'+did);k.wait_for_selector('text=Прийняти виклик');k.get_by_role('button',name='Прийняти виклик').click();rounds(k,3);k.wait_for_selector('text=U5')
        hook({'message':{'from':{'id':1},'chat':{'id':1,'type':'private'},'text':'/channel @testchan'}});cmd('/post');p_=[m for m in sent if m[0]=='sendPoll'];assert p_ and len(p_[-1][1]['options'])==4,sent[-3:]
        fl=lambda u,p='list',**k:post('/api/friends/'+p,{'initData':init(u),**k})
        assert any(f['id']==1 for f in fl(5)['friends'])
        fl(5,'remove',id=1);assert not fl(1)['friends'] or all(f['id']!=5 for f in fl(1)['friends'])
        post('/api/duel/get',{'initData':init(5),'id':did});assert all(f['id']!=5 for f in fl(1)['friends'])
        fl(5,'restore',id=1);assert any(f['id']==5 for f in fl(1)['friends'])
        names=lambda u:[x['name'] for x in post('/api/leaderboard',{'initData':init(u),'period':'all'})['top']]
        assert 'U5' in names(1)
        post('/api/state',{'initData':init(5),'state':'{}','hidden':True,'team':'Галичина'});assert 'U5' not in names(1)
        a.reload();a.wait_for_selector('text=Разом');a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Турнір тижня').click();a.get_by_role('button',name='Грати турнір').click();rounds(a,10);a.get_by_role('button',name='Таблиця турніру').click();a.wait_for_selector('text=1. U1');assert post('/api/tour/start',{'initData':init(1)})==409;a.screenshot(path='/tmp/tour.png')
        a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Дуель із другом').click();a.screenshot(path='/tmp/lobby.png');a.get_by_role('button',name='Бліц').click();a.wait_for_selector('button.ok',timeout=12000);assert a.locator('button.no').count()==0
        a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Дуель із другом').click();a.get_by_role('button',name='Діалекти ·').click();rounds(a,10);a.wait_for_selector('text=Надіслати виклик другу');a.get_by_role('button',name='Картинка результату').click();a.wait_for_selector('img[alt="Картинка результату"]');a.screenshot(path='/tmp/res.png',full_page=True)
        a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Результати друзів').click();a.get_by_role('button',name='Керувати друзями').click();a.wait_for_selector('text=Додати: надіслати');a.screenshot(path='/tmp/fr.png')
        assert 'U1 викликає' in [m[1].get('text','') for m in sent if 'викликає тебе на дуель' in m[1].get('text','')][-1]
        assert post('/api/duel/get',{'initData':init(5),'id':did})['from']=='U1'
        a.get_by_role('button',name='☰ Меню').click();a.screenshot(path='/tmp/home.png');a.get_by_role('button',name='Режими').click();a.get_by_role('button',name='Встав слово').click();assert '_____' in a.inner_text('#app');a.screenshot(path='/tmp/fill.png');rounds(a,10)
        a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Прогрес').click();a.get_by_role('button',name='Досягнення').click();assert '★ Перший крок' in a.inner_text('#app')
        a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Разом').click();a.get_by_role('button',name='Я проти друзів').click();a.wait_for_selector('text=Перемоги')
        a.get_by_role('button',name='Остання дуель').first.click();a.get_by_role('button',name='Реванш').click()
        while a.get_by_role('button',name='Надіслати виклик другу').count()==0:rounds(a,1);a.wait_for_timeout(200)
        assert any('реванш' in m[1].get('text','') for m in sent)
        l1=page(a.context.browser,1,'',errs);l1.wait_for_selector('text=Разом');l1.get_by_role('button',name='Разом').click();l1.get_by_role('button',name='Жива дуель').click();l1.get_by_role('button',name='Створити кімнату').click();l1.wait_for_selector('text=Твоє лобі')
        rid=None
        l1.get_by_role('button',name='Запросити в кімнату').click();l1.get_by_role('button',name='Telegram',exact=True).click();rid=urllib.parse.unquote(urllib.parse.unquote(l1.evaluate('window.shared'))).split('start=')[1].split('&')[0];l1.get_by_role('button',name='Повернутися в лобі').click()
        l2=page(a.context.browser,2,rid,errs);l2.wait_for_selector('text=Лобі: U1');l1.wait_for_selector('text=U2');l1.screenshot(path='/tmp/lobby2.png');l1.get_by_role('button',name='Почати для всіх').click()
        l2.wait_for_selector('text=Жива дуель · 1',timeout=15000);l1.wait_for_selector('text=Жива дуель · 1',timeout=15000)
        rounds(l1,10);rounds(l2,10);l1.wait_for_selector('text=Переміг',timeout=15000);l2.wait_for_selector('text=Переміг',timeout=15000);l1.screenshot(path='/tmp/live.png')
        assert post('/api/live/state',{'initData':init(5),'id':rid[5:]})==404
        a.reload();a.wait_for_selector('text=Разом');a.get_by_role('button',name='Слово дня').click();a.wait_for_selector('text=Помилка в слові')
        def games():a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Режими').click();a.get_by_role('button',name='Ігри зі словами').click()
        games();a.screenshot(path='/tmp/games.png')
        for nm,n in (('Наголос',10),('Зайве слово',10),('Заміни запозичення',10),('Спільний корінь',8)):
            games();a.get_by_role('button',name=nm).click()
            for i in range(n):
                if i==0:a.screenshot(path=f'/tmp/g_{nm[:3]}.png')
                a.locator('#app > div button').first.click();a.get_by_role('button',name='Далі',exact=True).click()
            a.wait_for_selector('text=Ще раз')
        games();a.get_by_role('button',name='Склади слово').click()
        for ch in a.evaluate("W.find(w=>w[1]===document.querySelector('#app .card p').textContent)[0].toLowerCase()"):a.locator('.tiles button:enabled',has_text=ch).first.click()
        a.wait_for_selector('text=Правильно');a.screenshot(path='/tmp/g_build.png');a.get_by_role('button',name='Далі',exact=True).click()
        for i in range(7):a.get_by_role('button',name='Здаюся').click();a.get_by_role('button',name='Далі',exact=True).click()
        a.wait_for_selector('text=1 з 8')
        games();a.get_by_role('button',name='Три життя').click()
        for i in range(80):
            if a.get_by_role('button',name='Ще раз').count():break
            a.locator('#app > div button').first.click();a.get_by_role('button',name='Далі',exact=True).click()
        a.wait_for_selector('text=Ще раз')
        a.evaluate("S.srs['Криниця']={b:3,due:999999}");games();a.get_by_role('button',name='Скриня слів').click();a.screenshot(path='/tmp/chest.png');a.get_by_role('button',name='Природа').click();a.wait_for_selector('text=Зібрано 1');a.get_by_role('button',name='Тренувати цю тему').click();rounds(a,10)
        a.get_by_role('button',name='☰ Меню').click();a.get_by_role('button',name='Слово дня').click();a.get_by_role('button',name='Помилка в слові').click();a.wait_for_timeout(1000);print('report:',a.inner_text('#app').replace('\n',' | '))
        n=len(sent);cmd_=post('/bot',{'message':{'from':{'id':2},'chat':{'id':2,'type':'private'},'text':'/word'}},{'x-telegram-bot-api-secret-token':sec});assert any('Слово дня' in m[1].get('text','') for m in sent[n:])
        assert not errs,errs;print('OK')
finally:
    os.killpg(w.pid,signal.SIGKILL);os.remove('.dev.vars')
