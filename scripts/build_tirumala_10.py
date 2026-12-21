"""Build the Tirumala 10 modern-traditional central-east-arrival NE corner home in FloorForge's gallery format."""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

from shapely.geometry import box

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from floorforge.pipeline import run
from floorforge.tirumala_10 import (
    CAR_CENTER_FT,
    FLOOR_H_MM,
    FT,
    PLINTH_MM,
    PORCH_DROP_MM,
    WALL_MM,
    _room_kind_map_t10,
    build_tirumala_10_plan_reference,
    local_mm,
)
from floorforge.tirumala_p11_p12 import _browser_numbers

GALLERY = ROOT / 'examples/gallery'
DEST = GALLERY / 'tirumala-10'


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def project() -> dict:
    ref = build_tirumala_10_plan_reference()
    kind_map = _room_kind_map_t10()
    floors = [dict(id=f'floor-{f}', rooms=[], walls=[], openings=[]) for f in range(3)]

    for f_idx, (fkey, prefix) in enumerate((('ground', ''), ('first', 'u_'), ('second', 's_'))):
        f_data = ref['floors'][fkey]
        for raw_id, r in f_data['rooms'].items():
            sid = prefix + raw_id if not raw_id.startswith(prefix) else raw_id
            kind = kind_map.get(sid, 'foyer')
            x0, x1 = r['x_ft']
            y0, y1 = r['y_ft']
            p0 = local_mm(x0, y0)
            p1 = local_mm(x1, y1)
            poly = box(min(p0[0], p1[0]), min(p0[1], p1[1]), max(p0[0], p1[0]), max(p0[1], p1[1]))
            verts = [[round(x, 3), round(y, 3)] for x, y in list(poly.exterior.coords)[:-1]]
            floors[f_idx]['rooms'].append({
                'id': sid,
                'name': r.get('name') or raw_id,
                'kind': kind,
                'polygon': verts,
            })

    base = json.loads((GALLERY / 'briefs/tirumala-9.json').read_text(encoding='utf-8'))['brief']
    base.update(
        title='Tirumala 10',
        bedrooms=4,
        storeys=3,
        width_mm=12192,
        depth_mm=15240,
        floor_height_mm=int(FLOOR_H_MM),
        plinth_mm=int(PLINTH_MM),
        roof_access=False,
        eldercare=True,
        open_kitchen=True,
        parking=True,
        pooja=False,
        vastu='moderate',
        style='warm',
        exterior_theme='warm_modern_minimal',
        interior_theme='bright_natural',
    )

    # Read-only reuse of colony site layers from tirumala-6 (omitting north_frontage_utilities,
    # northwest_feeder_cabinets that would clip the flush y=0' north wall, and round shrub proxies).
    previous_scene = json.loads((GALLERY / 'tirumala-9/scene.json').read_text(encoding='utf-8'))
    site_layers = (
        'schema', 'style', 'roads', 'coordinate_system',
        'north_colony_garden', 'east_basketball_court', 'adjoining_south_and_west',
    )
    colony = json.loads(json.dumps({
        key: previous_scene['context'][key]
        for key in site_layers
        if key in previous_scene.get('context', {})
    }))
    if 'north_colony_garden' in colony:
        colony['north_colony_garden']['trees_scene'] = [
            t for t in colony['north_colony_garden'].get('trees_scene', [])
            if 'shrub' not in t.get('species', '')
        ]
    if 'east_basketball_court' in colony:
        colony['east_basketball_court']['screening_trees_scene'] = [
            t for t in colony['east_basketball_court'].get('screening_trees_scene', [])
            if 'shrub' not in t.get('species', '')
        ]
    site_materials = (
        't4-colony-road', 't4-colony-paving', 't4-colony-turf', 't4-colony-wall',
        't4-boundary-coping', 't4-mulch', 't4-chainlink', 't4-garden-timber', 't4-garden-urn',
    )
    colony_materials = {
        key: previous_scene['materials'][key]
        for key in site_materials
        if key in previous_scene.get('materials', {})
    }

    ped_a, ped_b = local_mm(50.0, 15.3)[0], local_mm(50.0, 12.2)[0]
    car_a, car_b = local_mm(50.0, 23.9)[0], local_mm(50.0, 15.9)[0]
    east_gates = [
        ['east-walk-gate', 'pedestrian', min(ped_a, ped_b), max(ped_a, ped_b)],
        ['east-sliding-car-gate', 'vehicle', min(car_a, car_b), max(car_a, car_b)],
    ]

    cp = dict(
        schema='floorforge.custom-plan/1',
        units='mm',
        wallThickness=int(WALL_MM),
        floors=floors,
        stairs=[],
        frontCourt='tiled',
        doorsClosed=False,
        interiorFloor='ivory-vitrified',
        parkedCar={
            'x': round((40.0 - CAR_CENTER_FT[1]) * FT, 2),
            'y': round((50.0 - CAR_CENTER_FT[0]) * FT, 2),
        },
        tirumalaMeta={
            'projectId': 'tirumala-10',
            'finishEdition': 'tirumala-10-central-east-atrium',
            'inspiredBy': ['tirumala-9', 'bungalow-part-2'],
            'parkedCarModel': 'honda-city-sedan',
            'planReference': ref,
            'colony': colony,
            'colonyMaterials': colony_materials,
            'eastGates': east_gates,
            'eastSlidingVehicleGate': {'x_ft': 50.0, 'y_ft': [15.9, 23.9]},
            'plinthMm': int(PLINTH_MM),
            'porchDropMm': int(PORCH_DROP_MM),
        },
    )

    notes = (
        "Tirumala 10 — Modern-traditional 50' x 40' (2,000.0 sq ft) NE corner home evolving Tirumala 9's "
        "Bungalow Part 2 visual language with a Central East Arrival (y=12..24 ft: 16.5' x 12' stepped-down "
        "car porch at -220 mm with east-facing Honda City sedan, banded 4'3\" north pedestrian walkway, dedicated "
        "East Pedestrian Gate + 8'0\" East Sliding Car Gate & sloped stone ramp, leading into the raised 9.5' x 12' "
        "Central Colonnaded Verandah with minimal furniture: 1 hanging teak-and-brass jhoola + 2 lounge chairs). "
        "Aligns Caregiver Room (8.5' x 12'), Drawing Room (11.5' x 12'), Open Living North Bay (6' x 12'), and "
        "NE Boutique Home ICU (19' x 12' = 228 sq ft) flush to the north boundary (y=0.0 ft) with vertically aligned "
        "royal French-casement windows, Jodhpur sills, and cornice hoods, while preserving a mandatory 5'0\" x 12'0\" "
        "(60 sq ft) open-to-sky NE Water Boring Court (x=45..50', y=0..12') across all 3 storeys complete with "
        "sanitary raised borewell head, ventilated pump housing, paved inspection path, and east planter screen. "
        "Preserves the exact undisturbed South Core (752 sq ft: Kitchen 12' x 11', Dining Hall 124 sq ft L-poly, "
        "Staircase 16' x 7', Store 7' x 5', Wash/Utility 7' x 5', East Gully 3', Master Bedroom 15' x 14', "
        "Bedroom Entry 4' x 7', West Gully 2'). Features a wall-free 469 sq ft unified Drawing + Living great room "
        "(593 sq ft with Dining) anchored by a backless dual-sided terracotta-velvet sofa, tall glazed French window bay "
        "pulling verandah daylight into the Dining Atrium, 55% opaque Home ICU TV feature wall (exact equal drywall "
        "margins, centered 55\" OLED TV opposite channeled ivory boucle bed head-east) + 45% (5.40') 3-panel openable "
        "clear glass slider (ICU west slider) + 7'0\" 3-panel openable clear glass verandah slider (ICU verandah slider) "
        "+ high frosted clerestory over car porch blocking headlights, and Permutation B's expanded 190.0 sq ft merged "
        "L-shaped Living–Dining double-height Great Atrium (>2.37x Tirumala 9) ringed by an uninterrupted indoor "
        "cantilevered glass-and-teak mezzanine gallery loop (3'6\"–4'0\" nominal structural width; 0.93–1.09 m / "
        "3'1\"–3'7\" finished clear between wall plaster and teak handrail cap, 1.85 m along SW gallery), "
        "crowned by a 216.25 sq ft raised glazed skylight "
        "with warm-teak sun-breaker louvers and open-to-sky louvered terrace pavilions. "
        "MUNICIPAL SETBACK & STRUCTURAL NOTE: The flush y=0.0 ft north facade and 0.36 m projecting chhajja hoods "
        "require explicit local municipal building bye-law / road-setback verification and approval prior to construction. "
        "All structural columns (x=0, 5.5, 8.5, 17, 24, 26, 33.5, 45, 47 ft; y=0, 12, 18, 24, 26, 33, 35, 40 ft), "
        "transfer beams, atrium ring girders, slider lintels, waterproofing, and medical/MEP services are conceptual "
        "only and require licensed professional engineering design."
    )
    return dict(schema='floorforge.project/0.4', brief=base, customPlan=cp, notes=notes)


def build_tour_html(dest: Path) -> None:
    """Create `examples/gallery/tirumala-10/tour.html` showcasing Tirumala 10's key views & open/closed sliders."""
    html = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tirumala 10 · Central East Arrival &amp; 190 sq ft Double-Height Atrium</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f1ea;color:#282924;font:16px/1.5 "DM Sans",system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:clamp(18px,4vw,54px)}header{display:flex;align-items:end;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1.4rem}h1{font:clamp(38px,6vw,74px)/1 Georgia,serif;font-weight:400;letter-spacing:-.05em;margin:0}p{margin:.4rem 0}a{color:#3c4a3e;text-underline-offset:4px}.actions{display:flex;align-items:center;gap:1.3rem;flex-wrap:wrap}.action{color:white;background:#33373c;text-decoration:none;padding:.7rem 1rem;border-radius:3px}nav{display:flex;gap:.45rem;flex-wrap:wrap;margin:1rem 0}button{border:1px solid #cbc5b7;color:inherit;background:transparent;font:inherit;padding:.45rem .8rem;cursor:pointer;border-radius:3px}button[aria-pressed=true]{background:#33373c;border-color:#33373c;color:white}figure{margin:0}img{width:100%;height:auto;display:block;aspect-ratio:1200/920;object-fit:cover;background:#e4dfd5}figcaption{margin-top:.8rem}
</style>
<main><header><div><h1>Tirumala 10</h1><p>Central east arrival · flush north frontage · 5′ NE boring court · 190 sq ft double-height atrium · 50′ × 40′ plot</p></div><div class="actions"><a id="walkLink" class="action" href="preview.html">Enter interactive 3D (openable sliders)</a><a href="drawings.pdf">Floor drawings</a><a href="model.glb" download>3D model (GLB)</a></div></header>
<nav aria-label="Rendered views"></nav>
<figure><img id="render" width="1200" height="920" src="renders/exterior.png" alt="Tirumala 10 exterior NE corner view."><figcaption aria-live="polite" id="caption"></figcaption></figure>
</main>
<script>
const views=[
 ['Exterior','exterior','North-east corner view in Bungalow Part 2 warm ivory stucco, stone-grey plinth, flush north facade with vertically aligned French-casement windows, mandatory 5′ open-to-sky NE boring court, dramatic stepped central east arrival portal, and open-to-sky louvered teak terrace pergolas.'],
 ['East arrival','east_arrival','Central East Colony Road arrival (y=12–24′): dedicated pedestrian arrival gate with honed stone steps beside the 8′0″ sliding car gate & sloped stone ramp, east-facing Honda City sedan in the south bay next to the banded 4′3″ north walkway, covered colonnaded verandah, and elevated open-sky louvered pergola above.'],
 ['North frontage','north_frontage','Full-width flush north street elevation (y=0′) uniting Caregiver Room, Drawing Room, Open Living North Bay, and Home ICU below aligned First-Floor royal French-casement windows, Jodhpur sills, matte-charcoal sconces, and warm-teak cornice hoods, terminating at the open 5′ NE boring court.'],
 ['NE boring court','ne_boring_court','Mandatory 5′0″ × 12′0″ (60 sq ft) open-to-sky NE water boring court with raised sanitary concrete borewell apron, bolted steel casing head & gauge, ventilated ivory-and-teak louvered pump housing, paved inspection pads, bougainvillea planters framing the Home ICU panoramic east window, and direct step from the car porch.'],
 ['Roof terraces','roof_terraces','Elevated view showing the 216.25 sq ft L-shaped raised glazed skylight with warm-teak sun-breaker louvers, open-to-sky First-Floor central east pergola, Second-Floor NE hero louvered pavilion, and uncluttered 945 sq ft wrap-around open terrace.'],
 ['Ground plan (closed)','ground','Exact 2,000.0 sq ft ground-floor cutaway (closed sliders): flush north row, 5′ NE boring court, central east car porch + raised colonnaded verandah, unified 469 sq ft open Drawing–Living great room, and exact undisturbed 752 sq ft South Core.'],
 ['Ground plan (open)','ground_open','Same ground-floor cutaway with the ICU west slider, ICU verandah slider, and paired main double doors opened — creating an effortless verandah → Home ICU → Living → Drawing → Dining continuous circuit.'],
 ['First plan','first','Permutation B First-Floor cutaway: merged 190.0 sq ft double-height Living–Dining Great Atrium ringed by an uninterrupted indoor glass-and-teak mezzanine gallery loop (3′6″–4′0″ nominal structural width; 3′1″–3′7″ finished clear between wall plaster and teak handrail, 6′1″ at SW bay), NW Master Suite + Dressing + stacked En-Suite, SW Medium Bedroom, NE Study & Guest Suite, SE Shared Bath, and Central East Elevated Verandah + Pergola.'],
 ['Second plan','second','Second-Floor cutaway: 270 sq ft Office & TV Lounge Hall, enclosed skylight gallery passage, stair lobby, 216.25 sq ft raised louvered glazed sunroof skylight, and continuous 945 sq ft wrap-around open terrace with NE louvered pavilion pergola.'],
 ['Verandah approach','verandah_closeup','Walking along the flush banded 4′3″ north pedestrian arrival walkway past the parked Honda City sedan toward the colonnaded Central Verandah, slatted warm-teak soffit, hanging jhoola, and fluted-teak paired main double entry doors.'],
 ['Central verandah (closed)','verandah','Minimal uncluttered Central Verandah (ONLY 1 hanging teak-and-brass jhoola + 2 slatted-teak lounge chairs + recessed velvet lawn trim), framing the paired vertical-fluted teak double entrance doors with aligned brass-diamond transom.'],
 ['Verandah to ICU (closed)','verandah_to_icu','Looking north across the Central Verandah toward the 7′0″ 3-panel ultra-clear sliding glass door (ICU verandah slider) in its closed pose.'],
 ['Verandah to ICU (open)','verandah_to_icu_open','Same verandah vista with all 3 panels of the ICU verandah slider slid cleanly east onto the interior solid south ICU wall (separating Home ICU from the car porch) — 100% jamb-to-jamb clear opening into the boutique Home ICU.'],
 ['Open Drawing–Living','open_drawing_living','Wall-free 469 sq ft unified Drawing Room & Living Hall connected across one continuous sand rug and charcoal floor border inlay, anchored by the bespoke backless dual-sided terracotta-velvet sofa beneath the 9′0″-clear warm-teak soffit beam.'],
 ['Living to Drawing','living_to_drawing','Reverse vista across the backless dual-sided terracotta sofa into the sunlit flush-north Drawing Room and North Colony Road garden window.'],
 ['Living to ICU (closed)','living_to_icu','Home ICU west wall (x=26′) split 55% opaque TV feature wall + 45% (5′5″) 3-panel ultra-clear glass slider (ICU west slider) in its closed pose.'],
 ['Living to ICU (open)','living_to_icu_open','Same view with the ICU west slider fully slid north onto the living-hall face of the opaque wall — 100% jamb-to-jamb clear entry into the boutique Home ICU suite.'],
 ['ICU to Living (open)','icu_to_living','Inside the 19′ × 12′ NE Home ICU looking west across the centered 55″ OLED TV feature wall (exact equal left/right drywall margins) and open ICU west slider into the Living Hall.'],
 ['Home ICU TV wall','icu','Boutique Home ICU interior: 55″ OLED TV, soundbar, fluted teak & honed travertine feature panel, brass edge trims, 3000K perimeter halo LED, and floating 3-drawer teak & marble console opposite the 5-panel vertical-channeled ivory bouclé bed (head east).'],
 ['Atrium looking up','atrium_up','Soaring upward view inside the merged 190.0 sq ft Living–Dining double-height Great Atrium toward the cantilevered glass-and-teak mezzanine sky-bridges, dual brushed-gold ring chandeliers, and warm-teak louvered skylight above.'],
 ['Sky-bridge looking down','skybridge_down','Dramatic downward overlook from the First-Floor cantilevered glass-and-teak mezzanine sky-bridge across BOTH the Living Hall and Dining Hall simultaneously.'],
 ['Gallery void overlook','gallery_void','West Mezzanine Gallery panoramic view across the transparent tempered glass balustrades and teak handrail caps spanning the full L-shaped double-height atrium.'],
 ['Dining atrium','dining_double_height','Double-height Dining Hall lit by both the tall 4-bay French-casement verandah window (y=24′) and the 3-ring chandelier beneath the louvered skylight overhead.'],
 ['Dining & kitchen','kitchen_from_dining','Unobstructed sightline across the preserved Dining Hall into the open-plan 12′ × 11′ sage-teal gloss & fluted-teak Kitchen with N–S waterfall quartz counter and wide 2′9″ east platform.'],
 ['Master bedroom (GF)','master_bedroom','Preserved 15′ × 14′ ground-floor Master Bedroom with opaque cotton linen, fluted-teak wardrobe, and west gully window.'],
 ['Master suite (FF)','master_suite','Flush-north 20′ × 12′ First-Floor Master Suite (south-headboard king bed facing broad north French-casement windows, flanking marble nightstands, reading chair, walk-in dressing & stacked en-suite).'],
 ['NE study / guest suite','study_meditation','First-Floor 19′ × 12′ NE Study & Guest Suite directly over Home ICU with backlit NE meditation platform, sunlit executive desk, guest daybed, and 3-panel telescoping slider onto the open-sky pergola terrace.'],
 ['Elevated east terrace','east_terrace','First-Floor Central East Elevated Verandah showing the covered slatted-teak soffit with hanging jhoola transitioning into the open-to-sky Bungalow Part 2 louvered teak pavilion pergola (2 minimal chairs, zero clutter).'],
 ['Hero NE roof pergola','terrace_pergola','Second-Floor Hero NE louvered teak terrace pavilion with charcoal-and-teak inlaid columns, limestone plinths, brass collars, diagonal knee braces, hanging brass lanterns, and minimal 2-chair lounge.'],
 ['Louvered skylight roof','skylight_roof','Close-up of the expanded 216.25 sq ft L-shaped raised glazed sunroof skylight with Jodhpur sandstone coping, matte-charcoal mullions, suspended warm-teak sun-breaker louvers, and frameless glass safety guards.'],
 ['Office & TV hall','office_tv_hall','Second-Floor 22.5′ × 12′ Office & TV Lounge Hall with twin executive workstations, terracotta velvet sofa, 75″ OLED TV, interior atrium overlook window, and 3-panel terrace slider.']
];
const nav=document.querySelector('nav'),image=document.querySelector('#render'),caption=document.querySelector('#caption');
function selectView(index){const [title,id,description]=views[index];document.getElementById('walkLink').href='preview.html#'+id;image.src='renders/'+id+'.png';image.alt=title+'. '+description;caption.textContent=description;Array.from(nav.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));}
views.forEach(([name],i)=>{const button=document.createElement('button');button.type='button';button.textContent=name;button.addEventListener('click',()=>selectView(i));nav.append(button)});
function openLinkedView(){selectView(Math.max(0,views.findIndex(view=>view[1]===location.hash.slice(1))))}
window.addEventListener('hashchange',openLinkedView);openLinkedView();
</script></html>"""
    (dest / 'tour.html').write_text(html, encoding='utf-8')


def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    ref = build_tirumala_10_plan_reference()
    dump(DEST / 'plan-reference.json', ref)

    payload = _browser_numbers(project())
    with tempfile.TemporaryDirectory(prefix='tirumala10-') as work:
        result = run(payload, Path(work), use_cache=False)
        out_dir = Path(result['path'])
        review_txt = out_dir / 'REVIEW_BEFORE_USE.txt'
        if review_txt.exists():
            txt = review_txt.read_text(encoding='utf-8')
            extra = (
                "\n\nCONCEPTUAL STRUCTURE, COLUMN/BEAM ALIGNMENT & MUNICIPAL SETBACK NOTE (TIRUMALA 10):\n"
                "- Primary conceptual column grid: X = 0.0, 5.5, 8.5, 17.0, 24.0, 26.0, 33.5, 45.0, 47.0 ft;\n"
                "  Y = 0.0, 12.0, 18.0, 24.0, 26.0, 33.0, 35.0, 40.0 ft.\n"
                "- Continuous vertical wet plumbing stack along X = 0.0..5.5 ft (ground caregiver_bath + master_bath\n"
                "  stacked directly below first-floor u_en_suite). First-floor u_shared_bath (x=34..39 ft, y=24..33 ft)\n"
                "  overlaps the preserved ground-floor kitchen by 3.34 m^2 (advisory WET_ABOVE_KITCHEN inherited from\n"
                "  Tirumala 9 footprints) — provide double-layer sunken-slab waterproofing, pressure-tested traps,\n"
                "  and suspended false-ceiling plumbing access.\n"
                "- Key conceptual transfer beams & girders: y=12.0 ft (x=8.5..24.0 ft) & x=20.0 ft (y=0..12.0 ft)\n"
                "  supporting F1 NW Master Suite over the open 469 sq ft Drawing–Living great room; short 2 ft\n"
                "  collector beam at y=12.0 ft between x=24.0 ft & x=26.0 ft; perimeter ring girders framing the\n"
                "  merged 190.0 sq ft L-shaped double-height Living–Dining atrium and 216.25 sq ft louvered skylight.\n"
                "- First-floor mezzanine gallery loop widths: 3'6\"–4'0\" nominal wall-centerline to void edge\n"
                "  (net finished clear between wall plaster and teak handrail cap: 0.93 m / 3'1\" along 3'6\" north,\n"
                "  SW, stair-arrival & east-living bridges; 1.01 m / 3'4\" SE verandah bridge; 1.09 m / 3'7\" along\n"
                "  4'0\" west & east-dining bridges [1.04 m beside fluted-teak feature wall]; 1.85 m / 6'1\" SW bay).\n"
                "- Mandatory 5'0\" x 12'0\" (60 sq ft) NE Water Boring Court (x=45..50 ft, y=0..12 ft) stays open-to-sky\n"
                "  across all three storeys; borewell footing isolation & sanitary apron waterproofing require civil review.\n"
                "- MUNICIPAL SETBACK APPROVAL REQUIRED: The flush north exterior facade (y=0.0 ft along North Colony\n"
                "  Road) and 0.36 m projecting window cornice hoods sit directly on the plot boundary line. Verify zero\n"
                "  north setback allowance, window/chhajja projection rules, and obtain formal local municipal authority\n"
                "  approval before construction.\n"
                "- All structure, reinforcement, slider lintels (5'5\" & 7'0\" openings), skylight waterproofing/flashing,\n"
                "  and Home ICU electrical/medical services require licensed professional engineering design.\n"
            )
            if "CONCEPTUAL STRUCTURE, COLUMN/BEAM ALIGNMENT & MUNICIPAL SETBACK NOTE (TIRUMALA 10)" not in txt:
                new_review_bytes = (txt + extra).encode('utf-8')
                review_txt.write_bytes(new_review_bytes)
                manifest_path = out_dir / 'manifest.json'
                if manifest_path.exists():
                    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
                    if isinstance(manifest.get('files'), dict) and 'REVIEW_BEFORE_USE.txt' in manifest['files']:
                        manifest['files']['REVIEW_BEFORE_USE.txt'] = hashlib.sha256(new_review_bytes).hexdigest()
                    new_manifest_bytes = (
                        json.dumps(manifest, sort_keys=True, separators=(',', ':'), ensure_ascii=False) + '\n'
                    ).encode('utf-8')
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
    dump(GALLERY / 'briefs/tirumala-10.json', payload)

    catalog = json.loads((GALLERY / 'catalog.json').read_text(encoding='utf-8'))
    entry = dict(
        id='tirumala-10',
        title='Tirumala 10',
        description=(
            'Modern-traditional 50′ × 40′ (2,000 sq ft) NE corner home evolving Tirumala 9 with a Central East Arrival '
            '(y=12–24′: stepped-down 16.5′ × 12′ car porch with east-facing Honda City sedan, banded 4′3″ north walkway, '
            'dedicated pedestrian & 8′0″ sliding car gates, and raised uncluttered 9.5′ × 12′ colonnaded verandah with '
            '1 hanging jhoola + 2 chairs), flush north facade (y=0′) with aligned royal French-casement windows, '
            'mandatory 5′0″ × 12′0″ open-to-sky NE Water Boring Court, exact undisturbed 752 sq ft South Core, '
            '469 sq ft open Drawing–Living great room (593 sq ft with Dining) featuring a backless dual-sided terracotta sofa, '
            '19′ × 12′ NE Boutique Home ICU with 55% opaque TV feature wall (equal margins) + 45% (5′5″) ICU–Living glass slider '
            '+ 7′0″ ICU–Verandah glass slider + 8′0″ panoramic east window + headlight-blocking frosted clerestory, '
            '190.0 sq ft merged double-height Living–Dining Great Atrium with 360° indoor cantilevered glass-and-teak '
            'mezzanine sky-bridges, and a 216.25 sq ft raised louvered glazed skylight surrounded by uncluttered '
            'open-to-sky louvered teak terrace pavilions.'
        ),
        style='Warm ivory · central east arrival · 5′ NE boring court · 190 sq ft glass-mezzanine atrium',
        directory='gallery/tirumala-10',
        basedOnSample='tirumala-9',
        bedrooms=4,
        storeys=3,
        widthFt=40,
        depthFt=50,
        roofAccess=False,
        terraceAccess=True,
        planHash=result['planHash'],
    )
    dump(GALLERY / 'catalog.json', [i for i in catalog if i['id'] != 'tirumala-10'] + [entry])
    print(f"Built tirumala-10 successfully (planHash={result['planHash']})")


if __name__ == '__main__':
    main()
