#!/usr/bin/env python3
"""Prepare the user's local purchased OBJ, without changing any source assets.

Generated mesh/textures live under the already ignored meshes/ directory.
Run from any directory: python3 eight-wing/tools/prepare-assets.py
"""
from pathlib import Path
from collections import defaultdict
import json
import struct
import subprocess
from socket_fit import measure_sockets,fit_exterior_curvature
from cup_clearance import cut_socket_clearance

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'meshes'
OUTPUT = SOURCE / 'eight-wing'
CARBON_LENGTH = 8.94
TARGET_CUP_RADIUS = .405
INITIAL_AIRFRAME_SCALE = .3255182257436125
AIRFRAME_SCALE_FACTOR = 1.815


def fbx_models(path):
    """Read authored pivots from the supplied binary FBX 7400 metadata."""
    data = path.read_bytes()
    if data[:18] != b'Kaydara FBX Binary':
        raise ValueError('Expected the supplied binary FBX')
    if struct.unpack_from('<I', data, 23)[0] != 7400:
        raise ValueError('This metadata reader supports the supplied FBX 7400 edition only')
    cursor = 27

    def prop():
        nonlocal cursor
        kind = chr(data[cursor]); cursor += 1
        formats = {'Y': 'h', 'C': '?', 'I': 'i', 'F': 'f', 'D': 'd', 'L': 'q'}
        if kind in formats:
            fmt = '<' + formats[kind]
            value = struct.unpack_from(fmt, data, cursor)[0]
            cursor += struct.calcsize(fmt)
            return value
        if kind in 'SR':
            length = struct.unpack_from('<I', data, cursor)[0]; cursor += 4
            value = data[cursor:cursor+length]; cursor += length
            return value.decode(errors='replace') if kind == 'S' else None
        if kind in 'fdlibc':
            count, encoding, length = struct.unpack_from('<III', data, cursor)
            cursor += 12 + length
            return {'array': kind, 'count': count}
        raise ValueError('Unknown FBX property ' + kind)

    def nodes(end):
        nonlocal cursor
        result = []
        while cursor + 13 <= end:
            stop, count, length, name_length = struct.unpack_from('<IIIB', data, cursor)
            cursor += 13
            if stop == 0:
                break
            name = data[cursor:cursor+name_length].decode(); cursor += name_length
            properties = [prop() for _ in range(count)]
            children = nodes(stop) if cursor < stop else []
            cursor = stop
            result.append((name, properties, children))
        return result

    models = {}
    for kind, properties, children in nodes(len(data)):
        if kind != 'Objects':
            continue
        for name, props, sub in children:
            if name != 'Model':
                continue
            values = {}
            for tag, _, rows in sub:
                if tag == 'Properties70':
                    values = {p[0]: p[4:] for _, p, _ in rows if p}
            models[props[1].split('\0')[0]] = values
    return models


def connected_components(faces, vertices):
    indices = {i for face, _ in faces for i, _, _ in face}
    parent = {i: i for i in indices}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i

    def union(a, b):
        parent[find(b)] = find(a)

    welded = {}
    for i in indices:
        key = tuple(round(v, 4) for v in vertices[i])
        if key in welded:
            union(i, welded[key])
        else:
            welded[key] = i
    for face, _ in faces:
        for vertex in face[1:]:
            union(face[0][0], vertex[0])
    groups = defaultdict(list)
    for i in indices:
        groups[find(i)].append(i)
    return list(groups.values())


def main():
    vertices, normals, uv, objects = [], [], [], {}
    current = None; material = 'fuz'
    for line in (SOURCE / 'Ornithopter.obj').open():
        fields = line.split()
        if not fields:
            continue
        tag = fields[0]
        if tag == 'v':
            vertices.append(tuple(map(float, fields[1:4])))
        elif tag == 'vn':
            normals.append(tuple(map(float, fields[1:4])))
        elif tag == 'vt':
            uv.append(tuple(map(float, fields[1:3])))
        elif tag == 'o':
            current = ' '.join(fields[1:]); objects[current] = []
        elif tag == 'usemtl':
            material = fields[1]
        elif tag == 'f':
            face = []
            for field in fields[1:]:
                parts = field.split('/')
                face.append(tuple(int(p)-1 if p else -1 for p in parts))
            objects[current].append((face, material))

    # Match the real carbon blade component, rather than guessing an artist's
    # hidden hinge coordinate. The original airframe is scaled UNIFORMLY.
    carbon = max(connected_components(objects['rotor1'], vertices),
                 key=lambda indices: max(vertices[i][0] for i in indices)-min(vertices[i][0] for i in indices))
    carbon_start = min(vertices[i][0] for i in carbon)
    carbon_end = max(vertices[i][0] for i in carbon)
    sockets = measure_sockets(vertices, objects['Fuz'])
    scale = INITIAL_AIRFRAME_SCALE * AIRFRAME_SCALE_FACTOR
    source_models = fbx_models(SOURCE / 'Ornithopter.FBX')
    rotor_names = [name for name in objects if name.lower().startswith('rotor')]
    if len(rotor_names) != 8:
        raise ValueError('Expected eight separately named original wing/root assemblies')
    rotor_pivots = {name: source_models[name]['Lcl Translation'] for name in rotor_names}
    datum_z = sum(p[2] for p in rotor_pivots.values())/8
    body_indices = {i for face, _ in objects['Fuz'] for i, _, _ in face}
    body_low = [min(vertices[i][k] for i in body_indices) for k in range(3)]
    body_high = [max(vertices[i][k] for i in body_indices) for k in range(3)]
    datum_y = (body_low[1]+body_high[1])/2

    def normalize(point):
        x, y, z = point
        return [-x*scale, (y-datum_y)*scale, (datum_z-z)*scale]

    output_parts = []
    for original_name, faces in objects.items():
        if original_name in rotor_names:
            continue  # Delete all original wings AND their complete root assemblies.
        splits = defaultdict(list)
        for face, mat in faces:
            name = original_name
            splits[(name, mat)].append(face)
        for (name, mat), part_faces in splits.items():
            positions, texcoords, norm, indices, lookup = [], [], [], [], {}
            for face in part_faces:
                mapped = []
                for key in face:
                    if key not in lookup:
                        vi, ti, ni = key
                        p = normalize(vertices[vi])
                        n = normals[ni] if ni >= 0 else (0,1,0)
                        lookup[key] = len(positions)//3
                        positions.extend(round(x, 7) for x in p)
                        norm.extend(round(x, 7) for x in (-n[0], n[1], -n[2]))
                        texcoords.extend(uv[ti] if ti >= 0 else (0,0))
                    mapped.append(lookup[key])
                for i in range(1, len(mapped)-1):
                    indices.extend([mapped[0], mapped[i], mapped[i+1]])
            output_parts.append({'name': name, 'material': mat, 'positions': positions,
                                 'normals': norm, 'uv': texcoords, 'indices': indices,
                                 'pose': 'authored ground rest'})

    metadata = {'source': 'Ornithopter.obj', 'pivotSource': 'Ornithopter.FBX', 'units': 'metres',
                'scale': scale, 'relativeScale': AIRFRAME_SCALE_FACTOR,
                'scaleMethod': 'Uniform 1.815x scale relative to the original wing-matched airframe preview',
                'sourceCarbonStart': carbon_start, 'sourceCarbonEnd': carbon_end,
                'carbonLength': CARBON_LENGTH, 'datum': [0,datum_y,datum_z],
                'airframeLength': (body_high[2]-body_low[2])*scale,
                'originalRootPivots': {name: normalize(p) for name, p in rotor_pivots.items()},
                'targetCupRadius': sockets['rotor005']['openingRadius']*scale,
                'cowlClearanceRadius': TARGET_CUP_RADIUS,
                'sockets': {name: {**s, 'rimCenter': normalize(s['rimCenter']),
                    'axis': [-s['axis'][0],s['axis'][1],-s['axis'][2]],
                    'openingRadius':s['openingRadius']*scale,
                    'innerEdgeDiameter':s['innerEdgeDiameter']*scale,
                    'outerEdgeDiameter':s['outerEdgeDiameter']*scale,
                    'nonplanarity':s['nonplanarity']*scale} for name,s in sockets.items()},
                'removedObjects': rotor_names, 'gear': 'authored ground rest', 'ramp': 'authored ground rest',
                'sourceObjects': list(objects), 'triangles': sum(len(p['indices'])//3 for p in output_parts)}
    fit_exterior_curvature([normalize(v) for v in vertices],objects['Fuz'],metadata['sockets'])
    metadata['seatMode']='concentric exterior curvature'
    metadata['cupClearancePockets']=cut_socket_clearance(output_parts,metadata['sockets'])
    metadata['triangles']=sum(len(p['indices'])//3 for p in output_parts)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / 'airframe.json').write_text(json.dumps({'metadata': metadata, 'parts': output_parts}, separators=(',',':')))
    texture_names = {'fuz': ['Base_Color','Normal','Roughness','Metallic','Mixed_AO'],
                     'int': ['Base_Color','Normal','Roughness','Metallic'],
                     'glass': ['Base_Color','Roughness','Metallic','Opacity','Emissive']}
    selected = [f'PBR/{material}_{name}.jpg' for material, names in texture_names.items() for name in names]
    subprocess.run(['tar','-xf',str(SOURCE/'Textures.7z'),'-C',str(OUTPUT),*selected], check=True)
    (OUTPUT / 'manifest.json').write_text(json.dumps(metadata, indent=2))
    print(json.dumps(metadata, indent=2))
    print(f'Prepared {len(output_parts)} material groups and {len(selected)} PBR maps in {OUTPUT}')


if __name__ == '__main__':
    main()
