"""Measure the eight socket rims in the supplied OBJ edition (source units).

The probes select existing vertices; they do not prescribe finished socket
centres, dimensions or cant. Circular arcs are isolated from fuselage trim edges.
"""
import math
import itertools
import random

def dot(a,b): return sum(x*y for x,y in zip(a,b))
def sub(a,b): return [x-y for x,y in zip(a,b)]
def cross(a,b): return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
def unit(a): return [x/math.sqrt(dot(a,a)) for x in a]

def solve(a,b):
    rows=[r[:]+[v] for r,v in zip(a,b)]
    size=len(rows)
    for i in range(size):
        j=max(range(i,size),key=lambda j:abs(rows[j][i]));rows[i],rows[j]=rows[j],rows[i]
        d=rows[i][i]
        if abs(d)<1e-12: raise ValueError('Degenerate socket fit')
        rows[i]=[x/d for x in rows[i]]
        for j in range(size):
            if j!=i:
                d=rows[j][i];rows[j]=[x-d*y for x,y in zip(rows[j],rows[i])]
    return [rows[i][size] for i in range(size)]

def least_squares(rows,rhs):
    size=len(rows[0])
    return solve([[sum(r[i]*r[j] for r in rows) for j in range(size)] for i in range(size)],
                 [sum(r[i]*y for r,y in zip(rows,rhs)) for i in range(size)])

def circular_arc(points,low=.69,high=.705):
    best=[];best_radius=math.inf
    for a,b,c in itertools.combinations(points,3):
        ab,ac=sub(b,a),sub(c,a);normal=cross(ab,ac)
        if dot(normal,normal)<.005:continue
        n=unit(normal);u=unit(ab);v=cross(n,u)
        bx=math.sqrt(dot(ab,ab));cx,cy=dot(ac,u),dot(ac,v)
        center=[a[k]+u[k]*bx/2+v[k]*(cx*cx+cy*cy-bx*cx)/(2*cy) for k in range(3)]
        radius=math.dist(center,a)
        if not low<radius<high:continue
        hits=[q for q in points if abs(dot(n,sub(q,a)))<.0003 and abs(math.dist(q,center)-radius)<.0003]
        if len(hits)>len(best) or (len(hits)==len(best) and radius<best_radius):best,best_radius=hits,radius
    if len(best)<15:raise ValueError('No adequate circular rim arc')
    return best

def measure_sockets(vertices,faces):
    unique=sorted({vertices[i] for face,_ in faces for i,_,_ in face})
    # Region probes for the supplied named stations. Both sides are measured.
    probes={'rotor1':(1.80225,3.42120,9.56873,-6.94),
            'rotor002':(1.68353,3.51967,7.65399,-6.94),
            'rotor006':(1.69906,5.64576,9.56872,26.72),
            'rotor008':(1.3554,5.594,7.68843,17.33)}
    opposite={'rotor1':'rotor003','rotor002':'rotor004','rotor006':'rotor005','rotor008':'rotor007'}
    for name,(x,y,z,a) in list(probes.items()):probes[opposite[name]]=(-x,y,z,a)
    result={}
    for name,(x,y,z,angle) in probes.items():
        side=1 if x>0 else -1;probe=[x,y,z]
        axis=[side*math.cos(math.radians(angle)),math.sin(math.radians(angle)),0]
        upper_aft=name in ('rotor007','rotor008')
        if upper_aft:
            # Select the connected thin annular rim facets; the rear cups have
            # trimmed lips so a planar-ring selector would omit real rim edges.
            selected=set()
            for face,_ in faces:
                if len(face)!=4: continue
                ps=[vertices[i] for i,_,_ in face]
                if any(math.dist(q,probe)>.85 for q in ps): continue
                lengths=sorted(math.dist(a,b) for a,b in zip(ps,ps[1:]+ps[:1]))
                if .008<lengths[0]<.025 and lengths[1]<.025 and .08<lengths[2]<.3 and lengths[3]<.3:
                    selected.update(ps)
            points=sorted(selected)
        else:
            points=[q for q in unique if abs(dot(axis,sub(q,probe)))<.003 and .65<math.dist(q,probe)<.73]
        if len(points)<40: raise ValueError(f'Incomplete rim selection: {name}, {len(points)} vertices')
        inner=circular_arc(points)
        outer=circular_arc(points,.706,.710)
        a,b,c=least_squares([[q[1],q[2],1] for q in inner],[q[0] for q in inner])
        axis=unit([side,-side*a,-side*b]);u=unit(cross(axis,[0,0,1]));v=cross(axis,u)
        # Use the mean plane (not an arbitrary rim vertex) for the resting centre.
        origin=[sum(q[k] for q in inner)/len(inner) for k in range(3)]
        xy=[(dot(sub(q,origin),u),dot(sub(q,origin),v)) for q in inner]
        aa,bb,_=least_squares([[x,y,1] for x,y in xy],[-(x*x+y*y) for x,y in xy])
        center=[origin[k]-aa/2*u[k]-bb/2*v[k] for k in range(3)]
        radius=sum(math.dist(q,center) for q in inner)/len(inner)
        result[name]={'rimCenter':center,'axis':axis,'cantDeg':math.degrees(math.asin(axis[1])),
                      'rimVertices':len(inner),'openingRadius':radius,
                      'innerEdgeDiameter':max(math.dist(a,b) for a in inner for b in inner),
                      'outerEdgeDiameter':max(math.dist(a,b) for a in outer for b in outer),
                      'nonplanarity':max(abs(dot(axis,sub(q,center))) for q in inner),
                      'circleFitError':max(abs(math.dist(q,center)-radius) for q in inner)}
    return result

def fit_exterior_curvature(vertices,faces,sockets):
    """Fit the original exterior spherical patches, then mirror each pair.

    Vertices and socket records are in the same final metre coordinates. Only
    exterior `fuz` material participates; interior trim edges are excluded.
    RANSAC requires multiple axial levels, avoiding arbitrary single-ring fits.
    """
    points=sorted({tuple(vertices[i]) for face,material in faces if material=='fuz' for i,_,_ in face})
    pairs={'rotor003':'rotor1','rotor004':'rotor002','rotor005':'rotor006','rotor007':'rotor008'}
    for name,opposite in pairs.items():
        socket=sockets[name];origin=socket['rimCenter'];axis=socket['axis'];r=socket['openingRadius']
        candidates=[]
        for p in points:
            q=sub(p,origin);d=dot(q,axis);radial2=dot(q,q)-d*d
            if -1.25*r<d<.08*r and (.63*r)**2<radial2<(1.22*r)**2 and dot(q,q)<(1.6*r)**2:candidates.append(q)
        rng=random.Random(128);best=[];tolerance=r*.00073
        for _ in range(10000):
            sample=rng.sample(candidates,4)
            try:fit=solve([[2*x for x in q]+[1] for q in sample],[dot(q,q) for q in sample])
            except ValueError:continue
            center=fit[:3];rr=fit[3]+dot(center,center);depth=-dot(center,axis)
            tangent2=max(0,dot(center,center)-depth*depth)
            if not r*r<rr<(1.45*r)**2 or not -.06*r<depth<r or tangent2>(.35*r)**2:continue
            radius=math.sqrt(rr)
            hits=[q for q in candidates if abs(math.dist(q,center)-radius)<tolerance]
            if len(hits)<=len(best):continue
            span=max(dot(q,axis) for q in hits)-min(dot(q,axis) for q in hits)
            if span<.145*r:continue
            best=hits
        if len(best)<40:raise ValueError(f'Insufficient exterior curvature at {name}')
        fit=least_squares([[2*x for x in q]+[1] for q in best],[dot(q,q) for q in best])
        offset=fit[:3];center=[origin[i]+offset[i] for i in range(3)];radius=math.sqrt(fit[3]+dot(offset,offset))
        errors=[abs(math.dist(q,offset)-radius) for q in best]
        record={'center':center,'radius':radius,'fittedVertices':len(best),
                'rmsError':math.sqrt(sum(x*x for x in errors)/len(errors)),'maxError':max(errors)}
        if record['rmsError']>.0003:raise ValueError(f'Exterior fit too loose at {name}')
        for target,c in [(name,center),(opposite,[-center[0],center[1],center[2]])]:
            s=sockets[target];delta=sub(c,s['rimCenter']);depth=-dot(delta,s['axis'])
            s['exteriorSphere']={**record,'center':c,'insertionDepth':depth,
                'lateralCorrection':math.sqrt(max(0,dot(delta,delta)-depth*depth))}
