"""Assemble a rendered timeline, add a 48 kHz mix and validate the master.
Run from the repository root with .venv/bin/python scripts/villa_tirumala_film/finish.py short or tour.
"""
import json
from pathlib import Path
import subprocess as sp
import sys
import wave

version = sys.argv[1]
assert version in ('short', 'tour')
short = version == 'short'
width, height, duration = (2160,3840,60) if short else (3840,2160,120)
out = Path('output/villa-tirumala')
out.mkdir(exist_ok=True,parents=True)
tmp = Path('tmp/villa-tirumala')
base = 'Villa-Tirumala-'+('Short' if short else 'Tour')+'-4K'
video = out/(base+'.mp4')
working = tmp/(base+'.mp4')
cover = out/(base+'-Cover.jpg')
clips = tmp/(version+'.txt')
sound = tmp/(version+'.wav')
title = 'Villa Tirumala | '+('Three floors in 60 seconds' if short else 'From the verandah to the rooftop')

def probe(path):
    return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))

def validate(track):
    assert (track['width'],track['height']) == (width,height)
    assert track['avg_frame_rate']=='30/1' and track['pix_fmt']=='yuv420p'
    assert track['codec_name']=='h264' and track['color_space']=='bt709'
    assert abs(float(track['duration'])*30-int(track['nb_frames']))<.002

with wave.open(str(sound),'rb') as wav:
    assert (wav.getnframes(),wav.getnchannels(),wav.getframerate())==(48000*duration,2,48000)
    assert any(wav.readframes(48000))
frames=0
for line in clips.read_text().splitlines():
    path=tmp/line.split("'")[1]
    track=probe(path)['streams'][0]
    validate(track)
    frames+=int(track['nb_frames'])
assert frames==duration*30
sp.run(['ffmpeg','-hide_banner','-v','warning','-y','-f','concat','-safe','0','-i',str(clips),'-i',str(sound),
        '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000','-b:a','320k',
        '-af','volume='+('-1.8' if short else '-1.1')+'dB',
        '-metadata','title='+title,'-metadata','comment=3D architectural walkthrough of the Villa Tirumala sample',
        '-movflags','+faststart','-video_track_timescale','30000',str(working)],check=True)
result=probe(working)
v,a=result['streams']
validate(v)
assert int(v['nb_frames'])==frames
assert (a['codec_name'],a['sample_rate'],a['channels'])==('aac','48000',2)
assert abs(float(a['duration'])-duration)<.001 and abs(float(result['format']['duration'])-duration)<.001
pts=list(map(int,sp.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','packet=pts','-of','csv=p=0',str(working)]).splitlines()))
assert pts==list(range(0,frames*1000,1000))
working.replace(video)
sp.run(['ffmpeg','-loglevel','error','-y','-ss','1.1' if short else '1.83','-i',str(video),'-frames:v','1','-q:v','1','-update','1',str(cover)],check=True)
print(video, frames, 'frames',duration,'seconds',round(video.stat().st_size/1e6,1),'MB',flush=True)
# Full decode, checking for unexpected frozen or blank frames and measuring the encoded audio.
log=tmp/(version+'-decode.log')
with log.open('w') as fp:
    sp.run(['ffmpeg','-nostats','-xerror','-hide_banner','-i',str(video),
          '-vf','scale=320:-2:flags=fast_bilinear,freezedetect=n=-57dB:d=0.22,blackdetect=d=0.16:pix_th=0.03',
          '-af','ebur128=peak=true:framelog=verbose','-f','null','-'],stderr=fp,check=True)
report=log.read_text()
print(report.split('Summary:')[-1])
for line in report.splitlines():
    if 'freeze_' in line or 'black_start' in line:print(line)
