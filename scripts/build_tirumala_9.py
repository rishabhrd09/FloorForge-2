"""Build the Tirumala 9 modern-traditional connected corner home in FloorForge's gallery format."""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge.pipeline import run
from floorforge.tirumala_9 import build_tirumala_9_plan_reference
from floorforge.tirumala_p11_p12 import _browser_numbers
from scripts.build_tirumala_7 import project as tirumala_7_project

GALLERY = ROOT / 'examples/gallery'
DEST = GALLERY / 'tirumala-9'
SRC_T7 = GALLERY / 'tirumala-7'


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def project() -> dict:
    payload = json.loads(json.dumps(tirumala_7_project()))
    payload['brief'].update(
        title='Tirumala 9',
        style='warm',
        exterior_theme='warm_modern_minimal',
        interior_theme='bright_natural',
    )
    meta = payload['customPlan']['tirumalaMeta']
    meta['projectId'] = 'tirumala-9'
    meta['finishEdition'] = 'tirumala-9-bp2-connected-glass'
    meta['inspiredBy'] = ['tirumala-7', 'bungalow-part-2']
    meta['planReference'] = build_tirumala_9_plan_reference(meta['planReference'])

    payload['notes'] = (
        "Tirumala 9 — Modern-traditional evolution of Tirumala 7 on the same 50' x 40' north-east corner plot "
        "(600 mm stone-grey raised plinth, stepped-down 22' car porch with Honda City sedan, dual car gates, "
        "widened dining hall under the 10' x 8' double-height atrium and 13.5' x 8' raised glazed sunroof, "
        "open-plan sage-teal & fluted-teak kitchen, 4 bedrooms, study/meditation room, and 31' x 17' second-floor "
        "office & TV hall). Applies Bungalow Part 2's warm off-white ivory exterior palette, muted stone-grey plinth, "
        "royal modern-traditional French-casement windows with limestone architraves, brass diamond-lattice top "
        "transoms and corbeled cornice hoods with warm teak under-soffits, light warm-brown Jodhpuri sandstone stairs, "
        "colonnaded front north verandah (square ivory columns with charcoal shoes/collars & sconces, continuous "
        "solid warm-ivory street boundary wall with Jodhpur sandstone coping, slatted teak soffit, flush downlights, "
        "twin manicured velvet lawn courts, uncluttered spacious deck with ONLY 2 slatted-teak lounge chairs and "
        "1 hanging teak-and-brass jhoola, and paired vertical-fluted teak double entrance door with aligned brass-diamond transom), and spacious "
        "Bungalow Part 2 open terraces featuring a covered first-floor north verandah (with single hanging jhoola) "
        "plus modern louvered teak pavilion pergolas with brass pendant lanterns, minimal seating & perimeter "
        "bougainvillea troughs on both the first-floor east terrace and second-floor north terrace. Widens the ENTIRE "
        "north gully by +2' (2' -> 4'0\" / 1.22 m straight clear walkable passage from the verandah all the way to the "
        "NW corner along both Drawing Room and resized 8' x 8' Caregiver Room under a continuous slatted warm-teak "
        "overhang soffit), removes the dividing walls between Drawing Room and Living Hall for one continuous "
        "open-plan grand hall anchored by a bespoke backless dual-sided terracotta-velvet sofa (facing BOTH Drawing "
        "Room and the 75\" OLED TV), allocates 60% (9'0\" from the verandah corner) of the Home ICU west wall as a "
        "grand solid opaque feature wall with fluted-teak wings, honed-travertine slab, brass trim, perimeter glow, "
        "and a symmetrically centered 55\" OLED TV + styled floating console (equal 0.45 m left/right margins) "
        "facing a bespoke luxury vertical-channeled upholstered comfort-care bed (aligned at y=13.5' with matching "
        "bedside tables, glowing ceramic/brass lamp, slim flat-panel monitor, woven rug, side drapes, south console, "
        "botanical triptych & companion reading corner), while keeping the remaining 40% (6'0\" / 1829 mm, "
        "`icu_west_slider`) as a fully openable 3-panel clear glass sliding door that parks cleanly onto the "
        "living-hall face of the opaque wall — replaces the two east ICU windows with one large 9'0\" (2743 mm) "
        "centered modern 3-bay panoramic window, and maintains the 75% (11'3\" / 3429 mm, `icu_north_slider`) "
        "transparent sliding glass door to the north verandah. "
        "All structure, slab beams, waterproofing, drainage falls, and MEP/medical services are conceptual only and "
        "require licensed professional engineering design before construction."
    )
    return payload


def build_tour_html(dest: Path) -> None:
    """Create `examples/gallery/tirumala-9/tour.html` showcasing Bungalow Part 2 styling & open/closed sliders."""
    html = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tirumala 9 · Modern-traditional connected corner home</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f1ea;color:#282924;font:16px/1.5 "DM Sans",system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:clamp(18px,4vw,54px)}header{display:flex;align-items:end;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1.4rem}h1{font:clamp(38px,6vw,74px)/1 Georgia,serif;font-weight:400;letter-spacing:-.05em;margin:0}p{margin:.4rem 0}a{color:#3c4a3e;text-underline-offset:4px}.actions{display:flex;align-items:center;gap:1.3rem;flex-wrap:wrap}.action{color:white;background:#33373c;text-decoration:none;padding:.7rem 1rem;border-radius:3px}nav{display:flex;gap:.45rem;flex-wrap:wrap;margin:1rem 0}button{border:1px solid #cbc5b7;color:inherit;background:transparent;font:inherit;padding:.45rem .8rem;cursor:pointer;border-radius:3px}button[aria-pressed=true]{background:#33373c;border-color:#33373c;color:white}figure{margin:0}img{width:100%;height:auto;display:block;aspect-ratio:1200/920;object-fit:cover;background:#e4dfd5}figcaption{margin-top:.8rem}
</style>
<main><header><div><h1>Tirumala 9</h1><p>Modern-traditional connected corner home · Bungalow Part 2 aesthetic · 50′ × 40′ plot</p></div><div class="actions"><a id="walkLink" class="action" href="preview.html">Enter interactive 3D (openable sliders)</a><a href="drawings.pdf">Floor drawings</a><a href="model.glb" download>3D model (GLB)</a></div></header>
<nav aria-label="Rendered views"></nav>
<figure><img id="render" width="1200" height="920" src="renders/exterior.png" alt="Tirumala 9 exterior corner view."><figcaption aria-live="polite" id="caption"></figcaption></figure>
</main>
<script>
const views=[
 ['Exterior','exterior','North-east corner view in Bungalow Part 2 warm off-white ivory stucco, stone-grey raised plinth, royal French-casement windows with brass diamond transoms & corbeled cornice hoods, open colonnaded verandahs, and upper louvered teak terrace pavilion pergolas.'],
 ['North frontage','north_frontage','North street elevation highlighting the colonnaded Bungalow Part 2 ground verandah enclosed by a continuous solid ivory boundary wall with Jodhpur coping, widened 4′ shaded north gully, elevated first-floor verandah colonnade, royal window hoods, and hero second-floor louvered terrace pavilion.'],
 ['North gully (4′ wide)','north_gully','Continuous widened 4′0″ (1.22 m) walkable north passage spanning flush across both the Drawing Room and resized 8′ × 8′ Caregiver Room right to the NW corner (+2′ wider than Tirumala 7), finished in honed warm-ivory limestone under a continuous slatted warm-teak overhang soffit with recessed downlights.'],
 ['Verandah close-up','verandah_closeup','Spacious, uncluttered colonnaded front verandah enclosed securely along the north street edge by a solid warm-ivory boundary wall with Jodhpur coping (no open road stairs), crisp ivory square columns with charcoal shoes & sconces, twin manicured velvet lawn courts, ONLY 1 teak-and-brass jhoola and 2 lounge chairs, fluted-teak double door, and 75% (11′3″) transparent glass sliding door.'],
 ['Verandah (closed)','verandah','Along the wide, airy honed-limestone north verandah featuring slatted warm-teak soffit, flush downlights, hanging jhoola on brass rods, 2 slatted-teak lounge chairs (zero clutter tables/consoles/benches), fluted-teak main double door with brass-diamond transom, and closed 4-panel 75% verandah glass slider.'],
 ['Verandah (sliders open)','verandah_open','Same uncluttered verandah view with the 4-panel 75% Home ICU–Verandah sliding glass door fully slid open behind the east pier, seamlessly merging verandah and interior.'],
 ['Open Drawing–Living','open_drawing_living','Integrated wall-free Drawing Room & Living Hall connected across one continuous woven sand rug: centered backless dual-sided terracotta-velvet sofa shifted north so guests sit comfortably facing BOTH the Drawing Room (north) and the 75″ OLED TV (south), framed by matching marble-and-teak coffee tables and 2.74 m-clear soffit beams.'],
 ['Living to Drawing','living_to_drawing','Reverse view from the Living Hall directly across the backless dual-sided terracotta sofa into the sunlit open Drawing Room and stepped-south north royal window.'],
 ['Living to ICU (closed)','living_to_icu','Home ICU west wall split 60/40 into a grand 9′0″ opaque TV feature wall and a 40% (6′0″ / 1829 mm) ultra-clear 3-panel glass sliding door (`icu_west_slider`) — closed pose looking into the boutique suite and single 9′0″ modern panoramic east window.'],
 ['Living to ICU (open)','living_to_icu_open','Same vista with all 3 wide transparent glass panels of `icu_west_slider` parked smoothly along the living-hall side of the opaque TV wall — opening 100% of the 6′0″ aperture clear into the finished Home ICU suite (channeled upholstered bed, glowing bedside lamp, slim wellness monitor, linen drapes, and panoramic east window).'],
 ['ICU panoramic view','icu_to_living','Inside the 15′ × 15′ Home ICU showing the fluted-teak & travertine 55″ OLED TV feature wall centered with exact equal left/right margins on the extended 60% opaque west wall, alongside the open 40% (6′0″) Living Hall slider and 75% Verandah slider.'],
 ['Home ICU (west TV wall)','icu','Home ICU interior showing the 55″ OLED TV, soundbar & styled marble-top floating console centered symmetrically on the 60% opaque west wall directly opposite the upholstered comfort-care bed, framed by the recessed brass-edged ceiling cove.'],
 ['Terrace pergola','terrace_pergola','Signature Bungalow Part 2 second-floor north louvered terrace pavilion with charcoal-and-teak inlaid columns, limestone plinths, brass collars, diagonal knee braces, warm teak louvers under skylight glass, hanging brass lanterns, minimal 2-chair seating, and bougainvillea troughs.'],
 ['East terrace pergola','east_terrace','First-floor east terrace featuring the Bungalow Part 2 louvered teak pavilion pergola with just 2 slim slatted-teak lounge chairs and wide open honed-ivory limestone walking space.'],
 ['North roof terrace','north_terrace','Spacious second-floor north terrace beneath the louvered pavilion minimized to 2 well-spaced lounge chairs for generous walking room across honed limestone pavers.'],
 ['Roof terraces','roof_terraces','Elevated view showcasing both airy louvered terrace pavilions, the uncluttered open east timber-deck promenade, the raised 13.5′ × 8′ glazed atrium sunroof with Jodhpur coping, and parapet pilasters.'],
 ['Ground plan (closed)','ground','Ground-floor cutaway showing the widened 4′ north gully beside Drawing Room, integrated open Drawing–Living grand hall with backless dual-sided sofa, 40% solid ICU west TV wall + 60% clear glass slider, 75% verandah slider (closed), and uncluttered north verandah (2 chairs + 1 jhoola only).'],
 ['Ground plan (open)','ground_open','Ground-floor cutaway with BOTH the 60% ICU–Living and 75% ICU–Verandah clear glass sliding doors slid fully open, revealing a completely connected verandah → Home ICU → Living Hall → Drawing Room system.'],
 ['First plan','first','First-floor cutaway showing the covered north verandah terrace with elevated jhoola, east louvered pavilion pergola, master suite, dressing room, study/meditation room, medium bedroom, and symmetrical atrium bridges with teak handrail caps.'],
 ['Second plan','second','Second-floor cutaway showing the 31′ × 17′ office & TV hall, 13.5′ × 8′ raised glazed sunroof, and hero north terrace louvered pavilion.'],
 ['East arrival','east_arrival','East colony road arrival with stone-grey plinth, warm limestone gate piers, dual car gates, Honda City sedan under the continuous slatted teak car-porch soffit, royal window hoods, and upper louvered terrace pergolas.'],
 ['Dining & kitchen','kitchen_from_dining','Unobstructed sightline across the widened dining hall beneath the double-height sunroof into the open sage-teal gloss & fluted-teak kitchen.'],
 ['Dining atrium','dining_double_height','Double-height dining hall looking up to the atrium bridges with teak handrail caps and the 13.5′ × 8′ raised glazed sunroof.'],
 ['Living hall','living_hall','Living hall with terracotta velvet sofa, warm ivory & sand accent pillows, marble coffee table, and 75″ OLED TV on fluted teak.'],
 ['Master bedroom','master_bedroom','Ground-floor master suite with opaque warm cotton bed linen, fluted-teak wardrobe, and royal west window.'],
 ['Master suite (FF)','master_suite','First-floor master suite (389 sq ft) with opaque cotton bedding and Bungalow Part 2 royal windows.'],
 ['Study / meditation','study_meditation','First-floor study & meditation room opening onto the east louvered terrace pergola through a 3-panel clear telescoping slider.'],
 ['Office & TV hall','office_tv_hall','Second-floor 31′ × 17′ office & TV hall opening onto the north louvered terrace pavilion.'],
 ['Kitchen run','kitchen_run','Wide 2′9″ east-wall nano-white quartz platform beneath two royal east windows, N–S waterfall center counter, and compact corner fridge.']
];
const nav=document.querySelector('nav'),image=document.querySelector('#render'),caption=document.querySelector('#caption');
function selectView(index){const [title,id,description]=views[index];document.getElementById('walkLink').href='preview.html#'+id;image.src='renders/'+id+'.png';image.alt=title+'. '+description;caption.textContent=description;Array.from(nav.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));}
views.forEach(([name],i)=>{const button=document.createElement('button');button.type='button';button.textContent=name;button.addEventListener('click',()=>selectView(i));nav.append(button)});
function openLinkedView(){selectView(Math.max(0,views.findIndex(view=>view[1]===location.hash.slice(1))))}
window.addEventListener('hashchange',openLinkedView);openLinkedView();
</script></html>"""
    (dest / 'tour.html').write_text(html)


def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    t7_ref = json.loads((SRC_T7 / 'plan-reference.json').read_text())
    t9_ref = build_tirumala_9_plan_reference(t7_ref)
    dump(DEST / 'plan-reference.json', t9_ref)

    payload = _browser_numbers(project())
    with tempfile.TemporaryDirectory(prefix='tirumala9-') as work:
        result = run(payload, Path(work), use_cache=False)
        out_dir = Path(result['path'])
        review_txt = out_dir / 'REVIEW_BEFORE_USE.txt'
        if review_txt.exists():
            txt = review_txt.read_text(encoding='utf-8')
            extra = (
                "\n\nCONCEPTUAL STRUCTURE & WATERPROOFING NOTE (TIRUMALA 9):\n"
                "- Derived from Tirumala 7's 50' x 40' corner layout with Bungalow Part 2 exterior, colonnaded\n"
                "  verandah, and louvered upper terrace pavilions.\n"
                "- Shifting the ground Caregiver & Drawing Room north wall south by 2' (y=2' -> 4') creates a 2' overhang\n"
                "  of the first-floor master suite slab above the continuous widened 4' north gully, and removing the\n"
                "  Room <-> Living Hall walls (y=16' and x=17.5', y=9..16') introduces conceptual overhead transfer\n"
                "  beams; beam depth, reinforcement, column supports, wide 9'0\" (60%) & 11'3\" (75%) sliding-door\n"
                "  lintels, long-span pergola headers (with wall-side mid-columns omitted clear of terrace sliders),\n"
                "  cantilevered car-porch overhang, waterproofing membranes, and Home ICU electrical/medical services\n"
                "  require licensed professional engineering design.\n"
            )
            if "CONCEPTUAL STRUCTURE & WATERPROOFING NOTE (TIRUMALA 9)" not in txt:
                new_review_bytes = (txt + extra).encode('utf-8')
                review_txt.write_bytes(new_review_bytes)
                manifest_path = out_dir / 'manifest.json'
                if manifest_path.exists():
                    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
                    if isinstance(manifest.get('files'), dict) and 'REVIEW_BEFORE_USE.txt' in manifest['files']:
                        manifest['files']['REVIEW_BEFORE_USE.txt'] = hashlib.sha256(new_review_bytes).hexdigest()
                    new_manifest_bytes = (json.dumps(manifest, sort_keys=True, separators=(',', ':'), ensure_ascii=False) + '\n').encode('utf-8')
                    manifest_path.write_bytes(new_manifest_bytes)
                else:
                    new_manifest_bytes = None
                zip_path = out_dir / 'FloorForge-export.zip'
                if zip_path.exists():
                    tmp_zip = out_dir / 'FloorForge-export.tmp.zip'
                    with zipfile.ZipFile(zip_path, 'r') as zin, zipfile.ZipFile(tmp_zip, 'w', zipfile.ZIP_DEFLATED) as zout:
                        for info in zin.infolist():
                            if info.filename == 'REVIEW_BEFORE_USE.txt':
                                zout.writestr(info, new_review_bytes)
                            elif info.filename == 'manifest.json' and new_manifest_bytes is not None:
                                zout.writestr(info, new_manifest_bytes)
                            else:
                                zout.writestr(info, zin.read(info.filename))
                    tmp_zip.replace(zip_path)
        shutil.copytree(out_dir, DEST, dirs_exist_ok=True)
    os.chmod(DEST, 0o755)
    for item in DEST.rglob('*'):
        os.chmod(item, 0o755 if item.is_dir() else 0o644)

    build_tour_html(DEST)
    dump(GALLERY / 'briefs/tirumala-9.json', payload)

    catalog = json.loads((GALLERY / 'catalog.json').read_text())
    entry = dict(
        id='tirumala-9',
        title='Tirumala 9',
        description=(
            'Modern-traditional evolution of Tirumala 7 infused with Bungalow Part 2 exterior, verandah & terrace '
            'aesthetics on the 50′ × 40′ corner plot: warm ivory stucco, stone-grey plinth, royal French-casement '
            'windows with brass diamond transoms & corbeled cornice hoods, widened 4′ shaded north Drawing Room gully, '
            'spacious uncluttered colonnaded north verandah (ONLY 2 lounge chairs + 1 hanging jhoola), minimal airy '
            'louvered teak terrace pavilions with brass lanterns & bougainvillea, wall-free connected Drawing Room & '
            'Living Hall with a backless dual-sided sofa, boutique Home ICU suite with extended 60% opaque TV feature '
            'wall (symmetrically centered TV) + 40% (6′0″) fully openable 3-panel Living Hall clear glass slider, '
            'single 9′0″ modern panoramic ICU east window, and 75% (11′3″) fully openable Verandah clear glass slider.'
        ),
        style='Warm ivory · 4′ north gully · dual-sided sofa · 60% TV wall / 6′ & 11′3″ sliders',
        directory='gallery/tirumala-9',
        basedOnSample='tirumala-7',
        bedrooms=4,
        storeys=3,
        widthFt=40,
        depthFt=50,
        roofAccess=False,
        terraceAccess=True,
        planHash=result['planHash'],
    )
    dump(GALLERY / 'catalog.json', [i for i in catalog if i['id'] != 'tirumala-9'] + [entry])
    print(f"Built tirumala-9 successfully (planHash={result['planHash']})")


if __name__ == '__main__':
    main()
