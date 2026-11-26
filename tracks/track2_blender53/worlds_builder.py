"""
Five Richly Detailed Blender 5.3 Dimensional Worlds & Cinematic Per-Dimension Light Rigs
for Track 2: PELICAN // FIVEFOLD.

Every world uses pure bmesh geometry (zero slow bpy.ops loops), deterministic seeded PRNG,
and clean collection toggling for deterministic frame rendering across all 1200 frames.
"""
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

from pelican_rig_builder import (
    ensure_collection,
    make_empty,
    mesh_from_bm,
    bm_add_cylinder_between,
    bm_add_torus,
    bm_add_loft,
)


def _link_mesh(name: str, mesh, mat, col, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.scale = Vector(scale)
    if parent:
        obj.parent = parent
    if mat is not None:
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
    col.objects.link(obj)
    return obj


def _add_ink_outline(obj, ink_mat, thickness=0.022):
    obj.data = obj.data.copy()
    obj.data.materials.append(ink_mat)
    sol = obj.modifiers.new("SketchOutline", "SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1.0
    sol.use_flip_normals = True
    sol.material_offset = 1


def _make_plane_mesh(name: str, sx: float, sy: float, subx: int = 1, suby: int = 1):
    bm = bmesh.new()
    bmesh.ops.create_grid(
        bm,
        x_segments=subx,
        y_segments=suby,
        size=0.5,
        matrix=Matrix.Diagonal((sx, sy, 1.0, 1.0)),
    )
    return mesh_from_bm(name, bm, smooth=True)


def _make_box_mesh(name: str, sx: float, sy: float, sz: float, center_z: float = 0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(
        bm,
        size=1.0,
        matrix=Matrix.Translation((0, 0, center_z)) @ Matrix.Diagonal((sx, sy, sz, 1.0)),
    )
    return mesh_from_bm(name, bm, smooth=False)


def _make_light(name: str, ltype: str, energy: float, color, loc, rot=(0, 0, 0), col=None, size=1.0, angle=0.05):
    ld = bpy.data.lights.new(name, type=ltype)
    ld.energy = energy
    ld.color = color
    if ltype == "SUN":
        ld.angle = angle
    elif ltype == "AREA":
        ld.size = size
    elif ltype == "POINT":
        ld.shadow_soft_size = size
    lo = bpy.data.objects.new(name, ld)
    lo.location = Vector(loc)
    lo.rotation_euler = Euler(rot, "XYZ")
    if col:
        col.objects.link(lo)
    return lo


# ==============================================================================
# WORLD 0: ARCHITECTURAL CAD FOURIER BLUEPRINT (#071422 + #38E8FF)
# ==============================================================================

def build_world_0_blueprint(mats: dict):
    col = ensure_collection("World0_Blueprint")
    root = make_empty("W0_Root", (0, 0, 0), None, col)

    # Drafting Grid Floor at Z = 0.0 (exact tire contact!)
    m_floor = _make_plane_mesh("Mesh_W0_Floor", 42.0, 42.0, 2, 2)
    floor = _link_mesh("W0_DraftingFloor", m_floor, mats["bp_floor"], col, loc=(0, 4.0, -0.002), parent=root)

    # Vertical Technical Drafting Wall behind the pelican (visible in flat ortho & 3D orbit!)
    m_wall = _make_plane_mesh("Mesh_W0_Wall", 42.0, 22.0, 2, 2)
    _link_mesh(
        "W0_DraftingWall", m_wall, mats["bp_floor"], col,
        loc=(0, 6.8, 4.2), rot=(math.radians(90.0), 0, 0), parent=root
    )

    # Spinning 3D Fourier Epicycle Circles & Technical Calibration Rings!
    rings = []
    ring_specs = [
        (0.88, 0.0065, Vector((0.54, 0.45, 0.34)), mats["bp_cyan"], 1.0),
        (0.62, 0.0055, Vector((0.54, 0.85, 0.34)), mats["bp_cyan_soft"], -2.0),
        (1.38, 0.0075, Vector((0.0, 1.55, 0.96)), mats["bp_cyan"], 0.6),
        (0.95, 0.0055, Vector((-0.54, 0.65, 0.34)), mats["bp_cyan_soft"], -1.5),
        (1.92, 0.0060, Vector((0.0, 2.45, 0.98)), mats["bp_cyan_soft"], 0.35),
        (0.46, 0.0050, Vector((0.35, 0.55, 1.62)), mats["bp_gold"], 2.4),
        (2.45, 0.0055, Vector((0.1, 3.25, 1.02)), mats["bp_cyan"], -0.22),
    ]
    for idx, (rad, thick, pos, mat, spd) in enumerate(ring_specs):
        bm = bmesh.new()
        bm_add_torus(bm, rad, thick, major_segs=64, minor_segs=8, plane="XZ")
        # Radial harmonic ticks & Fourier vector arrow
        for k in range(12):
            a = (k / 12.0) * math.tau
            t_len = 0.09 if k % 3 == 0 else 0.045
            p0 = Vector((math.cos(a) * (rad - t_len), 0, math.sin(a) * (rad - t_len)))
            p1 = Vector((math.cos(a) * (rad + t_len * 0.4), 0, math.sin(a) * (rad + t_len * 0.4)))
            bm_add_cylinder_between(bm, p0, p1, thick * 0.65, thick * 0.65, 5)
        # Fourier rotating radius vector arm
        bm_add_cylinder_between(bm, Vector((0, 0, 0)), Vector((rad, 0, 0)), thick * 0.75, thick * 0.75, 6)
        m = mesh_from_bm(f"Mesh_W0_FourierRing_{idx}", bm, smooth=True)
        o = _link_mesh(f"W0_FourierRing_{idx}", m, mat, col, loc=pos, parent=root)
        rings.append((o, spd))

    # CAD Dimension Callout Brackets framing the Pelican & Wheelbase
    bm_dim = bmesh.new()
    # Ground wheelbase ruler line (x = -0.54 to +0.54 at z=0.04)
    bm_add_cylinder_between(bm_dim, Vector((-0.88, -0.35, 0.02)), Vector((0.88, -0.35, 0.02)), 0.004, 0.004, 6)
    bm_add_cylinder_between(bm_dim, Vector((-0.54, -0.35, 0.02)), Vector((-0.54, -0.35, 0.14)), 0.004, 0.004, 6)
    bm_add_cylinder_between(bm_dim, Vector((0.54, -0.35, 0.02)), Vector((0.54, -0.35, 0.14)), 0.004, 0.004, 6)
    # Beak & head callout bracket
    bm_add_cylinder_between(bm_dim, Vector((0.18, 0.25, 1.94)), Vector((0.82, 0.25, 1.94)), 0.004, 0.004, 6)
    bm_add_cylinder_between(bm_dim, Vector((0.18, 0.25, 1.82)), Vector((0.18, 0.25, 1.94)), 0.004, 0.004, 6)
    bm_add_cylinder_between(bm_dim, Vector((0.82, 0.25, 1.82)), Vector((0.82, 0.25, 1.94)), 0.004, 0.004, 6)
    _link_mesh("W0_DimensionCallouts", mesh_from_bm("Mesh_W0_Dims", bm_dim, False), mats["bp_cyan_soft"], col, parent=root)

    # Lights for Dim 0
    lcol = ensure_collection("Lights_Dim0")
    _make_light("L0_Key", "AREA", 60.0, (0.55, 0.92, 1.0), (2.5, -4.0, 4.0), (math.radians(52), 0, math.radians(28)), lcol, size=3.5)

    return {"col": col, "lcol": lcol, "root": root, "floor": floor, "rings": rings}


# ==============================================================================
# WORLD 1: HAND-DRAWN TOON WATERCOLOR SKETCHBOOK (#F5EAD6)
# ==============================================================================

def _build_sketch_cottage(name: str, mats: dict, col, loc, scale=1.0, parent=None):
    """Charming hand-inked red-roofed storybook cottage with chimney, arched door, shuttered windows & picket fence!"""
    grp = make_empty(name, loc, parent, col)
    grp.scale = Vector((scale, scale, scale))

    # Cream cottage walls
    m_wall = _make_box_mesh(f"{name}_WallM", 2.2, 1.6, 1.45, center_z=0.725)
    o_w = _link_mesh(f"{name}_Wall", m_wall, mats["sketch_wall"], col, parent=grp)
    _add_ink_outline(o_w, mats["sketch_ink"], 0.028)

    # Steep pitched red storybook roof (triangular prism!)
    bm_r = bmesh.new()
    v = [
        bm_r.verts.new((-1.26, -0.98, 1.42)),
        bm_r.verts.new(( 1.26, -0.98, 1.42)),
        bm_r.verts.new(( 1.26,  0.98, 1.42)),
        bm_r.verts.new((-1.26,  0.98, 1.42)),
        bm_r.verts.new((-1.18,  0.00, 2.55)),
        bm_r.verts.new(( 1.18,  0.00, 2.55)),
    ]
    bm_r.faces.new((v[0], v[1], v[5], v[4]))
    bm_r.faces.new((v[2], v[3], v[4], v[5]))
    bm_r.faces.new((v[3], v[0], v[4]))
    bm_r.faces.new((v[1], v[2], v[5]))
    bm_r.faces.new((v[0], v[3], v[2], v[1]))
    o_r = _link_mesh(f"{name}_Roof", mesh_from_bm(f"{name}_RoofM", bm_r, False), mats["sketch_roof"], col, parent=grp)
    _add_ink_outline(o_r, mats["sketch_ink"], 0.032)

    # Stone chimney + cartoon smoke puffs
    m_ch = _make_box_mesh(f"{name}_ChimM", 0.34, 0.34, 0.85, center_z=2.35)
    o_ch = _link_mesh(f"{name}_Chimney", m_ch, mats["sketch_wall"], col, loc=(0.62, -0.15, 0), parent=grp)
    _add_ink_outline(o_ch, mats["sketch_ink"], 0.024)

    # Wooden arched door + windows
    m_dr = _make_box_mesh(f"{name}_DoorM", 0.44, 0.14, 0.78, center_z=0.39)
    o_dr = _link_mesh(f"{name}_Door", m_dr, mats["sketch_wood"], col, loc=(-0.42, -0.82, 0), parent=grp)
    _add_ink_outline(o_dr, mats["sketch_ink"], 0.018)

    m_win = _make_box_mesh(f"{name}_WinM", 0.46, 0.12, 0.46, center_z=0.78)
    o_wn = _link_mesh(f"{name}_Window", m_win, mats["sketch_lens"], col, loc=(0.45, -0.82, 0), parent=grp)
    _add_ink_outline(o_wn, mats["sketch_ink"], 0.018)

    # Cute wooden fence extending alongside cottage
    bm_f = bmesh.new()
    for px in (-2.1, -1.65, -1.2, 1.35, 1.85, 2.35):
        bmesh.ops.create_cube(bm_f, size=1.0, matrix=Matrix.Translation((px, -1.25, 0.34)) @ Matrix.Diagonal((0.12, 0.10, 0.68, 1.0)))
    bmesh.ops.create_cube(bm_f, size=1.0, matrix=Matrix.Translation((-1.65, -1.25, 0.48)) @ Matrix.Diagonal((1.15, 0.06, 0.09, 1.0)))
    bmesh.ops.create_cube(bm_f, size=1.0, matrix=Matrix.Translation((1.85, -1.25, 0.48)) @ Matrix.Diagonal((1.25, 0.06, 0.09, 1.0)))
    bmesh.ops.create_cube(bm_f, size=1.0, matrix=Matrix.Translation((1.85, -1.25, 0.24)) @ Matrix.Diagonal((1.25, 0.06, 0.09, 1.0)))
    o_f = _link_mesh(f"{name}_Fence", mesh_from_bm(f"{name}_FenceM", bm_f, False), mats["sketch_wood"], col, parent=grp)
    _add_ink_outline(o_f, mats["sketch_ink"], 0.018)

    return grp


def _build_sunflower_mesh():
    bm_s = bmesh.new()
    bm_add_cylinder_between(bm_s, Vector((0, 0, 0)), Vector((0, 0, 0.68)), 0.022, 0.015, 7)
    # Two leaves
    for side in (-1.0, 1.0):
        bmesh.ops.create_uvsphere(
            bm_s, u_segments=8, v_segments=6, radius=0.08,
            matrix=Matrix.Translation((side * 0.07, 0, 0.32)) @ Matrix.Diagonal((1.4, 0.4, 0.5, 1.0))
        )
    bm_p = bmesh.new()
    # Petal ring (10 plump yellow petals facing camera -Y!)
    for i in range(10):
        a = (i / 10.0) * math.tau
        c = Vector((math.cos(a) * 0.145, -0.02, 0.68 + math.sin(a) * 0.145))
        rot = Euler((0, -a, 0), "XYZ").to_matrix().to_4x4()
        bmesh.ops.create_uvsphere(
            bm_p, u_segments=8, v_segments=6, radius=0.055,
            matrix=Matrix.Translation(c) @ rot @ Matrix.Diagonal((1.35, 0.35, 0.62, 1.0))
        )
    bm_c = bmesh.new()
    bmesh.ops.create_uvsphere(
        bm_c, u_segments=12, v_segments=8, radius=0.095,
        matrix=Matrix.Translation((0, -0.04, 0.68)) @ Matrix.Diagonal((1.0, 0.45, 1.0, 1.0))
    )
    return (
        mesh_from_bm("Mesh_SF_Stem", bm_s, True),
        mesh_from_bm("Mesh_SF_Petals", bm_p, True),
        mesh_from_bm("Mesh_SF_Center", bm_c, True),
    )


def build_world_1_sketchbook(mats: dict):
    col = ensure_collection("World1_Sketchbook")
    root = make_empty("W1_Root", (0, 0, 0), None, col)

    # Warm sandy-ochre storybook country road (Z = 0.0 exact contact!)
    m_road = _make_plane_mesh("Mesh_W1_Road", 48.0, 6.0, 4, 2)
    _link_mesh("W1_Road", m_road, mats["sketch_road"], col, loc=(0, 1.2, -0.002), parent=root)

    # Layered rolling watercolor green hills (scrolling!)
    hills = []
    for layer, (y_pos, z_base, rad_x, rad_z, mat_k, count) in enumerate([
        (5.5, -0.5, 5.2, 1.65, "sketch_hill1", 5),
        (11.5, -0.4, 7.2, 2.85, "sketch_hill2", 5),
    ]):
        for i in range(count):
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(
                bm, u_segments=22, v_segments=12, radius=1.0,
                matrix=Matrix.Diagonal((rad_x, 2.4, rad_z, 1.0))
            )
            o = _link_mesh(
                f"W1_Hill_{layer}_{i}", mesh_from_bm(f"Mesh_W1_Hill_{layer}_{i}", bm, True),
                mats[mat_k], col, loc=(-14.0 + i * 7.5 + layer * 2.2, y_pos, z_base), parent=root
            )
            _add_ink_outline(o, mats["sketch_ink"], 0.045)
            hills.append((o, layer))

    # 3 Scrolling Hand-Inked Red-Roofed Storybook Cottages! (sized cleanly so smiling sun shines unobstructed above!)
    cottages = []
    for i, (cx, cy, sc) in enumerate([(-5.2, 5.2, 0.78), (3.8, 5.4, 0.80), (12.8, 5.2, 0.82)]):
        c = _build_sketch_cottage(f"W1_Cottage_{i}", mats, col, loc=(cx, cy, 0.0), scale=sc, parent=root)
        cottages.append((c, cx))

    # Cute Hand-Inked Orange Cat sitting on a foreground fence post! (Homage to K1_sketchbook.png)
    cat_grp = make_empty("W1_FenceCat", (2.1, 1.75, 0.0), root, col)
    bm_fp = bmesh.new()
    bmesh.ops.create_cube(bm_fp, size=1.0, matrix=Matrix.Translation((0, 0, 0.38)) @ Matrix.Diagonal((0.18, 0.16, 0.76, 1.0)))
    bmesh.ops.create_cube(bm_fp, size=1.0, matrix=Matrix.Translation((0.6, 0, 0.48)) @ Matrix.Diagonal((1.2, 0.06, 0.10, 1.0)))
    bmesh.ops.create_cube(bm_fp, size=1.0, matrix=Matrix.Translation((0.6, 0, 0.24)) @ Matrix.Diagonal((1.2, 0.06, 0.10, 1.0)))
    o_fp = _link_mesh("W1_CatPost", mesh_from_bm("Mesh_W1_CatPost", bm_fp, False), mats["sketch_wood"], col, parent=cat_grp)
    _add_ink_outline(o_fp, mats["sketch_ink"], 0.015)

    bm_cat = bmesh.new()
    bmesh.ops.create_uvsphere(bm_cat, u_segments=12, v_segments=10, radius=0.14, matrix=Matrix.Translation((0, 0, 0.88)) @ Matrix.Diagonal((1.05, 0.85, 1.15, 1.0)))
    bmesh.ops.create_uvsphere(bm_cat, u_segments=12, v_segments=10, radius=0.105, matrix=Matrix.Translation((-0.02, -0.02, 1.08)))
    # Cute cat ears + curled tail
    for ex in (-0.065, 0.045):
        bm_add_cylinder_between(bm_cat, Vector((ex, -0.02, 1.14)), Vector((ex * 1.15, -0.02, 1.24)), 0.035, 0.005, 6)
    bm_add_cylinder_between(bm_cat, Vector((0.11, 0, 0.82)), Vector((0.20, 0, 0.56)), 0.025, 0.018, 8)
    o_cat = _link_mesh("W1_OrangeCat", mesh_from_bm("Mesh_W1_Cat", bm_cat, True), mats["sketch_cat"], col, parent=cat_grp)
    _add_ink_outline(o_cat, mats["sketch_ink"], 0.015)

    # 18 Swaying Sunflowers clustered along the meadow roadside!
    m_sf_s, m_sf_p, m_sf_c = _build_sunflower_mesh()
    sunflowers = []
    rng = random.Random(101)
    for i in range(18):
        sx = -9.5 + i * 1.28 + rng.uniform(-0.25, 0.25)
        sy = rng.uniform(1.65, 3.2)
        sc = rng.uniform(0.68, 1.12)
        sf = make_empty(f"W1_Sunflower_{i}", (sx, sy, 0.0), root, col)
        sf.scale = Vector((sc, sc, sc))
        os_ = _link_mesh(f"W1_SF_Stem_{i}", m_sf_s, mats["sketch_stem"], col, parent=sf)
        op_ = _link_mesh(f"W1_SF_Petals_{i}", m_sf_p, mats["sketch_petal"], col, parent=sf)
        oc_ = _link_mesh(f"W1_SF_Center_{i}", m_sf_c, mats["sketch_leather"], col, parent=sf)
        _add_ink_outline(op_, mats["sketch_ink"], 0.014)
        _add_ink_outline(oc_, mats["sketch_ink"], 0.012)
        sunflowers.append((sf, sx, rng.uniform(0, math.tau)))

    # Cheerful Smiling Yellow Sun perched clearly in upper-right cream sky!
    sun_grp = make_empty("W1_SmilingSun", (3.15, 8.6, 3.12), root, col)
    bm_sun = bmesh.new()
    bmesh.ops.create_uvsphere(bm_sun, u_segments=20, v_segments=14, radius=0.58, matrix=Matrix.Diagonal((1.0, 0.35, 1.0, 1.0)))
    o_sun = _link_mesh("W1_SunDisc", mesh_from_bm("Mesh_W1_Sun", bm_sun, True), mats["sketch_sun"], col, parent=sun_grp)
    _add_ink_outline(o_sun, mats["sketch_ink"], 0.032)

    # Sun rays pivot (rotates gently at 12fps!)
    rays_piv = make_empty("W1_SunRaysPiv", (0, 0, 0), sun_grp, col)
    bm_rays = bmesh.new()
    for i in range(12):
        a = (i / 12.0) * math.tau
        r0, r1 = 0.68, (0.96 if i % 2 == 0 else 0.84)
        bm_add_cylinder_between(bm_rays, Vector((math.cos(a) * r0, 0, math.sin(a) * r0)),
                                Vector((math.cos(a) * r1, 0, math.sin(a) * r1)), 0.045, 0.008, 6)
    o_rays = _link_mesh("W1_SunRays", mesh_from_bm("Mesh_W1_SunRays", bm_rays, False), mats["sketch_sun"], col, parent=rays_piv)
    _add_ink_outline(o_rays, mats["sketch_ink"], 0.018)

    # Sun smiling face (2 eyes + rosy cheeks + curved smile!)
    bm_face = bmesh.new()
    for ex in (-0.18, 0.18):
        bmesh.ops.create_uvsphere(bm_face, u_segments=10, v_segments=8, radius=0.055, matrix=Matrix.Translation((ex, -0.22, 0.12)))
    for k in range(7):
        u = -1.0 + (k / 6.0) * 2.0
        a0 = math.radians(-145 + k * 15)
        a1 = math.radians(-145 + (k + 1) * 15)
        if k < 6:
            bm_add_cylinder_between(
                bm_face,
                Vector((math.cos(a0) * 0.24, -0.22, -0.02 + math.sin(a0) * 0.18)),
                Vector((math.cos(a1) * 0.24, -0.22, -0.02 + math.sin(a1) * 0.18)),
                0.026, 0.026, 6
            )
    _link_mesh("W1_SunFace", mesh_from_bm("Mesh_W1_SunFace", bm_face, True), mats["sketch_eye_p"], col, parent=sun_grp)
    bm_chk = bmesh.new()
    for cx in (-0.28, 0.28):
        bmesh.ops.create_uvsphere(bm_chk, u_segments=10, v_segments=8, radius=0.075, matrix=Matrix.Translation((cx, -0.21, -0.04)) @ Matrix.Diagonal((1.1, 0.35, 0.85, 1.0)))
    _link_mesh("W1_SunCheeks", mesh_from_bm("Mesh_W1_SunCheeks", bm_chk, True), mats["sketch_sun_cheek"], col, parent=sun_grp)

    # 6 Fluffy Stitched Paper Clouds floating across cream sky!
    clouds = []
    for i, (cx, cy, cz, sc) in enumerate([
        (-4.8, 9.2, 3.1, 1.05), (-1.2, 10.0, 3.4, 0.85), (1.4, 9.5, 3.2, 0.95),
        (-7.5, 10.5, 2.8, 0.90), (6.5, 9.8, 3.0, 1.0), (10.5, 10.2, 3.3, 0.88),
    ]):
        bm_cl = bmesh.new()
        for ox, oz, r in ((-0.42, 0.0, 0.28), (-0.12, 0.14, 0.38), (0.22, 0.08, 0.33), (0.48, -0.02, 0.24)):
            bmesh.ops.create_uvsphere(bm_cl, u_segments=12, v_segments=8, radius=r, matrix=Matrix.Translation((ox, 0, oz)) @ Matrix.Diagonal((1.15, 0.35, 0.95, 1.0)))
        oc = _link_mesh(f"W1_Cloud_{i}", mesh_from_bm(f"Mesh_W1_Cloud_{i}", bm_cl, True), mats["sketch_cloud"], col,
                        loc=(cx, cy, cz), scale=(sc, sc, sc), parent=root)
        _add_ink_outline(oc, mats["sketch_ink"], 0.024)
        clouds.append((oc, cx))

    # Bright crisp Sun light for Toon ShaderToRGB cel shading!
    lcol = ensure_collection("Lights_Dim1")
    _make_light("L1_ToonSun", "SUN", 3.2, (1.0, 0.98, 0.92), (0, 0, 6), (math.radians(38), math.radians(-22), math.radians(22)), lcol, angle=0.04)

    return {
        "col": col, "lcol": lcol, "root": root,
        "hills": hills, "cottages": cottages, "cat": cat_grp,
        "sunflowers": sunflowers, "rays": rays_piv, "clouds": clouds,
    }


# ==============================================================================
# WORLD 2: SUNLIT PAINTERLY 3D GHIBLI MEDITERRANEAN COAST (#3B8ED0 / 3200K SUN)
# ==============================================================================

def _build_viaduct_segment(name: str, mats: dict, col, loc, parent=None):
    """Detailed stone coastal viaduct section: cobblestone deck + turned classical balusters + stone arch pier!"""
    grp = make_empty(name, loc, parent, col)
    seg_len = 3.2

    # Cobblestone promenade roadway (exact Z = 0.000m!)
    m_deck = _make_box_mesh(f"{name}_DeckM", seg_len + 0.02, 4.4, 0.32, center_z=-0.16)
    _link_mesh(f"{name}_Deck", m_deck, mats["ghibli_cobble"], col, loc=(0, 0.6, 0.0), parent=grp)

    # Stone parapet coping & lower plinth at seaward edge (Y = +1.35m)
    bm_st = bmesh.new()
    # Lower curb plinth
    bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((0, 1.35, 0.11)) @ Matrix.Diagonal((seg_len + 0.02, 0.34, 0.22, 1.0)))
    # Top sculpted stone handrail coping
    bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((0, 1.35, 0.88)) @ Matrix.Diagonal((seg_len + 0.04, 0.38, 0.11, 1.0)))
    bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((0, 1.35, 0.80)) @ Matrix.Diagonal((seg_len + 0.02, 0.30, 0.06, 1.0)))
    # Heavy classical square balustrade pier at x = -1.6
    bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((-1.6, 1.35, 0.48)) @ Matrix.Diagonal((0.46, 0.44, 0.96, 1.0)))
    bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((-1.6, 1.35, 0.98)) @ Matrix.Diagonal((0.54, 0.50, 0.08, 1.0)))
    # 7 turned classical balusters between piers!
    for b_i in range(7):
        bx = -1.18 + b_i * 0.39
        bm_add_cylinder_between(bm_st, Vector((bx, 1.35, 0.22)), Vector((bx, 1.35, 0.34)), 0.075, 0.055, 10)
        bm_add_cylinder_between(bm_st, Vector((bx, 1.35, 0.34)), Vector((bx, 1.35, 0.56)), 0.055, 0.088, 10)
        bm_add_cylinder_between(bm_st, Vector((bx, 1.35, 0.56)), Vector((bx, 1.35, 0.78)), 0.088, 0.058, 10)

    # Descending viaduct stone arch & pier column reaching into the sea below!
    bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((-1.6, 1.35, -2.5)) @ Matrix.Diagonal((0.68, 0.72, 4.6, 1.0)))
    # Arch stones spanning between piers
    for k in range(9):
        a = math.radians(18 + k * 18)
        ax = math.cos(a) * 1.25
        az = -1.65 + math.sin(a) * 1.25
        rot = Euler((0, a - math.pi * 0.5, 0), "XYZ").to_matrix().to_4x4()
        bmesh.ops.create_cube(bm_st, size=1.0, matrix=Matrix.Translation((ax, 1.35, az)) @ rot @ Matrix.Diagonal((0.36, 0.62, 0.26, 1.0)))

    _link_mesh(f"{name}_Stone", mesh_from_bm(f"{name}_StoneM", bm_st, False), mats["ghibli_stone"], col, parent=grp)
    return grp


def _build_mediterranean_house(name: str, mats: dict, col, loc, w=2.8, d=2.2, h=3.4, stucco_key="ghibli_stucco_ochre",
                               awning_key="ghibli_awning_teal", rot_z=0.0, parent=None):
    """Detailed Ghibli Mediterranean coastal house: stucco walls, terracotta gabled roof, green shutters, balcony & striped awning!"""
    grp = make_empty(name, loc, parent, col)
    grp.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    # Main stucco body
    _link_mesh(f"{name}_Walls", _make_box_mesh(f"{name}_WallM", w, d, h, center_z=h * 0.5), mats[stucco_key], col, parent=grp)

    # Gabled terracotta tiled roof with overhanging eaves
    bm_r = bmesh.new()
    ew, ed, rh = w * 0.58, d * 0.58, 1.15
    v = [
        bm_r.verts.new((-ew, -ed, h - 0.06)),
        bm_r.verts.new(( ew, -ed, h - 0.06)),
        bm_r.verts.new(( ew,  ed, h - 0.06)),
        bm_r.verts.new((-ew,  ed, h - 0.06)),
        bm_r.verts.new((-ew * 0.94, 0.0, h + rh)),
        bm_r.verts.new(( ew * 0.94, 0.0, h + rh)),
    ]
    bm_r.faces.new((v[0], v[1], v[5], v[4]))
    bm_r.faces.new((v[2], v[3], v[4], v[5]))
    bm_r.faces.new((v[3], v[0], v[4]))
    bm_r.faces.new((v[1], v[2], v[5]))
    bm_r.faces.new((v[0], v[3], v[2], v[1]))
    _link_mesh(f"{name}_Roof", mesh_from_bm(f"{name}_RoofM", bm_r, False), mats["ghibli_roof"], col, parent=grp)

    # Recessed dark reflective glass windows + crisp white mullions + green wooden shutters + balcony on front (-Y)
    bm_win = bmesh.new()
    bm_mull = bmesh.new()
    bm_sh = bmesh.new()
    y_front = -d * 0.5 - 0.03
    for floor_z in (h * 0.38, h * 0.72):
        for wx in (-w * 0.24, w * 0.24):
            bmesh.ops.create_cube(bm_win, size=1.0, matrix=Matrix.Translation((wx, y_front, floor_z)) @ Matrix.Diagonal((0.48, 0.08, 0.76, 1.0)))
            # Crisp window frame & cross-mullions
            bmesh.ops.create_cube(bm_mull, size=1.0, matrix=Matrix.Translation((wx, y_front - 0.03, floor_z)) @ Matrix.Diagonal((0.52, 0.04, 0.05, 1.0)))
            bmesh.ops.create_cube(bm_mull, size=1.0, matrix=Matrix.Translation((wx, y_front - 0.03, floor_z)) @ Matrix.Diagonal((0.05, 0.04, 0.78, 1.0)))
            bmesh.ops.create_cube(bm_mull, size=1.0, matrix=Matrix.Translation((wx, y_front - 0.03, floor_z - 0.39)) @ Matrix.Diagonal((0.58, 0.14, 0.06, 1.0)))
            # Left & right green shutters
            bmesh.ops.create_cube(bm_sh, size=1.0, matrix=Matrix.Translation((wx - 0.36, y_front - 0.02, floor_z)) @ Matrix.Diagonal((0.20, 0.06, 0.76, 1.0)))
            bmesh.ops.create_cube(bm_sh, size=1.0, matrix=Matrix.Translation((wx + 0.36, y_front - 0.02, floor_z)) @ Matrix.Diagonal((0.20, 0.06, 0.76, 1.0)))
    # Upper balcony ledge
    bmesh.ops.create_cube(bm_sh, size=1.0, matrix=Matrix.Translation((0, y_front - 0.18, h * 0.55)) @ Matrix.Diagonal((w * 0.78, 0.36, 0.07, 1.0)))
    _link_mesh(f"{name}_Windows", mesh_from_bm(f"{name}_WinM", bm_win, False), mats["ghibli_win_glass"], col, parent=grp)
    _link_mesh(f"{name}_Mullions", mesh_from_bm(f"{name}_MullM", bm_mull, False), mats["ghibli_win_frame"], col, parent=grp)
    _link_mesh(f"{name}_Shutters", mesh_from_bm(f"{name}_ShM", bm_sh, False), mats["ghibli_shutter"], col, parent=grp)

    # Striped market awning on ground floor (alternating colored & cream stripes!)
    stripe_n = 6
    sw = (w * 0.84) / stripe_n
    for si in range(stripe_n):
        sx = -w * 0.42 + (si + 0.5) * sw
        mat_s = mats[awning_key] if (si % 2 == 0) else mats["ghibli_awning_cream"]
        m_aw = _make_box_mesh(f"{name}_Aw_{si}", sw * 0.98, 0.95, 0.05)
        _link_mesh(
            f"{name}_Awning_{si}", m_aw, mat_s, col,
            loc=(sx, y_front - 0.42, 1.48), rot=(math.radians(24), 0, 0), parent=grp
        )

    return grp


def _build_cypress_mesh():
    """Sculpted tall slender Mediterranean dark cypress spire."""
    bm = bmesh.new()
    bm_add_cylinder_between(bm, Vector((0, 0, 0)), Vector((0, 0, 0.75)), 0.11, 0.06, 8)
    layers = [(0.85, 0.30), (1.35, 0.34), (1.90, 0.32), (2.45, 0.27), (2.98, 0.21), (3.48, 0.14), (3.92, 0.07), (4.22, 0.02)]
    for z, r in layers:
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=Matrix.Translation((0, 0, z)) @ Matrix.Diagonal((1.0, 1.0, 1.55, 1.0)))
    return mesh_from_bm("Mesh_Ghibli_Cypress", bm, True)


def build_world_2_ghibli_coast(mats: dict):
    col = ensure_collection("World2_GhibliCoast")
    root = make_empty("W2_Root", (0, 0, 0), None, col)

    # Pop-up animatable container (rises smoothly out of ground at t = 13.5..15.0s!)
    popup_grp = make_empty("W2_PopupGroup", (0, 0, 0), root, col)

    # Sparkling Turquoise Mediterranean Ocean clearly visible right over the balustrade on the right half!
    m_ocean = _make_plane_mesh("Mesh_W2_Ocean", 180.0, 140.0, 44, 36)
    ocean = _link_mesh("W2_TurquoiseOcean", m_ocean, mats["ghibli_ocean"], col, loc=(6.0, 72.0, -0.65), parent=root)

    # Scrolling Arched Stone Coastal Viaduct Promenade (11 seamless 3.2m segments)
    viaduct_segs = []
    for i in range(-5, 6):
        seg = _build_viaduct_segment(f"W2_Viaduct_{i+5}", mats, col, loc=(i * 3.2, 0.0, 0.0), parent=popup_grp)
        viaduct_segs.append((seg, i * 3.2))

    # Gabled Terracotta-Tiled Mediterranean Houses curving along the LEFT harbor cove
    # so the ENTIRE RIGHT HALF opens onto glittering turquoise Mediterranean sea + clouds + balloons (like K2!)
    houses = []
    house_specs = [
        (-5.4, 5.2, -0.4, 2.9, 2.3, 4.0, "ghibli_stucco_ochre", "ghibli_awning_teal", 0.28),
        (-2.8, 6.8, -0.4, 2.7, 2.1, 3.5, "ghibli_stucco_peach", "ghibli_awning_red", 0.36),
        (-8.2, 5.4, -0.2, 3.1, 2.4, 4.4, "ghibli_stucco_cream", "ghibli_awning_red", 0.18),
        (-5.8, 10.6, 0.2, 3.0, 2.2, 3.4, "ghibli_stucco_cream", "ghibli_awning_teal", 0.30),
        (-2.6, 13.4, 0.4, 2.6, 2.0, 3.0, "ghibli_stucco_ochre", "ghibli_awning_red", 0.38),
        (-9.8, 10.2, 0.5, 3.2, 2.4, 3.8, "ghibli_stucco_peach", "ghibli_awning_teal", 0.22),
    ]
    for idx, (hx, hy, hz, hw, hd, hh, st_k, aw_k, rz) in enumerate(house_specs):
        h = _build_mediterranean_house(f"W2_House_{idx}", mats, col, (hx, hy, hz), hw, hd, hh, st_k, aw_k, rz, parent=popup_grp)
        houses.append((h, hx))

    # Terraced coastal cliff rock masses supporting ONLY the left harbor cove (leaving right ocean horizon 100% open!)
    for idx, (cx, cy, cz, sx, sy, sz) in enumerate([
        (-7.5, 11.5, -1.6, 8.8, 7.2, 2.6),
        (-3.2, 16.5, -1.8, 5.8, 5.2, 2.2),
    ]):
        bm_c = bmesh.new()
        bmesh.ops.create_icosphere(bm_c, subdivisions=2, radius=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
        _link_mesh(f"W2_Cliff_{idx}", mesh_from_bm(f"Mesh_W2_Cliff_{idx}", bm_c, False), mats["ghibli_cliff"], col, loc=(cx, cy, cz), parent=popup_grp)

    # Tall Slender Dark Mediterranean Cypress Trees framing the harbor hillside!
    m_cyp = _build_cypress_mesh()
    for idx, (tx, ty, tz, sc) in enumerate([
        (-4.1, 4.8, 0.0, 1.10), (-1.5, 8.2, -0.2, 1.18), (-7.0, 7.8, 0.2, 1.25),
        (-9.4, 8.2, 0.4, 1.15), (-0.8, 12.2, 0.0, 0.98), (-4.4, 13.6, 0.6, 1.15),
    ]):
        _link_mesh(f"W2_Cypress_{idx}", m_cyp, mats["ghibli_cypress"], col, loc=(tx, ty, tz), scale=(sc, sc, sc), parent=popup_grp)

    # Swaying Strings of Glowing Multi-Colored Harbor Paper Lanterns (framed RIGHT inside camera upper band!)
    lantern_mats = [mats["ghibli_lantern_gold"], mats["ghibli_lantern_coral"], mats["ghibli_lantern_teal"]]
    bm_post = bmesh.new()
    bm_wire = bmesh.new()
    m_lan = bmesh.new()
    bmesh.ops.create_uvsphere(m_lan, u_segments=12, v_segments=8, radius=0.115, matrix=Matrix.Diagonal((1.0, 1.0, 1.22, 1.0)))
    m_lan_mesh = mesh_from_bm("Mesh_W2_Lantern", m_lan, True)

    lantern_grp = make_empty("W2_LanternString", (0, 0, 0), popup_grp, col)
    post_xs = [-6.4, -1.6, 3.2, 8.0]
    for px in post_xs:
        bm_add_cylinder_between(bm_post, Vector((px, 1.48, 0.92)), Vector((px, 1.48, 2.58)), 0.036, 0.024, 8)
    for idx in range(len(post_xs) - 1):
        x0, x1 = post_xs[idx], post_xs[idx + 1]
        steps = 8
        prev = None
        for k in range(steps + 1):
            u = k / steps
            x = x0 + (x1 - x0) * u
            sag = -math.sin(u * math.pi) * 0.44
            z = 2.50 + sag
            pt = Vector((x, 1.48, z))
            if prev is not None:
                bm_add_cylinder_between(bm_wire, prev, pt, 0.008, 0.008, 5)
            prev = pt
            if 0 < k < steps:
                _link_mesh(
                    f"W2_Lantern_{idx}_{k}", m_lan_mesh, lantern_mats[(idx * 7 + k) % 3], col,
                    loc=(x, 1.48, z - 0.13), parent=lantern_grp
                )
    _link_mesh("W2_LanternPosts", mesh_from_bm("Mesh_W2_Posts", bm_post, True), mats["g3d_frame"], col, parent=lantern_grp)
    _link_mesh("W2_LanternWires", mesh_from_bm("Mesh_W2_Wires", bm_wire, True), mats["g3d_frame"], col, parent=lantern_grp)

    # 3 Distant Pastel Hot-Air Balloons over the Sparkling Turquoise Bay!
    balloons = []
    for idx, (bx, by, bz, sc, mk) in enumerate([
        (6.8, 34.0, 4.6, 0.92, "ghibli_balloon1"),
        (11.8, 42.0, 5.8, 0.78, "ghibli_balloon2"),
        (3.4, 44.0, 5.4, 0.68, "ghibli_balloon1"),
    ]):
        bm_b = bmesh.new()
        bmesh.ops.create_uvsphere(bm_b, u_segments=16, v_segments=12, radius=0.95, matrix=Matrix.Diagonal((1.0, 1.0, 1.25, 1.0)))
        bmesh.ops.create_cube(bm_b, size=1.0, matrix=Matrix.Translation((0, 0, -1.55)) @ Matrix.Diagonal((0.42, 0.42, 0.36, 1.0)))
        ob = _link_mesh(f"W2_Balloon_{idx}", mesh_from_bm(f"Mesh_W2_Bal_{idx}", bm_b, True), mats[mk], col,
                        loc=(bx, by, bz), scale=(sc, sc, sc), parent=popup_grp)
        balloons.append((ob, bz))

    # 55 Fluttering Pink Cherry Blossom Petals drifting across the golden breeze!
    bm_pt = bmesh.new()
    bmesh.ops.create_uvsphere(bm_pt, u_segments=8, v_segments=6, radius=0.042, matrix=Matrix.Diagonal((1.4, 0.75, 0.18, 1.0)))
    m_petal = mesh_from_bm("Mesh_W2_Petal", bm_pt, True)
    petals = []
    rng = random.Random(202)
    for i in range(55):
        px = rng.uniform(-5.5, 6.5)
        py = rng.uniform(-1.6, 2.8)
        pz = rng.uniform(0.35, 3.2)
        op = _link_mesh(f"W2_Petal_{i}", m_petal, mats["ghibli_petal"], col, loc=(px, py, pz), parent=popup_grp)
        petals.append((op, px, py, pz, rng.uniform(0, math.tau), rng.uniform(0.6, 1.4)))

    # 3200K Golden-Hour Sun + Crisp 7500K Sky Fill Rim Light!
    lcol = ensure_collection("Lights_Dim2")
    _make_light("L2_GoldenSun3200K", "SUN", 5.2, (1.0, 0.80, 0.56), (0, 0, 10),
                (math.radians(48), math.radians(-38), math.radians(-28)), lcol, angle=0.045)
    _make_light("L2_SkyRim7500K", "AREA", 140.0, (0.58, 0.84, 1.0), (-4.0, 5.5, 4.5),
                (math.radians(-42), 0, math.radians(-30)), lcol, size=5.0)
    _make_light("L2_WarmBounce", "AREA", 55.0, (1.0, 0.86, 0.65), (2.2, -3.5, 1.2),
                (math.radians(78), 0, math.radians(24)), lcol, size=3.0)

    return {
        "col": col, "lcol": lcol, "root": root, "popup": popup_grp,
        "viaduct_segs": viaduct_segs, "lantern_grp": lantern_grp,
        "ocean": ocean, "balloons": balloons, "petals": petals,
    }


# ==============================================================================
# WORLD 3: VOXEL CYBERPUNK RAIN ALLEY + WET PUDDLE MIRROR + SPLASH (#0B1320)
# ==============================================================================

def _build_neon_sign(name: str, w: float, h: float, neon_mat, frame_mat, col, loc, rot=(0, 0, 0), parent=None):
    """High-impact Cyberpunk neon sign with dark steel backing, glowing frame border, and glowing geometric bars!"""
    grp = make_empty(name, loc, parent, col)
    grp.rotation_euler = Euler(rot, "XYZ")

    # Dark metal sign housing
    _link_mesh(f"{name}_Box", _make_box_mesh(f"{name}_BoxM", w, 0.12, h), frame_mat, col, parent=grp)

    # Glowing neon border tubes + stylized glowing geometric bars/glyphs on front (-Y)!
    bm = bmesh.new()
    y_f = -0.075
    hw, hh = w * 0.46, h * 0.46
    r = 0.022
    bm_add_cylinder_between(bm, Vector((-hw, y_f, -hh)), Vector(( hw, y_f, -hh)), r, r, 6)
    bm_add_cylinder_between(bm, Vector((-hw, y_f,  hh)), Vector(( hw, y_f,  hh)), r, r, 6)
    bm_add_cylinder_between(bm, Vector((-hw, y_f, -hh)), Vector((-hw, y_f,  hh)), r, r, 6)
    bm_add_cylinder_between(bm, Vector(( hw, y_f, -hh)), Vector(( hw, y_f,  hh)), r, r, 6)
    # Interior glowing neon bars (horizontal for vertical signs, vertical for wide signs)
    if h >= w:
        n_bars = max(3, int(h / 0.45))
        for i in range(n_bars):
            u = -0.34 + (i / max(1, n_bars - 1)) * 0.68
            bw = hw * (0.68 if i % 2 == 0 else 0.44)
            bm_add_cylinder_between(bm, Vector((-bw, y_f, h * u)), Vector((bw, y_f, h * u)), r * 0.9, r * 0.9, 6)
        bm_add_cylinder_between(bm, Vector((0, y_f, -hh * 0.72)), Vector((0, y_f, hh * 0.72)), r * 0.75, r * 0.75, 6)
    else:
        for i in range(5):
            u = -0.34 + (i / 4.0) * 0.68
            bh = hh * (0.65 if i % 2 == 0 else 0.42)
            bm_add_cylinder_between(bm, Vector((w * u, y_f, -bh)), Vector((w * u, y_f, bh)), r * 0.9, r * 0.9, 6)
    _link_mesh(f"{name}_Neon", mesh_from_bm(f"{name}_NeonM", bm, False), neon_mat, col, parent=grp)
    return grp


def build_world_3_cyber_rain(mats: dict):
    col = ensure_collection("World3_CyberRain")
    alley_col = ensure_collection("World3_Alley", col)
    pier_col = ensure_collection("World3_Pier", col)
    splash_col = ensure_collection("World3_Splash", col)
    root = make_empty("W3_Root", (0, 0, 0), None, col)

    # Wet Mirror-Reflective Asphalt Alley Road (Z = 0.000m!)
    m_road = _make_plane_mesh("Mesh_W3_WetAsphalt", 56.0, 22.0, 6, 4)
    asphalt = _link_mesh("W3_WetAsphalt", m_road, mats["cyber_asphalt"], col, loc=(0, 3.0, -0.002), parent=root)

    # Scrolling Cyberpunk Alley Buildings + Glowing Cyan & Amber Vertical Neon Signs!
    alley_scroll = make_empty("W3_AlleyScroll", (0, 0, 0), root, alley_col)
    rng = random.Random(303)
    bldg_specs = [
        (-13.5, 4.4, 3.8, 3.0, 12.0, "cyber_bldg_cyan"),
        (-9.4,  4.0, 3.6, 2.8, 15.0, "cyber_bldg_amber"),
        (-5.2,  4.2, 3.8, 3.0, 13.5, "cyber_bldg_cyan"),
        (-1.2,  4.6, 3.4, 2.8, 16.5, "cyber_bldg_amber"),
        ( 2.8,  4.1, 3.8, 3.0, 14.0, "cyber_bldg_cyan"),
        ( 6.8,  4.4, 3.6, 2.8, 15.5, "cyber_bldg_amber"),
        (10.8,  4.0, 3.8, 3.0, 12.5, "cyber_bldg_cyan"),
        (14.8,  4.5, 3.8, 3.0, 14.5, "cyber_bldg_amber"),
        # Second-row distant towering mega-blocks for moody neon skyline depth
        (-10.0, 11.5, 5.5, 4.0, 24.0, "cyber_bldg_cyan"),
        (-2.5,  12.5, 6.0, 4.0, 28.0, "cyber_bldg_amber"),
        ( 5.5,  11.8, 5.5, 4.0, 25.0, "cyber_bldg_cyan"),
        (13.0,  12.2, 6.0, 4.0, 23.0, "cyber_bldg_amber"),
    ]
    for idx, (bx, by, bw, bd, bh, mk) in enumerate(bldg_specs):
        _link_mesh(
            f"W3_Bldg_{idx}", _make_box_mesh(f"Mesh_W3_Bldg_{idx}", bw, bd, bh, center_z=bh * 0.5),
            mats[mk], alley_col, loc=(bx, by, 0.0), parent=alley_scroll
        )
        if by < 6.0:
            _link_mesh(
                f"W3_Awning_{idx}", _make_box_mesh(f"Mesh_W3_Aw_{idx}", bw * 0.92, 0.9, 0.14),
                mats["cyber_dark_metal"], alley_col, loc=(bx, by - bd * 0.5 - 0.42, 2.35),
                rot=(math.radians(12), 0, 0), parent=alley_scroll
            )

    # 11 Dramatic Vertical & Horizontal Glowing Cyan & Amber Neon Signs (positioned for vivid puddle reflections!)
    sign_specs = [
        (-10.5, 2.35, 2.6, 0.72, 2.45, "cyber_neon_cyan", 0.0),
        (-7.2,  2.50, 3.3, 0.78, 2.65, "cyber_neon_amber", 0.0),
        (-3.4,  2.28, 2.2, 1.50, 0.85, "cyber_neon_cyan", 0.10),
        (-1.4,  2.55, 3.2, 0.76, 2.75, "cyber_neon_amber", 0.0),
        ( 1.2,  2.35, 2.9, 0.82, 2.65, "cyber_neon_cyan", -0.06),
        ( 3.4,  2.25, 1.9, 1.60, 0.86, "cyber_neon_amber", 0.0),
        ( 5.8,  2.50, 3.2, 0.76, 2.55, "cyber_neon_cyan", 0.0),
        ( 8.6,  2.40, 2.5, 1.45, 0.82, "cyber_neon_magenta", 0.0),
        (11.4,  2.50, 3.3, 0.80, 2.60, "cyber_neon_amber", 0.0),
        # Subtle glowing shopfront lintel accents (higher & recessed so they frame rather than bisect the bike!)
        (-4.5,  2.65, 1.45, 1.8, 0.16, "cyber_neon_amber", 0.0),
        ( 5.2,  2.65, 1.45, 1.8, 0.16, "cyber_neon_cyan", 0.0),
    ]
    for idx, (sx, sy, sz, sw, sh, mk, rz) in enumerate(sign_specs):
        _build_neon_sign(f"W3_NeonSign_{idx}", sw, sh, mats[mk], mats["cyber_dark_metal"], alley_col,
                         loc=(sx, sy, sz), rot=(0, 0, rz), parent=alley_scroll)

    # Overhead sagging cables across the rain alley
    bm_cab = bmesh.new()
    for cx in (-6.0, -1.5, 3.0, 7.5):
        bm_add_cylinder_between(bm_cab, Vector((cx, 2.4, 4.5)), Vector((cx + 1.2, -3.5, 4.8)), 0.015, 0.015, 5)
    _link_mesh("W3_Cables", mesh_from_bm("Mesh_W3_Cables", bm_cab, False), mats["cyber_dark_metal"], alley_col, parent=alley_scroll)

    # Luminous Neon Cyber Pier Deck (strictly inside pier_col so it is 100% hidden during alley frames!)
    pier_grp = make_empty("W3_CyberPier", (0, 0, 0), root, pier_col)
    _link_mesh("W3_PierDeck", _make_box_mesh("Mesh_W3_PierDeck", 18.0, 3.6, 0.28, center_z=-0.14), mats["cyber_pier"], pier_col, loc=(0, 0, 0), parent=pier_grp)
    for py in (-1.72, 1.72):
        _link_mesh(f"W3_PierNeon_{py}", _make_box_mesh(f"Mesh_W3_PN_{py}", 18.0, 0.08, 0.08, center_z=0.05), mats["cyber_neon_cyan"], pier_col, loc=(0, py, 0), parent=pier_grp)
        for px in range(-8, 9, 2):
            _link_mesh(f"W3_PierPost_{py}_{px}", _make_box_mesh(f"Mesh_W3_PP_{py}_{px}", 0.09, 0.09, 0.92, center_z=0.46), mats["cyber_dark_metal"], pier_col, loc=(px, py, 0), parent=pier_grp)

    # Slanted Falling Rain Streaks (210 fine glossy streaks animated smoothly downward!)
    bm_r = bmesh.new()
    bm_add_cylinder_between(bm_r, Vector((0, 0, 0)), Vector((-0.065, 0, -0.36)), 0.0032, 0.0018, 4)
    m_rain = mesh_from_bm("Mesh_W3_RainDrop", bm_r, False)
    rain_drops = []
    for i in range(210):
        rx = rng.uniform(-6.5, 6.5)
        ry = rng.uniform(-2.2, 3.8)
        rz = rng.uniform(0.2, 5.8)
        orain = _link_mesh(f"W3_Rain_{i}", m_rain, mats["cyber_rain"], col, loc=(rx, ry, rz), parent=root)
        rain_drops.append((orain, rx, ry, rz, rng.uniform(5.5, 9.5)))

    # Dynamic Cyan Puddle Splash Burst (strictly inside splash_col! Crisp aerodynamic spray crown behind wheels!)
    splash_grp = make_empty("W3_CyanPuddleSplash", (0, 0, 0), root, splash_col)
    bm_drop = bmesh.new()
    bmesh.ops.create_uvsphere(bm_drop, u_segments=8, v_segments=6, radius=0.017, matrix=Matrix.Diagonal((2.6, 0.65, 0.65, 1.0)))
    m_drop = mesh_from_bm("Mesh_W3_SplashDrop", bm_drop, True)
    splash_particles = []
    for i in range(96):
        wheel_x = -0.60 if i < 66 else 0.44
        ang = rng.uniform(math.radians(112), math.radians(168))
        spd = rng.uniform(1.1, 3.1)
        vy = rng.uniform(-0.55, 0.55)
        sc = rng.uniform(0.45, 1.25)
        od = _link_mesh(f"W3_Splash_{i}", m_drop, mats["vox_splash"], splash_col, loc=(wheel_x, 0, 0.03), scale=(sc, sc, sc), parent=splash_grp)
        splash_particles.append((od, wheel_x, math.cos(ang) * spd, vy, math.sin(ang) * spd, rng.uniform(0.0, 0.45)))

    # Subtle glowing wet ripple rings right around tire contact points!
    bm_pr = bmesh.new()
    bm_add_torus(bm_pr, 0.36, 0.008, 36, 8, center=Vector((-0.56, 0.0, 0.006)), plane="XY")
    bm_add_torus(bm_pr, 0.58, 0.005, 36, 8, center=Vector((-0.56, 0.0, 0.005)), plane="XY")
    bm_add_torus(bm_pr, 0.28, 0.007, 28, 8, center=Vector((0.52, 0.0, 0.006)), plane="XY")
    _link_mesh("W3_SplashRipples", mesh_from_bm("Mesh_W3_Ripples", bm_pr, True), mats["vox_splash"], splash_col, parent=splash_grp)

    # Bounded Volumetric Mist Box (ONLY inside Cyber Rain alley!)
    _link_mesh("W3_VolumetricMist", _make_box_mesh("Mesh_W3_Mist", 24.0, 14.0, 11.0, center_z=5.0), mats["cyber_mist"], col, loc=(0, 2.0, 0), parent=root)

    # Dramatic 5-Light Cyberpunk Neo-Noir Rig (cool key + blazing cyan rim + amber bounce + wet building canyon fill + puddle glow!)
    lcol = ensure_collection("Lights_Dim3")
    _make_light("L3_CoolKey", "AREA", 130.0, (0.72, 0.92, 1.0), (2.2, -3.5, 4.2), (math.radians(54), 0, math.radians(24)), lcol, size=2.6)
    _make_light("L3_CyanRim", "AREA", 280.0, (0.0, 0.94, 1.0), (-2.8, 2.8, 2.8), (math.radians(-62), 0, math.radians(-38)), lcol, size=3.4)
    _make_light("L3_AmberAccent", "AREA", 220.0, (1.0, 0.65, 0.14), (3.8, 2.4, 2.8), (math.radians(-55), 0, math.radians(42)), lcol, size=3.0)
    _make_light("L3_CanyonWash", "AREA", 380.0, (0.14, 0.45, 0.68), (0.0, -2.0, 5.5), (math.radians(70), 0, 0), lcol, size=10.0)
    p_glow = _make_light("L3_PuddleGlow", "POINT", 24.0, (0.0, 0.94, 1.0), (-0.50, -0.30, 0.24), (0, 0, 0), lcol, size=0.03)
    if hasattr(p_glow.data, "specular_factor"):
        p_glow.data.specular_factor = 0.05

    return {
        "col": col, "lcol": lcol, "alley_col": alley_col, "pier_col": pier_col, "splash_col": splash_col,
        "root": root, "alley": alley_scroll, "pier": pier_grp,
        "rain": rain_drops, "splash_grp": splash_grp, "splash": splash_particles,
    }


# ==============================================================================
# WORLD 4: FACETED GOLD-FOIL ORIGAMI ASTRAL UNIVERSE (#090B1A / #2B235A / #F7C948)
# ==============================================================================

def _build_origami_crane_meshes():
    """Genuine sharp flat-shaded folded 3D Origami Paper Crane (body + left/right articulated triangular wings!)."""
    # Folded diamond body + angular neck/head + sharp tail
    bm_b = bmesh.new()
    v_f = bm_b.verts.new(( 0.14,  0.00,  0.00))
    v_b = bm_b.verts.new((-0.14,  0.00,  0.00))
    v_l = bm_b.verts.new(( 0.00,  0.06,  0.01))
    v_r = bm_b.verts.new(( 0.00, -0.06,  0.01))
    v_t = bm_b.verts.new(( 0.00,  0.00,  0.075))
    v_d = bm_b.verts.new(( 0.00,  0.00, -0.045))
    for tri in ((v_f, v_l, v_t), (v_f, v_t, v_r), (v_b, v_t, v_l), (v_b, v_r, v_t),
                (v_f, v_d, v_l), (v_f, v_r, v_d), (v_b, v_l, v_d), (v_b, v_d, v_r)):
        bm_b.faces.new(tri)
    # Folded neck & beak pointing +X
    bm_add_cylinder_between(bm_b, Vector((0.10, 0, 0.01)), Vector((0.24, 0, 0.14)), 0.024, 0.010, 4)
    bm_add_cylinder_between(bm_b, Vector((0.24, 0, 0.14)), Vector((0.30, 0, 0.10)), 0.010, 0.003, 4)
    # Folded tail pointing -X & up
    bm_add_cylinder_between(bm_b, Vector((-0.10, 0, 0.01)), Vector((-0.26, 0, 0.13)), 0.022, 0.004, 4)

    # Sharp folded triangular wings (+Y and -Y)
    def make_w(side):
        bm_w = bmesh.new()
        s = float(side)
        p0 = bm_w.verts.new(( 0.08, 0.02 * s, 0.02))
        p1 = bm_w.verts.new((-0.10, 0.02 * s, 0.02))
        p2 = bm_w.verts.new((-0.02, 0.28 * s, 0.08))
        p3 = bm_w.verts.new(( 0.00, 0.12 * s, 0.00))
        bm_w.faces.new((p0, p1, p2))
        bm_w.faces.new((p0, p2, p3))
        bm_w.faces.new((p1, p3, p2))
        return mesh_from_bm(f"Mesh_CraneWing_{'L' if side > 0 else 'R'}", bm_w, smooth=False)

    return mesh_from_bm("Mesh_CraneBody", bm_b, smooth=False), make_w(+1), make_w(-1)


def _build_sky_lantern_mesh():
    """Faceted warm paper sky lantern with tapered silhouette."""
    bm = bmesh.new()
    rings = [
        [Vector((math.cos(a) * 0.11, math.sin(a) * 0.11, 0.00)) for a in [(k / 8) * math.tau for k in range(8)]],
        [Vector((math.cos(a) * 0.18, math.sin(a) * 0.18, 0.22)) for a in [(k / 8) * math.tau for k in range(8)]],
        [Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, 0.36)) for a in [(k / 8) * math.tau for k in range(8)]],
    ]
    bm_add_loft(bm, rings, cap_start=False, cap_end=True)
    return mesh_from_bm("Mesh_W4_SkyLantern", bm, smooth=False)


def build_world_4_astral_origami(mats: dict):
    col = ensure_collection("World4_AstralOrigami")
    root = make_empty("W4_Root", (0, 0, 0), None, col)

    # 5 Colossal Luminous Dimensional Portal Rings aligned gracefully in receding depth!
    portals = []
    portal_specs = [
        # (loc(x,y,z), radius, rot_euler, main_mat, trim_mat, spin_speed)
        (( 3.4,  2.2, 2.75), 2.35, (0.0, 0.0, math.radians(-18)), mats["ori_portal_gold"],   mats["ori_gold_foil"], 0.45),
        (( 6.4,  4.4, 2.90), 2.75, (0.0, 0.0, math.radians(-22)), mats["ori_portal_cyan"],   mats["ori_portal_gold"], -0.38),
        (( 9.8,  7.0, 3.05), 3.15, (0.0, 0.0, math.radians(-26)), mats["ori_portal_violet"], mats["ori_portal_gold"], 0.32),
        ((13.6, 10.0, 3.20), 3.60, (0.0, 0.0, math.radians(-30)), mats["ori_portal_gold"],   mats["ori_portal_cyan"], -0.28),
        ((18.0, 13.5, 3.35), 4.15, (0.0, 0.0, math.radians(-34)), mats["ori_portal_cyan"],   mats["ori_portal_violet"], 0.24),
    ]
    for idx, (loc, rad, rot, mat_m, mat_t, spd) in enumerate(portal_specs):
        pgrp = make_empty(f"W4_Portal_{idx}", loc, root, col)
        pgrp.rotation_euler = Euler(rot, "XYZ")
        # Outer luminous energy torus (in YZ plane so pelican flies straight along +X through portals!)
        bm_o = bmesh.new()
        bm_add_torus(bm_o, rad, 0.075, major_segs=64, minor_segs=10, plane="YZ")
        bm_add_torus(bm_o, rad * 0.87, 0.032, major_segs=56, minor_segs=8, plane="YZ")
        _link_mesh(f"W4_PortalMain_{idx}", mesh_from_bm(f"Mesh_W4_PM_{idx}", bm_o, True), mat_m, col, parent=pgrp)

        # Inscribed celestial rotating inner rune ring
        bm_i = bmesh.new()
        bm_add_torus(bm_i, rad * 0.94, 0.025, major_segs=48, minor_segs=8, plane="YZ")
        for k in range(16):
            a = (k / 16.0) * math.tau
            p0 = Vector((0, math.cos(a) * rad * 0.87, math.sin(a) * rad * 0.87))
            p1 = Vector((0, math.cos(a) * rad * 1.02, math.sin(a) * rad * 1.02))
            bm_add_cylinder_between(bm_i, p0, p1, 0.022, 0.018, 6)
        oi = _link_mesh(f"W4_PortalRune_{idx}", mesh_from_bm(f"Mesh_W4_PR_{idx}", bm_i, True), mat_t, col, parent=pgrp)
        portals.append((pgrp, oi, spd))

    # 60 Folded 3D Origami Paper Cranes flying in sweeping starry formation!
    m_cb, m_cwl, m_cwr = _build_origami_crane_meshes()
    cranes = []
    rng = random.Random(404)
    for i in range(60):
        # Sweeping cosmic ribbon formation around and behind the soaring pelican!
        u = i / 60.0
        cx = rng.uniform(-7.5, 9.5)
        cy = rng.uniform(-1.5, 9.5)
        cz = 1.6 + math.sin(cx * 0.45) * 1.15 + rng.uniform(-1.1, 2.2)
        sc = rng.uniform(0.65, 1.35)
        cgrp = make_empty(f"W4_Crane_{i}", (cx, cy, cz), root, col)
        cgrp.scale = Vector((sc, sc, sc))
        mat_c = mats["ori_crane"] if (i % 4 != 0) else mats["ori_gold_foil"]
        _link_mesh(f"W4_CraneBody_{i}", m_cb, mat_c, col, parent=cgrp)
        wl = _link_mesh(f"W4_CraneWL_{i}", m_cwl, mat_c, col, parent=cgrp)
        wr = _link_mesh(f"W4_CraneWR_{i}", m_cwr, mat_c, col, parent=cgrp)
        cranes.append((cgrp, wl, wr, cx, cy, cz, rng.uniform(0, math.tau), rng.uniform(0.9, 1.8)))

    # 32 Rising Glowing Golden Sky Lanterns!
    m_sl = _build_sky_lantern_mesh()
    lanterns = []
    for i in range(32):
        lx = rng.uniform(-7.5, 8.5)
        ly = rng.uniform(-1.8, 10.5)
        lz = rng.uniform(0.4, 5.6)
        sc = rng.uniform(0.70, 1.45)
        ol = _link_mesh(f"W4_SkyLantern_{i}", m_sl, mats["ori_lantern"], col,
                        loc=(lx, ly, lz), scale=(sc, sc, sc), parent=root)
        lanterns.append((ol, lx, ly, lz, rng.uniform(0, math.tau), rng.uniform(0.18, 0.42)))

    # Golden Astral Front-Left Key + Backlight + Violet Cosmic Rim + Warm Gold Portal Underglow!
    lcol = ensure_collection("Lights_Dim4")
    _make_light("L4_HeroIvoryKey", "AREA", 380.0, (1.0, 0.92, 0.72), (-2.6, -4.6, 4.6), (math.radians(48), 0, math.radians(-28)), lcol, size=4.2)
    _make_light("L4_GoldenKey", "AREA", 280.0, (1.0, 0.84, 0.48), (3.5, -4.0, 5.0), (math.radians(48), 0, math.radians(32)), lcol, size=4.0)
    _make_light("L4_VioletRim", "AREA", 260.0, (0.68, 0.52, 1.0), (-3.8, 4.5, 4.8), (math.radians(-48), 0, math.radians(-34)), lcol, size=4.8)
    _make_light("L4_PortalGlow", "POINT", 240.0, (1.0, 0.84, 0.42), (3.0, 0.6, 2.9), (0, 0, 0), lcol, size=1.4)

    return {"col": col, "lcol": lcol, "root": root, "portals": portals, "cranes": cranes, "lanterns": lanterns}


def build_all_five_worlds(mats: dict):
    return {
        0: build_world_0_blueprint(mats),
        1: build_world_1_sketchbook(mats),
        2: build_world_2_ghibli_coast(mats),
        3: build_world_3_cyber_rain(mats),
        4: build_world_4_astral_origami(mats),
    }


def update_active_world(worlds_geo: dict, active_dim: int, t: float, t_anim: float, travel_dist: float,
                        popup_progress: float, splash_t: float, pier_mode: bool):
    """Toggle ONLY the active world & its light rig, and update all deterministic world motion."""
    if worlds_geo.get("_last_dim") != active_dim:
        for d, wg in worlds_geo.items():
            if not isinstance(d, int):
                continue
            show = (d == active_dim)
            wg["col"].hide_render = not show
            wg["col"].hide_viewport = not show
            wg["lcol"].hide_render = not show
            wg["lcol"].hide_viewport = not show
        worlds_geo["_last_dim"] = active_dim

    if active_dim == 0:
        w = worlds_geo[0]
        # Scroll floor drafting grid seamlessly by 1.0m tile wrap
        w["floor"].location.x = -(travel_dist % 1.0)
        for o, spd in w["rings"]:
            o.rotation_euler = Euler((0.0, t_anim * spd * 1.15, 0.0), "XYZ")

    elif active_dim == 1:
        w = worlds_geo[1]
        # 12fps stepped sketchbook parallax scroll!
        for o, layer in w["hills"]:
            spd = 0.45 if layer == 0 else 0.22
            x0 = o.location.x
        # Deterministic wrapped scrolling for cottages, sunflowers & clouds
        c_span = 27.0
        for c, cx0 in w["cottages"]:
            x = ((cx0 - travel_dist * 0.42 + 12.0) % c_span) - 12.0
            c.location.x = x
        w["cat"].location.x = ((16.5 - travel_dist * 0.72 + 9.0) % 18.0) - 9.0
        for sf, sx0, ph in w["sunflowers"]:
            sf.location.x = ((sx0 - travel_dist * 0.75 + 10.5) % 21.0) - 10.5
            sf.rotation_euler = Euler((0.0, math.sin(t_anim * 2.8 + ph) * 0.14, 0.0), "XYZ")
        w["rays"].rotation_euler = Euler((0.0, t_anim * 0.45, 0.0), "XYZ")
        for oc, cx0 in w["clouds"]:
            oc.location.x = ((cx0 - t_anim * 0.28 + 10.0) % 20.0) - 10.0

    elif active_dim == 2:
        w = worlds_geo[2]
        # Pop-up unfold scale-Z with springy ease-out-back overshoot during 13.5..15.0s!
        sz = max(0.02, popup_progress)
        w["popup"].scale = Vector((1.0, 1.0, sz))

        # Seamless 3.2m viaduct promenade scroll
        shift = -(travel_dist % 3.2)
        for seg, bx in w["viaduct_segs"]:
            seg.location.x = bx + shift
        w["lantern_grp"].location.x = -(travel_dist % 4.8)

        # Animate sparkling ocean wave mapping offset
        om = bpy.data.materials.get("Mat_Ghibli_Ocean")
        if om and om.node_tree:
            mp = om.node_tree.nodes.get("OceanMapping")
            if mp:
                mp.inputs["Location"].default_value = (travel_dist * 0.28, t * 0.15, 0.0)

        # Gentle bobbing hot-air balloons
        for ob, bz0 in w["balloons"]:
            ob.location.z = bz0 + math.sin(t * 0.9 + bz0) * 0.22

        # Swirling sunlit pink cherry blossom petals!
        for op, px0, py0, pz0, ph, spd in w["petals"]:
            op.location.x = ((px0 - t * 1.45 * spd + 6.5) % 13.0) - 6.5
            op.location.y = py0 + math.sin(t * 1.6 + ph) * 0.35
            op.location.z = ((pz0 - t * 0.42 * spd) % 3.2) + 0.25
            op.rotation_euler = Euler((t * 2.4 + ph, t * 1.9, ph), "XYZ")

    elif active_dim == 3:
        w = worlds_geo[3]
        # Toggle true Blender SUB-COLLECTIONS so every child mesh of Pier / Alley / Splash hides cleanly!
        w["alley_col"].hide_render = pier_mode
        w["alley_col"].hide_viewport = pier_mode
        w["pier_col"].hide_render = not pier_mode
        w["pier_col"].hide_viewport = not pier_mode

        w["alley"].location.x = -(travel_dist % 8.0)
        w["pier"].location.x = -(travel_dist % 4.0)

        # Slanted falling rain streaks!
        for orain, rx0, ry0, rz0, spd in w["rain"]:
            z = (rz0 - t * spd) % 5.6 + 0.15
            x = rx0 - ((rz0 - z) * 0.18) - (travel_dist * 0.4 % 13.0)
            orain.location = Vector((((x + 6.5) % 13.0) - 6.5, ry0, z))

        # Dynamic Cyan Puddle Splash burst peaking at t = 27.5s (Frame 825!)
        show_splash = (0.0 < splash_t < 1.8)
        w["splash_col"].hide_render = not show_splash
        w["splash_col"].hide_viewport = not show_splash
        if show_splash:
            for od, wx, vx, vy, vz, delay in w["splash"]:
                lt = (splash_t + delay) % 0.78
                px = wx + vx * lt
                py = vy * lt
                pz = max(0.015, 0.04 + vz * lt - 4.2 * lt * lt)
                od.location = Vector((px, py, pz))

    elif active_dim == 4:
        w = worlds_geo[4]
        # Rotate celestial portal rune rings
        for pgrp, oi, spd in w["portals"]:
            oi.rotation_euler = Euler((t * spd, 0.0, 0.0), "XYZ")

        # 60 Flapping Folded Origami Cranes soaring in cosmic formation!
        for cgrp, wl, wr, cx0, cy0, cz0, ph, spd in w["cranes"]:
            x = ((cx0 - t * 0.85 * spd + 8.5) % 17.5) - 8.5
            z = cz0 + math.sin(t * 1.4 + ph) * 0.25
            cgrp.location = Vector((x, cy0, z))
            flap = math.sin(t * 7.5 * spd + ph) * 0.65
            wl.rotation_euler = Euler((flap, 0.0, 0.0), "XYZ")
            wr.rotation_euler = Euler((-flap, 0.0, 0.0), "XYZ")

        # 32 Rising Glowing Golden Sky Lanterns!
        for ol, lx0, ly0, lz0, ph, spd in w["lanterns"]:
            z = ((lz0 + t * spd) % 5.8) + 0.2
            x = ((lx0 - t * 0.25 + 8.0) % 16.0) - 8.0 + math.sin(t * 0.8 + ph) * 0.18
            ol.location = Vector((x, ly0, z))
