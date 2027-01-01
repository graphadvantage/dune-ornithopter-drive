"""Clip airframe surfaces inside the concentric root clearance pockets.

The cutting solid is a fine convex polyhedron circumscribed about a 405 mm
sphere. It contains the complete 400 mm cowl envelope. Retained surface UVs and
normals are interpolated at cuts; source assets and root poses are untouched.
"""
import math

def dot(a,b): return sum(x*y for x,y in zip(a,b))
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(v):
    length=math.sqrt(dot(v,v));return tuple(x/length for x in v)

def sphere_planes(radius):
    t=(1+math.sqrt(5))/2
    vertices=[unit(v) for v in [(-1,t,0),(1,t,0),(-1,-t,0),(1,-t,0),(0,-1,t),(0,1,t),(0,-1,-t),(0,1,-t),(t,0,-1),(t,0,1),(-t,0,-1),(-t,0,1)]]
    faces=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    for _ in range(3):
        edges={};next_faces=[]
        def middle(a,b):
            key=tuple(sorted((a,b)))
            if key not in edges:
                edges[key]=len(vertices);vertices.append(unit(tuple(x+y for x,y in zip(vertices[a],vertices[b]))))
            return edges[key]
        for a,b,c in faces:
            ab,bc,ca=middle(a,b),middle(b,c),middle(c,a)
            next_faces.extend([(a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca)])
        faces=next_faces
    planes=[]
    for a,b,c in faces:
        n=unit(cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[a])))
        if dot(n,vertices[a])<0:n=tuple(-x for x in n)
        planes.append((n,radius))
    return planes

def closest_squared(p,a,b,c):
    ab,ac,ap=sub(b,a),sub(c,a),sub(p,a);d1,d2=dot(ab,ap),dot(ac,ap)
    if d1<=0 and d2<=0:return dot(ap,ap)
    bp=sub(p,b);d3,d4=dot(ab,bp),dot(ac,bp)
    if d3>=0 and d4<=d3:return dot(bp,bp)
    vc=d1*d4-d3*d2
    if vc<=0 and d1>=0 and d3<=0:
        t=d1/(d1-d3);q=tuple(a[i]+t*ab[i] for i in range(3));return dot(sub(p,q),sub(p,q))
    cp=sub(p,c);d5,d6=dot(ab,cp),dot(ac,cp)
    if d6>=0 and d5<=d6:return dot(cp,cp)
    vb=d5*d2-d1*d6
    if vb<=0 and d2>=0 and d6<=0:
        t=d2/(d2-d6);q=tuple(a[i]+t*ac[i] for i in range(3));return dot(sub(p,q),sub(p,q))
    va=d3*d6-d5*d4
    if va<=0 and d4-d3>=0 and d5-d6>=0:
        t=(d4-d3)/((d4-d3)+(d5-d6));q=tuple(b[i]+t*(c[i]-b[i]) for i in range(3));return dot(sub(p,q),sub(p,q))
    n=cross(ab,ac);length=dot(n,n)
    return dot(ap,n)**2/length if length>1e-24 else min(dot(ap,ap),dot(bp,bp),dot(cp,cp))

def clip(polygon,n,d,center,inside):
    result=[]
    for a,b in zip(polygon,polygon[1:]+polygon[:1]):
        da,db=dot(n,sub(a[:3],center))-d,dot(n,sub(b[:3],center))-d
        keep_a=da<=0 if inside else da>=0;keep_b=db<=0 if inside else db>=0
        if keep_a:result.append(a)
        if keep_a!=keep_b:
            t=da/(da-db);result.append(tuple(x+t*(y-x) for x,y in zip(a,b)))
    return result

def subtract_triangle(triangle,center,planes):
    polygon=triangle;outside=[]
    for n,d in planes:
        values=[dot(n,sub(v[:3],center))-d for v in polygon]
        if max(values)<=0:continue
        if min(values)>=0:
            outside.append(polygon);return outside
        piece=clip(polygon,n,d,center,False)
        if len(piece)>=3:outside.append(piece)
        polygon=clip(polygon,n,d,center,True)
        if len(polygon)<3:return outside
    return outside

def cut_socket_clearance(parts,sockets,radius=.405):
    planes=sphere_planes(radius)
    report=[]
    for name,socket in sockets.items():
        center=tuple(socket.get('exteriorSphere',{}).get('center',socket['rimCenter']));changed=0
        for part in parts:
            if part['name']!='Fuz':continue
            positions,normals,uv=part['positions'],part['normals'],part['uv']
            indices=[]
            for k in range(0,len(part['indices']),3):
                ids=part['indices'][k:k+3]
                triangle=[tuple(positions[i*3:i*3+3]+normals[i*3:i*3+3]+uv[i*2:i*2+2]) for i in ids]
                # The tangent-plane sphere exceeds radius by less than 1 mm.
                # Include this shell in broad phase, preserving all remote faces.
                if closest_squared(center,*(v[:3] for v in triangle))>(radius+.001)**2:
                    indices.extend(ids);continue
                polygons=subtract_triangle(triangle,center,planes)
                if len(polygons)==1 and polygons[0]==triangle:
                    indices.extend(ids);continue
                changed+=1
                for polygon in polygons:
                    for j in range(1,len(polygon)-1):
                        tri=[polygon[0],polygon[j],polygon[j+1]]
                        n=cross(sub(tri[1][:3],tri[0][:3]),sub(tri[2][:3],tri[0][:3]))
                        if dot(n,n)<1e-20:continue
                        for vertex in tri:
                            indices.append(len(positions)//3)
                            positions.extend(round(x,7) for x in vertex[:3])
                            normal=vertex[3:6];normal=unit(normal) if dot(normal,normal)>1e-20 else (0,1,0)
                            normals.extend(round(x,7) for x in normal);uv.extend(vertex[6:8])
            part['indices']=indices
        report.append({'socket':name,'center':list(center),'clearanceRadius':radius,'modifiedSourceTriangles':changed})
    return report
