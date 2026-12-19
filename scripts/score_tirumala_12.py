"""Original 30-bar instrumental for the Tirumala 12 tour. Run from the project root."""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io.wavfile import write

sr = 48000
n = 60 * sr
tau = 2 * np.pi
rng = np.random.default_rng(12040)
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
        y += gain * (.57 * sin(h + a) + .43 * sin(h * 1.0031 - a)) * exp(-t * (2.25 + k**1.6 * .53) / length)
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
    f = pitch(45 if deep else 57)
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


# Dmaj9, E6sus, F#m9, Aadd9/C# and a contrasting middle section.
harmony = {
    'D': (38, [50, 57, 61, 64, 66]), 'E': (40, [52, 59, 61, 66, 68]),
    'F': (42, [49, 57, 61, 64, 68]), 'C': (37, [52, 57, 59, 64, 69]),
    'B': (35, [50, 54, 57, 61, 66]), 'A': (33, [52, 57, 59, 61, 64]),
    'S': (40, [50, 57, 59, 64, 66]),
}
bars = 'DEFC' 'DEFC' 'DBFE' 'DC' 'BCAE' 'DE' 'FCDE' 'FCDE' 'DA'
assert len(bars)==30
for i, chord in enumerate(bars):
    b = 4*i
    root, tones = harmony[chord]
    quiet = i in [0,1,14,15,16,17,28,29]
    for j, note in enumerate(tones):
        bed(b+j*.026, note, [.055,.046,.043,.038,.032][j], [-.13,.22,-.31,.32,-.22][j])
    for off, k in [(0,1),(.75,2),(1.5,3),(2.5,2),(3.25,4)]:
        if quiet and off in (.75,2.5):
            continue
        hammer(b+off+.012, tones[k], .079 if off==0 else .052, (-1)**k * .55,.79)
    if i == 29:
        bass(b, root, 3.5, .22)
        continue
    if quiet:
        bass(b, root, 2.79, .22)
        if i in (0,14,28):
            kick(b,.41)
        if i in (1,16,17):
            hand(b+1.5,True,.13)
            hand(b+2.75,False,.093)
            shaker(b+3.48,.04,-.4,True)
        continue
    for off, length, mid, vel in [(.16,1.22,root,.29),(1.51,.49,root,.24),(2.31,.61,root,.26),(3.5,.48,root+12,.144)]:
        bass(b+off,mid,length,vel)
    for j in range(4):
        if j==3 and i in [5,9,13,18,25,27]:
            continue
        kick(b+j,.635 if j==0 else .53)
        if j%2:
            clap(b+j+.003,.14)
        shaker(b+j+.502,.069,-.17,True)
        shaker(b+j+.268,.031,.49)
        if (i+j)%3:
            shaker(b+j+.77,.026,-.52)
    for off, deep, lev in [(.752,True,.137),(1.264,False,.082),(2.51,True,.105),(3.258,False,.097)]:
        if i%2==1 and off<1:
            continue
        hand(b+off,deep,lev)
    if i in [5,9,13,18,25,27]:
        for off, deep, lev in [(3.008,True,.18),(3.505,False,.097),(3.751,False,.114)]:
            hand(b+off,deep,lev)

# The lead answers itself with a shorter pickup every other bar.
question = [(0,78,1.),(.77,76,.68),(1.54,73,.85),(2.49,71,.75),(2.76,73,.58),
            (3.53,69,.77),(4.53,71,.93),(5.26,73,.65),(6.,76,.93),(7.5,73,.73)]
answer = [(0,78,1.),(.78,76,.76),(1.56,73,.91),(2.5,81,.84),(3.51,78,.63),
          (4.03,76,.89),(4.78,73,.68),(5.52,71,.85),(6.26,69,.8)]
for b, phrase in [(0,question),(8,answer),(16,question),(32,answer),(48,question),
                  (72,question),(88,answer),(96,question),(104,answer)]:
    for k,(off, note, lev) in enumerate(phrase):
        hammer(b+off, note, .163*lev, -.22 if k%3 else .16, 1.16, k%3==0)
        if lev>.82:
            hammer(b+off+.018, note-12, .078*lev, .37, .97)
for start, size in [(24,.93),(40,1),(56,.82),(80,1),(112,.89)]:
    for off, note, hold, glide in [(0,73,1.21,2),(1.3,76,.65,1),(2,78,1.27,2),(3.5,76,.48,-.4),
                                    (4,73,.76,-.72),(4.76,71,.68,.5),(5.5,69,1.7,1.1)]:
        if start==112 and off>=3.5:
            continue
        flute(start+off,note,hold,.122*size,glide)
    for off, note in [(1.5,69),(3.25,73),(5.5,76),(7.5,71)]:
        if start!=112:
            hammer(start+off, note, .096, -.32)
for off,note,hold in [(0,71,1.6),(1.75,73,.6),(2.5,69,1.38),(4,68,1.35),(5.5,66,1.79)]:
    flute(64+off,note,hold,.109,1.12)
for j, note in enumerate([69,73,76,81,85]):
    hammer(115.02+[0,.15,.32,.98,1.05][j],note,[.12,.12,.16,.156,.068][j],(j-2)*.22,1.65)
for b, d, gain, note in [(5,.54,.021,76),(8,1.12,.034,73),(14,.78,.018,76),(22,1.28,.031,78),
                         (32,.93,.022,73),(39,.64,.023,76),(48,.82,.018,78),(56,1.16,.025,73),
                         (72,1.28,.028,76),(76,.93,.027,78),(92,.86,.019,73),(96,1.05,.029,76),
                         (105,.88,.023,73),(112,1.39,.022,73),(115,.78,.027,76)]:
    sweep(b, d, gain, note)

# Diffuse stereo tail, dotted-eighth crossfeed and a modest pulse on the backing.
outdir = Path('tmp/t12-film')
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
pulse = np.where(((t>4)&(t<28))|((t>36)&(t<56)), .29,.052)
duck = (1 - pulse*exp(-15*(t%.5)))[:,None]
mix = filt(keys, 94, 'highpass')*duck + low*duck + percussion
mix = filt(mix, 29, 'highpass')
mix *= (np.minimum(1,t/.007)*np.clip((60-t)/.54, 0, 1)**1.4)[:,None]
mix += .66*filt(mix, 1500, 'highpass', 1) - .18*filt(mix, 169, 'lowpass', 1)
mix = np.tanh(1.26 * mix)
mix *= .847 / np.max(np.abs(mix))
write(outdir/'score.wav', sr, np.int16(mix * 32767))
print('RMS dBFS per 2 seconds:', np.around(10*np.log10(np.mean(mix.reshape(30,-1)**2,axis=1)),1))
