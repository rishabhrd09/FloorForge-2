"""The Light We Leave On. Original piano & string score for the two Villa Tirumala films.
Requires this Mac's installed Logic Steinway and GarageBand String Ensemble instruments.
Only the mixed score is exported. Timing is in 4/4 at 80 bpm.
"""
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy.io import wavfile
from scipy import signal
import struct, subprocess, sys, warnings

short = sys.argv[1]=='short'
assert sys.argv[1] in ('short','tour')
sr,beat=48000,.75
seconds=60 if short else 120
N=seconds*sr
out=Path('tmp/villa-tirumala')
out.mkdir(exist_ok=True,parents=True)
gen=np.random.default_rng(7651 if short else 9653)
library=Path('/Library/Application Support')
logic=library/'Logic'
gb=library/'GarageBand/Instrument Library/Sampler/Sampler Files/String Ensemble'
hall=Path('/Library/Audio/Impulse Responses/Apple/01 Large Spaces/02 Halls/03.9s Prince Hall One-OST.SDIR')
bank=(logic/'Sampler Instruments/01 Acoustic Pianos/Steinway Piano 2.exs').read_bytes()
grand=np.memmap(logic/'EXS Factory Samples/01 Acoustic Pianos/Steinway Piano_consolidated.caf',dtype='>i2',mode='r',offset=4096).reshape(-1,2)
layers=[{} for _ in range(4)]
offset=84+int.from_bytes(bank[4:8],'little')
for i in range(120):
    assert bank[offset+20:offset+24]==b'Zone'
    root=bank[offset+85]
    layers[i//30][root]=struct.unpack_from('<II',bank,offset+96)
    offset+=84+int.from_bytes(bank[offset+4:offset+8],'little')

def filt(a,f,shape='lowpass',order=2):
    return signal.sosfilt(signal.butter(order,f,shape,fs=sr,output='sos'),a,axis=0).astype('f')

def line(d):
    return np.arange(round(d*sr))/sr

def tune(wav,rate,interval,limit=5.9):
    speed=rate/sr*2**(interval/12)
    x=np.arange(min(int(limit*sr),int((len(wav)-1)/speed)))*speed
    index=x.astype(np.int32)
    if wav.ndim==1:wav=wav[:,None]
    data=wav[:index[-1]+2].astype('f')
    return (data[index]+(x-index)[:,None]*(data[index+1]-data[index])).astype('f')

@lru_cache(maxsize=96)
def note(m,layer):
    zones=layers[layer]
    root=min(zones,key=lambda k:abs(k-m))
    a,b=zones[root]
    y=tune(grand[a:b],44100,m-root)
    # Retain the hammer, with a gentler top on the soft strokes.
    y=filt(y,[3550,4780,6400,8100][layer])
    return y/np.std(y[:round(.28*sr)])

string_files={40:'05n7',43:'08n7',45:'10n7',48:'13n7',51:'16n7',54:'19n7',57:'22n7',60:'25n7',63:'28n7',66:'31n7',70:'35n7',73:'19m2',79:'25m2',82:'28m2',85:'31m2'}
@lru_cache(maxsize=45)
def bowed(m):
    root=min(string_files,key=lambda k:abs(k-m))
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',wavfile.WavFileWarning)
        rate,x=wavfile.read(next(gb.glob(string_files[root]+'*.wav')))
    y=tune(x,rate,m-root)
    y=filt(y,5150 if m>55 else 4000)
    return y/np.std(y[int(.53*sr):int(1.68*sr)])

piano,strings,pulse,air=[np.zeros((N,2),'f') for _ in range(4)]
def mix(bus,pos,wave,gain,pan=0):
    idx=round(pos*sr)
    if idx<0:wave=wave[-idx:];idx=0
    end=min(N,idx+len(wave))
    if end<=idx:return
    if wave.ndim==1:wave=wave[:,None]
    bus[idx:end]+=wave[:end-idx]*np.array([np.sqrt(1-pan),np.sqrt(1+pan)],'f')*gain

def play(b,m,d,v,role='lead'):
    layer=0 if v<.56 else 1 if v<.84 else 2 if v<1.07 else 3
    y=note(m,layer)
    d*=beat
    n=min(round((d+.57)*sr),len(y))
    t=np.arange(n)/sr
    env=np.minimum(1,t/.0025)*np.minimum(1,(t[-1]-t)/.32)**1.4*np.exp(-np.maximum(0,t-d)*6.5)
    # Small variations in attack timing, register and velocity for each hand.
    pan=float(np.clip((m-60)*.009,-.25,.25))
    amount=[.131,.098,.147][['lead','left','root'].index(role)]
    mix(piano,b*beat+gen.normal(.003,.009),y[:n]*env[:,None],amount*v*gen.uniform(.954,1.04),pan)

def bow(b,m,d,v,pan=0,rise=.55):
    y=bowed(m)
    total=min(int((d*beat+.47)*sr),len(y))
    t=np.arange(total)/sr
    env=np.sin(np.pi*.5*np.minimum(1,t/rise))**1.4
    env*=np.sin(np.pi*.5*np.minimum(1,(t[-1]-t)/.67))**2
    env*=(.77+.23*np.sin(np.pi*t/t[-1])+.04*np.sin(t*6))
    mix(strings,b*beat-.16+gen.uniform(-.07,.065),y[:total]*env[:,None],v*.061,pan)

def hiss(t,lo,hi):
    a=filt(gen.normal(size=len(t)),[lo,hi],'bandpass')
    return a/(np.std(a)+1e-10)

def heart(b,v,deep=True):
    # Felt mallet on a low drum, with a quiet second tap.
    t=line(.94)
    y=np.sin(2*np.pi*((48 if deep else 63)*t+1.2*(1-np.exp(-51*t))))
    y+=.26*np.sin(2*np.pi*103*t)*np.exp(-9*t)+.26*hiss(t,70,430)*np.exp(-11*t)
    mix(pulse,b*beat,y*(1-np.exp(-150*t))*np.exp(-6.85*t),v*.18)

def glass(start,end,pan):
    t=line(end-start)
    shape=np.sin(np.pi*t/(end-start))**1.1
    brush=(.81*hiss(t,115,390)+.32*hiss(t,570,1940)+.12*hiss(t,3200,8700))
    mix(air,start,brush*shape*(1+.058*np.sin(47*t)),.0086,pan)
    t=line(.24)
    y=(np.sin(2*np.pi*146*t)+.57*hiss(t,490,3400))*np.exp(-37*t)
    mix(air,end,y,.028,pan)

def lift(sec,strength):
    t=line(2.78)
    shape=np.where(t<1.85,(t/1.85)**3.6,np.exp(-5*(t-1.85)))
    for pan in [-.65,.65]:
        y=hiss(t,420,3100)+.36*hiss(t,5300,12300)
        mix(air,sec-1.85,shape*y,.0054*strength,pan)
    # A reversed high piano note into the opening.
    rev=note(81,0)[:int(1.59*sr)][::-1]
    ramp=np.linspace(0,1,len(rev))
    mix(air,sec-1.59,rev*(ramp**1.1*np.minimum(1,(1-ramp)*24))[:,None],.064*strength,.16)

# Open voicings let the piano's upper line ring through the ensemble.
# Each measure has a bass, broken chord, divisi parts and a right-hand phrase.
D=(38,[45,52,54,57,62],[50,57,66])
C=(37,[45,52,57,59,64],[52,57,61])
B=(35,[42,50,54,59,62],[50,54,62])
G=(31,[43,50,54,59,62],[43,55,62])
F=(30,[42,50,54,57,62],[45,54,62])
E=(40,[47,52,55,59,62],[47,55,64])
A=(33,[45,52,57,61,64],[52,57,61])
S=(33,[45,52,55,59,62],[50,55,59])
# Name, piano intensity, bowed dynamics, melodic degrees as MIDI notes, solo string line.
a=[
 (D,.82,.19,[74,78,76,69],[]),
 (C,.64,.29,[73,71,69],[]),
 (B,.76,.38,[66,69,74,73],[]),
 (G,.7,.52,[71,69,66],[59,62])]
b=[
 (F,.71,.46,[69,74,76],[57,62]),
 (E,.61,.39,[71,67,66],[55,59]),
 (S,.72,.49,[64,69,71,74],[62,59]),
 (A,.55,.21,[73,69],[61])]
c=[
 (G,.89,.78,[79,78,74,71],[71,69]),
 (D,.78,.66,[69,74,78],[66,69]),
 (C,.8,.76,[76,81,78,76],[64,61]),
 (B,.76,.68,[78,76,74],[62,66])]
d=[
 (G,.74,.52,[71,74,76],[67,69]),
 (F,.6,.44,[69,66],[66]),
 (E,.74,.61,[67,71,74,76],[64,67]),
 (A,.58,.32,[73,69],[64,61])]
e=[
 (B,.58,.2,[66,69,74],[]),
 (G,.64,.36,[71,74,78],[62]),
 (F,.74,.5,[76,74,69],[57,62]),
 (A,.78,.58,[73,76,81,76],[61,64])]
# More room for the piano as the camera passes the bed. The strings open out onto the verandah.
if short:
    score=a+[(F,.59,.24,[69,66,62],[]),(E,.52,.12,[67,71,69],[]),(A,.65,.38,[64,69,73,76],[61,64])]+c+d+[
     (B,.81,.7,[74,78,76,69],[66,62]),(G,.85,.84,[71,74,79],[67,71]),
     (A,.85,.86,[76,81,76,73],[69,73]),(G,.84,.8,[79,78,74,71],[74,71]),(D,.72,.35,[74],[])]
else:
    score=a+b+[
      (G,.7,.3,[71,74,69],[]),(F,.55,.12,[66,62],[]),
      (D,.49,0,[69,74,73],[]),(E,.48,.09,[71,67,64],[]),
      (B,.56,.17,[66,69,74],[]),(A,.68,.49,[73,76,81,76],[61,64])
    ]+c+d+e+[
      (D,.75,.6,[78,76,74],[69,66]),(G,.62,.31,[71,69,66],[62]),
      (E,.51,.14,[67,71,69],[]),(A,.6,.32,[64,69,73],[61,64]),
      (D,.73,.58,[74,78,76,69],[66,62]),(B,.73,.72,[74,73,71],[62,66])
    ]+d[:3]+[
      (A,.86,.84,[73,76,81,76],[69,73]),(G,.93,.97,[79,78,74,71],[74,71]),
      (A,.83,.78,[76,73,69],[73,69]),(G,.64,.47,[71,69,66],[67,62]),(D,.71,.28,[74],[])]
assert len(score)*3==seconds,len(score)
for i,(ch,level,vel,melody,counter) in enumerate(score):
    root,arp,divisi=ch
    b0=i*4
    final=(i==len(score)-1)
    play(b0,root,3.94,level*.87,'root')
    if final:
        for t0,m,g in [(.07,45,.55),(.19,54,.46),(.29,57,.45),(.38,64,.36),(.62,74,.75),(.96,81,.34)]:
            play(b0+t0,m,3.5-t0,g,'left' if m<60 else 'lead')
    else:
        patterns=[
           [(.49,0),(.99,1),(1.54,2),(2.05,3),(2.51,2),(3,4),(3.51,3)],
           [(.46,0),(.93,1),(1.5,3),(2,2),(2.49,1),(3.03,3),(3.5,2)],
           [(.52,0),(1.02,1),(1.53,2),(2,4),(2.54,3),(3.04,2),(3.52,1)]]
        for j,(off,k) in enumerate(patterns[i%3]):
            if vel<.26 and j in [2,4,6]:continue
            if vel<.49 and j in [4]:continue
            play(b0+off,arp[k],min(4.04-off,2.46),level*[.75,.58,.47,.65,.42,.53,.43][j],'left')
        # Slightly displaced melodic attacks and overlapping releases under the pedal.
        rhythm={4:[.043,1.42,2.04,3.02],3:[.048,1.57,2.75],2:[.052,2.44]}[len(melody)]
        if i%3==2 and len(melody)==4:rhythm=[.049,.82,1.55,3.08]
        if i%4==1 and len(melody)==3:rhythm=[.08,2.02,3.44]
        for j,(on,m) in enumerate(zip(rhythm,melody)):
            gain=level*[1.13,.88,.96,.81][j]
            play(b0+on,m,min(2.37,4.16-on),gain)
            if vel>.66 and j in [0,2]:play(b0+on+.028,m-12,1.62,.45*gain,'left')
        if vel>.48 and i%2==0:
            for j in range(3):play(b0+3.03+j*.321,arp[1+j]+12,1.04-j*.27,.34*level)
    if vel:
        for j,m in enumerate(divisi):
            bow(b0,m,3.98,vel*[.83,.71,.64][j],[-.32,.38,-.22][j],.69 if vel<.45 else .55)
        if vel>=.45:bow(b0,root+12,3.95,vel*.72,.04,.73)
        for j,m in enumerate(counter):
            bow(b0+4*j/len(counter),m,4/len(counter),vel*.92,[.225,-.12][j],.47)
    if vel>.46:
        heart(b0,vel*.91)
        heart(b0+2,vel*.68)
        if vel>.67:
            heart(b0+1.52,vel*.41,False)
            heart(b0+3.53,vel*.46,False)
            for off in [.04,1.55,2.06,3.56]:
                bow(b0+off,root+12,.37,.28*vel,-.3,.11)
    if vel>.65 and not final:
        # High harmonics echo the last pitch, set well back in the hall.
        play(b0+2.06,melody[-1]+12,2.06,.205*level)

for sec,gain in ([(3,.58),(10.5,.68),(16.5,.44),(22.1,1.26),(26,.55),(35.5,.84),(42,.4),(46,.75),(54.1,1.1),(57,.52)] if short else
  [(8,.55),(18.4,.64),(25,.47),(31,.33),(41.6,1.17),(48,.62),(57,.45),(67.6,.9),(75,.42),(82.5,.61),(90,.52),(96,.62),(108,1.25),(114,.5)]):
    lift(sec,gain)
for action in ([(3.04,4.62,-.32),(13.62,15.3,.45),(20.16,22.18,-.57),(42.21,43.48,.36),(52.05,53.75,-.32)] if short else
 [(8.06,10.6,-.32),(27.2,30,.45),(38.245,41.395,-.57),(84.45,87.33,.36),(104.79,107.85,-.32)]):
    glass(*action)
for start,end in ([(0,7.5),(21,26),(43,46),(53,60)] if short else [(0,16),(40,48),(81,93),(106,120)]):
    t=line(end-start)
    for pan in [-.74,.74]:
        noise=hiss(t,380,2000)*(.76+.19*np.sin(2*t+pan))+.34*hiss(t,1900,6100)
        mix(air,start,noise*np.minimum(1,t)*np.minimum(1,t[-1]-t),.0029,pan)
    if end==seconds:continue
    for k,hz in enumerate([2390,2740,2290]):
        t=line(.149+.014*k)
        freq=hz*(1+.13*np.sin(25*t+k)+.024*np.cos(t*69))
        y=np.sin(2*np.pi*np.cumsum(freq)/sr)*np.sin(np.pi*t/t[-1])**2
        mix(air,start+1.35+k*.26,y,.009,(-1)**int(start)*.58)
# Natural hall on a parallel bus. Keep the bass and the glass movement close.
ir=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(hall),'-ar',str(sr),'-f','f32le','pipe:1']),'<f4').reshape(-1,2).copy()
ir=filt(filt(ir,160,'highpass'),7300)
ir/=np.linalg.norm(ir,axis=0)
piano=filt(piano,37,'highpass')
strings=filt(strings,61,'highpass')
master=piano+strings+pulse+air
for i in (0,1):
    send=.69*piano[:,i]+.31*piano[:,1-i]+strings[:,i]*.93+air[:,i]*.45
    wet=signal.fftconvolve(send,ir[:,i])[:N]
    wet*=np.std(piano[:,i])/np.std(wet)
    master[:,i]+=.45*wet
master=filt(master,28,'highpass')
# Tame peaks with gently smoothed compression, retaining the dynamic rise on the open-air shots.
from scipy.ndimage import maximum_filter1d,uniform_filter1d
peaks=maximum_filter1d(np.max(np.abs(master),axis=1),int(sr*.093))
gain=uniform_filter1d(np.maximum(1,peaks/.34)**(-.48),int(sr*.078))
master=np.tanh(master*gain[:,None]*1.52)
t=np.arange(N)/sr
master*=(np.minimum(1,t/.01)*np.clip((seconds-t)/1.22,0,1)**1.62)[:,None]
master*=.842/np.max(np.abs(master))
assert np.isfinite(master).all() and np.std(master)>.012
wavfile.write(out/(sys.argv[1]+'.wav'),sr,np.int16(master*32767))
print(sys.argv[1],'RMS per measure in dB',np.round(10*np.log10(np.mean(master.reshape(-1,sr*6)**2,axis=1)),1))
