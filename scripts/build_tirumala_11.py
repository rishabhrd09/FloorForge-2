"""Build the Tirumala 11 minimalist warm Jaisalmer-stone luxury villa in FloorForge's gallery format."""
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
from floorforge.tirumala_11 import build_tirumala_11_plan_reference
from floorforge.tirumala_p11_p12 import _browser_numbers
from scripts.build_tirumala_9 import project as tirumala_9_project

GALLERY = ROOT / 'examples/gallery'
DEST = GALLERY / 'tirumala-11'
SRC_T9 = GALLERY / 'tirumala-9'


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def project() -> dict:
    payload = json.loads(json.dumps(tirumala_9_project()))
    payload['brief'].update(
        title='Tirumala 11',
        style='warm',
        exterior_theme='warm_modern_minimal',
        interior_theme='bright_natural',
    )
    meta = payload['customPlan']['tirumalaMeta']
    meta['projectId'] = 'tirumala-11'
    meta['finishEdition'] = 'tirumala-11-jaisalmer-minimal-villa'
    meta['inspiredBy'] = ['tirumala-9', 'tirumala-10', 'bungalow-part-2', 'jaisalmer-minimal-luxury']
    meta['planReference'] = build_tirumala_11_plan_reference(meta['planReference'])

    payload['notes'] = (
        "Tirumala 11 — Serene, minimalist, photorealistic warm Jaisalmer/Jodhpur golden-ochre stone luxury villa "
        "evolution of Tirumala 9 preserving 100% of Tirumala 9's exact 50' x 40' room layout, structural walls, "
        "openings, widened 4' north gully, wall-free connected Drawing–Living grand hall with backless dual-sided "
        "sofa, 60% opaque Home ICU TV feature wall + 40% (6'0\") 3-panel Living Hall slider + 75% (11'3\") Verandah "
        "slider + 9'0\" panoramic east window, stepped-down car porch, open kitchen, widened dining atrium, and "
        "upper terraces. Key architectural upgrades: "
        "(1) Photorealistic Tirumala Colony residential neighborhood (concrete carriageways, precast drain slabs, "
        "neighboring multi-storey Indian homes, mature colony trees, opposite colony park & pergola, and working "
        "Site: Existing plot toggle) enhanced with sun-baked terracotta red hexagonal paver footpaths across all "
        "street verges, the 4' north gully, car porch, east setback, and west gully; "
        "(2) Modern architectural compound wall with continuous honed Jaisalmer golden-sandstone plinth & pilasters, "
        "warm-ivory recessed bays, oiled Burma-teak horizontal louver inserts, matte-bronze shadow reveals, "
        "monolithic sandstone gate piers with minimalist LED pillar lamps, and sleek up/down bronze sconces; "
        "(3) Warm muted Jaisalmer & Jodhpur golden-ochre stone flooring palette indoors and outdoors — seamless "
        "large-format honed pale-golden Jaisalmer stone across Drawing, Living, Dining, Kitchen & upper galleries "
        "with subtle sandstone perimeter inlays, honed Jodhpur golden sandstone on the verandah, stairs, terraces "
        "& roof deck, pale honed Jaisalmer limestone in the Home ICU, warm Burma-teak wide-plank hardwood in "
        "bedrooms/study/office, and twin Bungalow Central front verandah lawn courts with valid 3D curved grass blades; "
        "(4) Elegant, uncluttered, minimalist luxury modular kitchen in handleless matte cashmere-sand cabinetry, "
        "oiled Burma-teak fluted waterfall island, seamless honed Taj Mahal cream-gold quartzite counters & slab "
        "backsplash, brushed champagne-brass Gola profiles & faucet, matte-champagne built-in fridge, and sleek "
        "plaster-and-brass range hood with recessed ceiling downlights. "
        "All structure, slab beams, waterproofing, drainage falls, and MEP/medical services are conceptual only and "
        "require licensed professional engineering design before construction."
    )
    return payload


def build_tour_html(dest: Path) -> None:
    """Create `examples/gallery/tirumala-11/tour.html` showcasing minimalist warm Jaisalmer styling."""
    html = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tirumala 11 · Minimalist Warm Jaisalmer Stone Villa</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4efe6;color:#2b2722;font:16px/1.5 "DM Sans",system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:clamp(18px,4vw,54px)}header{display:flex;align-items:end;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1.4rem}h1{font:clamp(38px,6vw,74px)/1 Georgia,serif;font-weight:400;letter-spacing:-.05em;margin:0;color:#3d3326}p{margin:.4rem 0}a{color:#7c5632;text-underline-offset:4px}.actions{display:flex;align-items:center;gap:1.3rem;flex-wrap:wrap}.action{color:#faf6ee;background:#6b4e31;text-decoration:none;padding:.7rem 1rem;border-radius:3px}nav{display:flex;gap:.45rem;flex-wrap:wrap;margin:1rem 0}button{border:1px solid #d4c4a8;color:inherit;background:transparent;font:inherit;padding:.45rem .8rem;cursor:pointer;border-radius:3px}button[aria-pressed=true]{background:#6b4e31;border-color:#6b4e31;color:#faf6ee}figure{margin:0}img{width:100%;height:auto;display:block;aspect-ratio:1200/920;object-fit:cover;background:#e8dfd0}figcaption{margin-top:.8rem}
</style>
<main><header><div><h1>Tirumala 11</h1><p>Minimalist warm Jaisalmer stone, modern compound wall &amp; terracotta red paths on Tirumala 9’s exact 50′ × 40′ plan</p></div><div class="actions"><a id="walkLink" class="action" href="preview.html">Enter interactive 3D (openable sliders)</a><a href="drawings.pdf">Floor drawings</a><a href="model.glb" download>3D model (GLB)</a></div></header>
<nav aria-label="Rendered views"></nav>
<figure><img id="render" width="1200" height="920" src="renders/exterior.png" alt="Tirumala 11 exterior corner view."><figcaption aria-live="polite" id="caption"></figcaption></figure>
</main>
<script>
const views=[
 ['Exterior','exterior','North-east corner residence in quiet-luxury warm Jaisalmer golden-ochre stone and sunlit ivory plaster, modern horizontal-louver sandstone compound wall, terracotta red hexagonal street footpaths & car porch, slim matte-bronze window frames, oiled Burma-teak soffits, and photorealistic Indian colony surroundings.'],
 ['North frontage','north_frontage','North street elevation showing the modern sandstone-and-teak compound wall with recessed horizontal louvers, monolithic sandstone gate piers with minimalist LED pillar lamps, uncluttered colonnaded verandah, terracotta red hex footpath with lush 3D grass edges, and warm honed stone trims.'],
 ['Red-Path Gully (4′)','north_gully','Tirumala 9’s exact 4′0″ widened north gully paved in sun-baked terracotta red hexagonal tiles with natural 3D edge grass, warm oiled-teak Caregiver door, honed Jaisalmer sandstone surrounds, sleek matte-bronze up/down sconces, and restrained clay/sandstone planters.'],
 ['Verandah close-up','verandah_closeup','Minimalist warm Jodhpur/Jaisalmer golden sandstone verandah with oiled Burma-teak slatted soffits, crisp sandstone lintel reveals, modern grooved dwarf-wall panels, twin velvet lawn courts with real 3D curved grass blades, jhoola + 2 lounge chairs, and 75% openable glass slider.'],
 ['Verandah (closed)','verandah','Along the warm honed Jodhpur sandstone verandah deck with slatted teak soffit, sleek bronze sconces, minimal jhoola swing & 2 teak lounge chairs in warm ivory linen, oiled teak main double doors, and closed 75% clear glass slider.'],
 ['Verandah (open)','verandah_open','Same calm verandah vista with the 4-panel 75% Home ICU–Verandah sliding glass door slid fully open behind the east pier.'],
 ['Open Drawing–Living','open_drawing_living','Spacious, uncluttered Drawing–Living grand hall floored in seamless large-format honed pale-golden Jaisalmer stone with subtle sandstone perimeter borders, warm terracotta-earth dual-sided sofa on a natural woven sand rug, and minimalist bookmatched Taj Mahal quartzite 75″ OLED TV wall.'],
 ['Living to Drawing','living_to_drawing','Reverse vista across the dual-sided sofa and luminous honed Jaisalmer stone floor toward the sunlit Drawing Room, matte-bronze north French window, and calm neutral gallery triptych.'],
 ['Minimal Luxury Kitchen','kitchen_from_dining','Uncluttered, spacious minimalist modular kitchen & dining vista: handleless matte cashmere-sand cabinetry, oiled Burma-teak fluted waterfall island, seamless Taj Mahal cream-gold quartzite worktop & slab backsplash, brushed champagne-brass Gola profiles, and solid teak & stone dining set with cane chairs.'],
 ['Dining Atrium','dining_double_height','Double-height dining atrium featuring honed pale-golden Jaisalmer flooring, minimalist honed sandstone vertical wall panels with soft warm LED grazing, ultra-clear glass + bronze + teak bridge railings, and a clean 3-ring brushed champagne-brass chandelier.'],
 ['Kitchen run','kitchen_run','Close-up of the minimalist matte cashmere-sand & oiled Burma-teak kitchen run with seamless honed Taj Mahal quartzite counter and full-height slab backsplash, champagne-brass Gola channels & gooseneck faucet, and clean recessed plaster range hood.'],
 ['Living to ICU (closed)','living_to_icu','Home ICU 60/40 west wall (40% 3-panel clear glass slider closed) rising cleanly from the continuous honed pale-golden Jaisalmer stone floor.'],
 ['Living to ICU (open)','living_to_icu_open','Same vista with all 3 clear panels of icu_west_slider parked cleanly on the living-hall side, seamlessly linking the calm pale-limestone Home ICU suite with the open grand hall.'],
 ['ICU panoramic view','icu_to_living','Inside the 15′ × 15′ boutique Home ICU finished in serene honed pale Jaisalmer limestone, warm Burma teak, brushed champagne brass, and calm linen textiles looking through both open glass sliders.'],
 ['Home ICU (TV wall)','icu','Boutique Home ICU showing the symmetrically centered 55″ OLED TV on fluted Burma teak & honed pale stone facing the comfort-care bed in warm ivory, oatmeal, and muted terracotta textiles.'],
 ['Terrace pergola','terrace_pergola','Second-floor north louvered teak terrace pavilion paved in warm honed Jodhpur golden sandstone, overlooking the photorealistic colony trees & opposite park with clean honed-sandstone planters and uncluttered walking space.'],
 ['East terrace pergola','east_terrace','First-floor east terrace pergola floored in warm honed Jodhpur sandstone with slatted teak seating, understated stone planters, and open views across the colony greenery.'],
 ['North roof terrace','north_terrace','Spacious, uncluttered second-floor north honed Jodhpur sandstone terrace beneath the louvered pergola.'],
 ['Roof terraces','roof_terraces','Elevated view showing the cohesive warm ivory & golden Jaisalmer stone villa, honed sandstone terraces & roof deck, glazed skylight, louvered teak pergolas, terracotta red hex street footpaths, and photorealistic Indian colony surroundings.'],
 ['Ground plan (closed)','ground','Ground-floor cutaway confirming 100% exact Tirumala 9 layout with continuous honed Jaisalmer stone floors, terracotta red hex north gully & car porch, cashmere-sand minimalist kitchen, and warm Burma-teak bedrooms.'],
 ['Ground plan (open)','ground_open','Ground-floor cutaway with both Home ICU sliding glass doors slid open.'],
 ['First plan','first','First-floor cutaway showing warm Burma-teak wide-plank bedrooms & study, honed Jaisalmer gallery, golden sandstone terraces, clear-glass & teak atrium bridges, and elevated north verandah.'],
 ['Second plan','second','Second-floor cutaway showing warm Burma-teak office & TV hall, honed Jaisalmer lobbies & sandstone terraces, raised glazed skylight, and uncluttered north pergola.'],
 ['East arrival','east_arrival','East arrival across the photorealistic concrete colony road and terracotta red hexagonal verge, showcasing the modern sandstone-and-teak compound wall, minimalist LED gate-pier lamps, and clean architectural proportions.'],
 ['Living hall','living_hall','Calm, spacious Living Hall with warm terracotta dual-sided sofa, natural sand rug, honed Taj Mahal quartzite & teak coffee tables, minimalist stone TV feature wall, and neutral diptych art.'],
 ['Master bedroom','master_bedroom','Ground-floor master suite in warm natural Burma-teak wide-plank hardwood flooring, oiled teak headboard, and serene oatmeal & taupe linen textiles.'],
 ['Master suite (FF)','master_suite','First-floor master suite (389 sq ft) in warm Burma-teak hardwood, honed Jaisalmer stone window surrounds, and calm ivory/oatmeal/taupe textiles.'],
 ['Study / meditation','study_meditation','First-floor study & meditation room in warm Burma-teak flooring opening onto the uncluttered honed-sandstone east terrace pergola.'],
 ['Office & TV hall','office_tv_hall','Second-floor 31′ × 17′ office & TV hall in warm Burma-teak hardwood with champagne-brass accents, serene lounge seating, and slim matte-bronze glazing.']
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
    t9_ref = json.loads((SRC_T9 / 'plan-reference.json').read_text())
    t11_ref = build_tirumala_11_plan_reference(t9_ref)
    dump(DEST / 'plan-reference.json', t11_ref)

    payload = _browser_numbers(project())
    with tempfile.TemporaryDirectory(prefix='tirumala11-') as work:
        result = run(payload, Path(work), use_cache=False)
        out_dir = Path(result['path'])
        review_txt = out_dir / 'REVIEW_BEFORE_USE.txt'
        if review_txt.exists():
            txt = review_txt.read_text(encoding='utf-8')
            extra = (
                "\n\nCONCEPTUAL AESTHETIC & STRUCTURE NOTE (TIRUMALA 11):\n"
                "- Preserves 100% of Tirumala 9's exact 50' x 40' room layout, walls, openings, 4' north gully,\n"
                "  wall-free Drawing-Living hall, 60/40 ICU west TV wall & 3-panel slider, and 75% verandah slider.\n"
                "- Refactors exterior, boundary wall, flooring, kitchen, interiors & surroundings with serene\n"
                "  minimalist warm Jaisalmer/Jodhpur golden-ochre stone, terracotta red hexagonal outdoor paths,\n"
                "  modern sandstone-and-teak compound wall, cashmere-sand & Taj Mahal quartzite modular kitchen,\n"
                "  and photorealistic Tirumala Colony surroundings.\n"
                "- All structural spans, cantilevered slabs, stone cladding anchors, waterproofing, drainage falls,\n"
                "  and MEP/medical services remain conceptual and require licensed engineering design.\n"
            )
            if "CONCEPTUAL AESTHETIC & STRUCTURE NOTE (TIRUMALA 11)" not in txt:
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
    dump(GALLERY / 'briefs/tirumala-11.json', payload)

    catalog = json.loads((GALLERY / 'catalog.json').read_text())
    entry = dict(
        id='tirumala-11',
        title='Tirumala 11',
        description=(
            'Serene, minimalist, photorealistic warm Jaisalmer & Jodhpur golden-ochre stone luxury villa evolution '
            'of Tirumala 9 preserving 100% of Tirumala 9’s exact 50′ × 40′ room layout, walls, openings, 4′ north '
            'gully, open Drawing–Living grand hall with backless dual-sided sofa, and 40%/75% openable Home ICU clear '
            'glass sliders: sunlit warm-ivory lime plaster, modern sandstone-and-teak compound wall with recessed '
            'horizontal louvers and minimalist LED gate-pier pillar lamps, terracotta red hexagonal footpaths across '
            'all colony verges, north gully, car porch & arrival walks, twin Bungalow Central verandah lawn courts '
            'with real 3D curved grass blades, seamless honed pale-golden Jaisalmer stone interior flooring & honed '
            'Jodhpur sandstone terraces, warm Burma-teak wide-plank bedrooms, an uncluttered minimalist modular '
            'kitchen in matte cashmere-sand cabinetry, fluted teak waterfall island & seamless Taj Mahal quartzite '
            'counters/backsplash with brushed champagne-brass hardware, and photorealistic Tirumala Colony surroundings.'
        ),
        style='Warm Jaisalmer stone · modern compound wall · terracotta red paths · minimalist luxury',
        directory='gallery/tirumala-11',
        basedOnSample='tirumala-9',
        bedrooms=4,
        storeys=3,
        widthFt=40,
        depthFt=50,
        roofAccess=False,
        terraceAccess=True,
        planHash=result['planHash'],
    )
    cleaned = [i for i in catalog if i['id'] != 'tirumala-11']
    insert_at = next((idx + 1 for idx, it in enumerate(cleaned) if it['id'] == 'tirumala-10'), len(cleaned))
    cleaned.insert(insert_at, entry)
    dump(GALLERY / 'catalog.json', cleaned)
    print(f"Built tirumala-11 successfully (planHash={result['planHash']})")


if __name__ == '__main__':
    main()
