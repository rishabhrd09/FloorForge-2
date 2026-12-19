"""Marble & Sky. The two arrangements use instrument synthesis from scripts/score_ivory_bungalow.py."""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io.wavfile import write

sr = 48000
import sys
version = sys.argv[1]
assert version in ('short','tour')
short = version == 'short'
seconds = 60 if short else 120
n = seconds * sr
tau = 2 * np.pi
rng = np.random.default_rng(307 if short else 409)
sin, exp = np.sin, np.exp
keys, low, percussion, space, echo = [np.zeros((n, 2), np.float32) for _ in range(5)]


def time(sec):
    return np.arange(int(sr * sec)) / sr


def pitch(m):
    return 440 * 2 ** ((m - 69) / 12)


def filt(y, freq, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=sr, output='sos'), y, axis=0)


def air(t, hz, hi):
    v = filt(rng.normal(size=t.shape), (hz, hi), 'bandpass')
    return v / (np.std(v) + 1e-8)


def put(bus, beat, y, level, pan=0, send=0, delay=0):
    start = round(beat * .5 * sr)
    size = min(len(y), n - start)
    if size <= 0:
        return
    # Short de-click at every release.
    y = y[:size] * level
    fade = min(900, size // 5)
    y[-fade:] *= np.linspace(1, 0, fade)
    zone = slice(start, start + size)
    for ch in (0, 1):
        a = y * np.sqrt(1 + (2 * ch - 1) * pan)
        bus[zone, ch] += a
        if send:
            space[zone, ch] += send * a
        if delay:
            echo[zone, ch] += delay * a


def hammer(b, m, lev, pan=0, length=1.0, bend=0):
    """Double courses with slightly different string tension, damped high partials."""
    t = time(1.95 * length)
    p = tau * pitch(m) * (t - .0006 * bend * (1 - exp(-34 * t)))
    y = np.zeros_like(t)
    for k, gain in enumerate([1, .48, .22, .12, .14, .06, .05, .025], 1):
        h = p * k * (1 + .00011 * (k*k - 1))
        a = rng.uniform(-.3, .3)
        y += gain * (.57 * sin(h + a) + .43 * sin(h * 1.0024 - a)) * exp(-t * (2.25 + k**1.6 * .53) / length)
    y += .082 * air(t, 700, 5400) * exp(-87*t)
    put(keys, b, y * (1 - exp(-640*t)), lev, pan, .28, .23)


def flute(b, m, beats, amp, start=0):
    t = time(beats * .5 + .13)
    # A slur into the pitch, slight air turbulence and delayed vibrato.
    drift = filt(rng.normal(size=t.shape), 10)
    semis = -start * exp(-31*t) + .103 * sin(tau*5.41*t) * (1-exp(-4*t)) + 1.55 * drift
    phase = tau / sr * np.cumsum(pitch(m) * 2**(semis / 12))
    env = (1-exp(-33*t)) * np.clip((t[-1] - t)/.14, 0, 1) ** 1.4
    y = (sin(phase) + .18 * sin(2*phase+.5) + .072 * sin(3*phase+.8) + .027 * sin(4*phase))
    y *= (.91 + .07 * sin(tau*5.41*t) + 1.2*drift)
    y += (.029 + .091*exp(-23*t)) * air(t, 1150, 5400)
    put(keys, b, y * env, amp, .135, .47, .18)


def bed(b, m, lev, pan):
    t = time(2.84)
    a = tau * pitch(m) * t
    for side in [-1, 1]:
        phase = a * (1 + side*.0025) + rng.uniform(0, tau) + .11 * sin(tau*.48*t)
        y = sin(phase) + .29*sin(2*phase) + .145*sin(3*phase) + .054*sin(5*phase)
        env = (1-exp(-5.6*t)) * np.clip((2.84-t)/1.03, 0, 1)**1.65
        put(keys, b, y*env, lev*.64, pan + .53*side, .32)
    p = sin(a + 1.28*exp(-6*t)*sin(2*a+.4))
    put(keys, b, p * exp(-1.97*t) * (1-exp(-164*t)), lev*1.5, pan, .24)


def bass(b, m, length, level):
    t = time(.5*length)
    p = tau * pitch(m) * (t + .00047 * (1-exp(-60*t)))
    y = np.tanh(1.25*sin(p) + .32*sin(2*p) + .16*sin(3*p)*exp(-3*t))
    env = (1-exp(-65*t)) * exp(-1.32*t) * np.clip((t[-1]-t)/.072, 0, 1)
    put(low, b, y*env, level)


def kick(b, level):
    t = time(.46)
    p = tau * (52.4*t + 2.52*(1-exp(-42*t)) + .312*(1-exp(-416*t)))
    y = np.tanh(1.6 * sin(p) + .15*sin(2*p)) + .12*air(t, 700, 4900)*exp(-340*t)
    put(percussion, b, y * (1-exp(-980*t)) * exp(-9.58*t), level)


def clap(b, level):
    t = time(.31)
    env = sum(exp(-np.maximum(0, t-u)*205) * (t>=u) for u in (0,.008,.014,.021))
    y = air(t, 840, 9800) * (.61*env + .34*exp(-19*t))
    y += air(t, 960, 1770) * .26 * exp(-27*t)
    y += .52*sin(tau*(177*t + .32*(1-exp(-140*t)))) * exp(-41*t)
    put(percussion, b, y, level, .035, .26)


def shaker(b, strength, pan, open_hat=False):
    t = time(.23 if open_hat else .09)
    y = air(t, 6150 if open_hat else 7480, 14200) * (1-exp(-750*t))
    put(percussion, b, y*exp(-(28 if open_hat else 73)*t), strength, pan, .13)


def hand(b, deep, amp):
    t = time(.45)
    f = pitch(38 if deep else 57)
    p = tau*(f*t + (.94 if deep else .42)*(1-exp(-43*t)) - (.89 if deep else .14)*(1-exp(-12*t)))
    y = sin(p) * exp(-10*t) + .5*sin(2.016*p) * exp(-19*t) + .38*sin(3.07*p) * exp(-22*t)
    y += .31*air(t, 740, 3100)*exp(-96*t)
    put(percussion, b, (1-exp(-980*t))*y, amp, -.24 if deep else .27, .21, .07)


def sweep(b, seconds, level, note):
    t = time(seconds)
    env = (t / seconds)**3.25
    y = .68*air(t, 580, 5300) + .32*air(t, 4600, 12000)
    y += .56*sin(tau*pitch(note)*t) + .26*sin(tau*pitch(note+12)*t)
    put(keys, b-seconds*2, y*env, level, -.21, .58)
    put(keys, b, y[::-1]*exp(-5*t), level*.63, .21, .62)


def rhodes(b, note, length, vol, pan):
    t=time(length)
    a = tau*pitch(note)*t
    fm = (1.7*exp(-8*t) + .28*exp(-t*1.4))*sin(2.005*a)
    y = .55*sin(a+fm)+.45*sin(.9987*a+fm+.18*sin(t*6))+.07*sin(4.98*a)*exp(-3*t)
    y += .06*air(t,500,3700)*exp(-98*t)
    env=(1-exp(-135*t))*exp(-3.85*t/length)*(1+.065*sin(30*t))
    put(keys,b,y*env,vol,pan,.43,.08)


def swell(b, notes, length, vol):
    t=time(length*.5+.65)
    env=np.clip(t/.77,0,1)**1.3*np.clip((t[-1]-t)/.9,0,1)**1.6
    for i,note in enumerate(notes):
        p = tau*pitch(note)*t
        for k in [-1,1]:
            phase=p*(1+k*.0028) + rng.random()*tau + .145*sin((24.9+i)*t+.7*k)
            sound=sin(phase)+.38*sin(phase*2)+.17*sin(phase*3)+.064*sin(phase*5)
            put(keys,b,env*sound,vol,.64*k,.36)


def knock(b, gain, pan):
    t=time(.21)
    tone=sum(sin(t*f*tau)*exp(-t*l)*a for f,l,a in [(526,47,.7),(829,57,.38),(1528,87,.21)])
    y = tone+.56*air(t,620,4700)*exp(-125*t)
    put(percussion,b,y*(1-exp(-2150*t)),gain,pan,.36,.081)


def slider(start, end, side):
    t=time(end-start)
    env=np.maximum(0,np.sin(np.pi*t/t[-1]))**.78
    grit=air(t,130,460)+.42*air(t,970,2800)+.11*air(t,4200,9400)
    y=(.93+.07*sin(61*t))*grit*env
    put(keys,start*2,y,.014,side*.42,.114)
    for off,v in [(start,.032),(end,.056)]:
        t=time(.19)
        y=(.83*sin(t*1172)*exp(-34*t)+.51*air(t,450,2400)*exp(-71*t))
        put(keys,off*2,y,v,side*.48,.18)


# A major. Downbeats are locked to the half-second picture grid.
chords={
 'A':(33,[52,56,59,61,64]),'D':(38,[50,57,61,64,66]),
 'F':(30,[52,56,57,61,64]),'E':(40,[52,56,59,61,66]),
 'B':(35,[50,54,57,61,66]),'C':(37,[52,56,59,64,68]),
 'S':(40,[50,54,57,59,64]),'R':(33,[52,57,59,61,64])
}
short_map='ADFE' 'DCBS' 'FEDA' 'DBFE' 'ADBE' 'FCAE' 'DBSE' 'AR'
long_map='ADFE' 'ADBS' 'FDEC' 'DBSE' 'ADFE' 'DCAE' 'BFDE' 'FEDA' 'DBSE' 'ADFE' 'DCBE' 'FCAE' 'DBFE' 'ADBS' 'DEAR'
form=short_map if short else long_map
assert len(form)*2==seconds
intensity=np.zeros(n,dtype=np.float32)
for i,ch in enumerate(form):
    b=4*i
    root,notes=chords[ch]
    energy=(
        [1,2,2,2,1,3,3,3,0,1,2,3,3,3,3,2,3,2,2,1,1,2,3,3,2,1,2,2,1,0][i] if short else
        [0,1,1,2, 2,2,1,1, 2,2,2,3, 3,3,2,1, 0,0,1,2, 2,2,1,0, 1,2,2,2, 2,2,2,3,
         3,2,2,1, 1,1,1,0, 0,1,1,2, 2,3,3,3, 3,2,2,2, 1,1,2,2, 1,1,0,0][i])
    intensity[i*2*sr:(i+1)*2*sr]=energy
    for k,m in enumerate(notes):
        # A rolled chord with a three-note pickup into the next bar.
        rhodes(b+.028*k,m,2.96,.098-.007*k,[-.25,.28,-.42,.16,.35][k])
    if energy<=1 or i%4 in (0,3) or i in range(len(form)-6,len(form)):
        swell(b,[notes[k] for k in (0,2,3,4)],4,.0185)
    if i==len(form)-1:
        bass(b,root,3.8,.193)
        continue
    if i%2==0:
        pattern=[(.54,3),(1.49,1),(1.77,2),(2.51,4),(3.25,3),(3.55,1)]
    else:
        pattern=[(.53,1),(1.26,3),(2.02,4),(2.76,2),(3.53,3)]
    for j,(d,k) in enumerate(pattern):
        if energy==0 and j%3!=0: continue
        if energy<2 and j%2: continue
        hammer(b+d,notes[k]+(12 if k==1 and i%4==2 else 0),.048 if j%2 else .060,(-1)**j*.57,1.23)
    if energy<2:
        bass(b,root,3.69,.236)
        if energy:
            kick(b,.34)
            hand(b+1.52,True,.115)
            knock(b+2.01,.076,.23)
            shaker(b+2.53,.04,-.22,True)
            shaker(b+3.54,.032,.38)
            hand(b+3.32,False,.077)
        continue
    for d,m,len_b,amp in [(0,root,1.36,.30),(1.53,root+12,.36,.133),(2,root,1.31,.248),(3.5,root,.47,.17)]:
        bass(b+d+.055,m,len_b,amp)
    for k in range(4):
        if k%2==0 or energy==3:
            kick(b+k,.477 if k%2==0 else .28)
        if k%2==1:
            knock(b+k,.136,.18)
            clap(b+k+.008,.077 if energy==3 else .048)
        shaker(b+k+.53,.042 if k%2 else .051,-.25,True)
        if k%2==0 or energy==3:
            shaker(b+k+.769,.032,.38)
    for d,deep,lev in [(.78,True,.148),(1.29,False,.098),(1.77,True,.078),(2.53,True,.11),(3.31,False,.081)]:
        hand(b+d,deep,lev)
    if i%4==3 or energy==3:
        hand(b+3.54,True,.114)
        hand(b+3.78,False,.085)

# The same rising figure returns over the terrace, with the flute an octave below.
motifs=[
 [(0,76),(1.27,73),(1.78,71),(2.52,73),(3.54,76),(4,78),(5.53,76),(6.27,73),(7,69)],
 [(0,73),(.76,76),(1.49,80),(2.52,78),(3.28,76),(4,71),(5.3,73),(6,76),(7.29,71)],
 [(0,78),(.52,76),(1.51,73),(2.29,69),(3.5,71),(4,73),(5.75,69),(6.51,68)],
 [(0,71),(1.51,73),(2.27,76),(3,78),(4.51,76),(5.53,71),(6.3,68),(7,64)]
]
calls=[(0,0),(8,1),(22,2),(26,3),(40,0),(48,2),(62,3),(71,0),(86,2),(94,1),(104,0)] if short else [
 (0,0),(8,1),(20,0),(32,1),(42,2),(54,3),(73,0),(81,1),(96,2),(110,3),(122,0),(130,1),
 (148,2),(161,0),(179,3),(188,1),(204,0),(212,2),(222,3)]
for b,idx in calls:
    for j,(d,m) in enumerate(motifs[idx]):
        if short and b==22 and d>=4:continue
        v=(.149 if short else .125)*[1,.64,.71,.92,.68,.93,.7,.74,.6][j]
        hammer(b+d,m,v,(-1)**j*.124,1.37,j%3==0)
        if j in (0,3,5):rhodes(b+d+.015,m-12,1.3,.073,.17)
answers=[12,32,54,78,99,112] if short else [12,26,46,62,69,88,101,114,136,153,168,193,200,218,231]
for idx,b in enumerate(answers):
    phrase=[(0,64,1.38,.66),(1.58,68,.77,.2),(2.5,69,1.43,1.27),(4.01,73,1.78,1.8),(6,71,.69,-.55),(6.82,69,1.0,.62)]
    if idx%2:phrase=[(0,73,1.53,1.6),(1.62,71,.69,-.51),(2.48,69,1.35,.9),(4,66,1.33,.2),(5.5,64,2.32,1.1)]
    for d,m,L,bend in phrase:
        if b+d>=seconds*2-4: continue
        flute(b+d,m,L,.080 if short else .087,bend)
for i,m in enumerate([57,64,69,71,73,76,81]):
    hammer(seconds*2-4.57+.197*i,m,.113 if i<6 else .073,-.47+i*.149,2.32)

landings=([3,5.5,10.5,13,17.5,21.5,25,27.5,31,33,36.5,41,43,48,53,54.5,57] if short else
 [5,9,13,18,22.5,28,33,36,42,48,53,57,61,65,70,74,82,86,90,94,99,106.5,109,113,116])
for i,sec in enumerate(landings):
    strong=sec in ([3,13,21.5,33,43,53,57] if short else [9,22.5,42,65,90,106.5,116])
    sweep(sec*2,1.23 if strong else .66,.023 if strong else .011,76 if i%2 else 69)
for start,end,direction in ([(3,4.45,-1),(13.1,14.74,1),(18.34,20.8,-1),(39.36,40.66,1),(50.28,52.49,-1)] if short else
   [(9,11.32,-1),(28.15,30.9,1),(37.26,40.95,-1),(82.72,85.32,1),(102.5,105.9,-1)]):
    slider(start,end,direction)
# Soft outdoor sound bed, most audible when the two sets of glass doors clear.
for start,end in ([(0,9),(19,25),(40,43),(51,60)] if short else [(0,20),(39,48),(85,90),(104,120)]):
    t=time(end-start)
    env=np.minimum(1,t/1.19)*np.minimum(1,(t[-1]-t)/1.26)
    for pan in (-.74,.74):
        rustle=air(t,700,5600)*(.61+.22*sin(1.83*t+pan))+.6*air(t,220,1200)
        put(keys,start*2,env*rustle,.0072,pan)
    for j,hz in enumerate([2160,2840,2470]):
        t=time(.14+.024*j)
        f=hz*(1+.135*sin(21*t+j)+.022*sin(t*79))
        y=sin(tau*np.cumsum(f)/sr)*np.sin(np.pi*t/t[-1])**1.8
        put(keys,start*2+2.39+j*.46,y,.013,-.55 if start<20 else .5,.44)

# Dotted eighth echoes, diffuse early reflections and a gentle sidechain.
ping=filt(echo,[440,5700],'bandpass')
for i in range(1,4):
    delay=round(sr*.375*i)
    keys[delay:]+=ping[:-delay,::-1 if i%2 else 1]*(.445**(i-1))
t=time(2.46)
for ch in (0,1):
    ir=air(t,210,6500)*exp(-2.96*t)*np.clip((t-.025)/.066,0,1)
    ir/=np.linalg.norm(ir)
    for j,gain in enumerate([.29,.23,.155,.125]):
        ir[round((.024+j*.019+ch*(.006 if j%2 else -.004))*sr)]+=gain
    keys[:,ch]+=signal.fftconvolve(.84*space[:,ch]+.16*space[:,1-ch],ir)[:n]
t=time(seconds)
duck=(1-(.052+.082*intensity)*exp(-13*(t%.5)))[:,None]
mix=filt(keys,88,'highpass')*duck+low*duck+percussion
mix=filt(mix,28,'highpass')
mix*= (np.minimum(1,t/.005)*np.clip((seconds-t)/(.58 if short else 1.03),0,1)**1.56)[:,None]
mix+=.43*filt(mix,1750,'highpass',1)-.14*filt(mix,175,'lowpass',1)
mix=np.tanh(1.57*mix)
assert np.isfinite(mix).all() and np.std(mix) > .005
mix*=.823/np.max(np.abs(mix))
out=Path('tmp/aurelia')
out.mkdir(exist_ok=True,parents=True)
write(out/(version+'.wav'),sr,np.int16(mix*32767))
print(version, 'RMS dBFS per 2 seconds',np.around(10*np.log10(np.mean(mix.reshape(seconds//2,-1)**2,axis=1)),1))
