"""Assemble the offline tour, encode the mobile copy and check both files.

Run after node scripts/render_ivory_bungalow.mjs and the score_ivory_bungalow.py script.
"""
import json
import subprocess as sp
from pathlib import Path

root = Path('tmp/ivory-tour')
out = Path('output/ivory-bungalow-tour')
out.mkdir(exist_ok=True, parents=True)
master = out/'Ivory-Bungalow-Tour-4K.mp4'
mobile = out/'Ivory-Bungalow-Tour-1080p.mp4'
cover = out/'Ivory-Bungalow-Cover.jpg'
common = ['ffmpeg', '-y', '-hide_banner', '-v', 'error', '-xerror']
metadata = ['-metadata', 'title=Ivory Bungalow | A four-bedroom home in 60 seconds',
            '-metadata', 'comment=3D architectural tour of Bungalow Part 2. Original instrumental score.',
            '-movflags', '+faststart']


def run(*args):
    sp.run([*common, *args], check=True)


def streams(path):
    info = sp.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])
    return json.loads(info)['streams']


def verify(file, width):
    v, a = streams(file)
    assert (v['codec_name'], v['width'], v['height'], v['pix_fmt'], v['r_frame_rate'], v['color_space']) == (
        'h264', width, width*16//9, 'yuv420p', '30/1', 'bt709')
    assert v['nb_frames'] == '1800' and float(v['duration']) == 60
    assert (a['codec_name'], a['channels'], a['sample_rate']) == ('aac', 2, '48000')
    assert abs(float(a['duration'])-60) < .001
    print(f'{file.name} · {v["width"]} × {v["height"]} · {v["nb_frames"]} frames · {a["duration"]} seconds · {file.stat().st_size/1e6:.1f} MB', flush=True)


if __name__ == '__main__':
    shots = json.loads(sp.check_output(['node','--input-type=module','-e',
        "import {cuts} from './scripts/ivory_bungalow_shots.mjs';console.log(JSON.stringify(cuts))"]))
    concat = []
    for i,cut in enumerate(shots,1):
        name = f"{i:02d}-{cut['id']}.mp4"
        v = streams(root/'clips'/name)[0]
        assert int(v['nb_frames']) == cut['beats']*15 and v['width']==2160 and v['height']==3840, name
        concat.append(f"file 'clips/{name}'\n")
    assert sum(cut['beats'] for cut in shots)==120
    (root/'shots.txt').write_text(''.join(concat))
    run('-f','concat','-safe','0','-i',root/'shots.txt','-i',root/'score.wav',
        '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000',
        '-b:a','320k','-af','volume=-1.7dB','-t','60',*metadata,master)
    verify(master,2160)
    run('-ss','1.1','-i',master,'-frames:v','1','-q:v','1','-update','1',cover)
    run('-i',master,'-vf','scale=1080:1920:flags=lanczos','-c:v','libx264','-preset','veryfast',
        '-threads','8','-crf','17','-g','60','-pix_fmt','yuv420p','-colorspace','bt709',
        '-color_primaries','bt709','-color_trc','bt709','-c:a','copy',*metadata,mobile)
    verify(mobile,1080)
