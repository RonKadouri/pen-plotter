"""Round dents in the side of the carrier's head, as many as the dots on the ring it goes with."""
import math

HEAD_RADIUS = 11.0
HEAD_HEIGHTS = (0.5, 38.0)
"""The middle of a flat stretch of the head with solid plastic behind it, beside the rib."""
MIDDLE_DEG = -58.38
MIDDLE_HEIGHT = 19.0
RADIUS = 1.3
DEPTH = 0.8
SPACING = 5.0
STEPS = 32
NEAR = 0.01
WIDEST_FLAT = 2.0
CLOSEST_ANGLES = 0.02


def outline(center, borders):
    """The points around one dent, counter-clockwise, with one wherever it crosses from one flat to the next."""
    angles = {2 * math.pi * k / STEPS for k in range(STEPS)}
    for border in borders:
        if abs(border) < RADIUS:
            crossing = math.acos(border / RADIUS)
            angles = {a for a in angles if min(abs(a - crossing), abs(a - 2 * math.pi + crossing)) > CLOSEST_ANGLES}
            angles |= {crossing, 2 * math.pi - crossing}
    return [(RADIUS * math.cos(a), center + RADIUS * math.sin(a)) for a in sorted(angles)]


def area(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def triangulated(loop):
    """Cuts a counter-clockwise loop of (point, index) into triangles, the best shaped ones first."""
    left, triangles = list(loop), []
    while len(left) > 3:
        best, best_shape = None, 1e-9
        for k in range(len(left)):
            a, b, c = left[k - 1], left[k], left[(k + 1) % len(left)]
            size = area(a[0], b[0], c[0])
            if size <= 0:
                continue
            shape = size / max(math.dist(a[0], b[0]), math.dist(b[0], c[0]), math.dist(c[0], a[0])) ** 2
            is_free = all(
                min(area(a[0], b[0], p[0]), area(b[0], c[0], p[0]), area(c[0], a[0], p[0])) < -1e-12
                for p in left if p not in (a, b, c)
            )
            if is_free and shape > best_shape:
                best, best_shape = k, shape
        if best is None:
            raise ValueError("A flat of the head could not be cut into triangles")
        triangles.append((left[best - 1][1], left[best][1], left[(best + 1) % len(left)][1]))
        del left[best]
    return [*triangles, tuple(index for _, index in left)]


def loops_around(flat, dents):
    """What is left of one flat, between u0 and u1, around the dents that reach into it. From the bottom up."""
    (u0, u1), (low_left, low_right, high_right, high_left) = flat
    is_open = [abs(u0) < RADIUS, abs(u1) < RADIUS]
    arcs = []
    for points in dents:
        inside = [n for n, (point, _) in enumerate(points) if u0 - 1e-9 <= point[0] <= u1 + 1e-9]
        groups = [[inside[0]]]
        for n in inside[1:]:
            if n == groups[-1][-1] + 1:
                groups[-1].append(n)
            else:
                groups.append([n])
        if len(groups) > 1 and groups[0][0] == 0 and groups[-1][-1] == len(points) - 1:
            groups = [groups[-1] + groups[0], *groups[1:-1]]
        arcs.append([[points[n] for n in reversed(group)] for group in groups])
    if all(is_open):
        loops, below = [], [low_left, low_right]
        for pair in arcs:
            upper, lower = sorted(pair, key=lambda arc: -arc[0][0][1])
            loops.append([*below, *lower])
            below = upper
        return [*loops, [*below, high_right, high_left]]
    if is_open[1]:
        return [[low_left, low_right, *(point for (arc,) in arcs for point in arc), high_right, high_left]]
    return [[low_left, low_right, high_right, high_left, *(point for (arc,) in reversed(arcs) for point in arc)]]


def is_on_head(polar):
    """Whether a triangle goes from the bottom to the top of the head's round side."""
    is_side = all(abs(r - HEAD_RADIUS) < NEAR and min(abs(z - h) for h in HEAD_HEIGHTS) < NEAR for _, r, z in polar)
    return is_side and len({round(z) for *_, z in polar}) == 2


def flats_of(vertices, faces, axis):
    """The flats of the head that a dent reaches: the two triangles, the width, and the four corners."""
    reach = math.radians(MIDDLE_DEG)
    found = {}

    def polar_of(vertex):
        x, y = vertex[0] - axis[0], vertex[1] - axis[1]
        return math.atan2(y, x) - reach, math.hypot(x, y), vertex[2]

    for n, face in enumerate(faces):
        polar = [polar_of(vertices[i]) for i in face]
        if is_on_head(polar):
            sides = (min(u for u, *_ in polar) * HEAD_RADIUS, max(u for u, *_ in polar) * HEAD_RADIUS)
            # On the far side one flat goes from 180 to -180 degrees and only looks wide.
            if sides[1] - sides[0] < WIDEST_FLAT and sides[0] < RADIUS and sides[1] > -RADIUS:
                entry = found.setdefault(tuple(round(s, 3) for s in sides), {"faces": [], "corners": {}})
                entry["faces"].append(n)
                for i, (u, _, z) in zip(face, polar):
                    entry["corners"][(u * HEAD_RADIUS > sum(sides) / 2, z > MIDDLE_HEIGHT)] = (u * HEAD_RADIUS, z), i
    order = [(False, False), (True, False), (True, True), (False, True)]
    return [(entry["faces"], [entry["corners"][key] for key in order]) for _, entry in sorted(found.items())]


def marked(vertices, faces, axis, dots):
    """The same mesh with the dents in it."""
    flats = flats_of(vertices, faces, axis)
    if not flats or any(len(used) != 2 for used, _ in flats):
        raise ValueError("The head is not where the marks should go")
    if flats[0][1][0][0][0] > -RADIUS or flats[-1][1][1][0][0] < RADIUS:
        raise ValueError("The flats of the head do not reach around the marks")
    points, gone = list(vertices), {n for used, _ in flats for n in used}
    result = [face for n, face in enumerate(faces) if n not in gone]
    borders = [corners[0][0][0] for _, corners in flats[1:]]

    def place(u, z, scale):
        corners = next((c for _, c in flats if c[0][0][0] - 1e-9 <= u <= c[1][0][0] + 1e-9))
        (u0, _), (u1, _) = corners[0][0], corners[1][0]
        start, end, share = vertices[corners[0][1]], vertices[corners[1][1]], (u - u0) / (u1 - u0)
        x, y = (start[k] + share * (end[k] - start[k]) - axis[k] for k in (0, 1))
        points.append((axis[0] + x * scale, axis[1] + y * scale, z))
        return len(points) - 1

    dents = []
    for dot in range(dots):
        ring = outline(MIDDLE_HEIGHT + (dot - (dots - 1) / 2) * SPACING, borders)
        rim = [(point, place(*point, 1)) for point in ring]
        floor = [(point, place(*point, 1 - DEPTH / HEAD_RADIUS)) for point in ring]
        dents.append(rim)
        for k in range(len(ring)):
            after = (k + 1) % len(ring)
            result.extend([(rim[k][1], rim[after][1], floor[after][1]), (rim[k][1], floor[after][1], floor[k][1])])
        for _, corners in flats:
            part = [item for item in floor if corners[0][0][0] - 1e-9 <= item[0][0] <= corners[1][0][0] + 1e-9]
            result.extend(triangulated(part))
    for _, corners in flats:
        for loop in loops_around(((corners[0][0][0], corners[1][0][0]), corners), dents):
            result.extend(triangulated(loop))
    return points, result
