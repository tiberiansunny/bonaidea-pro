import sys, subprocess
name=sys.argv[1]
CFG={
 'slova':dict(seg=[(0.6,2.4,1.8),(2.4,5.6,1.8),(5.6,8.0,2.0),(8.0,10.8,2.0)],
              kf=[(0,46),(0.85,46),(1.35,-168),(9,-168)]),
 'maister':dict(seg=[(0.2,1.0,1.4),(1.0,3.9,3.0),(3.9,8.8,1.8),(9.2,14.4,2.0)],
              kf=[(0,46),(1.45,46),(1.95,-215),(4.15,-215),(4.55,46),(6.15,46),(6.5,-330),(9,-330)]),
}[name]
XF=0.4; SW,SH,X=600,1169,340; M=70
D=sum((b-a)/s for a,b,s in CFG['seg'])
def yexpr(kf):
    e=str(kf[-1][1])
    for (t0,y0),(t1,y1) in reversed(list(zip(kf,kf[1:]))):
        if y0==y1: seg=f"{y0}"
        else:
            u=f"((t-{t0})/{t1-t0})"; seg=f"({y0}+({y1-y0})*(3*{u}*{u}-2*{u}*{u}*{u}))"
        e=f"if(lt(t,{t1}),{seg},{e})"
    return e
Y=yexpr(CFG['kf'])
fc=[]; parts=[]
for i,(a,b,s) in enumerate(CFG['seg']):
    fc.append(f"[0:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{s},fps=30[s{i}]"); parts.append(f"[s{i}]")
fc.append(f"{''.join(parts)}concat=n={len(CFG['seg'])}:v=1:a=0,scale={SW}:{SH}:flags=lanczos,format=rgba[cut]")
fc.append("[cut][1:v]alphamerge[ph]")
fc.append("[2:v]loop=-1:1,fps=30,format=rgba,trim=0:%.3f[bgl]" % D)
fc.append("[3:v]loop=-1:1,fps=30,format=rgba[shl]")
fc.append(f"[bgl][shl]overlay=x={X-M}:y='{Y}-{M}':eval=frame:shortest=1[b2]")
fc.append(f"[b2][ph]overlay=x={X}:y='{Y}':eval=frame:shortest=1,format=yuv420p,setpts=PTS-STARTPTS[comp]")
fc.append(f"[comp]split[c1][c2];[c1]trim={XF}:{D:.3f},setpts=PTS-STARTPTS[body];[c2]trim=0:{XF},setpts=PTS-STARTPTS[head]")
fc.append(f"[body][head]xfade=transition=fade:duration={XF}:offset={D-2*XF:.3f},format=yuv420p[out]")
out=f'/tmp/rec/edit/{name}.mp4'
subprocess.run(['ffmpeg','-v','error','-y','-i',f'/tmp/rec/out/{name}_raw.mp4','-loop','1','-i','/tmp/rec/edit/mask2.png','-i',f'/tmp/rec/edit/bg2_{name}.png','-loop','1','-i','/tmp/rec/edit/shadow2.png',
  '-filter_complex',';'.join(fc),'-map','[out]','-c:v','libx264','-preset','slow','-crf','24','-profile:v','high','-pix_fmt','yuv420p','-movflags','+faststart','-an',out],check=True)
subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-frames:v','1','-q:v','82','-c:v','libwebp',f'/tmp/rec/edit/{name}.webp'],check=True)
print(name,'dur',round(D-XF,2))
