import sys, json, time, shutil, glob, os
from playwright.sync_api import sync_playwright
W,H=390,760
TAP = """
(() => {
  const css = `.__tap{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
    background:rgba(30,40,110,.18);border:2px solid rgba(30,40,110,.45);pointer-events:none;z-index:2147483647;
    animation:__tap .55s cubic-bezier(.16,1,.3,1) forwards}
    @keyframes __tap{0%{transform:scale(.4);opacity:1}100%{transform:scale(1.6);opacity:0}}`;
  addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s)});
  addEventListener('pointerdown',e=>{const d=document.createElement('div');d.className='__tap';d.style.left=e.clientX+'px';d.style.top=e.clientY+'px';document.body.appendChild(d);setTimeout(()=>d.remove(),700)},true);
})();
"""
def run(name, url, scenario):
    d=f'/tmp/rec/raw_{name}'; shutil.rmtree(d, ignore_errors=True)
    with sync_playwright() as p:
        b=p.chromium.launch()
        ctx=b.new_context(viewport={'width':W,'height':H}, device_scale_factor=2, has_touch=True, is_mobile=True)
        ctx.add_init_script(TAP)
        pg=ctx.new_page()
        os.makedirs(d)
        cdp=ctx.new_cdp_session(pg); frames=[]
        def on_frame(ev):
            import base64
            i=len(frames); fn=f'{d}/{i:05d}.png'
            open(fn,'wb').write(base64.b64decode(ev['data']))
            frames.append((fn, ev['metadata']['timestamp']))
            cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
        cdp.on('Page.screencastFrame', on_frame)
        rec=lambda: cdp.send('Page.startScreencast', {'format':'png','maxWidth':W*2,'maxHeight':H*2,'everyNthFrame':1})
        marks=scenario(pg, rec)
        pg.wait_for_timeout(600)
        cdp.send('Page.stopScreencast')
        ctx.close(); b.close()
    # concat list with real durations -> constant 30 fps video
    lst=open(f'{d}/list.txt','w')
    for (fn,t),(fn2,t2) in zip(frames, frames[1:]+[(None,frames[-1][1]+0.1)]):
        lst.write(f"file '{fn}'\nduration {max(t2-t,0.001):.4f}\n")
    lst.write(f"file '{frames[-1][0]}'\n"); lst.close()
    os.system(f"ffmpeg -v error -y -f concat -safe 0 -i {d}/list.txt -vf 'fps=30,scale={W*2}:{H*2}:flags=lanczos,format=yuv420p' -c:v libx264 -crf 12 -preset veryfast /tmp/rec/out/{name}_raw.mp4")
    print(name, 'frames', len(frames), 'marks', marks)

def tap(pg, loc, pause=0.25):
    box=loc.bounding_box()
    pg.mouse.move(box['x']+box['width']/2, box['y']+box['height']/2)
    pg.wait_for_timeout(int(pause*1000)); loc.click()

WORDS={w[0]:w[1] for w in json.load(open('/home/claude/bonaidea-pro/apps/pytomi/public/words.json'))}
def slova(pg, rec):
    pg.goto('http://localhost:8101/'); pg.wait_for_timeout(1400); rec(); pg.wait_for_timeout(500)
    m={'start':pg.evaluate('performance.now()')}
    tap(pg, pg.locator('text=Почати тест').first); pg.wait_for_timeout(900)
    for q in range(3):
        word=pg.locator('#app h1').first.inner_text().strip()
        ans=WORDS.get(word)
        btns=pg.locator('#app button')
        target=None
        for i in range(btns.count()):
            if btns.nth(i).inner_text().strip()==ans: target=btns.nth(i)
        if target is None or q==1:  # one wrong answer for colour variety
            for i in range(btns.count()):
                if btns.nth(i).inner_text().strip()!=ans: target=btns.nth(i); break
        tap(pg, target); pg.wait_for_timeout(1300)
        nxt=pg.locator('#app button:has-text("Далі")')
        if nxt.count(): tap(pg, nxt.first); pg.wait_for_timeout(800)
    m['end']=pg.evaluate('performance.now()')
    return m

def drag_range(pg, loc, frac_to, ms=1100):
    box=loc.bounding_box(); y=box['y']+box['height']/2
    v=float(loc.evaluate('e=>(e.value-e.min)/(e.max-e.min)'))
    x0=box['x']+8+(box['width']-16)*v; x1=box['x']+8+(box['width']-16)*frac_to
    pg.mouse.move(x0,y); pg.wait_for_timeout(150); pg.mouse.down()
    n=28
    for i in range(1,n+1):
        t=i/n; e=t*t*(3-2*t)
        pg.mouse.move(x0+(x1-x0)*e, y); pg.wait_for_timeout(ms//n)
    pg.mouse.up()

def maister(pg, rec):
    pg.goto('http://localhost:8102/'); pg.wait_for_timeout(2000)
    for s in ['text=Електрика з нуля','text=Я розумію','#nx','text=Почати навчання']:
        pg.locator(s).first.click(); pg.wait_for_timeout(700)
    pg.wait_for_timeout(800); rec(); pg.wait_for_timeout(700)
    tap(pg, pg.locator('text=Почати перший урок').first); pg.wait_for_timeout(900)
    for _ in range(3):
        tap(pg, pg.locator('button:has-text("Далі")').last, 0.15); pg.wait_for_timeout(650)
    pg.wait_for_timeout(300)
    r=pg.locator('input[type=range]')
    drag_range(pg, r.nth(0), 0.95, 1100); pg.wait_for_timeout(400)
    drag_range(pg, r.nth(1), 0.05, 1000); pg.wait_for_timeout(900)
    tap(pg, pg.locator('text=До вправ').first, 0.15); pg.wait_for_timeout(800)
    for a,b2 in [('Тиск','Напруга'),('Потік','Струм'),('Звуження труби','Опір')]:
        tap(pg, pg.locator(f'button:has-text("{a}")').first, 0.12); pg.wait_for_timeout(250)
        tap(pg, pg.locator(f'button:has-text("{b2}")').first, 0.12); pg.wait_for_timeout(450)
    pg.wait_for_timeout(300)
    chk=pg.locator('button:has-text("Перевірити"):visible')
    if chk.count() and chk.first.is_enabled(): tap(pg, chk.first, 0.15)
    pg.wait_for_timeout(1600)
    return {'after': [x.inner_text()[:30] for x in pg.locator('button:visible').all()][:6]}

if __name__=='__main__':
    run(sys.argv[1], None, globals()[sys.argv[1]])
