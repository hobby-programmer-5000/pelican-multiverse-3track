"""
Sculpted Organic Pelican + Precision 32-Spoke Vintage Road Bicycle
with 5 GENUINE Blender 5.3 Character Dimension Morphs:
  - Morph 0 (Blueprint CAD): WIREFRAME modifier + Glowing Cyan/Red/Gold Emission
  - Morph 1 (Sketchbook Toon): ShaderToRGB Constant Toon + SOLIDIFY Flipped-Normal Ink Outline
  - Morph 2 (Ghibli Coast 3D): SUBSURF Sculpted Organic Plumage + Subsurface/Rim PBR
  - Morph 3 (Cyber Voxel): TRUE Blender REMESH (mode='BLOCKS') Voxelized Pelican + Glowing Cyan Visor & Rims
  - Morph 4 (Astral Origami): TRUE Blender DECIMATE + EDGE_SPLIT Sharp-Faceted Gold-Foil & Parchment Origami + Astrolabe Wheels

Coordinate System (Blender Z-up):
  +X = travel forward (left-to-right on screen)
  +Z = up (Z = 0.000m is exact ground tire contact!)
  -Y = toward camera (chainring/drivetrain side facing camera!)
"""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler


# Exact shared spatial proportions shared across tracks (converted Y-up -> Z-up)
RIG = {
    "wheel_r": 0.34,
    "tire_tube": 0.028,
    "spokes": 32,
    "rear_axle": Vector((-0.54, 0.0, 0.34)),
    "front_axle": Vector((0.54, 0.0, 0.34)),
    "bb": Vector((-0.08, 0.0, 0.31)),
    "crank_len": 0.165,
    "gear_ratio": 52.0 / 18.0,
    "seat_cluster": Vector((-0.24, 0.0, 0.80)),
    "seat_top": Vector((-0.26, 0.0, 0.90)),
    "head_top": Vector((0.34, 0.0, 0.91)),
    "head_bot": Vector((0.42, 0.0, 0.67)),
    "bar_center": Vector((0.40, 0.0, 1.00)),
    "hip_l": Vector((-0.20, 0.082, 0.98)),
    "hip_r": Vector((-0.20, -0.082, 0.98)),
    "thigh_len": 0.43,
    "shin_len": 0.44,
}


def ensure_collection(name: str, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def link_obj(obj, col):
    col.objects.link(obj)
    return obj


def make_empty(name: str, loc=(0, 0, 0), parent=None, col=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.08
    e.location = Vector(loc)
    if parent:
        e.parent = parent
    if col:
        col.objects.link(e)
    return e


def mesh_from_bm(name: str, bm: bmesh.types.BMesh, smooth: bool = True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth and len(me.polygons) > 0:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()
    return me


def bm_add_loft(bm: bmesh.types.BMesh, rings, cap_start: bool = True, cap_end: bool = True):
    """
    Loft a clean quad tube along anatomical cross-section rings.
    Each ring is (center_vec, rx_tangent_or_width_y, rz_height, rot_y_pitch, asym_bottom) or list of Vector points.
    Here `rings` is a list of list-of-Vectors (same vertex count N per ring).
    """
    vert_rings = []
    for pts in rings:
        vring = [bm.verts.new(p) for p in pts]
        vert_rings.append(vring)
    n = len(vert_rings[0])
    for i in range(len(vert_rings) - 1):
        r0, r1 = vert_rings[i], vert_rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            try:
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            except ValueError:
                pass
    if cap_start:
        c0 = sum((v.co for v in vert_rings[0]), Vector()) / n
        vc0 = bm.verts.new(c0)
        for j in range(n):
            jn = (j + 1) % n
            try:
                bm.faces.new((vc0, vert_rings[0][jn], vert_rings[0][j]))
            except ValueError:
                pass
    if cap_end:
        c1 = sum((v.co for v in vert_rings[-1]), Vector()) / n
        vc1 = bm.verts.new(c1)
        for j in range(n):
            jn = (j + 1) % n
            try:
                bm.faces.new((vc1, vert_rings[-1][j], vert_rings[-1][jn]))
            except ValueError:
                pass


def ellipse_ring(center: Vector, forward: Vector, ry: float, rz_top: float, rz_bot: float, segs: int = 16):
    """Build an anatomical cross-section ring perpendicular to `forward` with separate top/bottom vertical radii."""
    fwd = forward.normalized()
    right = Vector((0.0, 1.0, 0.0))  # +Y lateral axis
    up = fwd.cross(right)
    if up.length < 1e-4:
        up = Vector((0.0, 0.0, 1.0))
    else:
        up.normalize()
    pts = []
    for i in range(segs):
        ang = (i / segs) * math.tau
        cy = math.cos(ang) * ry
        sz = math.sin(ang)
        cz = sz * (rz_top if sz >= 0 else rz_bot)
        pts.append(center + right * cy + up * cz)
    return pts


def bm_add_cylinder_between(bm: bmesh.types.BMesh, p0: Vector, p1: Vector, r0: float, r1: float = None, segs: int = 12):
    if r1 is None:
        r1 = r0
    vec = p1 - p0
    length = vec.length
    if length < 1e-5:
        return
    z_axis = vec.normalized()
    rot_q = Vector((0, 0, 1)).rotation_difference(z_axis)
    mat = Matrix.Translation((p0 + p1) * 0.5) @ rot_q.to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=mat,
    )


def bm_add_torus(bm: bmesh.types.BMesh, major_r: float, minor_r: float, major_segs: int = 44, minor_segs: int = 14,
                 center: Vector = Vector((0, 0, 0)), plane: str = "XZ", rot_euler=None):
    """Build a torus lying in the XZ plane (bicycle wheel plane!) by default."""
    rings = []
    rot_m = Euler(rot_euler).to_matrix() if rot_euler else Matrix.Identity(3)
    for i in range(major_segs):
        theta = (i / major_segs) * math.tau
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = (j / minor_segs) * math.tau
            cp, sp = math.cos(phi), math.sin(phi)
            rr = major_r + minor_r * cp
            if plane == "XZ":
                p = Vector((rr * ct, minor_r * sp, rr * st))
            elif plane == "XY":
                p = Vector((rr * ct, rr * st, minor_r * sp))
            else:
                p = Vector((minor_r * sp, rr * ct, rr * st))
            ring.append(bm.verts.new(center + rot_m @ p))
        rings.append(ring)
    for i in range(major_segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % major_segs]
        for j in range(minor_segs):
            jn = (j + 1) % minor_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))


def bm_add_arc_tube(bm: bmesh.types.BMesh, center: Vector, radius: float, ang_start: float, ang_end: float,
                    width_y: float, thick_r: float, segs: int = 24):
    """Build a sleek curved bicycle fender/mudguard arc in the XZ plane."""
    rings = []
    for i in range(segs + 1):
        t = i / segs
        a = ang_start + (ang_end - ang_start) * t
        ca, sa = math.cos(a), math.sin(a)
        rad_dir = Vector((ca, 0.0, sa))
        base = center + rad_dir * radius
        # 6-point curved C-channel fender cross-section
        pts = [
            base + Vector((0, -width_y * 0.5, 0)) - rad_dir * (thick_r * 0.7),
            base + Vector((0, -width_y * 0.35, 0)) + rad_dir * (thick_r * 0.6),
            base + Vector((0, 0.0, 0)) + rad_dir * thick_r,
            base + Vector((0, width_y * 0.35, 0)) + rad_dir * (thick_r * 0.6),
            base + Vector((0, width_y * 0.5, 0)) - rad_dir * (thick_r * 0.7),
            base + Vector((0, 0.0, 0)) - rad_dir * (thick_r * 0.1),
        ]
        rings.append(pts)
    bm_add_loft(bm, rings, cap_start=True, cap_end=True)


# ==============================================================================
# SCULPTED ORGANIC PELICAN MESH BUILDERS (Clean Quad Topology for ALL 5 Morphs!)
# ==============================================================================

def build_pelican_body_mesh():
    """
    Continuous lofted organic Pelican Torso + Plump Belly + Graceful Curved S-Neck + Head Skull!
    Local origin at torso pivot (-0.18, 0, 1.06).
    """
    bm = bmesh.new()
    # Spine profile: (center(x,y,z), ry_width, rz_top, rz_bot)
    stations = [
        (Vector((-0.44, 0.0, -0.04)), 0.030, 0.025, 0.020),  # tail root
        (Vector((-0.34, 0.0, -0.02)), 0.115, 0.095, 0.085),  # rump
        (Vector((-0.20, 0.0, 0.02)),  0.195, 0.165, 0.175),  # wide back / deep belly
        (Vector((-0.04, 0.0, 0.05)),  0.220, 0.185, 0.205),  # chest center (plump!)
        (Vector((0.12,  0.0, 0.09)),  0.185, 0.160, 0.180),  # proud breast front
        (Vector((0.23,  0.0, 0.16)),  0.120, 0.110, 0.115),  # neck base
        (Vector((0.27,  0.0, 0.26)),  0.082, 0.080, 0.085),  # lower S-neck curve forward
        (Vector((0.24,  0.0, 0.39)),  0.072, 0.074, 0.074),  # mid S-neck tuck back
        (Vector((0.26,  0.0, 0.51)),  0.076, 0.076, 0.078),  # upper neck
        (Vector((0.30,  0.0, 0.60)),  0.105, 0.112, 0.098),  # skull back
        (Vector((0.36,  0.0, 0.62)),  0.110, 0.115, 0.095),  # skull crown (eyes & goggles)
        (Vector((0.43,  0.0, 0.60)),  0.075, 0.072, 0.068),  # brow / beak root
        (Vector((0.48,  0.0, 0.58)),  0.040, 0.036, 0.034),  # nose bridge
    ]
    rings = []
    for idx, (c, ry, rzt, rzb) in enumerate(stations):
        if idx == 0:
            fwd = stations[1][0] - c
        elif idx == len(stations) - 1:
            fwd = c - stations[idx - 1][0]
        else:
            fwd = stations[idx + 1][0] - stations[idx - 1][0]
        rings.append(ellipse_ring(c, fwd, ry, rzt, rzb, segs=16))
    bm_add_loft(bm, rings, cap_start=True, cap_end=True)

    # Sculpted windblown crest feather tufts at back of skull
    for i, (ang, ln, r) in enumerate([(0.35, 0.13, 0.026), (0.68, 0.11, 0.022), (1.02, 0.09, 0.018)]):
        p0 = Vector((0.23 - i * 0.012, 0.0, 0.66 - i * 0.032))
        p1 = p0 + Vector((-math.cos(ang) * ln, 0.0, math.sin(ang) * ln * 0.65))
        bm_add_cylinder_between(bm, p0, p1, r, 0.004, segs=8)

    # Sculpted fan of 5 layered tail feathers
    for i in range(-2, 3):
        p0 = Vector((-0.37, i * 0.028, -0.02 + abs(i) * 0.006))
        p1 = Vector((-0.62 + abs(i) * 0.035, i * 0.062, 0.045 - abs(i) * 0.01))
        bm_add_cylinder_between(bm, p0, p1, 0.034, 0.006, segs=8)

    return mesh_from_bm("Mesh_Pelican_Body", bm, smooth=True)


def build_pelican_beak_mesh():
    """Sculpted long sleek Pelican upper beak with anatomical ridge & downward hooked nail tip."""
    bm = bmesh.new()
    # Local origin = body origin so it sits seamlessly on skull front (0.44, 0, 0.60)
    stations = [
        (Vector((0.43, 0.0, 0.605)), 0.052, 0.048, 0.022),
        (Vector((0.54, 0.0, 0.592)), 0.048, 0.040, 0.018),
        (Vector((0.67, 0.0, 0.572)), 0.042, 0.032, 0.015),
        (Vector((0.80, 0.0, 0.548)), 0.034, 0.024, 0.012),
        (Vector((0.91, 0.0, 0.525)), 0.022, 0.017, 0.010),
        (Vector((0.955, 0.0, 0.492)), 0.008, 0.009, 0.008),  # iconic hooked pelican nail tip!
    ]
    rings = []
    for idx, (c, ry, rzt, rzb) in enumerate(stations):
        fwd = (stations[min(idx + 1, len(stations) - 1)][0] - stations[max(idx - 1, 0)][0])
        rings.append(ellipse_ring(c, fwd, ry, rzt, rzb, segs=12))
    bm_add_loft(bm, rings, cap_start=True, cap_end=True)
    return mesh_from_bm("Mesh_Pelican_Beak", bm, smooth=True)


def build_pelican_pouch_mesh():
    """Iconic deep rounded golden gular pouch suspended below beak, local origin at jaw hinge (0.43, 0, 0.56)."""
    bm = bmesh.new()
    stations = [
        (Vector((-0.02, 0.0, 0.01)),  0.048, 0.022, 0.040),
        (Vector((0.06,  0.0, -0.02)), 0.072, 0.026, 0.118),
        (Vector((0.18,  0.0, -0.03)), 0.076, 0.026, 0.138),  # deepest iconic gular curve!
        (Vector((0.31,  0.0, -0.03)), 0.062, 0.022, 0.112),
        (Vector((0.42,  0.0, -0.035)), 0.038, 0.016, 0.060),
        (Vector((0.49,  0.0, -0.042)), 0.014, 0.010, 0.014),
    ]
    rings = []
    for idx, (c, ry, rzt, rzb) in enumerate(stations):
        fwd = (stations[min(idx + 1, len(stations) - 1)][0] - stations[max(idx - 1, 0)][0])
        rings.append(ellipse_ring(c, fwd, ry, rzt, rzb, segs=12))
    bm_add_loft(bm, rings, cap_start=True, cap_end=True)
    return mesh_from_bm("Mesh_Pelican_Pouch", bm, smooth=True)


def build_pelican_wing_mesh(side: int, is_mega_origami: bool = False):
    """
    Sculpted layered Pelican wing (side = +1 left/+Y, -1 right/-Y).
    Local origin at shoulder joint (0.04, +/-0.16, 0.06).
    - Riding wing: sleek sculpted folded wing hugging the upper torso flanks & sweeping backward to tail (NEVER drooping over rear wheel!).
    - Mega Origami wing: majestic soaring folded-paper wing sweeping HIGH UPWARD (+Z) & BACKWARD (-X) with fanned angular primary feathers!
    """
    bm = bmesh.new()
    s = float(side)

    if not is_mega_origami:
        # Compact sculpted folded riding wing sweeping neatly backward along -X against the pelican's upper flank!
        stations = [
            (Vector((0.06,  0.00 * s,  0.02)), 0.055, 0.088, 0.070),
            (Vector((-0.06, 0.055 * s, 0.02)), 0.052, 0.095, 0.082),
            (Vector((-0.20, 0.060 * s, 0.01)), 0.042, 0.082, 0.070),
            (Vector((-0.34, 0.042 * s, 0.00)), 0.030, 0.055, 0.046),
            (Vector((-0.44, 0.020 * s, -0.01)), 0.018, 0.028, 0.024),
        ]
        rings = []
        for c, ry, rzt, rzb in stations:
            pts = []
            for k in range(12):
                a = (k / 12) * math.tau
                cy = math.cos(a) * ry
                sz = math.sin(a)
                cz = sz * (rzt if sz >= 0 else rzb)
                pts.append(c + Vector((0.0, cy, cz)))
            rings.append(pts)
        bm_add_loft(bm, rings, cap_start=True, cap_end=True)

        # 7 layered primary flight feathers fanning neatly backward & slightly upward toward the tail!
        for i in range(7):
            u = i / 6.0
            root_p = Vector((-0.12 - u * 0.16, (0.052 - u * 0.012) * s, 0.04 - u * 0.07))
            tip_p = root_p + Vector((-0.24 - (1.0 - u) * 0.08, (0.015 + u * 0.01) * s, 0.025 - u * 0.045))
            mid_p = root_p.lerp(tip_p, 0.52)
            r_pts = [
                [root_p + Vector((0, 0.014, 0)), root_p + Vector((0, 0, 0.028)), root_p + Vector((0, -0.014, 0)), root_p + Vector((0, 0, -0.028))],
                [mid_p + Vector((0, 0.011, 0)), mid_p + Vector((0, 0, 0.026)), mid_p + Vector((0, -0.011, 0)), mid_p + Vector((0, 0, -0.026))],
                [tip_p + Vector((0, 0.004, 0)), tip_p + Vector((0, 0, 0.008)), tip_p + Vector((0, -0.004, 0)), tip_p + Vector((0, 0, -0.008))],
            ]
            bm_add_loft(bm, r_pts, cap_start=True, cap_end=True)
    else:
        # Majestic soaring folded-paper Origami Mega-Wing sweeping HIGH UPWARD (+Z) & BACKWARD (-X) like K4!
        spans = [
            (0.00, 0.02, 0.02, 0.18, 0.045),
            (-0.24, 0.18, 0.24, 0.25, 0.042),
            (-0.56, 0.36, 0.56, 0.24, 0.034),
            (-0.92, 0.50, 0.88, 0.18, 0.024),
            (-1.26, 0.60, 1.12, 0.07, 0.014),
        ]
        rings = []
        for x_d, y_d, z_d, chord, thick in spans:
            c = Vector((x_d, y_d * s, z_d))
            rings.append([
                c + Vector((chord * 0.55, 0.0, chord * 0.25)),
                c + Vector((0.0, thick * s, chord * 0.10)),
                c + Vector((-chord * 0.55, 0.0, -chord * 0.25)),
                c + Vector((0.0, -thick * s, -chord * 0.10)),
            ])
        bm_add_loft(bm, rings, cap_start=True, cap_end=True)

        # 10 razor-sharp fanned origami primary feathers exploding along the wing's trailing & upper arc!
        for i in range(10):
            u = i / 9.0
            root_p = Vector((-0.14 - u * 0.96, (0.12 + u * 0.44) * s, 0.14 + u * 0.84))
            f_len = 0.34 + u * 0.28
            # Fan radially backward & upward!
            tip_p = root_p + Vector(((-0.72 - u * 0.22) * f_len, (0.28 + u * 0.14) * f_len * s, (0.18 + u * 0.52) * f_len))
            mid_p = root_p.lerp(tip_p, 0.50)
            r_pts = [
                [root_p + Vector((0, 0.018, 0.045)), root_p + Vector((0.02, 0.022 * s, 0)), root_p + Vector((0, -0.018, -0.045)), root_p + Vector((-0.02, -0.022 * s, 0))],
                [mid_p + Vector((0, 0.014, 0.052)), mid_p + Vector((0.016, 0.016 * s, 0)), mid_p + Vector((0, -0.014, -0.052)), mid_p + Vector((-0.016, -0.016 * s, 0))],
                [tip_p + Vector((0, 0.004, 0.008)), tip_p + Vector((0.004, 0.005 * s, 0)), tip_p + Vector((0, -0.004, -0.008)), tip_p + Vector((-0.004, -0.005 * s, 0))],
            ]
            bm_add_loft(bm, r_pts, cap_start=True, cap_end=True)

    return mesh_from_bm(f"Mesh_Pelican_Wing_{'L' if side > 0 else 'R'}_{'Ori' if is_mega_origami else 'Std'}", bm, smooth=not is_mega_origami)


def build_scarf_mesh(thick_voxel: bool = False):
    """
    Flowing vermilion red scarf: neck collar wrap + 26-segment streaming S-wave cloth tail!
    Uses Blender WAVE modifier for real-time silk wind flutter across all 5 morphs!
    """
    bm = bmesh.new()
    bm_add_torus(bm, major_r=0.105, minor_r=0.042 if thick_voxel else 0.036, major_segs=24, minor_segs=10,
                 center=Vector((0.24, 0.0, 0.24)), plane="XY", rot_euler=(0.0, 0.28, 0.0))

    segs = 26
    rings = []
    for i in range(segs + 1):
        u = i / segs
        x = 0.16 - u * 0.92
        z = 0.23 + math.sin(u * math.pi * 1.45) * 0.085 + u * 0.07
        y = -0.035 + math.sin(u * math.pi * 2.1) * 0.045
        w = 0.062 + u * 0.038
        # Solidify thickness for REMESH(BLOCKS) so voxel scarf NEVER breaks into floating pieces!
        th = (0.042 if thick_voxel else 0.013) * (1.0 - u * 0.22)
        rings.append([
            Vector((x, y - th, z + w)),
            Vector((x, y + th, z + w)),
            Vector((x, y + th, z - w)),
            Vector((x, y - th, z - w)),
        ])
    bm_add_loft(bm, rings, cap_start=True, cap_end=True)
    return mesh_from_bm("Mesh_Pelican_Scarf_Vox" if thick_voxel else "Mesh_Pelican_Scarf", bm, smooth=True)


def build_goggles_meshes():
    """Vintage brass aviator goggles (leather strap + brass bezels + curved reflective lenses) + Cyber HUD arc."""
    bm_strap = bmesh.new()
    bm_brass = bmesh.new()
    bm_lens = bmesh.new()
    bm_hud = bmesh.new()

    # Leather strap wrapping skull around (0.33, 0, 0.67)
    bm_add_torus(bm_strap, major_r=0.114, minor_r=0.015, major_segs=28, minor_segs=8,
                 center=Vector((0.33, 0.0, 0.675)), plane="XY", rot_euler=(0.0, -0.34, 0.0))

    # Left & right brass rings + domed lenses on forehead
    for side in (-1.0, 1.0):
        c = Vector((0.415, side * 0.046, 0.695))
        bm_add_torus(bm_brass, major_r=0.036, minor_r=0.008, major_segs=20, minor_segs=8,
                     center=c, plane="YZ", rot_euler=(0.0, -0.25, side * 0.35))
        bmesh.ops.create_uvsphere(
            bm_lens, u_segments=14, v_segments=10, radius=0.032,
            matrix=Matrix.Translation(c + Vector((0.006, side * 0.002, 0.0))) @ Matrix.Diagonal((0.38, 1.0, 1.0, 1.0))
        )

    # Cyber HUD holographic visor arc floating slightly in front of goggles (Morph 3!)
    for z_off in (-0.018, 0.018):
        bm_add_arc_tube(bm_hud, Vector((0.40, 0.0, 0.685 + z_off)), 0.095, -0.55, 0.55, 0.14, 0.003, segs=12)

    return (
        mesh_from_bm("Mesh_Goggle_Strap", bm_strap, smooth=True),
        mesh_from_bm("Mesh_Goggle_Brass", bm_brass, smooth=True),
        mesh_from_bm("Mesh_Goggle_Lens", bm_lens, smooth=True),
        mesh_from_bm("Mesh_Cyber_HUD", bm_hud, smooth=False),
    )


def build_eyes_meshes():
    """Expressive sclera, pupils, catchlights & upper eyelids in body-local coordinates."""
    bm_w = bmesh.new()
    bm_p = bmesh.new()
    for side in (-1.0, 1.0):
        c = Vector((0.395, side * 0.088, 0.628))
        bmesh.ops.create_uvsphere(bm_w, u_segments=14, v_segments=10, radius=0.029, matrix=Matrix.Translation(c))
        # Pupil slightly forward & outward
        bmesh.ops.create_uvsphere(
            bm_p, u_segments=12, v_segments=8, radius=0.017,
            matrix=Matrix.Translation(c + Vector((0.015, side * 0.014, 0.002)))
        )
        # Bright specular catchlight dot
        bmesh.ops.create_uvsphere(
            bm_w, u_segments=8, v_segments=6, radius=0.006,
            matrix=Matrix.Translation(c + Vector((0.025, side * 0.022, 0.011)))
        )
    return (
        mesh_from_bm("Mesh_Pelican_EyeWhite", bm_w, smooth=True),
        mesh_from_bm("Mesh_Pelican_EyePupil", bm_p, smooth=True),
    )


def build_webbed_foot_mesh():
    """Sculpted 3-toed webbed pelican foot, local origin at ankle joint (sits flush on flat pedal!)."""
    bm = bmesh.new()
    # Ankle heel
    bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=0.020, matrix=Matrix.Translation((0, 0, 0.015)))
    # 3 toes fanning forward (+X) + thin webbing connecting them
    toe_tips = [
        Vector((0.125, -0.052, 0.008)),
        Vector((0.145, 0.000, 0.008)),
        Vector((0.125, 0.052, 0.008)),
    ]
    base = Vector((-0.015, 0.0, 0.014))
    for tip in toe_tips:
        bm_add_cylinder_between(bm, base, tip, 0.014, 0.007, segs=8)
    # Webbing triangles (solid thin plate)
    v_b = bm.verts.new(base + Vector((0.01, 0, -0.004)))
    v_t0 = bm.verts.new(toe_tips[0] + Vector((-0.01, 0, -0.004)))
    v_t1 = bm.verts.new(toe_tips[1] + Vector((-0.01, 0, -0.004)))
    v_t2 = bm.verts.new(toe_tips[2] + Vector((-0.01, 0, -0.004)))
    f1 = bm.faces.new((v_b, v_t0, v_t1))
    f2 = bm.faces.new((v_b, v_t1, v_t2))
    bmesh.ops.extrude_face_region(bm, geom=[f1, f2])
    for v in bm.verts:
        if v.co.z < 0.005:
            v.co.z = 0.004
    return mesh_from_bm("Mesh_Pelican_Foot", bm, smooth=True)


def build_leg_segment_mesh(name: str, length: float, r_top: float, r_bot: float):
    """Leg bone mesh aligned along local -Z from (0,0,0) down to (0,0,-length)."""
    bm = bmesh.new()
    bm_add_cylinder_between(bm, Vector((0, 0, 0)), Vector((0, 0, -length)), r_top, r_bot, segs=10)
    bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=r_top * 1.15, matrix=Matrix.Translation((0, 0, 0)))
    bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=r_bot * 1.12, matrix=Matrix.Translation((0, 0, -length)))
    return mesh_from_bm(name, bm, smooth=True)


# ==============================================================================
# PRECISION 32-SPOKE VINTAGE ROAD BICYCLE MESH BUILDERS
# ==============================================================================

def build_wheel_meshes():
    """Build separate tire, rim+hub+32 laced spokes, cyber neon rim, and astral golden astrolabe rings."""
    r_outer = RIG["wheel_r"]
    r_tube = RIG["tire_tube"]
    r_major = r_outer - r_tube  # outer tire hits EXACTLY Z = 0.000m when axle is at Z = 0.340m!

    # Tire
    bm_tire = bmesh.new()
    bm_add_torus(bm_tire, r_major, r_tube, major_segs=48, minor_segs=14, plane="XZ")

    # Metal Rim + Hub + 32 tangent-laced spokes
    bm_metal = bmesh.new()
    bm_add_torus(bm_metal, r_major - 0.026, 0.013, major_segs=48, minor_segs=10, plane="XZ")
    bm_add_cylinder_between(bm_metal, Vector((0, -0.045, 0)), Vector((0, 0.045, 0)), 0.026, 0.026, segs=16)
    for i in range(RIG["spokes"]):
        flange_y = 0.030 if (i % 2 == 0) else -0.030
        base_a = (i / RIG["spokes"]) * math.tau
        tang = 0.17 if (i % 4 < 2) else -0.17
        p0 = Vector((math.cos(base_a) * 0.022, flange_y, math.sin(base_a) * 0.022))
        p1 = Vector((math.cos(base_a + tang) * (r_major - 0.030), 0.0, math.sin(base_a + tang) * (r_major - 0.030)))
        bm_add_cylinder_between(bm_metal, p0, p1, 0.0026, 0.0026, segs=5)

    # Cyber Neon Glow Rim Ring (Morph 3!)
    bm_neon = bmesh.new()
    bm_add_torus(bm_neon, r_major - 0.018, 0.011, major_segs=48, minor_segs=10, plane="XZ")

    # Celestial Astrolabe Golden Rings (Morph 4!)
    bm_astro = bmesh.new()
    bm_add_torus(bm_astro, r_outer * 1.03, 0.014, major_segs=48, minor_segs=10, plane="XZ")
    bm_add_torus(bm_astro, r_outer * 0.78, 0.010, major_segs=40, minor_segs=8, plane="XZ", rot_euler=(0.35, 0.0, 0.25))
    bm_add_torus(bm_astro, r_outer * 0.52, 0.008, major_segs=32, minor_segs=8, plane="XZ", rot_euler=(-0.45, 0.0, -0.30))
    bm_add_torus(bm_astro, r_outer * 0.26, 0.007, major_segs=24, minor_segs=8, plane="XZ")
    for i in range(16):
        a = (i / 16.0) * math.tau
        p0 = Vector((math.cos(a) * r_outer * 0.78, 0.0, math.sin(a) * r_outer * 0.78))
        p1 = Vector((math.cos(a) * r_outer * 1.03, 0.0, math.sin(a) * r_outer * 1.03))
        bm_add_cylinder_between(bm_astro, p0, p1, 0.005, 0.005, segs=6)

    return (
        mesh_from_bm("Mesh_Wheel_Tire", bm_tire, smooth=True),
        mesh_from_bm("Mesh_Wheel_MetalSpokes", bm_metal, smooth=True),
        mesh_from_bm("Mesh_Wheel_NeonRim", bm_neon, smooth=True),
        mesh_from_bm("Mesh_Wheel_Astrolabe", bm_astro, smooth=True),
    )


def build_bike_frame_meshes():
    """
    Classic European diamond road frame + curved fenders + touring handlebars + leather saddle +
    rear cargo rack + gleaming brass tea kettle canister + vintage headlamp + chain rails!
    """
    bb = RIG["bb"]
    sc = RIG["seat_cluster"]
    st = RIG["seat_top"]
    ht = RIG["head_top"]
    hb = RIG["head_bot"]
    ra = RIG["rear_axle"]
    fa = RIG["front_axle"]
    bc = RIG["bar_center"]

    bm_frame = bmesh.new()
    # Main diamond triangle
    bm_add_cylinder_between(bm_frame, bb, sc, 0.017, 0.017, 12)
    bm_add_cylinder_between(bm_frame, sc, ht, 0.016, 0.016, 12)
    bm_add_cylinder_between(bm_frame, bb, hb, 0.019, 0.019, 12)
    bm_add_cylinder_between(bm_frame, hb, ht, 0.018, 0.018, 12)
    # Chainstays & seatstays
    for s in (-1.0, 1.0):
        bm_add_cylinder_between(bm_frame, bb + Vector((0, s * 0.032, 0)), ra + Vector((0, s * 0.044, 0)), 0.011, 0.010, 8)
        bm_add_cylinder_between(bm_frame, sc + Vector((0, s * 0.022, 0)), ra + Vector((0, s * 0.044, 0)), 0.009, 0.009, 8)
        # Front fork blades
        bm_add_cylinder_between(bm_frame, hb + Vector((0, s * 0.034, 0)), fa + Vector((0, s * 0.042, 0)), 0.012, 0.010, 8)
    # Sleek curved mudguards/fenders!
    bm_add_arc_tube(bm_frame, ra, RIG["wheel_r"] + 0.026, math.radians(15), math.radians(188), 0.068, 0.011, 22)
    bm_add_arc_tube(bm_frame, fa, RIG["wheel_r"] + 0.026, math.radians(38), math.radians(168), 0.068, 0.011, 18)

    bm_metal = bmesh.new()
    # Seat post + stem + swept touring handlebars
    bm_add_cylinder_between(bm_metal, sc, st, 0.012, 0.012, 10)
    bm_add_cylinder_between(bm_metal, ht, Vector((0.32, 0.0, 1.00)), 0.012, 0.012, 10)
    bm_add_cylinder_between(bm_metal, Vector((0.32, 0.0, 1.00)), bc, 0.012, 0.012, 10)
    bm_add_cylinder_between(bm_metal, bc + Vector((0, -0.22, 0)), bc + Vector((0, 0.22, 0)), 0.012, 0.012, 10)
    # Rear cargo rack
    bm_add_cylinder_between(bm_metal, Vector((-0.78, -0.055, 0.74)), Vector((-0.34, -0.055, 0.74)), 0.008, 0.008, 8)
    bm_add_cylinder_between(bm_metal, Vector((-0.78,  0.055, 0.74)), Vector((-0.34,  0.055, 0.74)), 0.008, 0.008, 8)
    bm_add_cylinder_between(bm_metal, Vector((-0.78, -0.055, 0.74)), Vector((-0.78,  0.055, 0.74)), 0.008, 0.008, 8)
    bm_add_cylinder_between(bm_metal, Vector((-0.34, -0.055, 0.74)), Vector((-0.34,  0.055, 0.74)), 0.008, 0.008, 8)
    for s in (-1.0, 1.0):
        bm_add_cylinder_between(bm_metal, Vector((-0.74, s * 0.055, 0.74)), ra + Vector((0, s * 0.045, 0)), 0.007, 0.007, 8)
    # Rear 18T cog & chain rails (on -Y camera side!)
    bm_add_torus(bm_metal, 0.036, 0.008, 18, 8, center=ra + Vector((0, -0.052, 0)), plane="XZ")
    bm_add_cylinder_between(bm_metal, ra + Vector((0, -0.052, 0.036)), bb + Vector((0, -0.052, 0.088)), 0.0055, 0.0055, 6)
    bm_add_cylinder_between(bm_metal, ra + Vector((0, -0.052, -0.036)), bb + Vector((0, -0.052, -0.088)), 0.0055, 0.0055, 6)

    # Leather grips & vintage saddle
    bm_leather = bmesh.new()
    for s in (-1.0, 1.0):
        bm_add_cylinder_between(bm_leather, bc + Vector((0, s * 0.22, 0)), Vector((0.30, s * 0.25, 0.96)), 0.016, 0.016, 10)
    bmesh.ops.create_uvsphere(
        bm_leather, u_segments=16, v_segments=10, radius=0.105,
        matrix=Matrix.Translation(st + Vector((-0.02, 0.0, 0.025))) @ Matrix.Diagonal((1.42, 0.75, 0.34, 1.0))
    )

    # Brass vintage tea canister/kettle on rear rack + vintage brass headlamp housing + handlebar bell
    bm_brass = bmesh.new()
    can_base = Vector((-0.58, 0.0, 0.745))
    bm_add_cylinder_between(bm_brass, can_base, can_base + Vector((0, 0, 0.21)), 0.085, 0.072, 18)
    bm_add_cylinder_between(bm_brass, can_base + Vector((0, 0, 0.21)), can_base + Vector((0, 0, 0.25)), 0.052, 0.044, 16)
    # Kettle arched handle
    bm_add_arc_tube(bm_brass, can_base + Vector((0, 0, 0.22)), 0.085, 0.0, math.pi, 0.012, 0.008, 12)
    # Vintage headlamp housing
    bm_add_cylinder_between(bm_brass, Vector((0.39, 0.0, 0.88)), Vector((0.47, 0.0, 0.88)), 0.026, 0.040, 14)
    # Handlebar brass bell
    bmesh.ops.create_uvsphere(bm_brass, u_segments=12, v_segments=8, radius=0.024, matrix=Matrix.Translation((0.38, -0.14, 1.02)))

    # Glowing headlamp lens
    bm_lamp = bmesh.new()
    bmesh.ops.create_uvsphere(
        bm_lamp, u_segments=12, v_segments=8, radius=0.036,
        matrix=Matrix.Translation((0.475, 0.0, 0.88)) @ Matrix.Diagonal((0.45, 1.0, 1.0, 1.0))
    )

    return (
        mesh_from_bm("Mesh_Bike_Frame", bm_frame, smooth=True),
        mesh_from_bm("Mesh_Bike_Metal", bm_metal, smooth=True),
        mesh_from_bm("Mesh_Bike_Leather", bm_leather, smooth=True),
        mesh_from_bm("Mesh_Bike_Brass", bm_brass, smooth=True),
        mesh_from_bm("Mesh_Bike_Headlamp", bm_lamp, smooth=True),
    )


def build_crank_and_pedal_meshes():
    """52T chainring + crank arms + flat pedals."""
    bm_crank = bmesh.new()
    bm_add_torus(bm_crank, 0.088, 0.009, 32, 8, center=Vector((0, -0.052, 0)), plane="XZ")
    for i in range(5):
        a = (i / 5.0) * math.tau
        bm_add_cylinder_between(
            bm_crank, Vector((0, -0.052, 0)),
            Vector((math.cos(a) * 0.086, -0.052, math.sin(a) * 0.086)), 0.007, 0.005, 6
        )
    # Right (-Y, camera side) & Left (+Y) crank arms
    cl = RIG["crank_len"]
    bm_add_cylinder_between(bm_crank, Vector((0, -0.072, 0)), Vector((cl, -0.072, 0)), 0.011, 0.009, 8)
    bm_add_cylinder_between(bm_crank, Vector((0, 0.072, 0)), Vector((-cl, 0.072, 0)), 0.011, 0.009, 8)

    bm_pedal = bmesh.new()
    bmesh.ops.create_cube(bm_pedal, size=1.0, matrix=Matrix.Diagonal((0.095, 0.072, 0.018, 1.0)))

    return (
        mesh_from_bm("Mesh_Bike_Crank", bm_crank, smooth=True),
        mesh_from_bm("Mesh_Bike_Pedal", bm_pedal, smooth=False),
    )


# ==============================================================================
# HELPER: INSTANTIATE ONE MORPH VARIANT WITH REAL BLENDER 5.3 MODIFIERS!
# ==============================================================================

def _make_obj(name: str, mesh, mat, parent, col, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.parent = parent
    if mat is not None:
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
    col.objects.link(obj)
    return obj


def _set_obj_materials(obj, mats):
    """Copy mesh data so each morph variant has independent material slots & modifiers."""
    obj.data = obj.data.copy()
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m)


def _apply_morph_modifiers(obj, morph_id: int, role: str, mats_dict: dict):
    """
    Attach GENUINE Blender 5.3 Modifiers per dimension:
      0 -> WIREFRAME (glowing CAD blueprint!)
      1 -> SUBSURF(1) + SOLIDIFY (flipped-normal ink outline!)
      2 -> SUBSURF(2) (smooth sculpted organic Ghibli 3D!)
      3 -> REMESH(mode='BLOCKS') on Pelican anatomy! (TRUE Voxelized Cyberpunk Pelican!)
      4 -> DECIMATE(triangulate) + EDGE_SPLIT (TRUE Sharp-Faceted Origami Pelican!)
    """
    if role == "scarf":
        wav = obj.modifiers.new("ScarfWave", "WAVE")
        wav.use_x = False
        wav.use_y = True
        wav.use_normal = False
        wav.height = 0.045
        wav.width = 0.28
        wav.speed = 0.14
        wav.start_position_x = 0.16
        wav.start_position_y = 0.0

    if morph_id == 0:
        # MORPH 0: BLUEPRINT CAD WIREFRAME!
        wf = obj.modifiers.new("BlueprintWireframe", "WIREFRAME")
        wf.thickness = 0.0055 if role in ("pelican", "wing", "pouch", "beak") else 0.0038
        wf.use_replace = True
        wf.use_even_offset = True
        wf.use_boundary = True

    elif morph_id == 1:
        # MORPH 1: 2D HAND-DRAWN TOON + SOLIDIFY FLIPPED-NORMAL INK OUTLINE!
        if role in ("pelican", "pouch", "beak", "scarf"):
            sub = obj.modifiers.new("ToonSmooth", "SUBSURF")
            sub.levels = 1
            sub.render_levels = 1
        if role not in ("eye", "lamp", "hud", "astrolabe"):
            obj.data.materials.append(mats_dict["sketch_ink"])
            sol = obj.modifiers.new("InkOutline", "SOLIDIFY")
            sol.thickness = 0.0115 if role in ("pelican", "pouch", "beak", "wing", "scarf") else 0.0055
            sol.offset = 1.0
            sol.use_flip_normals = True
            sol.material_offset = 1

    elif morph_id == 2:
        # MORPH 2: SUBDIVISION-SCULPTED PAINTERLY 3D GHIBLI COAST!
        if role in ("pelican", "pouch", "beak", "wing", "scarf"):
            sub = obj.modifiers.new("SculptSubsurf", "SUBSURF")
            sub.levels = 2
            sub.render_levels = 2

    elif morph_id == 3:
        # MORPH 3: TRUE BLENDER REMESH (mode='BLOCKS') VOXELIZED CYBERPUNK PELICAN!
        if role in ("pelican", "wing", "pouch", "beak", "scarf", "leg"):
            rm = obj.modifiers.new("VoxelRemesh", "REMESH")
            rm.mode = "BLOCKS"
            rm.octree_depth = 5 if role in ("pelican", "wing", "scarf") else 4
            rm.scale = 0.92
            rm.use_smooth_shade = False
            rm.use_remove_disconnected = False

    elif morph_id == 4:
        # MORPH 4: TRUE BLENDER DECIMATE + EDGE_SPLIT SHARP-FACETED ORIGAMI PELICAN!
        if role in ("pelican", "pouch", "beak", "wing", "scarf", "leg"):
            dec = obj.modifiers.new("OrigamiDecimate", "DECIMATE")
            dec.decimate_type = "COLLAPSE"
            dec.ratio = 0.22 if role == "pelican" else (0.35 if role in ("pouch", "beak") else 0.42)
            dec.use_collapse_triangulate = True
            es = obj.modifiers.new("OrigamiEdgeSplit", "EDGE_SPLIT")
            es.use_edge_angle = True
            es.split_angle = 0.0
            # Force crisp flat-shaded facets!
            if len(obj.data.polygons) > 0:
                obj.data.polygons.foreach_set("use_smooth", [False] * len(obj.data.polygons))
                obj.data.update()


def create_pelican_multiverse_rig(mats: dict):
    """
    Build ONE shared animated kinematic rig + ALL 5 GENUINE BLENDER MORPH COLLECTIONS
    parented to the exact same joints so wheel spin, 2-bone IK, scarf wave, banking & wing flaps
    synchronize with zero drift across all 5 dimensions!
    """
    root_col = ensure_collection("Hero_Pelican_Rig")
    rig_root = make_empty("Hero_Root", (0, 0, 0), None, root_col)
    motion = make_empty("Hero_MotionBody", (0, 0, 0), rig_root, root_col)

    # Joint Empties
    rear_w_piv = make_empty("Pivot_RearWheel", RIG["rear_axle"], motion, root_col)
    front_w_piv = make_empty("Pivot_FrontWheel", RIG["front_axle"], motion, root_col)
    crank_piv = make_empty("Pivot_Crank", RIG["bb"], motion, root_col)
    pedal_l_piv = make_empty("Pivot_PedalL", RIG["bb"] + Vector((-RIG["crank_len"], 0.095, 0)), motion, root_col)
    pedal_r_piv = make_empty("Pivot_PedalR", RIG["bb"] + Vector((RIG["crank_len"], -0.095, 0)), motion, root_col)

    torso_piv = make_empty("Pivot_PelicanTorso", (-0.18, 0.0, 1.06), motion, root_col)
    pouch_piv = make_empty("Pivot_PelicanPouch", (0.43, 0.0, 0.56), torso_piv, root_col)
    wing_l_piv = make_empty("Pivot_WingL", (0.04, 0.16, 0.06), torso_piv, root_col)
    wing_r_piv = make_empty("Pivot_WingR", (0.04, -0.16, 0.06), torso_piv, root_col)

    thigh_l_piv = make_empty("Pivot_ThighL", RIG["hip_l"], motion, root_col)
    shin_l_piv = make_empty("Pivot_ShinL", (0, 0, -RIG["thigh_len"]), thigh_l_piv, root_col)
    foot_l_piv = make_empty("Pivot_FootL", (0, 0, -RIG["shin_len"]), shin_l_piv, root_col)

    thigh_r_piv = make_empty("Pivot_ThighR", RIG["hip_r"], motion, root_col)
    shin_r_piv = make_empty("Pivot_ShinR", (0, 0, -RIG["thigh_len"]), thigh_r_piv, root_col)
    foot_r_piv = make_empty("Pivot_FootR", (0, 0, -RIG["shin_len"]), shin_r_piv, root_col)

    # Build shared base template meshes once
    m_body = build_pelican_body_mesh()
    m_beak = build_pelican_beak_mesh()
    m_pouch = build_pelican_pouch_mesh()
    m_wing_l = build_pelican_wing_mesh(+1, is_mega_origami=False)
    m_wing_r = build_pelican_wing_mesh(-1, is_mega_origami=False)
    m_wing_ori_l = build_pelican_wing_mesh(+1, is_mega_origami=True)
    m_wing_ori_r = build_pelican_wing_mesh(-1, is_mega_origami=True)
    m_scarf = build_scarf_mesh(thick_voxel=False)
    m_scarf_vox = build_scarf_mesh(thick_voxel=True)
    m_g_strap, m_g_brass, m_g_lens, m_hud = build_goggles_meshes()
    m_eye_w, m_eye_p = build_eyes_meshes()
    m_thigh = build_leg_segment_mesh("Mesh_Thigh", RIG["thigh_len"], 0.042, 0.026)
    m_shin = build_leg_segment_mesh("Mesh_Shin", RIG["shin_len"], 0.025, 0.018)
    m_foot = build_webbed_foot_mesh()

    m_tire, m_spokes, m_neon_rim, m_astro = build_wheel_meshes()
    m_frame, m_bmetal, m_bleather, m_bbrass, m_blamp = build_bike_frame_meshes()
    m_crank, m_pedal = build_crank_and_pedal_meshes()

    # Material palette lookup table for each Morph 0..4
    palettes = {
        0: {
            "plumage": mats["bp_cyan"], "slate": mats["bp_cyan"], "beak": mats["bp_cyan"],
            "pouch": mats["bp_cyan_soft"], "feet": mats["bp_cyan"], "scarf": mats["bp_red"],
            "frame": mats["bp_cyan"], "metal": mats["bp_cyan_soft"], "brass": mats["bp_gold"],
            "leather": mats["bp_gold"], "tire": mats["bp_cyan"], "eye_w": mats["bp_cyan"],
            "eye_p": mats["bp_gold"], "lens": mats["bp_gold"], "lamp": mats["bp_gold"],
        },
        1: {
            "plumage": mats["sketch_plumage"], "slate": mats["sketch_slate"], "beak": mats["sketch_beak"],
            "pouch": mats["sketch_pouch"], "feet": mats["sketch_beak"], "scarf": mats["sketch_scarf"],
            "frame": mats["sketch_bike"], "metal": mats["sketch_bike"], "brass": mats["sketch_brass"],
            "leather": mats["sketch_leather"], "tire": mats["sketch_tire"], "eye_w": mats["sketch_eye_w"],
            "eye_p": mats["sketch_eye_p"], "lens": mats["sketch_lens"], "lamp": mats["sketch_brass"],
        },
        2: {
            "plumage": mats["g3d_plumage"], "slate": mats["g3d_slate"], "beak": mats["g3d_beak"],
            "pouch": mats["g3d_pouch"], "feet": mats["g3d_feet"], "scarf": mats["g3d_scarf"],
            "frame": mats["g3d_frame"], "metal": mats["g3d_metal"], "brass": mats["g3d_brass"],
            "leather": mats["g3d_leather"], "tire": mats["g3d_tire"], "eye_w": mats["g3d_eye_w"],
            "eye_p": mats["g3d_eye_p"], "lens": mats["g3d_lens"], "lamp": mats["g3d_lamp"],
        },
        3: {
            "plumage": mats["vox_plumage"], "slate": mats["vox_slate"], "beak": mats["vox_beak"],
            "pouch": mats["vox_pouch"], "feet": mats["vox_beak"], "scarf": mats["vox_scarf"],
            "frame": mats["vox_bike"], "metal": mats["g3d_metal"], "brass": mats["g3d_brass"],
            "leather": mats["g3d_leather"], "tire": mats["g3d_tire"], "eye_w": mats["vox_visor_cyan"],
            "eye_p": mats["g3d_eye_p"], "lens": mats["vox_visor_cyan"], "lamp": mats["vox_headlamp"],
        },
        4: {
            "plumage": mats["ori_parchment"], "slate": mats["ori_gold_foil"], "beak": mats["ori_gold_foil"],
            "pouch": mats["ori_gold_foil"], "feet": mats["ori_gold_foil"], "scarf": mats["ori_scarf"],
            "frame": mats["ori_gold_foil"], "metal": mats["ori_gold_foil"], "brass": mats["ori_gold_foil"],
            "leather": mats["ori_gold_foil"], "tire": mats["ori_gold_foil"], "eye_w": mats["ori_parchment"],
            "eye_p": mats["g3d_eye_p"], "lens": mats["ori_gold_glow"], "lamp": mats["ori_gold_glow"],
        },
    }

    morph_cols = {}
    scarf_mods = []
    morph_names = [
        "Morph0_BlueprintCAD",
        "Morph1_ToonSketchbook",
        "Morph2_SculptGhibli3D",
        "Morph3_VoxelCyber",
        "Morph4_OrigamiAstral",
    ]

    for mid in range(5):
        col = ensure_collection(morph_names[mid], root_col)
        morph_cols[mid] = col
        pal = palettes[mid]
        tag = f"M{mid}"

        def spawn(part_name, mesh, mat_key, parent, role):
            o = _make_obj(f"{tag}_{part_name}", mesh, None, parent, col)
            _set_obj_materials(o, [pal[mat_key]])
            _apply_morph_modifiers(o, mid, role, mats)
            if role == "scarf":
                wm = o.modifiers.get("ScarfWave")
                if wm:
                    scarf_mods.append(wm)
            return o

        # Pelican Anatomy
        spawn("PelicanBody", m_body, "plumage", torso_piv, "pelican")
        spawn("PelicanBeak", m_beak, "beak", torso_piv, "beak")
        spawn("PelicanPouch", m_pouch, "pouch", pouch_piv, "pouch")
        spawn("PelicanScarf", m_scarf_vox if mid == 3 else m_scarf, "scarf", torso_piv, "scarf")

        # Wings (Origami Morph 4 gets dramatic spread folded-paper Mega-Wings!)
        wl_mesh = m_wing_ori_l if mid == 4 else m_wing_l
        wr_mesh = m_wing_ori_r if mid == 4 else m_wing_r
        spawn("WingL", wl_mesh, "plumage", wing_l_piv, "wing")
        spawn("WingR", wr_mesh, "plumage", wing_r_piv, "wing")

        # Goggles & Eyes
        spawn("GoggleStrap", m_g_strap, "leather", torso_piv, "bike")
        spawn("GoggleBrass", m_g_brass, "brass", torso_piv, "bike")
        spawn("GoggleLens", m_g_lens, "lens", torso_piv, "lamp" if mid in (3, 4) else "eye")
        if mid != 0:
            spawn("EyeWhite", m_eye_w, "eye_w", torso_piv, "eye")
            spawn("EyePupil", m_eye_p, "eye_p", torso_piv, "eye")
        if mid == 3:
            # Cyber HUD visor arc floating before goggles!
            o_hud = _make_obj("M3_CyberHUD", m_hud.copy(), mats["vox_visor_cyan"], torso_piv, col)

        # Articulated 2-Bone IK Legs & Webbed Feet
        spawn("ThighL", m_thigh, "feet", thigh_l_piv, "leg")
        spawn("ShinL", m_shin, "feet", shin_l_piv, "leg")
        spawn("FootL", m_foot, "feet", foot_l_piv, "leg")
        spawn("ThighR", m_thigh, "feet", thigh_r_piv, "leg")
        spawn("ShinR", m_shin, "feet", shin_r_piv, "leg")
        spawn("FootR", m_foot, "feet", foot_r_piv, "leg")

        # Precision 32-Spoke Bicycle
        spawn("BikeFrame", m_frame, "frame", motion, "bike")
        spawn("BikeMetal", m_bmetal, "metal", motion, "bike")
        spawn("BikeLeather", m_bleather, "leather", motion, "bike")
        spawn("BikeBrass", m_bbrass, "brass", motion, "bike")
        spawn("BikeHeadlamp", m_blamp, "lamp", motion, "lamp")
        spawn("Crank", m_crank, "metal", crank_piv, "bike")
        spawn("PedalL", m_pedal, "tire", pedal_l_piv, "bike")
        spawn("PedalR", m_pedal, "tire", pedal_r_piv, "bike")

        # Wheels (Rear & Front)
        for wp_name, wp in (("Rear", rear_w_piv), ("Front", front_w_piv)):
            if mid != 4:
                spawn(f"{wp_name}Tire", m_tire, "tire", wp, "bike")
                spawn(f"{wp_name}Spokes", m_spokes, "metal", wp, "bike")
            else:
                # Morph 4 Astral Origami: Concentric Glowing Golden Astrolabe Wheel Rings!
                o_a = _make_obj(f"M4_{wp_name}Astrolabe", m_astro.copy(), mats["ori_gold_foil"], wp, col)
                o_g = _make_obj(f"M4_{wp_name}AstroGlow", m_neon_rim.copy(), mats["ori_gold_glow"], wp, col)
            if mid == 3:
                # Morph 3 Cyber Rain: Glowing Cyan Neon Wheel Rims!
                _make_obj(f"M3_{wp_name}NeonRim", m_neon_rim.copy(), mats["vox_rim_cyan"], wp, col)

    # Cyber Headlamp Real Blender SPOT Light + Silky Forward Volumetric Light Cone (active only in Dim 3!)
    spot_data = bpy.data.lights.new("Light_CyberHeadlamp", type="SPOT")
    spot_data.energy = 420.0
    spot_data.color = (1.0, 0.80, 0.42)
    spot_data.spot_size = math.radians(44.0)
    spot_data.spot_blend = 0.50
    spot_data.shadow_soft_size = 0.05
    spot_obj = bpy.data.objects.new("Light_CyberHeadlamp", spot_data)
    spot_obj.parent = motion
    spot_obj.location = Vector((0.49, 0.0, 0.88))
    # Negative Y rotation points local -Z FORWARD (+X)!
    spot_obj.rotation_euler = Euler((0.0, -math.radians(78.0), 0.0), "XYZ")
    morph_cols[3].objects.link(spot_obj)

    bm_cone = bmesh.new()
    bmesh.ops.create_cone(bm_cone, cap_ends=False, segments=24, radius1=0.46, radius2=0.036, depth=1.95,
                          matrix=Matrix.Translation((0, 0, -0.975)))
    m_cone = mesh_from_bm("Mesh_Cyber_HeadlampBeam", bm_cone, smooth=True)
    cone_obj = _make_obj("M3_HeadlampBeam", m_cone, mats["cyber_beam"], motion, morph_cols[3], loc=(0.48, 0.0, 0.88))
    cone_obj.rotation_euler = Euler((0.0, -math.radians(82.0), 0.0), "XYZ")
    cone_obj.visible_shadow = False

    return {
        "root": rig_root,
        "motion": motion,
        "rear_wheel": rear_w_piv,
        "front_wheel": front_w_piv,
        "crank": crank_piv,
        "pedal_l": pedal_l_piv,
        "pedal_r": pedal_r_piv,
        "torso": torso_piv,
        "pouch": pouch_piv,
        "wing_l": wing_l_piv,
        "wing_r": wing_r_piv,
        "thigh_l": thigh_l_piv,
        "shin_l": shin_l_piv,
        "foot_l": foot_l_piv,
        "thigh_r": thigh_r_piv,
        "shin_r": shin_r_piv,
        "foot_r": foot_r_piv,
        "morph_cols": morph_cols,
        "scarf_mods": scarf_mods,
    }


def solve_2bone_ik_xz(hip: Vector, target: Vector, l1: float, l2: float):
    """
    Analytical 2-bone leg IK in the X-Z plane with knee bending naturally FORWARD (+X)!
    Returns (thigh_rot_y, shin_rot_y, foot_rot_y) in Blender's Euler Y rotation around -Z bone axis.
    """
    dx = target.x - hip.x
    dz = target.z - hip.z
    dist = math.hypot(dx, dz)
    max_d = (l1 + l2) * 0.992
    min_d = abs(l1 - l2) + 0.02
    dist = max(min_d, min(max_d, dist))

    # Angle of vector hip->target measured from straight down (0, -1):
    # Rotating (0, 0, -1) by +theta around +Y moves tip to (-sin(theta), 0, -cos(theta))!
    # Wait: verify Blender rotation around +Y:
    #   x' = x*cos(a) + z*sin(a)
    #   z' = -x*sin(a) + z*cos(a)
    # So for v = (0, 0, -1): x' = -sin(a), z' = -cos(a) -> positive a tilts toward -X!
    # Therefore negative a tilts toward +X (forward)!
    base_ang = math.atan2(-dx, -dz)  # matches v'=(-sin a, -cos a)

    cos_a = max(-1.0, min(1.0, (l1 * l1 + dist * dist - l2 * l2) / (2.0 * l1 * dist)))
    cos_b = max(-1.0, min(1.0, (l1 * l1 + l2 * l2 - dist * dist) / (2.0 * l1 * l2)))
    ang_a = math.acos(cos_a)
    ang_b = math.acos(cos_b)

    # Knee bends FORWARD (+X) => subtract ang_a from base_ang!
    thigh_y = base_ang - ang_a
    shin_local_y = math.pi - ang_b
    # Keep foot flat/horizontal on the pedal!
    foot_local_y = -(thigh_y + shin_local_y)
    return thigh_y, shin_local_y, foot_local_y


def update_pelican_rig(rig: dict, active_morph: int, t_anim: float, travel_dist: float,
                       flight_z: float, pitch_rad: float, bank_rad: float,
                       wing_spread: float, wing_flap_amt: float):
    """Deterministic frame update for the Pelican + Bicycle rig and active morph visibility."""
    # Show ONLY active morph collection (only touch hide flags when changed to preserve depsgraph cache!)
    if rig.get("_last_morph") != active_morph:
        for mid, col in rig["morph_cols"].items():
            show = (mid == active_morph)
            col.hide_render = not show
            col.hide_viewport = not show
        rig["_last_morph"] = active_morph

    # Motion body transform (Z-up: flight_z rises cleanly, bank rolls around X, pitch tilts around Y!)
    rig["motion"].location = Vector((0.0, 0.0, flight_z))
    # Note: around +Y, negative rotation pitches nose (+X) UP (+Z)!
    rig["motion"].rotation_euler = Euler((bank_rad, -pitch_rad, 0.0), "XYZ")

    # Wheel spin: rolling forward (+X) rotates CW when viewed from -Y -> positive rotation around +Y!
    # Verify: point (0, 0, +R) rotated by +theta around Y -> (+R*sin(theta), 0, +R*cos(theta)) -> top moves +X! YES!
    wheel_ang = travel_dist / RIG["wheel_r"]
    rig["rear_wheel"].rotation_euler = Euler((0.0, wheel_ang, 0.0), "XYZ")
    rig["front_wheel"].rotation_euler = Euler((0.0, wheel_ang, 0.0), "XYZ")

    # Geared crank rotation (52T / 18T)
    crank_ang = wheel_ang / RIG["gear_ratio"]
    rig["crank"].rotation_euler = Euler((0.0, crank_ang, 0.0), "XYZ")

    # Exact world-relative positions of Right (-Y) and Left (+Y) pedals
    cl = RIG["crank_len"]
    bb = RIG["bb"]
    # Point (cl, 0, 0) rotated by +crank_ang around Y -> (cl*cos, 0, -cl*sin)
    ped_r_pos = bb + Vector((cl * math.cos(crank_ang), -0.092, -cl * math.sin(crank_ang)))
    ped_l_pos = bb + Vector((-cl * math.cos(crank_ang), 0.092, cl * math.sin(crank_ang)))
    rig["pedal_r"].location = ped_r_pos
    rig["pedal_l"].location = ped_l_pos
    rig["pedal_r"].rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    rig["pedal_l"].rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")

    # Analytical 2-Bone Leg IK LOCKED onto exact top surface of each pedal!
    th_r, sh_r, ft_r = solve_2bone_ik_xz(RIG["hip_r"], ped_r_pos + Vector((0, 0, 0.014)), RIG["thigh_len"], RIG["shin_len"])
    rig["thigh_r"].rotation_euler = Euler((0.0, th_r, 0.0), "XYZ")
    rig["shin_r"].rotation_euler = Euler((0.0, sh_r, 0.0), "XYZ")
    rig["foot_r"].rotation_euler = Euler((0.0, ft_r, 0.0), "XYZ")

    th_l, sh_l, ft_l = solve_2bone_ik_xz(RIG["hip_l"], ped_l_pos + Vector((0, 0, 0.014)), RIG["thigh_len"], RIG["shin_len"])
    rig["thigh_l"].rotation_euler = Euler((0.0, th_l, 0.0), "XYZ")
    rig["shin_l"].rotation_euler = Euler((0.0, sh_l, 0.0), "XYZ")
    rig["foot_l"].rotation_euler = Euler((0.0, ft_l, 0.0), "XYZ")

    # Expressive breathing, pedaling bob & gular pouch spring bounce
    bob = math.sin(crank_ang * 2.0) * 0.018
    rig["torso"].location = Vector((-0.18, 0.0, 1.06 + bob))
    rig["torso"].rotation_euler = Euler((math.sin(crank_ang) * 0.025, math.sin(crank_ang * 2.0) * 0.02, 0.0), "XYZ")
    rig["pouch"].rotation_euler = Euler((0.0, math.sin(crank_ang * 2.0 - 0.5) * 0.06, 0.0), "XYZ")

    # Wing Choreography: snug folded wings while riding, flared outward in Cyber bank, soaring upward flaps in Astral Origami!
    flap = math.sin(t_anim * 5.2) * 0.34 * wing_flap_amt
    if active_morph == 4:
        # Majestic soaring folded origami wings held HIGH in heroic V-dihedral!
        rig["wing_l"].rotation_euler = Euler((-0.14 + flap, 0.06, -0.08), "XYZ")
        rig["wing_r"].rotation_euler = Euler((0.14 - flap, 0.06, 0.08), "XYZ")
    else:
        # Snug against torso flanks when tucked; lift & flare outward gracefully during Cyber 14-deg bank!
        lift_x = 0.45 * wing_spread
        flare_z = 0.28 * wing_spread
        rig["wing_l"].rotation_euler = Euler((-lift_x, 0.0, flare_z), "XYZ")
        rig["wing_r"].rotation_euler = Euler((lift_x, 0.0, -flare_z), "XYZ")

    # Animate silk wind wave ONLY on the active morph's scarf modifier (avoids recomputing hidden REMESH/WIREFRAME scarves!)
    if 0 <= active_morph < len(rig["scarf_mods"]):
        rig["scarf_mods"][active_morph].time_offset = -t_anim * 18.0
