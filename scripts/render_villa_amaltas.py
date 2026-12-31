"""Render the published GLB with Cycles, e.g.
blender -b -P scripts/render_villa_amaltas.py -- --gpu hero living office
blender -b -P scripts/render_villa_amaltas.py -- --gpu --dusk --blend hero
"""
import argparse
import json
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector
import bmesh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import render_cycles as rc

home = ROOT/'examples/gallery/villa-amaltas'
data = json.loads((home/'scene.json').read_text())
parser = argparse.ArgumentParser()
parser.add_argument('--gpu', action='store_true')
parser.add_argument('--monsoon', action='store_true')
parser.add_argument('--dusk', action='store_true')
parser.add_argument('--blend', action='store_true', help='Save a portable Cycles scene for the street view')
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--samples',type=int,default=18)
parser.add_argument('--out',type=Path,default=home/'renders')
parser.add_argument('shots',nargs='*',default=['hero','living','dining','west','office','plan-0','plan-1','plan-2'])
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
args.out.mkdir(exist_ok=True,parents=True)
args.height = round(args.width*.72)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(home/'model.glb'))
scene = bpy.context.scene
grade = dict(rc.GRADES['day'], sky=.115, sun=5.0, sun_color=(1,.87,.7), lamps=.33)
if args.dusk:
    grade.update(sky=.28, elevation=1.5, sun=.01, lamps=.62)
rc.configure(args,grade)
rc.sky(data,grade)
rc.fixtures(data,grade)
if args.dusk:
    sky=scene.world.node_tree
    bg=sky.nodes['Background']
    tint=sky.nodes.new('ShaderNodeVectorMath')
    tint.operation='MULTIPLY'
    tint.inputs[1].default_value=(.54,.88,1.65)
    sky.links.new(bg.inputs['Color'].links[0].from_socket,tint.inputs[0])
    sky.links.new(tint.outputs[0],bg.inputs['Color'])
scene.cycles.max_bounces=6
scene.cycles.sample_clamp_indirect=5
scene.cycles.use_denoising=True
nodes = {n['id']:n for n in data['nodes']}
objects = {ob.name: ob for ob in scene.objects if ob.type=='MESH'}
sun = next(ob for ob in scene.objects if ob.type=='LIGHT' and ob.data.type=='SUN')
sun.data.angle=math.radians(2.5)


def material(name,color,roughness=.7):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    shader=rc.principled(m)
    shader.inputs['Base Color'].default_value=(*rc.linear(color),1)
    shader.inputs['Roughness'].default_value=roughness
    return m


def surface(mat,name):
    key = 'monsoon-'+name if args.monsoon and 'monsoon-'+name in data['materials'] else name
    desc=data['materials'].get(key)
    if not desc:
        return
    bs=rc.principled(mat)
    rgb=rc.linear(desc['color'])
    bs.inputs['Base Color'].default_value=(*rgb,1)
    if name in ('glass','railglass','frosted'):
        rc.archviz_glass(mat,(.91,.965,.96,1),.45 if name=='frosted' else .018)
        return
    if desc.get('emission'):
        bs.inputs['Emission Color'].default_value=(*rgb,1)
        bs.inputs['Emission Strength'].default_value=6 if name in ('lamp','globe') else .6
        return
    kind=desc.get('kind')
    if not kind:
        return
    wood=kind in ('wood','woodfloor','deck')
    fabric=kind in ('rug','fabric')
    stone=kind in ('stone','marble','stoneclad')
    nt=mat.node_tree
    coord=nt.nodes.new('ShaderNodeTexCoord')
    scale=nt.nodes.new('ShaderNodeVectorMath')
    scale.operation='MULTIPLY'
    scale.inputs[1].default_value=(1.12,2,15) if name=='sand' else (1,18,3) if kind=='woodfloor' else (9,1.2,1.4) if wood else (1,1,3) if stone else (1,1,1)
    nt.links.new(coord.outputs['Object'],scale.inputs[0])
    tex=nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value=5 if wood else 3 if stone else 85 if fabric else 28
    tex.inputs['Detail'].default_value=5
    tex.inputs['Distortion'].default_value=.4 if wood else .1
    nt.links.new(scale.outputs[0],tex.inputs['Vector'])
    ramp=nt.nodes.new('ShaderNodeValToRGB')
    delta=.36 if wood else .22 if stone or fabric else .095
    for elem,amount,position in zip(ramp.color_ramp.elements,(1-delta,1+delta),(.28,.72)):
        elem.position=position
        elem.color=(*(c*amount for c in rgb),1)
    nt.links.new(tex.outputs[0],ramp.inputs[0])
    nt.links.new(ramp.outputs[0],bs.inputs['Base Color'])
    bump=nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.31 if fabric else .16
    bump.inputs['Distance'].default_value=.0035 if wood else .0015
    nt.links.new(tex.outputs[0],bump.inputs['Height'])
    nt.links.new(bump.outputs[0],bs.inputs['Normal'])


for m in bpy.data.materials:
    surface(m,m.name.split('.')[0])


def fill(x,y,z,power,size):
    lamp=bpy.data.lights.new('Bounced light','AREA')
    lamp.energy=power*(.45 if args.dusk else 1)
    lamp.size=size
    lamp.color=(1,.919,.81)
    ob=bpy.data.objects.new('Bounced light',lamp)
    ob.location=(x,y,z)
    ob.visible_glossy=False
    ob.visible_transmission=False
    scene.collection.objects.link(ob)


for f in range(3):
    for x,y in ((2.2,3.5),(7,3.7),(6.5,6.6),(9.95,9.95),(2.4,9.92)):
        if f==2 and y>9 and x<4:continue
        fill(x,y,3.24*f+2.76,130 if f<2 else 180,2.4)
    fill(10.7,.68,f*3.24+2.90,105,1.32)


if args.dusk:
    # Light the stone return and the entry planting. The broader wash
    # represents a street light beyond the camera, outside the plot.
    def accent(origin,target,watts,width):
        lamp=bpy.data.lights.new('Evening accent','SPOT')
        lamp.energy=watts
        lamp.color=(1,.63,.33)
        lamp.spot_size=math.radians(width)
        lamp.spot_blend=.78
        lamp.shadow_soft_size=.09
        ob=bpy.data.objects.new('Evening accent',lamp)
        ob.location=origin
        ob.rotation_euler=(Vector(target)-Vector(origin)).to_track_quat('-Z','Y').to_euler()
        scene.collection.objects.link(ob)
    for x in (11.06,11.89):
        accent((x,-.85,-.353),(x,-.49,2.03),40,69)
    for x in (1.30,7.19):
        accent((x,-1.49,-.30),(x,-.87,1.28),34,86)
    accent((-1.97,-7.87,7.6),(5.28,-1.8,1.29),2800,84)


# Leaf sprays are the offline counterpart of FloorForge's live procedural plants.
rng=random.Random(225)
foliage=[material('Leaf',c) for c in ('#234724','#476834','#67943f','#9cad52','#304923','#e6d48c','#664632')]
plants=[]


def grow(p):
    origin=Vector(p['position'])
    species=p['species']
    h=p['scale']*dict(areca=2.5,grass_ornamental=.7,frangipani=3.4,cordyline=.8,
                      monstera=1,fiddle_leaf=1.8,strelitzia=2.2,tulsi=.55).get(species,1.)
    tree=species=='frangipani'
    grass=species in ('grass_ornamental','cordyline')
    verts,faces,idx=[],[],[]

    def blade(root,end,width,arch,mat):
        vec=end-root
        side=Vector((-vec.y,vec.x,0)).normalized()
        start=len(verts)
        for j in range(7):
            t=j/6
            mid=root+t*vec+Vector((0,0,4*arch*t*(1-t)))
            spread=width*(.016+math.sin(math.pi*t)**.75)
            verts.extend([mid-spread*side,mid+Vector((0,0,spread*.27)),mid+spread*side])
            if j:
                for k in range(2):
                    i=start+(j-1)*3+k
                    faces.append([i,i+1,i+4,i+3])
                    idx.append(mat)

    def branch(root,end,r):
        tangent=(end-root).normalized()
        u=tangent.orthogonal().normalized()
        v=tangent.cross(u)
        start=len(verts)
        for center,thickness in ((root,r),(end,r*.64)):
            for j in range(8):
                a=math.pi*j/4
                verts.append(center+thickness*(math.cos(a)*u+math.sin(a)*v))
        for i in range(8):
            j=(i+1)%8
            faces.append([start+i,start+j,start+8+j,start+8+i])
            idx.append(6)

    if tree:
        base=Vector((.12,.05,.37*h))
        branch(Vector(),base,.075)
        for i in range(13):
            a=i*2.4
            v=Vector((math.sin(a),math.cos(a),0))
            q=base+v*rng.uniform(.26,.80)+Vector((0,0,rng.uniform(.22,.93)))
            branch(base,q,.038)
            for j in range(13):
                b=rng.random()*6.28
                tip=q+Vector((math.cos(b)*.38,math.sin(b)*.38,rng.uniform(.15,.7)))
                branch(q,tip,.014)
                for l in range(13):
                    t=l*2.4
                    length=rng.uniform(.17,.36)
                    blade(tip,tip+Vector((math.sin(t)*length,math.cos(t)*length,rng.uniform(-.13,.22))),
                          .052,.075,rng.randrange(5))
                if j%3==0:
                    for k in range(5):
                        t=k*1.257
                        blade(tip,tip+Vector((math.cos(t)*.105,math.sin(t)*.105,.17)),.034,.06,5)
    else:
        for i in range(82 if grass else 44):
            a=i*2.4
            v=Vector((math.sin(a),math.cos(a),0))
            base=v*rng.random()*h*.08
            tip=base+v*h*rng.uniform(.085,.49 if grass else .37)
            tip.z=h*rng.uniform(.36,1.)
            if grass:
                blade(base,tip,h*rng.uniform(.016,.045),.20*h,rng.randrange(5))
            else:
                center=base+(tip-base)*.54
                branch(base,center,.004*h)
                blade(center,tip,.046*h,.08*h,rng.randrange(5))
                if species=='areca':
                    side=Vector((v.y,-v.x,.26))
                    for j in range(9):
                        mid=center+(tip-center)*j/10
                        for sign in (-1,1):
                            end=mid+v*h*.046+sign*side*h*.088+Vector((0,0,.095*h))
                            blade(mid,end,h*.012,h*.017,rng.randrange(5))
    mesh=bpy.data.meshes.new(species)
    mesh.from_pydata(verts,[],faces)
    for m in foliage:mesh.materials.append(m)
    for poly,m in zip(mesh.polygons,idx):poly.material_index=m
    ob=bpy.data.objects.new(species,mesh)
    ob.location=origin
    scene.collection.objects.link(ob)
    plants.append((p,ob))


for p in data['vegetation']:grow(p)
# Neutral adjoining masses and avenue trees are illustrative context only.
# They are omitted from the editable model, drawings and floor cutaways.
context=[]
lime=material('Context stone','#d6cdbd')
shadow=material('Context concrete','#928977')
shade=material('Context bronze','#504639')
window=material('Context glazing','#374446',.18)


context_cube = bpy.data.meshes.new('Context')
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.)
bm.to_mesh(context_cube)
bm.free()


def block(x,y,z,w,d,h,m):
    ob=bpy.data.objects.new('Neighbour',context_cube.copy())
    scene.collection.objects.link(ob)
    ob.location=(x,y,z)
    ob.scale=(w,d,h)
    ob.data.materials.append(m)
    context.append(ob)


for edge,sign,h in ((-.025,-1,6.87),(12.215,1,7.35)):
    x=edge+sign*4.21
    block(x,6.62,(h-.53)/2,8.414,12.04,h+.53,lime)
    for z in (.04,3.14):
        block(x,.571,z+1.57,6.98,.08,2.53,shadow)
        block(x,.445,z+1.55,6.62,.245,2.21,window)
        for i in range(10):
            block(x-3.3+i*.734,.313,z+1.56,.066,.073,2.32,shade)
        block(x,.055,z+2.97,8.43,1.238,.243,lime)
        block(x,.013,z+.05,8.43,1.166,.24,shadow)
        for i in range(8):
            block(edge+sign*(.26+.166*i),-.02,z+1.55,.062,1.21,2.99,shade)
        if z>1:
            block(x,-.461,z+.482,8.39,.141,.833,lime)
    block(x,-1.891,.102,8.38,.238,1.149,shadow)
    block(x,-1.891,.743,8.38,.26,.136,lime)
    block(x,.462,h-.053,8.414,.28,.112,shadow)
    grow(dict(position=(edge+sign*2.72,-1.12,-.445),species='frangipani',scale=1.25,floor=-2))
for i in range(6):
    grow(dict(position=(-3+3.5*i,16,-.55),species='frangipani',scale=2.54,floor=-2))
for x in (-3,17):
    grow(dict(position=(x,-6.02,-.52),species='frangipani',scale=2.42,floor=-2))

backdrop=material('Parchment','#efeade')
bpy.ops.mesh.primitive_plane_add(size=1500,location=(6,6,-.62))
ground=bpy.context.object
ground.data.materials.append(backdrop)
cam=bpy.data.cameras.new('Architectural camera')
camera=bpy.data.objects.new(cam.name,cam)
scene.collection.objects.link(camera)
scene.camera=camera
sun_orientation=sun.rotation_euler.copy()
for key in args.shots:
    view=data['cameras'][key]
    cut=view['mode']=='dollhouse'
    f=view['floor']
    z=f*data['floor_height']
    exterior=key in ('hero','threshold','entry','porch','deck','wash')
    cam.shift_y=0
    # Soft overhead light reveals the furniture on the three sectional views.
    sun.rotation_euler=Vector((.26,.23,-1)).to_track_quat('-Z','Y').to_euler() if cut else sun_orientation
    sun.data.angle=math.radians(25 if cut else 2.5)
    ground.location.z=z-(.31 if f!=2 else 3.65) if cut and f else -.64
    originals=[]
    for ob in context:ob.hide_render=cut
    for ob in scene.objects:
        if ob.type=='LIGHT' and ob!=sun:ob.hide_render=cut
    for p,ob in plants:
        ob.hide_render=cut and p['floor']!=f and not (f==0 and p['floor']==-1)
    for ident,ob in objects.items():
        n=nodes.get(ident)
        if not n:continue
        role=n['role']
        ob.hide_render=role=='plant-proxy'
        if not cut: continue
        if f and ident==f'west-fascia-{f}':
            # Keep the projecting ledge under the balcony trough on this level.
            # The roof and the brow of the storey above are still removed.
            continue
        if f==2 and n['floor']==1 and role=='stair':
            # Keep the flights in the well, omit the lower landing outside it.
            ob.hide_render=n['position'][2]<data['floor_height']
            continue
        site = not f and n['floor']==-1 and role in ('step','lawn','court','plinth')
        if (not site and n['floor']!=f) or role in ('ceiling','ceiling-feature','downlight','roof','parapet','cove',
                'soffit','reveal','fascia','screen','pergola','canopy','facade','curtain','fixture','pipe'):
            ob.hide_render=True
            continue
        if ob.hide_render or role=='stair':continue
        lo,hi=map(lambda op:op((ob.matrix_world@Vector(v)).z for v in ob.bound_box),(min,max))
        if lo>=z+1.26: ob.hide_render=True
        elif hi>z+1.26:
            originals.append((ob,ob.data))
            ob.data=ob.data.copy()
            bm=bmesh.new()
            bm.from_mesh(ob.data)
            matrix=ob.matrix_world
            result=bmesh.ops.bisect_plane(bm,geom=[*bm.verts,*bm.edges,*bm.faces],
                plane_co=matrix.inverted()@Vector((0,0,z+1.26)),
                plane_no=matrix.to_3x3().transposed()@Vector((0,0,1)),clear_outer=True)
            edges=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
            if edges:bmesh.ops.holes_fill(bm,edges=edges)
            bm.to_mesh(ob.data)
            bm.free()
    if cut:
        eye=Vector((6,-.4,z+22))
        target=Vector((6,6,z+.32))
        cam.type='ORTHO'
        cam.ortho_scale=16.7 if f==0 else 14.6
        scene.render.resolution_y=args.width
    else:
        cam.type='PERSP'
        eye=Vector(view['position'])
        target=Vector(view['target'])
        cam.lens=36 if key=='hero' else 17.5
        if args.dusk and key=='hero':
            eye=Vector((2.93,-18.75,2.06))
            target=Vector((6.14,0,2.06))
            cam.shift_y=.135
        scene.render.resolution_y=args.height
    camera.location=eye
    camera.rotation_euler=(target-eye).to_track_quat('-Z','Y').to_euler()
    scene.view_settings.exposure=-.70 if cut else -.60 if exterior else -.38
    suffix=('-monsoon' if args.monsoon else '')+('-dusk' if args.dusk else '')
    if args.dusk:
        scene.view_settings.exposure=-.9
    if args.blend and key=='hero':
        bpy.context.preferences.filepaths.save_version=0
        scene.render.filepath='//'+key+suffix+'.png'
        bpy.ops.wm.save_as_mainfile(filepath=str(args.out/('Villa-Amaltas'+suffix+'.blend')),compress=True)
    scene.render.filepath=str(args.out/(key+suffix+'.png'))
    bpy.ops.render.render(write_still=True)
    for ob,mesh in originals:
        tmp=ob.data
        ob.data=mesh
        bpy.data.meshes.remove(tmp)
    if key=='hero' and not suffix and args.out==home/'renders':
        thumb=bpy.data.images.load(scene.render.filepath)
        thumb.scale(750,540)
        thumb.filepath_raw=str(home.parent/'thumbnails/villa-amaltas.png')
        thumb.file_format='PNG'
        thumb.save()
