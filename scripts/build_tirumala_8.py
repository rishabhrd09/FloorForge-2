"""Build the Tirumala 8 South Indian Heritage-Contemporary Courtyard Home in FloorForge's gallery format."""
from __future__ import annotations

import json
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge.pipeline import run
from floorforge.tirumala_p11_p12 import _browser_numbers
from scripts.build_tirumala_7 import project as tirumala_7_project

GALLERY = ROOT / 'examples/gallery'
DEST = GALLERY / 'tirumala-8'
SRC_T7 = GALLERY / 'tirumala-7'


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def project() -> dict:
    payload = json.loads(json.dumps(tirumala_7_project()))
    payload['brief'].update(
        title='Tirumala 8',
        style='warm',
        exterior_theme='warm_modern_minimal',
        interior_theme='bright_natural',
    )
    meta = payload['customPlan']['tirumalaMeta']
    meta['projectId'] = 'tirumala-8'
    meta['finishEdition'] = 'tirumala-8-south-indian-courtyard-heritage'
    meta['inspiredBy'] = 'tirumala-7'
    payload['notes'] = (
        "Tirumala 8 — South Indian heritage-contemporary interior and architectural evolution of Tirumala 7 "
        "on the same verified 50' x 40' north-east corner plot (600 mm charcoal-slate raised plinth, stepped-down "
        "22' car porch with Honda City sedan, dual car gates, 15' x 15' Home ICU, open-plan kitchen, 4 bedrooms, "
        "double-height skylit atrium, and 13.5' x 8' raised glazed sunroof). Features a stepped honed black-granite "
        "indoor reflection water court (Muttram) with floating rose petals and painted urli pedestal framed by four "
        "stepped terracotta heritage pillars, Jaisalmer yellow-ochre oxide flooring inlaid with maroon & bottle-green "
        "Athangudi patterned tile carpets, exposed dark-rosewood coffered ceiling beams, an open gridded teak shelf "
        "divider, mustard-ochre tufted living sofa, lavender-grey drawing room with emerald velvet chesterfield sofa "
        "and twin glazed curio cabinets, solid-teak dining table and bench under three matte-black conical pendants, "
        "clear toughened-glass & brushed-steel first-floor atrium balustrades, signature peacock-teal arched wall "
        "niches with woven wicker baskets and twin deep-navy velvet chairs, a Mangalorean clay-tile pitched first-floor "
        "east veranda with rough-cut grey granite masonry and traditional woven wooden charpai, and a second-floor "
        "botanical diamond-trellis terrace café nook with sunburst rattan and turquoise wrought-iron chairs. "
        "All structure, waterproofing, drainage falls, and MEP/medical services are conceptual only and require "
        "licensed professional engineering design before construction."
    )
    return payload


def build_tour_html(dest: Path) -> None:
    """Create `examples/gallery/tirumala-8/tour.html` showcasing all heritage-contemporary spaces."""
    html = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tirumala 8 · South Indian heritage-contemporary courtyard home</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f0e6;color:#27221d;font:16px/1.5 "DM Sans",system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:clamp(18px,4vw,54px)}header{display:flex;align-items:end;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1.4rem}h1{font:clamp(38px,6vw,74px)/1 Georgia,serif;font-weight:400;letter-spacing:-.05em;margin:0}p{margin:.4rem 0}a{color:#18757a;text-underline-offset:4px}.actions{display:flex;align-items:center;gap:1.3rem;flex-wrap:wrap}.action{color:white;background:#7e3b28;text-decoration:none;padding:.7rem 1rem;border-radius:3px}nav{display:flex;gap:.45rem;flex-wrap:wrap;margin:1rem 0}button{border:1px solid #c9bfa9;color:inherit;background:transparent;font:inherit;padding:.45rem .8rem;cursor:pointer;border-radius:3px}button[aria-pressed=true]{background:#18757a;border-color:#18757a;color:white}figure{margin:0}img{width:100%;height:auto;display:block;aspect-ratio:1200/920;object-fit:cover;background:#dfd8ca}figcaption{margin-top:.8rem}
</style>
<main><header><div><h1>Tirumala 8</h1><p>South Indian heritage-contemporary courtyard home · 50′ × 40′ plot</p></div><div class="actions"><a id="walkLink" class="action" href="preview.html">Enter the 3D walkthrough</a><a href="drawings.pdf">Floor drawings</a><a href="model.glb" download>3D model (GLB)</a></div></header>
<nav aria-label="Rendered views"></nav>
<figure><img id="render" width="1200" height="920" src="renders/exterior.png" alt="Tirumala 8 exterior corner view."><figcaption aria-live="polite" id="caption"></figcaption></figure>
</main>
<script>
const views=[
 ['Exterior','exterior','North-east corner view with Mangalorean terracotta clay-tile veranda roof, pitched entry gable crown, rough-cut grey granite masonry panels, charcoal-slate plinth & stepped arrival planters, dual car gates, and Honda City sedan.'],
 ['Axial entry','axial_entry','Looking straight from the carved teak double door framed with marigold-and-rose toran down the maroon Athangudi floral diamond runner onto the sunlit indoor water court.'],
 ['Water court','water_court','Stepped honed black-granite indoor reflection pool (Muttram) under the 13.5′ × 8′ skylight with floating rose & jasmine petals, painted pedestal terracotta urli bowl, four stepped terracotta heritage pillars, and brass kuthuvilakku oil lamps.'],
 ['Living hall','living_hall','Exposed dark-rosewood coffered ceiling beams, open gridded teak half-wall partition, maroon Athangudi carpet floor, mustard-ochre tufted velvet sofa, solid-teak marble coffee table, and 75″ OLED TV media wall.'],
 ['Drawing room','drawing_room','Cool lavender-grey heritage accent wall with deep emerald-green tufted velvet chesterfield sofa, twin glazed dark-teak curio display cabinets, round teak mirror, four framed botanical prints, and saffron-mustard drapes.'],
 ['Dining & kitchen','kitchen_from_dining','Solid-teak dining table and bench resting on an emerald-green Athangudi patterned carpet-tile inlay with gold border beneath three matte-black conical dome pendants, flowing into the open honed-granite & ivory kitchen.'],
 ['Dining atrium','dining_double_height','Looking upward from the indoor water court and terracotta columns past the clear toughened-glass & brushed-steel atrium balustrades to the peacock-teal arched basket focal wall and raised glazed sunroof.'],
 ['Peacock arch niche','peacock_arch_vignette','First-floor family gallery focal corner featuring the white-molded peacock-teal arched wall niche, layered woven wicker wall baskets (tokri art), trailing ivy vine, twin deep-navy velvet barrel chairs, and solid-teak side table.'],
 ['Gallery void','gallery_void','First-floor bridge looking across the frameless clear glass & stainless-steel balustrade straight down to the rose-petal black-granite reflection court and teal-gold dining zone.'],
 ['East veranda','east_terrace','First-floor east heritage veranda covered by a sloped Mangalorean terracotta clay-tile roof on exposed dark rafters, rough-cut grey granite wall with black lanterns, red-oxide floor, woven wooden charpai, and vertical iron railing with potted greenery.'],
 ['Botanical café','botanical_cafe','Second-floor north terrace covered café nook with pistachio-cream diamond ivy trellis wall, matte-black cage pendant, round sage-draped table, and sunburst peacock rattan & turquoise wrought-iron chairs.'],
 ['North entry porch','verandah','North red-oxide verandah with floral toran over the slate-framed teak entry door, Ganesha relief plaque, hanging matte-black lanterns, turquoise sunburst chair, teak jhoola swing, and recessed manicured lawn court.'],
 ['Master bedroom','master_bedroom','Ground-floor master suite with opaque cotton mattress, solid-teak bed frame, fluted honey-teak accent wall, terracotta folded throw, brass bedside lamps, and dark-teak full-height wardrobe.'],
 ['First master suite','master_suite','First-floor master suite (389 sq ft) with emerald-velvet throw, solid-teak upholstered bed, saffron-mustard and sheer drapes, and adjacent dressing room.'],
 ['Study / meditation','study_meditation','First-floor study and meditation room with teak work desk, backlit meditation dais, standing brass kuthuvilakku oil lamp, and direct access to the clay-tile east veranda.'],
 ['Medium bedroom','medium_bedroom','First-floor southwest bedroom with mustard-velvet throw, solid-teak bed, bedside brass lamps, and woven jute rug.'],
 ['Home ICU','icu','Calm, sunlit 15′ × 15′ ground-floor Home ICU with opaque sage-and-ivory bedding, 55″ west-wall TV, monitor cart, and saffron-and-sheer drapes opening to the verandah lawn court.'],
 ['Office & TV hall','office_tv_hall','Second-floor 31′ × 17′ office and TV lounge enriched with exposed dark-rosewood ceiling beams, mustard tufted sofa, teak marble coffee table, jute rug, and three north workstations.'],
 ['Ground plan 3D','ground','Cutaway overview of the ground floor showing the Jaisalmer yellow-ochre oxide, maroon Athangudi runner, black-granite rose-petal water court, emerald Athangudi dining inlay, living hall, drawing room, open kitchen, Home ICU, and red-oxide verandah.'],
 ['First plan 3D','first','Cutaway overview of the first floor showing the clear glass atrium bridges, peacock-teal arched gallery vignettes, clay-tile east veranda with charpai, master suite, study, and medium bedroom.'],
 ['Second plan 3D','second','Cutaway overview of the second floor showing the beamed office & TV lounge, 13.5′ × 8′ raised glazed sunroof, and north terrace botanical diamond-trellis café nook.'],
 ['East arrival','east_arrival','East colony arrival showcasing the charcoal-slate entry steps with stepped white-and-charcoal planter boxes, east sliding car gate, Honda City sedan, and clay-tile upper veranda.'],
 ['North frontage','north_frontage','North road elevation displaying the pitched timber-louver entry gable crown, 2nd-floor clay-tile roof eaves, rough-cut grey granite feature panels, and north verandah lawn court.'],
 ['Kitchen run','kitchen_run','Open-plan 2′9″ honed black-granite east kitchen platform beneath two east windows, creamy ivory cabinetry, waterfall counter with teak breakfast barstools, and compact corner fridge.'],
 ['Roof terraces','roof_terraces','Elevated three-quarter view over the Mangalorean clay-tile veranda roof, botanical café canopy, and full-span raised glazed sunroof.']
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
    # Copy structural PDF plan reference verbatim so Tirumala 8 stays self-contained
    if (SRC_T7 / 'plan-reference.json').exists():
        shutil.copy2(SRC_T7 / 'plan-reference.json', DEST / 'plan-reference.json')

    payload = _browser_numbers(project())
    with tempfile.TemporaryDirectory(prefix='tirumala8-') as work:
        result = run(payload, Path(work), use_cache=False)
        review_txt = Path(work) / 'REVIEW_BEFORE_USE.txt'
        if review_txt.exists():
            txt = review_txt.read_text()
            extra = (
                "\nCONCEPTUAL STRUCTURE & WATERPROOFING NOTE (TIRUMALA 8):\n"
                "- Derived from Tirumala 7's 50' x 40' layout with South Indian heritage-contemporary interiors,\n"
                "  an indoor reflection water court beneath the 13.5' x 8' glazed sunroof, clear glass atrium\n"
                "  balustrades, and sloped Mangalorean clay-tile veranda canopies.\n"
                "- Waterproofing membranes, water-court drainage/recirculation, structural framing, and Home ICU\n"
                "  electrical/medical services require licensed professional engineering design before construction.\n"
            )
            if "CONCEPTUAL STRUCTURE & WATERPROOFING NOTE (TIRUMALA 8)" not in txt:
                review_txt.write_text(txt + extra)
        shutil.copytree(result['path'], DEST, dirs_exist_ok=True)

    build_tour_html(DEST)
    dump(GALLERY / 'briefs/tirumala-8.json', payload)

    catalog = json.loads((GALLERY / 'catalog.json').read_text())
    entry = dict(
        id='tirumala-8',
        title='Tirumala 8',
        description=(
            'South Indian heritage-contemporary courtyard evolution of Tirumala 7 on the same 50′ × 40′ corner plot: '
            'stepped honed black-granite indoor rose-petal water court under the glazed skylight, stepped terracotta '
            'pillars, Jaisalmer ochre & Athangudi maroon/emerald tile inlays, dark-rosewood coffered ceiling beams, '
            'emerald-chesterfield drawing room, mustard-sofa living hall, solid-teak dining under matte-black pendants, '
            'clear glass atrium railings, peacock-teal arched wicker-basket gallery niches, Mangalorean clay-tile east '
            'veranda with woven charpai, and a second-floor botanical diamond-trellis terrace café nook.'
        ),
        style='Athangudi tiles · terracotta pillars · rosewood · peacock teal',
        directory='gallery/tirumala-8',
        basedOnSample='tirumala-7',
        bedrooms=4,
        storeys=3,
        widthFt=40,
        depthFt=50,
        roofAccess=False,
        terraceAccess=True,
        planHash=result['planHash'],
    )
    dump(GALLERY / 'catalog.json', [i for i in catalog if i['id'] != 'tirumala-8'] + [entry])
    print(f"Built tirumala-8 successfully (planHash={result['planHash']})")


if __name__ == '__main__':
    main()
