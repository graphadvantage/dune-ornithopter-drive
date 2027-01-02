#!/usr/bin/env python3
"""Read-only pivot survey of the local purchased ground-rest mesh.

Writes derived measurements only; never modifies meshes or application poses.
Component numbers are per object, welded to 0.0001 local units and ordered by
minimum Z, then first vertex. Circular features are measured in their baked pose.
Run: python3 eight-wing/tools/catalog-undercarriage.py
"""
from pathlib import Path
from importlib.machinery import SourceFileLoader
import json, math, hashlib
ROOT=Path(__file__).resolve().parents[2]
prep=SourceFileLoader('prepare_assets',str(Path(__file__).with_name('prepare-assets.py'))).load_module()
asset=ROOT/'meshes/eight-wing/airframe.json'
a=json.loads(asset.read_text());meta=a['metadata']
metres=22.86/meta['airframeLength']
parts={}
for p in a['parts']:
 if p['name'] not in ['nose_gear_R','nose_gear_L','apparel','Back_Gear','Fuz']:continue
 if p['name']=='Fuz' and p['material']!='fuz':continue
 v=list(zip(*[iter(p['positions'])]*3))
 f=[([(i,-1,-1) for i in p['indices'][j:j+3]],'') for j in range(0,len(p['indices']),3)]
 cc=prep.connected_components(f,v)
 selected=[125,126,127,128,129,130,133,134,135,136,137,138,139,140] if p['name']=='Fuz' else None
 cc=[cc[i] for i in selected] if selected else sorted(cc,key=lambda ids:(min(v[i][2] for i in ids),min(ids)))
 parts[p['name']]={'v':v,'f':[[x[0] for x in face] for face,_ in f],'cc':cc,'componentIds':selected or list(range(len(cc)))}

def dot(a,b):return sum(x*y for x,y in zip(a,b))
def sub(a,b):return [x-y for x,y in zip(a,b)]
def cross(a,b):return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
def unit(a):
 l=math.sqrt(dot(a,a));return [x/l for x in a] if l>1e-10 else None
allout={}
for name,p in parts.items():
 if name=='nose_gear_L':continue
 out=[]
 for c,ids in enumerate(p['cc']):
  vv=list(dict.fromkeys(tuple(p['v'][i]) for i in sorted(ids)));found=[]
  for i in range(len(vv)):
   for step in [1,2,3,4,6,8]:
    a,b,cc=[vv[j%len(vv)] for j in [i,i+step,i+2*step]];ab=sub(b,a);ac=sub(cc,a);n=unit(cross(ab,ac))
    if not n:continue
    u=unit(ab);w=cross(n,u);bx=dot(ab,u);cx=dot(ac,u);cy=dot(ac,w)
    if abs(cy)<1e-7:continue
    x=bx/2;y=(dot(ac,ac)-2*x*cx)/(2*cy);r=math.hypot(x,y)
    if r<.012 or r>.22:continue
    center=[a[k]+x*u[k]+y*w[k] for k in range(3)]
    if any(math.dist(center,t['center'])<.001 and abs(r-t['radius'])<.001 for t in found):continue
    hits=[v for v in vv if abs(dot(sub(v,center),n))<.0002 and abs(math.dist(v,center)-r)<.00015]
    if len(hits)<9:continue
    ang=sorted(math.atan2(dot(sub(v,center),w),dot(sub(v,center),u)) for v in hits);span=2*math.pi-max([ang[j+1]-ang[j] for j in range(len(ang)-1)]+[ang[0]+2*math.pi-ang[-1]])
    if span<2.6:continue
    if n[max(range(3),key=lambda k:abs(n[k]))]<0:n=[-x for x in n]
    found.append({'component':p['componentIds'][c],'center':center,'axis':n,'radius':r,'vertices':len(hits),'span':round(math.degrees(span),1)})
  out+=found

 allout[name]=out

# Semantic assignments are an inspection catalog, not an animation rig.
# Square-ended braces without a modeled circular pin remain explicitly unresolved.
front_roles=['skid shoe and raised attachment seats','forward lower leg/ankle link','main upper leg and chassis carriage','large transverse forward-leg pin','actuator lower outer fastener','actuator lower inner fastener','slender diagonal actuator/link','actuator upper outer fastener','actuator upper inner fastener','forked aft skid brace','chassis swivel sleeve']
ramp_roles=['ramp deck and perimeter','long under-deck rail','long under-deck rail','long side linkage','long side linkage','central ramp reinforcement','central ramp reinforcement','hub control lever','hub control lever','small fixed clip','small fixed clip','rear-gear hub bearing housing','rear-gear hub bearing housing','rear-gear hub ring','rear-gear hub ring','hub transverse pin/cap','hub transverse pin/cap','vertical rear-gear swivel sleeve','vertical rear-gear swivel sleeve','pointed anchor spike','pointed anchor spike','forward cross-pin of support foot','forward cross-pin of support foot','anchor spike support leg','anchor spike support leg','hooked ground anchor spike','hooked ground anchor spike','fixed mounting tab','fixed mounting tab','fixed mounting tab','fixed mounting tab','anchor cross-shaft support','anchor common cross-shaft','aft cross-pin of support foot','aft cross-pin of support foot','small fixed mounting clip','small fixed mounting clip','aft diagonal brace/cover','aft diagonal brace/cover','ramp tail fitting','ramp tail fitting']
rear_roles=['skid shoe','skid shoe','lower ankle/knuckle link','lower ankle/knuckle link','main leg','main leg','large transverse main-leg pin','large transverse main-leg pin','short upper clevis and pin','short upper clevis and pin','vertical mount sleeve','vertical mount sleeve']
def mean(points):return [sum(p[k] for p in points)/len(points) for k in range(3)]
def bounds(name,c):
 p=parts[name];index=p['componentIds'].index(c);vv=[p['v'][i] for i in p['cc'][index]]
 return [[min(v[k] for v in vv) for k in range(3)],[max(v[k] for v in vv) for k in range(3)]]
def center(name,c):return mean(bounds(name,c))
def rings(name,c):return [r for r in allout[name] if r['component']==c]
def near(name,c,point):return min(rings(name,c),key=lambda r:math.dist(r['center'],point))
def ends(rr,axis=0):return [min(rr,key=lambda r:r['center'][axis]),max(rr,key=lambda r:r['center'][axis])]
def measured(name,c,filter_fn=lambda r:True,axis=0):
 rr=ends([r for r in rings(name,c) if filter_fn(r)],axis)
 return mean([r['center'] for r in rr]),unit(mean([r['axis'] for r in rr]))
mount_roles=['right fixed chassis rail','left fixed chassis rail','fixed central spine/rib','right fixed lower guide','left fixed lower guide','fixed lower center rib','right inner-swivel tongue and outer fork','right sliding bracket upper cheek','right sliding bracket lower cheek','right sliding bracket back plate','left inner-swivel tongue and outer fork','left sliding bracket upper cheek','left sliding bracket lower cheek','left sliding bracket back plate']
inventory=[]
for name,p in parts.items():
 roles=mount_roles if name=='Fuz' else front_roles if name.startswith('nose') else ramp_roles if name=='apparel' else rear_roles
 assert len(roles)==len(p['cc']),name
 for index,ids in enumerate(p['cc']):
  c=p['componentIds'][index];lo,hi=bounds(name,c)
  inventory.append({'object':name,'component':c,'role':roles[index],'firstVertex':min(ids),'vertexCount':len(ids),'boundsLocal':[lo,hi],'boundsM':[[x*metres for x in v] for v in [lo,hi]]})
# The kick plate is welded into source component 0. Separate existing faces
# at the INBOARD angular transition, not at the farther-aft chassis lip.
# No vertices, normals, UVs or source/prepared files are changed.
ramp=parts['apparel'];deck_ids=set(ramp['cc'][0]);deck_faces=[(i,f) for i,f in enumerate(ramp['f']) if f[0] in deck_ids]
def face_normal(f):
 a,b,c=[ramp['v'][i] for i in f];return unit(cross(sub(b,a),sub(c,a)))
angled=[(i,f) for i,f in deck_faces if (lambda n:n is not None and abs(n[0])<.01 and n[1]>.4 and n[2]>.4)(face_normal(f)) and min(ramp['v'][j][2] for j in f)>3.5]
root_z=min(ramp['v'][j][2] for _,f in angled for j in f)
upper_root=sorted({tuple(ramp['v'][j]) for _,f in angled for j in f if abs(ramp['v'][j][2]-root_z)<1e-6})
assert len(upper_root)==2 and abs(upper_root[0][1]-upper_root[1][1])<1e-8
kick_hinge=mean(upper_root)
# Lower skin of the first angled panel: its inboard edge is at z=4.0010252;
# the return edge at z=4.1438219. The box frame below this skin stays fixed.
lower_a=(-1.8217652,4.0010252);lower_b=(-1.928717,4.1438219)
def on_plate(p):
 y,z=p[1],p[2]
 lower_y=lower_a[0]+(z-lower_a[1])*(lower_b[0]-lower_a[0])/(lower_b[1]-lower_a[1])
 return z>=lower_a[1]-.00001 and (z>=lower_b[1]-.00001 or y>=lower_y-.0001)
plate_triangles=[i for i,f in deck_faces if all(on_plate(ramp['v'][j]) for j in f)]
assert len(plate_triangles)==30, 'Authored kick-plate topology changed; inspect the inboard seam'
plate_set=set(plate_triangles);body_triangles=[i for i,_ in deck_faces if i not in plate_set]
assert len(plate_triangles)+len(body_triangles)==len(deck_faces)
source_first=min(deck_ids)
for component,triangles,role in [(0,body_triangles,'ramp deck and perimeter'),(41,plate_triangles,'tail ramp kick plate')]:
 ids={j for t in triangles for j in ramp['f'][t]}
 lo=[min(ramp['v'][j][k] for j in ids) for k in range(3)];hi=[max(ramp['v'][j][k] for j in ids) for k in range(3)]
 entry={'object':'apparel','component':component,'role':role,'sourceComponent':0,'sourceFirstVertex':source_first,
  'triangleIndices':triangles,'firstVertex':min(ids),'vertexCount':len(ids),'boundsLocal':[lo,hi],
  'boundsM':[[x*metres for x in v] for v in [lo,hi]]}
 if component==0:
  inventory[inventory.index(next(c for c in inventory if c['object']=='apparel' and c['component']==0))]=entry
 else:inventory.append(entry)

joints=[]
def add(id,label,group,point,axis,status,components,notes,parent=None):
 joints.append({'id':id,'label':label,'group':group,'centerLocal':point,'centerM':[x*metres for x in point],
  'axis':unit(axis) if axis else None,'status':status,'components':[{'object':n,'component':c} for n,c in components],
  'proposedParent':parent,'notes':notes,'rotationLimitsDegrees':None})
# Front geometry is mirrored within source vertex quantization; reflect measured
# R-side features into L, retaining axis sign equivalence for an unoriented hinge.
# Verify reflected locators against actual L-side vertices (source OBJ rounds
# positions to 0.0001 source units, about 0.082 mm physical after calibration).
mirror_error=0
for c in range(len(parts['nose_gear_R']['cc'])):
 right={tuple(round(x,6) for x in v) for v in (parts['nose_gear_R']['v'][i] for i in parts['nose_gear_R']['cc'][c])}
 left={tuple(round(x,6) for x in [-v[0],v[1],v[2]]) for v in (parts['nose_gear_L']['v'][i] for i in parts['nose_gear_L']['cc'][c])}
 error=max(min(math.dist(a,b) for b in left) for a in right)
 mirror_error=max(mirror_error,error)
 assert error*metres<.0001, f'Front mirror mismatch at component {c}'
front=[]
p,n=measured('nose_gear_R',10,axis=1);front.append(('01','Chassis swivel sleeve',p,n,'measured_pin',[2,10],'Near-vertical sleeve. Cap normals and cap-center line differ by about 3 degrees in the baked mesh; resolve the intended swivel axis before rigging.','front-slide'))
p,n=measured('nose_gear_R',3,lambda r:r['radius']>.08);front.append(('02','Forward leg upper pin',p,n,'measured_pin',[1,2,3],'Transverse pin canted approximately 20 degrees from X. Adjacent half-round leg seat is about 0.0113 local units higher than the pin center; preserve the source pose, do not silently snap it.','01'))
p,n=measured('nose_gear_R',1,lambda r:r['center'][1]<-2);front.append(('03','Forward leg lower round seat',p,n,'measured_pin',[0,1],'Center of the lower half-round end of the forward ankle link; an indicated hinge seat, not a separately named bone.','02'))
for suffix,cs,label in [('04',[4,5],'Diagonal actuator lower pin'),('05',[7,8],'Diagonal actuator upper pin')]:
 p=mean([center('nose_gear_R',c) for c in cs]);n=unit(sub(center('nose_gear_R',cs[1]),center('nose_gear_R',cs[0])))
 front.append((suffix,label,p,n,'inferred_attachment',cs+[6],'Paired fastener centers indicate the link attachment. Exact bearing axis/center is not supplied as a circular pin or authored pivot.','03' if suffix=='04' else '01'))
lo,hi=bounds('nose_gear_R',9)
for suffix,upper in [('06',False),('07',True)]:
 vv=[parts['nose_gear_R']['v'][i] for i in parts['nose_gear_R']['cc'][9]]
 band=[v for v in vv if (v[1]>hi[1]-.06 if upper else v[1]<lo[1]+.06)]
 front.append((suffix,'Aft brace '+('upper' if upper else 'lower')+' seat',mean(band),None,'inferred_attachment',[9,2 if upper else 0],'Square-ended fork meets an attachment seat. Marker is an end-band estimate, not a measured hinge center; no circular pin or axis is modeled here.','01' if upper else '03'))
for side,sign in [('R',1),('L',-1)]:
 for suffix,label,p,n,status,cs,note,parent in front:
  reflect=lambda v:[v[0]*sign,v[1],v[2]]
  add('F-'+side+suffix,label+' '+side,'front',reflect(p),reflect(n) if n else None,status,[(f'nose_gear_{side}',c) for c in cs],note,'F-'+side+parent if parent not in ['front-slide'] else parent)
# User-corrected front chain: paired sliding carriage -> inner swivel ->
# existing outer sleeve. Keep source vertices in place; expose their real parts.
for j in joints:
 if j['group']=='front':
  j['previousId']=j['id'];side=j['id'][2];j['id']='F-'+side+str(int(j['id'][3:])+2).zfill(2)
  j['proposedParent']='F-'+side+'02' if j['proposedParent']=='front-slide' else 'F-'+side+str(int(j['proposedParent'][3:])+2).zfill(2)
for side,brackets,tongue in [('R',[134,135,136],133),('L',[138,139,140],137)]:
 p=center('Fuz',brackets[2])
 add('F-'+side+'01','Sliding carriage bracket '+side,'front',p,[0,0,1],'user_confirmed_slide',[('Fuz',c) for c in brackets],
     'Upper/lower cheeks and back plate slide aft together along the fixed center rib. R/L brackets are coupled as the user-described U-shaped carriage; the unseen joining bridge and piston are not invented as mesh geometry.','airframe')
 p,n=measured('Fuz',brackets[0],axis=1);q,m=measured('Fuz',brackets[1],axis=1)
 add('F-'+side+'02','Inner tongue swivel '+side,'front',mean([p,q]),unit(mean([n,m])),'measured_pin',[('Fuz',tongue)]+[('Fuz',c) for c in brackets[:2]],
     'Near-vertical inner swivel measured from the rounded cheek ends. Its tongue is part of the outer fork component. The source tongue arc and cheek arc centers differ slightly; retain authored geometry and use the cheek axis for the manual pose.','F-'+side+'01')
joints.sort(key=lambda j:(0 if j['id'].startswith('F-R') else 1,j['id']))

# Each rear mount is a compound interface spanning Back_Gear and apparel.
for side,sign in [('R',1),('L',-1)]:
 hub,sleeve,clevis,knee,ankle,shoe,leg=(14,18,9,7,3,1,5) if sign==1 else (13,17,8,6,2,0,4)
 p,n=measured('apparel',hub)
 add('B-'+side+'01','Ramp-side transverse hub '+side,'rear',p,n,'measured_pin',[('apparel',hub),('apparel',16 if sign==1 else 15),('apparel',12 if sign==1 else 11)],'Coaxial hub ring, housing and end pin; independent of the lower leg pins.','H-01')
 p,n=measured('apparel',sleeve,axis=1)
 add('B-'+side+'02','Near-vertical rear swivel '+side,'rear',p,n,'measured_pin',[('apparel',sleeve),('Back_Gear',11 if sign==1 else 10)],'The ramp sleeve and rear-gear vertical sleeve share the same mounting region. Their axes and centers are slightly inconsistent in the authored mesh; linkage intent requires confirmation.','B-'+side+'01')
 p,n=measured('Back_Gear',clevis,lambda r:r['radius']>.047)
 add('B-'+side+'03','Short upper clevis pin '+side,'rear',p,n,'measured_pin',[('Back_Gear',clevis)],'Canted transverse pin in the short upper clevis. Ring planes are not perfectly parallel/coaxial; axis is the mean fitted ring normal.','B-'+side+'02')
 p,n=measured('Back_Gear',knee,lambda r:r['radius']>.11)
 add('B-'+side+'04','Main rear leg upper pin '+side,'rear',p,n,'measured_pin',[('Back_Gear',knee),('Back_Gear',leg)],'Large canted transverse joint approximately 15 degrees from X. Cap normals vary slightly across this mesh.','B-'+side+'03')
 add('B-'+side+'05','Rear lower knuckle '+side,'rear',center('Back_Gear',ankle),None,'inferred_attachment',[('Back_Gear',ankle),('Back_Gear',leg)],'Faceted link at the leg/shoe junction. Its bounding center is a locator only; no unique axle center or hinge axis is defined by circular geometry.','B-'+side+'04')
 lo,hi=bounds('Back_Gear',ankle);vv=[parts['Back_Gear']['v'][i] for i in parts['Back_Gear']['cc'][ankle]]
 p=mean([v for v in vv if v[1]<lo[1]+.04])
 add('B-'+side+'06','Rear skid/knuckle interface '+side,'rear',p,None,'inferred_attachment',[('Back_Gear',ankle),('Back_Gear',shoe)],'Lower contact-band estimate. Whether this seam is a second movable joint or a fixed shoe attachment cannot be established from the supplied static mesh.','B-'+side+'05')
models=prep.fbx_models(ROOT/'meshes/Ornithopter.FBX')
def normalize(p):return [-p[0]*meta['scale'],(p[1]-meta['datum'][1])*meta['scale'],(meta['datum'][2]-p[2])*meta['scale']]
hinge=normalize(models['apparel']['Lcl Translation'])
add('H-01','Landing ramp main hinge','ramp',hinge,[1,0,0],'authored_hinge',[('apparel',0)],'Original FBX apparel pivot lies at the forward lower edge of the ramp, within about 13 mm physical of the modeled edge line. Transverse X axis follows that edge; closure angle and final seating require a later pose solve.','airframe')
add('H-02','Tail ramp kick plate','ramp',kick_hinge,[-1,0,0],'user_confirmed_hinge',[('apparel',41)],'User-identified transverse piano hinge at the inboard angular transition across the full plate width. Positive rotation folds the complete plate upward. The fixed box frame below the plate remains with the ramp; no hidden hinge barrel is synthesized.','H-01')
for side,sign in [('R',1),('L',-1)]:
 foot,forepin,aftpin,spike,leg=(20,22,34,26,24) if sign==1 else (19,21,33,25,23)
 p,n=measured('apparel',spike)
 add('A-'+side+'01','Hooked anchor spike hinge '+side,'anchors',p,[1,0,0],'measured_pin',[('apparel',spike),('apparel',32)],'Round hole in hooked spike lies on the common transverse cross-shaft. Left and right spikes are coaxial, not separate arbitrary axes.','H-01')
 for suf,c,label in [('02',forepin,'Pointed support foot forward cross-pin'),('03',aftpin,'Anchor spike')]:
  p,n=measured('apparel',c)
  add('A-'+side+suf,label+' '+side,'anchors',p,n,'hardware_pin',[('apparel',foot),('apparel',c)]+([('apparel',leg)] if suf=='03' else []),'Visible transverse cylindrical pin. The exact moving-part assignment is not authored; cataloged as hardware rather than asserting an extra independent degree of freedom.','H-01')
 # User correction: the pointed anchor spike uses the same shaft as A-01.
 # Keep both coaxial controls in the ramp frame so support-leg movement cannot
 # carry A-03 away from that fixed axle.
 source_joint=next(j for j in joints if j['id']=='A-'+side+'01')
 anchor_joint=next(j for j in joints if j['id']=='A-'+side+'03')
 anchor_joint['centerLocal']=list(source_joint['centerLocal']);anchor_joint['centerM']=list(source_joint['centerM']);anchor_joint['axis']=list(source_joint['axis'])
 anchor_joint['status']='user_confirmed_hinge';anchor_joint['sharedAxleWith']=source_joint['id']
 anchor_joint['notes']='User-confirmed shared transverse axle with '+source_joint['id']+'. The anchor spike rotates in the main-ramp frame about this shaft, independently of the support-leg setting. The visible aft foot pin is not this assembly pivot.'
 anchor_joint['components'].append({'object':'apparel','component':32})
 lo,hi=bounds('apparel',leg);vv=[parts['apparel']['v'][i] for i in parts['apparel']['cc'][leg]]
 p=mean([v for v in vv if v[2]<lo[2]+.07])
 add('A-'+side+'04','Anchor spike support leg '+side,'anchors',p,None,'inferred_attachment',[('apparel',leg),('apparel',0)],'Square end meeting the ramp; estimated attachment location only. No separate circular upper pin was found.','H-01')

# Inventory the two inner chassis guides and adjacent front mount fittings.
guides=[]
for p in json.loads(asset.read_text())['parts']:
 if p['name']!='Fuz' or p['material']!='fuz':continue
 v=list(zip(*[iter(p['positions'])]*3));f=[([(i,-1,-1) for i in p['indices'][j:j+3]],'') for j in range(0,len(p['indices']),3)]
 for ids in prep.connected_components(f,v):
  lo=[min(v[i][k] for i in ids) for k in range(3)];hi=[max(v[i][k] for i in ids) for k in range(3)]
  if hi[1]<-.8 and hi[2]>-3.2 and lo[2]<-.9:
   guides.append({'firstVertex':min(ids),'vertexCount':len(ids),'boundsLocal':[lo,hi],'boundsM':[[q*metres for q in vv] for vv in [lo,hi]]})
# Explicit manual rig for the separate posing page. Each mesh component has
# one owner; parenting carries downstream parts without editing vertex buffers.
# The exploratory linkage tree is open at its closure seats, not a physics solve.
by_id={j['id']:j for j in joints}
for j in joints:
 slide=j['id'] in ['F-R01','F-L01']
 axis=j['axis']
 if axis is None:
  side=j['id'][2] if j['id'][0] in ['F','B','A'] else 'R'
  reference='F-'+side+'04' if j['group']=='front' else 'B-'+side+'04' if j['group']=='rear' else None
  axis=by_id[reference]['axis'] if reference else [1,0,0]
 parent=j['proposedParent']
 if j['id'].startswith('F-') and j['id'].endswith('06'):parent=j['id'][:3]+'07'
 if j['id'].startswith('F-') and j['id'].endswith('08'):parent=j['id'][:3]+'09'
 if j['id'].startswith('A-') and j['id'].endswith('02'):parent=j['id'][:3]+'03'
 j['manualControl']={'kind':'prismatic' if slide else 'revolute','axis':axis,
   'axisSource':'provisional' if j['axis'] is None else 'catalog',
   'parent':parent,'unit':'m' if slide else 'deg','min':0 if slide or j['id']=='H-02' else -180,'max':.5 if slide else 180,'step':.001 if slide else .05,
   'coupling':'front-carriage' if slide else None}
for c in inventory:
 name,n=c['object'],c['component']
 if name.startswith('nose'):
  side=name[-1];owner={0:'05',1:'04',2:'03',3:'04',4:'06',5:'06',6:'06',7:'07',8:'07',9:'08',10:'03'}[n]
  c['motionOwner']='F-'+side+owner
 elif name=='Fuz':
  c['motionOwner']='F-R02' if n==133 else 'F-L02' if n==137 else 'F-R01' if n in [134,135,136] else 'F-L01' if n in [138,139,140] else 'airframe'
 elif name=='Back_Gear':
  side='R' if n%2 else 'L';owner='06' if n<2 else '05' if n<4 else '04' if n<8 else '03' if n<10 else '02'
  c['motionOwner']='B-'+side+owner
 else:
  c['motionOwner']='H-02' if n==41 else 'H-01'
  pairs={7:('R','B','01'),8:('L','B','01'),11:('L','B','01'),12:('R','B','01'),13:('L','B','01'),14:('R','B','01'),15:('L','B','01'),16:('R','B','01'),17:('L','B','02'),18:('R','B','02'),19:('L','A','02'),20:('R','A','02'),21:('L','A','02'),22:('R','A','02'),23:('L','A','04'),24:('R','A','04'),25:('L','A','01'),26:('R','A','01'),33:('L','A','03'),34:('R','A','03')}
  if n in pairs:
   side,kind,owner=pairs[n];c['motionOwner']=kind+'-'+side+owner
# Stable color identities follow rigid motion ownership, shared by L/R pairs.
# The pointed anchor assembly retains its copper family, with distinct tones
# for spike, pin and support-leg controls.
assembly_colors={'F-01':'#7b61a8','F-02':'#d25c91','F-03':'#3a93c5',
 'F-04':'#70a34c','F-05':'#d4aa38','F-06':'#28a59a','F-07':'#dc6b54',
 'F-08':'#8f78bd','F-09':'#ba853e','B-01':'#337c83','B-02':'#b54e6d',
 'B-03':'#5268ad','B-04':'#a1ad39','B-05':'#9a6c4d','B-06':'#56a4a2',
 'A-01':'#bd4d37','A-02':'#cb8053','A-03':'#975a2d','A-04':'#e0b270','H-01':'#869895','H-02':'#a64ec4'}
assert len(set(assembly_colors.values()))==21
for j in joints:
 key=j['id'].replace('-R','-').replace('-L','-')
 j['displayColor']=assembly_colors[key];j['visualAssembly']=key
for c in inventory:
 owner=c['motionOwner']
 c['displayColor']='#89939a' if owner=='airframe' else by_id[owner]['displayColor']
 c['visualAssembly']='fixed-guide' if owner=='airframe' else by_id[owner]['visualAssembly']
for c in inventory:assert c['motionOwner'] in by_id or c['motionOwner']=='airframe'
for j in joints:
 seen=set();current=j
 while current['manualControl']['parent']!='airframe':
  assert current['id'] not in seen,'Manual rig cycle';seen.add(current['id']);current=by_id[current['manualControl']['parent']]

assert len({j['id'] for j in joints})==len(joints)
known_ids={j['id'] for j in joints}|{'airframe','front-slide'}
for j in joints:
 assert j['proposedParent'] in known_ids,j['id']
 for ref in j['components']:
  assert any(c['object']==ref['object'] and c['component']==ref['component'] for c in inventory),ref
 if j['axis'] is not None:assert abs(dot(j['axis'],j['axis'])-1)<1e-8,j['id']
source_names=['Ornithopter.obj','Ornithopter.FBX','cgtrader_optimized_Ornithopter.FBX','Ornithopter.dae','orthinopter.blend','Ornithopter_v3.STL','Ornithopterv_glass.STL','orniThopter.bip','Ornithopter.max']
report={'version':2,'preparedAssetSha256':hashlib.sha256(asset.read_bytes()).hexdigest(),'purpose':'Pivot catalog and standalone manual posing study; source geometry and production animations unchanged',
 'frame':{'axes':{'x':'aircraft right','y':'up','z':'aft; nose is -Z'},'origin':'eight-wing airframe datum, before scene placement of either aircraft','metresPerLocalUnit':metres,'airframeLengthM':22.86,'objScale':meta['scale'],'objDatum':meta['datum'],'frontMirrorMaxVertexErrorM':mirror_error*metres,'axisConvention':'Unoriented unit axes in the ground-rest pose; +/- axes describe the same hinge. No rotation sign or limits inferred.'},
 'sources':{n:{'sha256':hashlib.sha256((ROOT/'meshes'/n).read_bytes()).hexdigest()} for n in source_names},
 'formatReview':{'OBJ':'Ground-rest geometry and visible hardware used for measurements; 75 undercarriage connected components.','originalFBX':'Original object-level pivots retained; no separate internal gear-joint models.','optimizedFBX':'Generic translated object origins; does not retain the useful original gear pivots.','DAE':'Same named static assemblies with generic origins; no animation or skin controllers.','BLEND':'17 object blocks including camera/light, 15 mesh blocks, no armature or action blocks. No additional bone rig found.','STL':'Flattened ASCII triangle surfaces, no named articulation nodes or pivot metadata. Different export frame/scale; not substituted into scene.','BIP':'KeyShot scene format, not a skeletal Biped motion file. Named gear groups/transforms agree with original FBX; no finer joint hierarchy identified.','MAX':'Native 3ds Max compound file present; no installed native reader, so its scene/rig was not inspected.'},
 'flightReference':{'path':'reference-images/ornithopter-futuristic-helicopter-with-two-propellers-3d-model-c0ede6de28.jpg','observations':['Front skids tuck lengthwise under the nose, close to the belly.','Visible front leg pins remain exposed; gear does not disappear into a closed bay.','Single oblique view does not establish exact joint angles, slide distance, or hidden ramp linkage.'],'additionalViews':['08a01f3d66','126e069204','2326d8d1f0','3b761979c5','457b590097','c27090aa16']},
 'slide':{'id':'front-slide','jointIds':['F-R01','F-L01'],'coupled':True,'type':'prismatic','axis':[0,0,1],'parent':'airframe','travelM':.5,'travelLocal':.5/metres,'travelSource':'User approximate half of one 1 m grid square; not a verified hard stop.','limitsVerified':False,'guideHardware':guides,'notes':'Move the complete front carriage and its chassis-side swivel fittings together along the center spine. The front mesh objects alone exclude mount fittings baked into Fuz. Guide envelopes are measured. Cheeks/back plates are assigned to the shared slide; tongues/outer forks move under their respective inner swivels. Rail end-stop contacts remain to solve.'},
 'poseRig':{'version':1,'mirroredPairControls':True,'controlCount':21,'closedLinkagesSolved':False,'collisionLimitsSolved':False,'frontSlidesCoupled':True,'notes':'Manual rigid-component pose tree. All controls are 1 DoF; provisional axes and open closure seats are explicitly identified. No mesh scaling or synthetic hidden mechanism.'},
 'joints':joints,'components':inventory,'circularFeatures':allout,
 'limitations':['Manual posing axes and hierarchy are separate from the production simulation; static closed linkages and collisions are not automatically solved.','Measured circle centers identify geometric pin features, not engineering tolerances. Baked sleeves/caps are sometimes skewed or non-coaxial.','Unresolved attachment markers are end-band or bounds estimates, with null axes. They must not be used as solved pivots.','Component coverage includes all four gear/ramp objects plus 14 selected Fuz guide/bracket/tongue components. Unseen U-carriage bridge/piston geometry is not synthesized.']}
def rounded(v):
 if isinstance(v,float):return round(v,7)
 if isinstance(v,list):return [rounded(x) for x in v]
 if isinstance(v,dict):return {k:rounded(x) for k,x in v.items()}
 return v
out=ROOT/'eight-wing/catalog/undercarriage.json';out.write_text(json.dumps(rounded(report),indent=2)+'\n')
print(f'Cataloged {len(joints)} joint/hardware/attachment locations, {len(inventory)} components, plus front carriage slide. Wrote {out.relative_to(ROOT)}')

counts={s:sum(j['status']==s for j in joints) for s in sorted({j['status'] for j in joints})}
md=['''# Undercarriage pivot catalog

Survey of the supplied **ground-rest** mesh on `takeoff-landing`. Source geometry and production poses/animations are unchanged. A separate manual posing page uses the catalog.

Open the separate [manual posing page](../../undercarriage/) at
[localhost:8000/undercarriage/](http://127.0.0.1:8000/undercarriage/).
It shows the original gear, selectable components, pin axes and confidence markers.
The [JSON catalog](undercarriage.json) contains full measurements, source hashes,
component bounds, detected circular features and proposed parent relationships.
The `/undercarriage/` page provides manual 1-DoF posing controls; it does not solve collisions or closed linkage constraints automatically.

## Coordinate frame

- X: aircraft right; Y: upward; nose: −Z; aft: +Z.
- Coordinates below are **physical metres relative to the airframe datum**, before
  either aircraft's scene translation. They are not ground-height coordinates.
- Fuselage length: 22.86 m; the scene's grid spacing is 1 m.
- `centerLocal` in JSON uses the original CAD coordinates; multiply by
  `metresPerLocalUnit` for the coordinates below. Axis vectors are unitless.
- Front left/right geometry was checked against the reflected vertices: maximum
  discrepancy is under 0.1 mm physical (source OBJ quantization). Left front
  locators use the verified reflection of the right-side survey.
- R/L match source objects `nose_gear_R` / `nose_gear_L`. An axis and its negative
  describe the same hinge; actuation signs and motion limits remain unset.

## Coverage and confidence

All **75 connected components** of `nose_gear_R`, `nose_gear_L`, `Back_Gear` and
`apparel`, plus **14 Fuz guide/mount components**, were inventoried. The welded kick plate is split into one additional rigid part
(90 total). There are **40 catalog locations**, including the two linked slide entries. These are not 40 mechanically independent degrees of freedom: paired caps/rings belong
to common axes, fasteners may be fixed, and several attachment seams are unresolved.

''']
md.append('| Classification | Locations | Meaning |\n| --- | ---: | --- |')
meanings={'measured_pin':'Round pin, sleeve, hole or half-round seat measured from the mesh.','authored_hinge':'Original FBX pivot corroborated by the ramp edge.','hardware_pin':'Visible cylindrical pin; exact moving-part assignment unconfirmed.','user_confirmed_hinge':'User-identified piano hinge at the measured inboard slope transition.', 'user_confirmed_slide':'User-described coupled fore/aft carriage slide; visible bracket geometry located.', 'inferred_attachment':'Fastener midpoint or square-ended attachment estimate; not a solved hinge.'}
for s,n in counts.items():md.append(f'| {s} | {n} | {meanings[s]} |')
md.append('''
Circular features are detected from coplanar vertices on full rings or arcs of
at least 149°. Survey precision is not a manufacturing tolerance. The source
contains skewed caps/sleeves and imperfectly aligned bearing centers.

## Front skids and legs

Catalog v2 inserts the omitted mounting chain: **F-R01 / F-L01** are the paired
sliding brackets; **02** are the inner tongue swivels; the old **01** sleeves
are now **03**. Existing front IDs shift by two, recorded as `previousId` in JSON.
The upper/lower cheeks and back plates are extracted from Fuz components
134–136 / 138–140; tongues/outer forks are 133 / 137. Fixed guide/rib components
125–130 are shown separately. R/L slide values are synchronized as one shared
U-shaped carriage; no hidden bridge or piston mesh has been invented.

Each side has a near-vertical chassis sleeve, a large canted forward-leg upper
pin, a lower half-round leg seat, a diagonal link with paired attachment
fasteners, and an aft forked brace. The forward-leg transverse pins are canted
about **20° from X** in the ground-rest pose. Using global X for these pivots
would change the source geometry's intended articulation.

The diagonal-link attachments are located from paired fasteners, while the
brace has square-ended seats with no circular axle. Those attachment estimates
are listed separately and must be resolved before they become animation pivots.

The front gear's sleeve normals and sleeve cap-center line differ by roughly
3°. The adjacent upper round seat and large pin are also offset vertically by
about 16 mm physical. These are source-mesh discrepancies; this survey did not
move or straighten them.

### Front carriage slide

The user-specified motion is aft, **+Z**, approximately **0.5 m** (half of a 1 m
grid square). This remains an approximate requested travel, not a measured safe
end stop. The JSON includes measured guide/mount envelopes from `Fuz`.

The moving front assembly includes the selected chassis-side swivel fittings
from `Fuz`, as well as both front gear objects. Fixed center-rib/guide components
remain in place. The two slide controls are synchronized; exact rail-stop contact
still needs a pose solve before animation.

## Rear skids and legs

Each side has a ramp-side transverse hub, a near-vertical mounting sleeve, a
short upper clevis pin and a larger main-leg upper pin. The canted main-leg pins
are approximately **15° from X**. The mount spans components in **both**
`apparel` and `Back_Gear`, so the source object names are not a complete
mechanical hierarchy.

The lower ankle/knuckle and shoe interface are faceted attachments without
separately modeled round pins. They are cataloged as unresolved locators, with
**null axes**, rather than being assigned arbitrary pivot axes. Their eventual
motion may be coupled or fixed; the static mesh alone does not establish that.

## Ramp, ground supports and anchor spikes

`H-01` is the original FBX `apparel` pivot at the ramp's forward lower edge.
Its transverse X axis follows the modeled edge, approximately 13 mm physical
from that edge line. This is the ramp-closing hinge, distinct from all the
rear-gear hubs attached farther aft on the ramp.

There are two pointed anchor spikes with support legs and two hooked anchor spikes. The hooked
spikes have round holes on a **common X-axis cross-shaft** (`apparel / 32`).
Their two markers locate each spike on the same shaft; they do not imply two
non-coaxial hinges. Each pointed anchor spike also has two visible transverse
cross-pins. The forward cross-pin remains a hardware observation. The user identified the
A-R03/A-L03 assembly pivot as the **same axle as A-R01/A-L01**; A-03 therefore
uses that shared shaft center and X axis, rather than the visible aft foot pin.
Both controls are parented directly to the main ramp so support-leg movement
cannot displace the shared axle. The pointed spikes, their support legs and pins
use related copper tones in the posing page, separated by motion owner. The upper support-leg seats are square-ended and
unresolved.

The remaining long rails, reinforcements, covers, tabs and tip fittings are
included in the inventory. A nearby fastener or cosmetic seam does not by
itself establish another movable joint.

## In-flight reference and other formats

The supplied flight reference
`reference-images/ornithopter-futuristic-helicopter-with-two-propellers-3d-model-c0ede6de28.jpg`
shows front skids tucked lengthwise beneath the nose and close to the belly,
with exposed leg hardware. It supports the target folded silhouette. A single
oblique image does not establish exact angles, hidden pivots, slide travel, or
ramp linkage sequence. Ground-rest side, underside, and front reference renders
were also compared.

- **Original FBX:** retains useful object-level pivots but no internal gear-joint
  nodes. Its ramp pivot corroborates the mesh edge.
- **Optimized FBX / DAE:** retain named static assemblies with generic origins;
  DAE contains no animations or skin controllers. They provide no finer rig.
- **Blender:** 17 objects including camera/light, 15 meshes, no armature or
  action blocks. No additional bone rig was found.
- **STL exports:** flattened surfaces in a different export frame/scale, without
  joint names or pivot metadata. They were not imported over the current mesh.
- **BIP:** this file is a **KeyShot scene**, not a Biped skeletal animation.
  Its named gear groups/transforms agree with the original FBX; no finer
  articulation hierarchy was identified.
- **MAX:** the native compound file is present, but no native 3ds Max reader is
  installed; its scene/rig was not inspected.

## Joint and attachment locations

Centers are shown to 1 mm for convenient comparison, not as a claim of 1 mm
mechanical accuracy. Unknown axes are deliberately left unresolved.

| ID | Location | Center X, Y, Z (m) | Axis X, Y, Z | Classification | Source components |
| --- | --- | --- | --- | --- | --- |''')
for j in joints:
 p=', '.join(f'{x:.3f}' for x in j['centerM']);n=', '.join(f'{x:.3f}' for x in j['axis']) if j['axis'] else 'unresolved'
 refs='; '.join(f"{c['object']} / {c['component']}" for c in j['components'])
 md.append(f"| {j['id']} | {j['label']} | {p} | {n} | {j['status']} | {refs} |")
md.append('''
## Complete component inventory

Component IDs are per named object, welded at 0.0001 local units and sorted by
minimum Z then first vertex. The inspector verifies counts and first-vertex
identities against the catalog before displaying labels. UV/normal splits can
increase vertex counts without creating another mechanical component.

| Object | Component | Description | Vertices |
| --- | ---: | --- | ---: |''')
for c in inventory:md.append(f"| {c['object']} | {c['component']} | {c['role']} | {c['vertexCount']} |")
md.append('''
## Tail ramp kick plate

`H-02` is a separate central control, parented to the main ramp hinge `H-01`.
Its transverse axis spans the full plate at the **inboard angular transition**
(upper seam: local Y −1.7925648, Z 4.0178111). The kick plate includes the first
angled panel and the thin aft panel through the trailing edge, not just the lip
beyond the ramp box. Positive degrees fold it upward; zero preserves the source
mesh. Its 30 existing triangles are partitioned from source `apparel / 0` into
rigid component `41`; the remaining deck is still component `0`. No triangle is
duplicated/removed, and the original vertices, UVs and normals remain unchanged.
The box frame and rear fittings beneath the plate remain with the main ramp.
Existing pose IDs and stored values are preserved; older JSON defaults `H-02`
to zero. `user_confirmed_hinge` distinguishes the described piano joint from an
FBX-authored transform; no unseen barrel hardware has been added.

## Manual pose controls

The `/undercarriage/` page supplies **21 controls**: one slider for each mirrored
left/right pair plus the central ramp hinge and kick plate. The front slide pair is synchronized.
Left rotations are computed from the reflected axial vector and the catalog's
axis orientation; a mirrored rotation may use the same or opposite numeric sign.
The full airframe is visible by default with its original surface materials.
Each pivot pair has a stable assembly color shared by its mesh components,
markers and slider swatch. Selecting a parent highlights all downstream moving
parts while retaining the child assembly colors. Every component is assigned to one rigid motion
owner; moving a parent carries its downstream parts. All-zero settings reproduce
the authored ground pose. Rotations never resize mesh components.

Circular axes use catalog measurements; unknown attachment axes use explicitly
marked **provisional** transverse axes. The manual tree is open at closure seats:
independently posing the sliders does not solve four-bar/actuator loop closure
or collisions. Use the markers and mesh seats to determine a consistent pose.
The copied JSON includes both sides' computed values, units, axes, parent
assignments and the mirror sign for each pair. Browser
storage preserves the current pose; Reset returns to the authored ground pose.

## Reproduce the survey

With the existing local prepared meshes present:

```sh
python3 eight-wing/tools/catalog-undercarriage.py
```

The script only reads source/prepared meshes and rewrites the two derived catalog
files. It does not prepare/reimport meshes or change any poses. Licensed assets
remain in the ignored `meshes/` and `reference-images/` folders.

Before implementing takeoff/landing: resolve the flagged square-ended
attachments and imperfectly coaxial sleeves, validate the front-slide rail stop,
and solve fold/closure angles and stops against the flight
reference. No timing, actuator waits, or takeoff/landing sequence has been introduced.
Manual sliders use exploratory +/-180 degree ranges and the approximate 0–0.5 m
slide range; these are not verified mechanical/collision limits. Unresolved axes
use explicitly marked provisional transverse axes in the posing page.
''')
(ROOT/'eight-wing/catalog/undercarriage.md').write_text('\n'.join(md)+'\n')
