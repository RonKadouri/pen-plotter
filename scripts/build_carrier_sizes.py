"""Makes the pen carrier in the size of each test ring, with as many dents in its head as the ring has dots.

Run with `python3 scripts/build_carrier_sizes.py` after changing scripts/models/pen-carrier.3mf, the carrier
as it was designed, which is the size of the ring with two dots. Only the two bands that slide in the mount
change: the bore, the cone, the finger that grips the pen and the rib stay as they are.
"""
import math
import re
import struct
import zipfile
from collections import Counter
from pathlib import Path

from carrier_marks import marked

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "models" / "pen-carrier.3mf"
MODELS = ROOT.parent / "public" / "models"
MESH_FILE = "3D/3dmodel.model"
NAMES = ("pen_carrier_fixed_height", "נושא העט")
AXIS = (87.982, 90.0)
"""How much larger than the source each one is, on the radius."""
CHANGES = {1: -0.05, 2: 0.0, 3: 0.05, 4: 0.10}
"""The size it was designed in has the plain name."""
FILES = {1: "a1-mini-pen-carrier-1-dot", 2: "a1-mini-pen-carrier", 3: "a1-mini-pen-carrier-3-dots", 4: "a1-mini-pen-carrier-4-dots"}

SHOULDER = 38.0
"""Height, and how much of the change applies there. The bands have chamfered ends."""
BANDS = ((38.0, 1.0), (52.0, 1.0), (52.6, 0.0), (70.4, 0.0), (71.0, 1.0), (91.2, 1.0), (92.0, 0.0))
OUTSIDE = 7.2
RIB_FROM = 8.2
"""The rib's and the slot's sides are flat, at these distances from the middle. Points on them stay on them."""
FLAT_SIDES = (2.7, 3.2, 3.4)
NEAR = 0.01
FLAT_AREA = 1e-6


def share_at(z):
    for (low, before), (high, after) in zip(BANDS, BANDS[1:]):
        if low - NEAR <= z <= high + NEAR:
            return before + (after - before) * min(1, max(0, (z - low) / (high - low)))
    return 0.0


def moved(point, change):
    x, y, z = point[0] - AXIS[0], point[1] - AXIS[1], point[2]
    radius = math.hypot(x, y)
    by = change * share_at(z)
    if by == 0 or not OUTSIDE < radius < RIB_FROM:
        return point
    larger = radius + by
    if any(abs(abs(y) - side) < NEAR for side in FLAT_SIDES):
        return (AXIS[0] + math.copysign(math.sqrt(larger**2 - y**2), x), point[1], z)
    return (AXIS[0] + x * larger / radius, AXIS[1] + y * larger / radius, z)


def cut_at_shoulder(vertices, faces):
    """Some walls run from the head into the band in one piece. Afterwards every face is on one side."""
    points, places = list(vertices), {}
    side = [0 if abs(z - SHOULDER) < NEAR else math.copysign(1, z - SHOULDER) for _, _, z in vertices]

    def crossing(a, b):
        key = (min(a, b), max(a, b))
        if key not in places:
            (p, q) = (vertices[key[0]], vertices[key[1]])
            t = (SHOULDER - p[2]) / (q[2] - p[2])
            places[key] = len(points)
            points.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), SHOULDER))
        return places[key]

    result = []
    for face in faces:
        loop = []
        for a, b in zip(face, face[1:] + face[:1]):
            loop.append((a, side[a]))
            if side[a] * side[b] < 0:
                loop.append((crossing(a, b), 0))
        is_flat = all(value == 0 for _, value in loop)
        for wanted in (1, -1):
            part = [index for index, value in loop if value * wanted >= 0]
            if (is_flat and wanted < 0) or any(value * wanted > 0 for _, value in loop):
                result.extend((part[0], part[k], part[k + 1]) for k in range(1, len(part) - 1))
    return points, result


def split_edge(faces, edge, middle):
    """Puts a point into an edge of the one face that runs along it in this direction."""
    for n, face in enumerate(faces):
        for k in range(3):
            if (face[k], face[(k + 1) % 3]) == edge:
                far = face[(k + 2) % 3]
                faces[n:n + 1] = [(edge[0], middle, far), (middle, edge[1], far)]
                return


def close_step(faces, points, a, b, twins):
    """Closes the step along an edge of the head: from a to b, up to where the band's edge went."""
    up_a, up_b = twins.get(a, a), twins.get(b, b)
    if a in twins and b in twins:
        faces.extend([(a, b, up_b), (a, up_b, up_a)])
        return
    if a not in twins and b not in twins:
        return
    still, old, new = (a, b, up_b) if b in twins else (b, a, up_a)
    (sx, sy, _), (ox, oy, _), (nx, ny, _) = points[still], points[old], points[new]
    if abs((ox - sx) * (ny - sy) - (oy - sy) * (nx - sx)) > FLAT_AREA:
        faces.append((a, b, new))
        return
    # The point moved along the edge itself, so there is no step but one edge is longer than the other.
    is_longer = math.dist(points[still], points[new]) > math.dist(points[still], points[old])
    if is_longer:
        split_edge(faces, (up_a, up_b), old)
    else:
        split_edge(faces, (b, a), new)


def resized(source_vertices, source_faces, change):
    """The walls below the shoulder stay. Where one continues the band, as at the finger's slot, a small step
    is left between the two and closed. The flat shoulder itself only gets a little narrower or wider."""
    vertices, faces = cut_at_shoulder(source_vertices, source_faces)
    points, twins = list(vertices), {}
    for index, vertex in enumerate(vertices):
        target = moved(vertex, change)
        if target != vertex:
            twins[index] = len(points)
            points.append(target)
    is_upper = [min(vertices[i][2] for i in face) > SHOULDER - NEAR for face in faces]
    result = [tuple(twins.get(i, i) for i in face) if upper else face for face, upper in zip(faces, is_upper)]
    owner = {(face[k], face[(k + 1) % 3]): n for n, face in enumerate(faces) for k in range(3)}
    for (a, b), n in owner.items():
        if is_upper[n] and not is_upper[owner[(b, a)]]:
            close_step(result, points, a, b, twins)
    used = sorted({i for face in result for i in face})
    order = {old: new for new, old in enumerate(used)}
    return [points[i] for i in used], [tuple(order[i] for i in face) for face in result]


def check(vertices, faces):
    """A slicer needs a closed surface: every edge used once in each direction."""
    edges = Counter((face[k], face[(k + 1) % 3]) for face in faces for k in range(3))
    broken = [edge for edge, count in edges.items() if count != 1 or edges[edge[::-1]] != 1]
    if broken:
        raise ValueError(f"The surface is not closed at {len(broken)} edges")


def read_mesh(text):
    vertices = [tuple(map(float, v)) for v in re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', text)]
    faces = [tuple(map(int, t)) for t in re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', text)]
    return vertices, faces


def mesh_xml(vertices, faces):
    corners = "".join(f'<vertex x="{x:.5f}" y="{y:.5f}" z="{z:.5f}"/>' for x, y, z in vertices)
    triangles = "".join(f'<triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in faces)
    return f"<mesh><vertices>{corners}</vertices><triangles>{triangles}</triangles></mesh>"


def write_stl(path, title, vertices, faces):
    records = []
    for face in faces:
        a, b, c = (vertices[i] for i in face)
        u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(a, c)]
        normal = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        length = math.hypot(*normal) or 1
        records.append(struct.pack("<12fH", *(n / length for n in normal), *a, *b, *c, 0))
    path.write_bytes(title.encode("ascii").ljust(80) + struct.pack("<I", len(records)) + b"".join(records))


def write_3mf(path, name, faces_before, vertices, faces):
    """The source file with another mesh in it, so the print settings stay the same."""
    with zipfile.ZipFile(SOURCE) as source:
        texts = {entry: source.read(entry).decode("utf-8") for entry in source.namelist()}
    old_range, new_range = (f'lastid="{count - 1}"' for count in (faces_before, len(faces)))
    ranges = sum(text.count(old_range) for text in texts.values())
    texts[MESH_FILE], meshes = re.subn(r"<mesh>.*?</mesh>", lambda _: mesh_xml(vertices, faces), texts[MESH_FILE], flags=re.S)
    if meshes != 1 or ranges != 1:
        raise ValueError(f"Expected one mesh and one range of triangles in {SOURCE.name}, found {meshes} and {ranges}")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as target:
        for entry, original in texts.items():
            text = original.replace(old_range, new_range)
            for old in NAMES:
                text = text.replace(old, name)
            target.writestr(zipfile.ZipInfo(entry, (2026, 12, 25, 0, 0, 0)), text.encode("utf-8"), zipfile.ZIP_DEFLATED)


def main():
    with zipfile.ZipFile(SOURCE) as source:
        vertices, faces = read_mesh(source.read(MESH_FILE).decode("utf-8"))
    check(vertices, faces)
    for dots, change in CHANGES.items():
        points, triangles = resized(vertices, faces, change) if change else (vertices, faces)
        points, triangles = marked(points, triangles, AXIS, dots)
        check(points, triangles)
        name = f"pen_carrier_{dots}_dot{'s' if dots > 1 else ''}"
        write_3mf(MODELS / f"{FILES[dots]}.3mf", name, len(faces), points, triangles)
        write_stl(MODELS / f"{FILES[dots]}.stl", name, points, triangles)
        print(f"{name}: {change:+.2f} mm on the radius, {len(triangles)} triangles")


if __name__ == "__main__":
    main()
