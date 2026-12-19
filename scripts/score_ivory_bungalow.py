"""The verandah. Original 30-bar score using the string, flute and drum synths from score_tirumala_12."""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io.wavfile import write

sr = 48000
n = 60 * sr
tau = 2 * np.pi
rng = np.random.default_rng(41192)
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


# Pentatonic hook in D. Short, open chord voicings keep the hammered melody in front.
harmony = {
    'G':(31,[50,54,57,59,62]),'A':(33,[49,52,57,59,64]),
    'D':(38,[50,54,57,64,66]),'B':(35,[50,54,59,61,66]),
    'F':(42,[49,52,57,61,64]),'E':(40,[50,55,59,62,66]),
    'S':(33,[50,52,57,62,64])
}
changes = 'DGBA' 'GFBA' 'DGES' 'GBDA' 'GFBF' 'EGBA' 'DGES' 'GD'
assert len(changes)==30
for bar,chord in enumerate(changes):
    root,notes=harmony[chord]
    b=4*bar
    open_space=bar in (0,3,7,12,13,14,18,19,28,29)
    for i,m in enumerate(notes):
        bed(b+.038*i,m,[.064,.054,.053,.047,.043][i],[-.26,.28,-.31,.4,-.2][i])
    arpeggio=[(0,0),(.545,3),(1.49,2),(2,4),(2.53,3),(3.25,1),(3.73,2)]
    for off,i in arpeggio:
        if open_space and i in [1,3]:continue
        hammer(b+off,notes[i],.083 if i==0 else .053,(-1)**i*.6,.93)
    if open_space:
        bass(b,root,3.5,.265)
        if bar in [0,7,12,18,28]:
            kick(b,.44)
        if bar not in [0,28,29]:
            for d,deep in [(1.51,True),(2.74,False),(3.51,True)]:
                hand(b+d,deep,.108 if deep else .072)
            shaker(b+2.52,.045,.58,True)
        continue
    for d,L,m,v in [(.1,1.2,root,.29),(1.51,.39,root+12,.16),(2.06,1.08,root,.27),(3.29,.44,root,.23)]:
        bass(b+d,m,L,v)
    for i in range(4):
        if i in (0,2) or bar>=20 and bar<27:
            kick(b+i,.57 if not i%2 else .37)
        if i in (1,3):
            clap(b+i+.008,.13)
        shaker(b+i+.546,.058,-.21,True)
        if i in [0,2]: shaker(b+i+.278,.027,.55)
        shaker(b+i+.78,.032,-.4)
    for d,deep,vel in [(.74,True,.18),(1.29,False,.125),(1.76,True,.094),(2.52,True,.16),(3.29,False,.118)]:
        hand(b+d,deep,vel)
    if bar%4==3 or bar in [6,11,15,20,25,27]:
        hand(b+3.535,True,.15)
        hand(b+3.77,False,.103)

# A call on santoor-like double courses with a flute answer on the garden shots.
A=[(0,78,1),(.54,81,.76),(1.25,78,.85),(1.75,76,.76),(2.51,74,.91),
   (3.26,69,.73),(4,71,.89),(5.29,74,.81),(6.05,76,.83),(7.29,69,.69)]
B=[(0,74,.94),(.77,78,.83),(1.5,81,.92),(2.55,83,.84),(3.28,81,.72),
   (4,76,1),(5.5,74,.89),(6.23,71,.82),(7,69,.69)]
C=[(0,83,.9),(.54,81,.73),(1.52,78,.91),(2.48,74,.83),(3.54,71,.65),
   (4,69,.9),(5.27,71,.72),(6.3,74,.68),(7.45,76,.62)]
for beat,phrase in [(0,A),(8,B),(22,A),(30,C),(38,B),(62,C),(80,B),(88,A),(96,C),(104,B)]:
    for j,(off,note,vel) in enumerate(phrase):
        hammer(beat+off,note,vel*.176,.095 if j%2 else -.165,1.25,j%3==0)
        if vel>=.88: hammer(beat+off+.01,note-12,vel*.093,.33,1.1)
for start in [16,48,56,70,112]:
    phrase=[(0,69,1.1,.9),(1.29,71,.6,1),(2,74,1.29,2),(3.5,76,.47,.6),
            (4,78,1.4,1.65),(5.55,76,.65,-.8),(6.29,74,1.45,1.2)]
    for d,m,l,bend in phrase:
        if (start in (16,56) and d>=5.5) or (start==112 and d>=3.5):continue
        flute(start+d,m,l,.111,bend)
    for off,note in [(0,81),(1.77,78),(3.53,74),(5,76)]:
        hammer(start+off,note,.094,-.24,1.15)
for off,note in enumerate([66,69,71,74,76,78,81]):
    hammer(77+off*.4,note,.105,.37-off*.12,.9)
for d,m in [(0,62),(.17,69),(.32,74),(.535,78),(.99,81),(1.04,86)]:
    hammer(115+d,m,.138 if m<86 else .077,-.24+d*.61,1.9)
for b,d,gain,m in [(5,.57,.018,78),(9,.64,.018,74),(16,1.1,.03,69),(22,1.27,.036,78),
                   (27,.69,.019,81),(34,.62,.023,74),(42,.92,.023,81),(49,1.2,.027,74),
                   (53,.91,.017,74),(62,1.02,.028,74),(70,.9,.021,69),(82,.91,.028,78),
                   (89,.86,.022,74),(104,1.12,.033,78),(112,.93,.03,76),(115,1.32,.035,74)]:
    sweep(b,d,gain,m)

# Quiet birds and leaf rustle recorded procedurally for the exterior passages.
for beat,length in [(0,7.92),(49,6.32),(104,6.71)]:
    t=time(length)
    window=np.clip(t/.36,0,1)*np.clip((length-t)/.81,0,1)
    for pan in [-.65,.65]:
        leaves=air(t,850,4200)*(.63+.27*sin(2.16*t+pan))+.6*air(t,190,1350)
        put(keys,beat,window*leaves,.0068,pan)
for beat,p in [(2.97,-.4),(11.34,.52),(50.2,.31),(54.45,-.4),(106.6,-.43)]:
    for j,hz in enumerate([2270,2740,2380]):
        t=time(.145+.037*j)
        f=hz*(1+.16*sin(22*t+j)+.055*sin(70*t))
        y=sin(tau*np.cumsum(f)/sr)*np.sin(np.pi*t/t[-1])**2
        put(keys,beat+j*.37,y,.011,p,.39)
# Diffuse stereo tail, dotted-eighth crossfeed and a modest pulse on the backing.
outdir = Path('tmp/ivory-tour')
outdir.mkdir(exist_ok=True, parents=True)
ping = filt(echo, [360, 5600], 'bandpass')
for i in range(1,4):
    delay = round(sr*.375*i)
    keys[delay:] += ping[:-delay, ::-1 if i%2 else 1] * (.48**(i-1))
t = time(2.1)
for channel in [0,1]:
    ir = air(t, 220, 6500) * exp(-3.4*t) * np.clip((t-.025)/.06,0,1)
    ir /= np.linalg.norm(ir)
    for j, v in enumerate([.34,.24,.17,.11]):
        ir[round((.026+j*.017+channel*(.006 if j%2 else -.004))*sr)] += v
    src = .82*space[:, channel]+.18*space[:, 1-channel]
    keys[:, channel] += signal.fftconvolve(src, ir)[:n]

t = time(60)
pulse = np.where(((t>2)&(t<24))|((t>30)&(t<36))|((t>40)&(t<57)), .29,.052)
duck = (1 - pulse*exp(-15*(t%.5)))[:,None]
mix = filt(keys, 94, 'highpass')*duck + low*duck + percussion
mix = filt(mix, 29, 'highpass')
mix *= (np.minimum(1,t/.003)*np.clip((60-t)/.54, 0, 1)**1.4)[:,None]
mix += .66*filt(mix, 1500, 'highpass', 1) - .18*filt(mix, 169, 'lowpass', 1)
mix = np.tanh(1.26 * mix)
mix *= .847 / np.max(np.abs(mix))
write(outdir/'score.wav', sr, np.int16(mix * 32767))
print('RMS dBFS per 2 seconds:', np.around(10*np.log10(np.mean(mix.reshape(30,-1)**2,axis=1)),1))
