"""
Blender 5.3 EEVEE Next Materials, 5 World Shaders & Compositor Glare (Fog Glow)
for Track 2: PELICAN // FIVEFOLD.
Verified strictly against Blender 5.3.0 API:
  - Engine: BLENDER_EEVEE (EEVEE Next with Screen Raytracing + Denoise)
  - Color Management: AgX / AgX - Punchy
  - Compositor: CompositorNodeTree + NodeGroupOutput + CompositorNodeGlare (socket inputs)
"""
import math
import bpy


def hex_to_rgba(hex_str: str, alpha: float = 1.0):
    """Convert sRGB hex string (#RRGGBB) to linear RGBA tuple for Blender shaders."""
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))

    def srgb_to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), alpha)


def _new_mat(name: str):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    return mat, nt, out


def make_emission_mat(name: str, hex_col: str, strength: float = 4.0):
    mat, nt, out = _new_mat(name)
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = hex_to_rgba(hex_col)
    em.inputs["Strength"].default_value = strength
    em.location = (200, 0)
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_ink_outline_mat(name: str = "Mat_Sketch_InkOutline", hex_col: str = "#221C18"):
    """Backface-culled ink outline material paired with flipped-normal SOLIDIFY modifier."""
    mat, nt, out = _new_mat(name)
    mat.use_backface_culling = True
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = hex_to_rgba(hex_col)
    em.inputs["Strength"].default_value = 0.85
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_toon_watercolor_mat(
    name: str,
    lit_hex: str,
    mid_hex: str,
    shadow_hex: str,
    paper_bump: float = 0.14,
    paper_scale: float = 48.0,
):
    """Genuine Blender EEVEE Toon Shader: Diffuse -> ShaderToRGB -> Constant ColorRamp + Watercolor Paper Grain."""
    mat, nt, out = _new_mat(name)

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-800, -180)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = paper_scale
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65
    noise.location = (-580, -200)
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = paper_bump
    bump.inputs["Distance"].default_value = 0.008
    bump.location = (-340, -240)
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])

    diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
    diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    diff.inputs["Roughness"].default_value = 0.8
    diff.location = (-120, 40)
    nt.links.new(bump.outputs["Normal"], diff.inputs["Normal"])

    s2rgb = nt.nodes.new("ShaderNodeShaderToRGB")
    s2rgb.location = (80, 40)
    nt.links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    elts = ramp.color_ramp.elements
    elts[0].position = 0.0
    elts[0].color = hex_to_rgba(shadow_hex)
    elts[1].position = 0.26
    elts[1].color = hex_to_rgba(mid_hex)
    e2 = elts.new(0.62)
    e2.color = hex_to_rgba(lit_hex)
    ramp.location = (260, 40)
    nt.links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])

    # Subtle watercolor pigment variation multiplied onto cel color
    pigment = nt.nodes.new("ShaderNodeTexNoise")
    pigment.inputs["Scale"].default_value = 11.0
    pigment.inputs["Detail"].default_value = 4.0
    pigment.location = (-340, 220)
    nt.links.new(tex_coord.outputs["Object"], pigment.inputs["Vector"])

    pig_ramp = nt.nodes.new("ShaderNodeValToRGB")
    pig_ramp.color_ramp.elements[0].position = 0.2
    pig_ramp.color_ramp.elements[0].color = (0.86, 0.83, 0.78, 1.0)
    pig_ramp.color_ramp.elements[1].position = 0.8
    pig_ramp.color_ramp.elements[1].color = (1.04, 1.02, 0.99, 1.0)
    pig_ramp.location = (-60, 220)
    nt.links.new(pigment.outputs["Fac"], pig_ramp.inputs["Fac"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.45
    mix.location = (430, 80)
    nt.links.new(ramp.outputs["Color"], mix.inputs["A"])
    nt.links.new(pig_ramp.outputs["Color"], mix.inputs["B"])

    # Output via Emission so Toon cel values aren't re-darkened by scene lighting!
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.0
    em.location = (520, 40)
    nt.links.new(mix.outputs["Result"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_pbr_mat(
    name: str,
    base_hex: str,
    roughness: float = 0.5,
    metallic: float = 0.0,
    subsurface: float = 0.0,
    coat: float = 0.0,
    emission_hex: str = None,
    emission_strength: float = 0.0,
    bump_scale: float = 0.0,
    bump_strength: float = 0.0,
    rim_hex: str = None,
    rim_strength: float = 0.0,
):
    """Rich Blender 5.3 Principled BSDF with optional procedural painterly bump & Fresnel rim sheen."""
    mat, nt, out = _new_mat(name)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (220, 0)
    bsdf.inputs["Base Color"].default_value = hex_to_rgba(base_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Subsurface Weight"].default_value = subsurface
    if subsurface > 0.0:
        bsdf.inputs["Subsurface Scale"].default_value = 0.035
    bsdf.inputs["Coat Weight"].default_value = coat
    bsdf.inputs["Coat Roughness"].default_value = 0.15

    if bump_scale > 0.0 and bump_strength > 0.0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        tc.location = (-560, -200)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 7.0
        noise.inputs["Roughness"].default_value = 0.62
        noise.location = (-360, -200)
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.012
        bump.location = (-120, -200)
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        # Subtle painterly color modulation from same noise
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        c = hex_to_rgba(base_hex)
        ramp.color_ramp.elements[0].position = 0.25
        ramp.color_ramp.elements[0].color = (c[0] * 0.84, c[1] * 0.84, c[2] * 0.86, 1.0)
        ramp.color_ramp.elements[1].position = 0.78
        ramp.color_ramp.elements[1].color = (min(1.0, c[0] * 1.12), min(1.0, c[1] * 1.10), min(1.0, c[2] * 1.06), 1.0)
        ramp.location = (-120, 140)
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    if rim_hex and rim_strength > 0.0:
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = 0.28
        lw.location = (-260, 260)
        rr = nt.nodes.new("ShaderNodeValToRGB")
        rr.color_ramp.elements[0].position = 0.48
        rr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        rr.color_ramp.elements[1].position = 0.92
        rr.color_ramp.elements[1].color = hex_to_rgba(rim_hex)
        rr.location = (-40, 260)
        nt.links.new(lw.outputs["Facing"], rr.inputs["Fac"])
        nt.links.new(rr.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = rim_strength
    elif emission_hex and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_blueprint_grid_mat(name: str = "Mat_Blueprint_FloorGrid"):
    """Crisp dual-scale architectural CAD drafting floor grid (#071422 + glowing #38E8FF lines)."""
    mat, nt, out = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    def _grid_axis(val_socket, spacing, line_w, x_off):
        # Compute abs(fract(val/spacing + 0.5) - 0.5) < line_w
        m_div = nt.nodes.new("ShaderNodeMath")
        m_div.operation = "DIVIDE"
        m_div.inputs[1].default_value = spacing
        nt.links.new(val_socket, m_div.inputs[0])

        m_add = nt.nodes.new("ShaderNodeMath")
        m_add.operation = "ADD"
        m_add.inputs[1].default_value = 0.5
        nt.links.new(m_div.outputs["Value"], m_add.inputs[0])

        m_fr = nt.nodes.new("ShaderNodeMath")
        m_fr.operation = "FRACT"
        nt.links.new(m_add.outputs["Value"], m_fr.inputs[0])

        m_sub = nt.nodes.new("ShaderNodeMath")
        m_sub.operation = "SUBTRACT"
        m_sub.inputs[1].default_value = 0.5
        nt.links.new(m_fr.outputs["Value"], m_sub.inputs[0])

        m_abs = nt.nodes.new("ShaderNodeMath")
        m_abs.operation = "ABSOLUTE"
        nt.links.new(m_sub.outputs["Value"], m_abs.inputs[0])

        m_lt = nt.nodes.new("ShaderNodeMath")
        m_lt.operation = "LESS_THAN"
        m_lt.inputs[1].default_value = line_w
        nt.links.new(m_abs.outputs["Value"], m_lt.inputs[0])
        return m_lt.outputs["Value"]

    maj_x = _grid_axis(sep.outputs["X"], 1.0, 0.016, 0)
    maj_y = _grid_axis(sep.outputs["Y"], 1.0, 0.016, 0)
    maj = nt.nodes.new("ShaderNodeMath")
    maj.operation = "MAXIMUM"
    nt.links.new(maj_x, maj.inputs[0])
    nt.links.new(maj_y, maj.inputs[1])

    min_x = _grid_axis(sep.outputs["X"], 0.2, 0.022, 0)
    min_y = _grid_axis(sep.outputs["Y"], 0.2, 0.022, 0)
    mn = nt.nodes.new("ShaderNodeMath")
    mn.operation = "MAXIMUM"
    nt.links.new(min_x, mn.inputs[0])
    nt.links.new(min_y, mn.inputs[1])

    # Distance radial fade so drafting grid melts seamlessly into #071422 horizon
    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    nt.links.new(tc.outputs["Object"], vlen.inputs[0])
    fade_ramp = nt.nodes.new("ShaderNodeMapRange")
    fade_ramp.clamp = True
    fade_ramp.inputs["From Min"].default_value = 3.0
    fade_ramp.inputs["From Max"].default_value = 18.0
    fade_ramp.inputs["To Min"].default_value = 1.0
    fade_ramp.inputs["To Max"].default_value = 0.0
    nt.links.new(vlen.outputs["Value"], fade_ramp.inputs["Value"])

    # Combine major (bright) + minor (dim)
    scale_min = nt.nodes.new("ShaderNodeMath")
    scale_min.operation = "MULTIPLY"
    scale_min.inputs[1].default_value = 0.28
    nt.links.new(mn.outputs["Value"], scale_min.inputs[0])

    comb = nt.nodes.new("ShaderNodeMath")
    comb.operation = "MAXIMUM"
    nt.links.new(maj.outputs["Value"], comb.inputs[0])
    nt.links.new(scale_min.outputs["Value"], comb.inputs[1])

    faded = nt.nodes.new("ShaderNodeMath")
    faded.operation = "MULTIPLY"
    nt.links.new(comb.outputs["Value"], faded.inputs[0])
    nt.links.new(fade_ramp.outputs["Result"], faded.inputs[1])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = hex_to_rgba("#06121F")
    mix.inputs["B"].default_value = hex_to_rgba("#38E8FF")
    nt.links.new(faded.outputs["Value"], mix.inputs["Factor"])

    # Emission intensity scales with line mask
    em_str = nt.nodes.new("ShaderNodeMapRange")
    em_str.inputs["From Min"].default_value = 0.0
    em_str.inputs["From Max"].default_value = 1.0
    em_str.inputs["To Min"].default_value = 0.55
    em_str.inputs["To Max"].default_value = 2.8
    nt.links.new(faded.outputs["Value"], em_str.inputs["Value"])

    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(mix.outputs["Result"], em.inputs["Color"])
    nt.links.new(em_str.outputs["Result"], em.inputs["Strength"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_wet_puddle_asphalt_mat(name: str = "Mat_Cyber_WetAsphalt"):
    """Wet Cyberpunk Rain Alley Asphalt with mirror-reflective puddles (Roughness 0.015 vs 0.34) for EEVEE Next Raytracing!"""
    mat, nt, out = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")

    # Large puddle mask
    puddle_noise = nt.nodes.new("ShaderNodeTexNoise")
    puddle_noise.inputs["Scale"].default_value = 0.55
    puddle_noise.inputs["Detail"].default_value = 4.0
    puddle_noise.inputs["Roughness"].default_value = 0.52
    nt.links.new(tc.outputs["Object"], puddle_noise.inputs["Vector"])

    # Crisp transition from mirror puddle (roughness 0.012) to damp grainy asphalt (0.34)
    puddle_ramp = nt.nodes.new("ShaderNodeValToRGB")
    puddle_ramp.color_ramp.elements[0].position = 0.36
    puddle_ramp.color_ramp.elements[0].color = (0.012, 0.012, 0.012, 1.0)  # mirror wet puddle!
    puddle_ramp.color_ramp.elements[1].position = 0.58
    puddle_ramp.color_ramp.elements[1].color = (0.32, 0.32, 0.32, 1.0)     # damp asphalt
    nt.links.new(puddle_noise.outputs["Fac"], puddle_ramp.inputs["Fac"])

    # Asphalt grain bump (suppressed inside puddles so puddles act as crisp wet mirrors!)
    grain = nt.nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 65.0
    grain.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], grain.inputs["Vector"])

    ripple_mask = nt.nodes.new("ShaderNodeMath")
    ripple_mask.operation = "MULTIPLY"
    nt.links.new(grain.outputs["Fac"], ripple_mask.inputs[0])
    nt.links.new(puddle_ramp.outputs["Color"], ripple_mask.inputs[1])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.008
    nt.links.new(ripple_mask.outputs["Value"], bump.inputs["Height"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#090E16")
    bsdf.inputs["Metallic"].default_value = 0.05
    bsdf.inputs["Specular IOR Level"].default_value = 0.85
    bsdf.inputs["Coat Weight"].default_value = 0.9
    bsdf.inputs["Coat Roughness"].default_value = 0.03
    nt.links.new(puddle_ramp.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_ghibli_ocean_mat(name: str = "Mat_Ghibli_Ocean"):
    """Sparkling displaced turquoise Mediterranean ocean shader with animated wave normal offset."""
    mat, nt, out = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.name = "OceanMapping"
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])

    wave1 = nt.nodes.new("ShaderNodeTexNoise")
    wave1.inputs["Scale"].default_value = 1.8
    wave1.inputs["Detail"].default_value = 6.0
    wave1.inputs["Roughness"].default_value = 0.55
    nt.links.new(mapping.outputs["Vector"], wave1.inputs["Vector"])

    wave2 = nt.nodes.new("ShaderNodeTexWave")
    wave2.wave_type = "BANDS"
    wave2.bands_direction = "Y"
    wave2.inputs["Scale"].default_value = 3.2
    wave2.inputs["Distortion"].default_value = 5.5
    wave2.inputs["Detail"].default_value = 4.0
    nt.links.new(mapping.outputs["Vector"], wave2.inputs["Vector"])

    mix_h = nt.nodes.new("ShaderNodeMath")
    mix_h.operation = "ADD"
    nt.links.new(wave1.outputs["Fac"], mix_h.inputs[0])
    nt.links.new(wave2.outputs["Fac"], mix_h.inputs[1])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.42
    bump.inputs["Distance"].default_value = 0.12
    nt.links.new(mix_h.outputs["Value"], bump.inputs["Height"])

    # Rich turquoise gradient from deep teal to shimmering seafoam crests
    col_ramp = nt.nodes.new("ShaderNodeValToRGB")
    col_ramp.color_ramp.elements[0].position = 0.35
    col_ramp.color_ramp.elements[0].color = hex_to_rgba("#0B6384")
    col_ramp.color_ramp.elements[1].position = 0.85
    col_ramp.color_ramp.elements[1].color = hex_to_rgba("#27B1C8")
    nt.links.new(wave1.outputs["Fac"], col_ramp.inputs["Fac"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.075
    bsdf.inputs["Metallic"].default_value = 0.05
    bsdf.inputs["Specular IOR Level"].default_value = 0.9
    bsdf.inputs["Coat Weight"].default_value = 0.85
    bsdf.inputs["Coat Roughness"].default_value = 0.04
    nt.links.new(col_ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_cobblestone_mat(name: str = "Mat_Ghibli_Cobble"):
    """Warm Mediterranean sunlit cobblestone viaduct promenade."""
    mat, nt, out = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 7.5
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    vor_col = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_col.inputs["Scale"].default_value = 7.5
    nt.links.new(tc.outputs["Object"], vor_col.inputs["Vector"])

    edge_ramp = nt.nodes.new("ShaderNodeValToRGB")
    edge_ramp.color_ramp.elements[0].position = 0.03
    edge_ramp.color_ramp.elements[0].color = (0.12, 0.10, 0.08, 1.0)
    edge_ramp.color_ramp.elements[1].position = 0.14
    edge_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor.outputs["Distance"], edge_ramp.inputs["Fac"])

    stone_ramp = nt.nodes.new("ShaderNodeValToRGB")
    stone_ramp.color_ramp.elements[0].position = 0.1
    stone_ramp.color_ramp.elements[0].color = hex_to_rgba("#9E8D78")
    stone_ramp.color_ramp.elements[1].position = 0.9
    stone_ramp.color_ramp.elements[1].color = hex_to_rgba("#CBB99F")
    nt.links.new(vor_col.outputs["Distance"], stone_ramp.inputs["Fac"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.85
    nt.links.new(stone_ramp.outputs["Color"], mix.inputs["A"])
    nt.links.new(edge_ramp.outputs["Color"], mix.inputs["B"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.45
    bump.inputs["Distance"].default_value = 0.02
    nt.links.new(edge_ramp.outputs["Color"], bump.inputs["Height"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.72
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_cyber_window_facade_mat(name: str = "Mat_Cyber_BuildingFacade", accent_hex: str = "#00F0FF"):
    """Dark wet cyberpunk skyscraper facade with glowing procedural illuminated window grid."""
    mat, nt, out = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    # Brick texture creates awesome skyscraper window grids!
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 2.6
    brick.inputs["Mortar Size"].default_value = 0.16
    brick.inputs["Mortar Smooth"].default_value = 0.02
    brick.inputs["Brick Width"].default_value = 0.42
    brick.inputs["Row Height"].default_value = 0.34
    brick.inputs["Color1"].default_value = (1.0, 1.0, 1.0, 1.0)
    brick.inputs["Color2"].default_value = (0.0, 0.0, 0.0, 1.0)
    brick.inputs["Mortar"].default_value = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(tc.outputs["Generated"], brick.inputs["Vector"])

    # Randomize lit vs dark windows
    wn = nt.nodes.new("ShaderNodeTexVoronoi")
    wn.inputs["Scale"].default_value = 9.0
    nt.links.new(tc.outputs["Object"], wn.inputs["Vector"])

    lit_ramp = nt.nodes.new("ShaderNodeValToRGB")
    lit_ramp.color_ramp.interpolation = "CONSTANT"
    lit_ramp.color_ramp.elements[0].position = 0.0
    lit_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    lit_ramp.color_ramp.elements[1].position = 0.62
    lit_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(wn.outputs["Color"], lit_ramp.inputs["Fac"])

    mask = nt.nodes.new("ShaderNodeMath")
    mask.operation = "MULTIPLY"
    nt.links.new(brick.outputs["Color"], mask.inputs[0])
    nt.links.new(lit_ramp.outputs["Color"], mask.inputs[1])

    em_mul = nt.nodes.new("ShaderNodeMath")
    em_mul.operation = "MULTIPLY"
    em_mul.inputs[1].default_value = 2.6
    nt.links.new(mask.outputs["Value"], em_mul.inputs[0])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#1E2F45")
    bsdf.inputs["Roughness"].default_value = 0.32
    bsdf.inputs["Metallic"].default_value = 0.30
    bsdf.inputs["Emission Color"].default_value = hex_to_rgba(accent_hex)
    nt.links.new(em_mul.outputs["Value"], bsdf.inputs["Emission Strength"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_volume_mist_mat(name: str = "Mat_Cyber_VolumetricMist", density: float = 0.022):
    """Bounded local volumetric mist shader for Cyber Rain alley (never darkens Ghibli sky or Astral stars)."""
    mat, nt, out = _new_mat(name)
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = hex_to_rgba("#2B5C78")
    vol.inputs["Density"].default_value = density
    vol.inputs["Anisotropy"].default_value = 0.58
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return mat


def create_all_materials():
    """Create the complete curated material palette for all 5 dimensions & 5 pelican morphs."""
    M = {}

    # === MORPH 0: Blueprint CAD Wireframe Emission ===
    M["bp_cyan"] = make_emission_mat("Mat_BP_CyanWire", "#38E8FF", strength=4.2)
    M["bp_cyan_soft"] = make_emission_mat("Mat_BP_CyanSoft", "#28B8DD", strength=2.4)
    M["bp_red"] = make_emission_mat("Mat_BP_RedScarf", "#FF5A42", strength=3.6)
    M["bp_gold"] = make_emission_mat("Mat_BP_GoldAccent", "#F7C948", strength=3.5)
    M["bp_floor"] = make_blueprint_grid_mat("Mat_BP_FloorGrid")

    # === MORPH 1: Hand-Drawn Toon Sketchbook + Ink Outline ===
    M["sketch_ink"] = make_ink_outline_mat("Mat_Sketch_InkOutline", "#231E1A")
    M["sketch_plumage"] = make_toon_watercolor_mat("Mat_Sketch_Plumage", "#FFFDF7", "#F2E6D0", "#D9C7AA", 0.16, 42.0)
    M["sketch_slate"] = make_toon_watercolor_mat("Mat_Sketch_Slate", "#7C8A94", "#55626E", "#3B4650", 0.16, 42.0)
    M["sketch_beak"] = make_toon_watercolor_mat("Mat_Sketch_Beak", "#F8C264", "#E5983C", "#BF6E20", 0.14, 38.0)
    M["sketch_pouch"] = make_toon_watercolor_mat("Mat_Sketch_Pouch", "#FDD27A", "#EFA648", "#CC7B28", 0.14, 38.0)
    M["sketch_scarf"] = make_toon_watercolor_mat("Mat_Sketch_Scarf", "#F26142", "#D9432B", "#9E2817", 0.18, 44.0)
    M["sketch_bike"] = make_toon_watercolor_mat("Mat_Sketch_Bike", "#5C5852", "#403C38", "#2B2724", 0.12, 50.0)
    M["sketch_brass"] = make_toon_watercolor_mat("Mat_Sketch_Brass", "#F4D06F", "#D4A33A", "#9C711F", 0.12, 48.0)
    M["sketch_leather"] = make_toon_watercolor_mat("Mat_Sketch_Leather", "#9C6139", "#784424", "#522B14", 0.14, 48.0)
    M["sketch_tire"] = make_toon_watercolor_mat("Mat_Sketch_Tire", "#4E4A46", "#35312E", "#201D1B", 0.12, 50.0)
    M["sketch_eye_w"] = make_emission_mat("Mat_Sketch_EyeW", "#FFFDF9", 1.0)
    M["sketch_eye_p"] = make_emission_mat("Mat_Sketch_EyeP", "#1C1816", 0.8)
    M["sketch_lens"] = make_toon_watercolor_mat("Mat_Sketch_Lens", "#B6E8F2", "#7AC7D8", "#4D99AC", 0.08, 30.0)
    # World 1 props
    M["sketch_hill1"] = make_toon_watercolor_mat("Mat_Sketch_Hill1", "#C4DA96", "#A4C276", "#83A358", 0.22, 16.0)
    M["sketch_hill2"] = make_toon_watercolor_mat("Mat_Sketch_Hill2", "#A4C284", "#86A86A", "#688A50", 0.22, 14.0)
    M["sketch_road"] = make_toon_watercolor_mat("Mat_Sketch_Road", "#F2DEC0", "#DFC39B", "#C5A376", 0.25, 22.0)
    M["sketch_wall"] = make_toon_watercolor_mat("Mat_Sketch_CottageWall", "#FFF5DC", "#EAD8B4", "#CFB98F", 0.18, 28.0)
    M["sketch_roof"] = make_toon_watercolor_mat("Mat_Sketch_CottageRoof", "#EB6E52", "#CC4B34", "#9E311E", 0.18, 30.0)
    M["sketch_sun"] = make_emission_mat("Mat_Sketch_Sun", "#FFD859", 1.15)
    M["sketch_sun_cheek"] = make_emission_mat("Mat_Sketch_SunCheek", "#F28B66", 1.0)
    M["sketch_cloud"] = make_toon_watercolor_mat("Mat_Sketch_Cloud", "#FFFFFF", "#F6F2EA", "#E4DDD0", 0.15, 24.0)
    M["sketch_petal"] = make_toon_watercolor_mat("Mat_Sketch_Petal", "#FFE04B", "#F2BD28", "#CC9214", 0.14, 30.0)
    M["sketch_stem"] = make_toon_watercolor_mat("Mat_Sketch_Stem", "#7BAE5A", "#5C8E3E", "#3F6926", 0.14, 30.0)
    M["sketch_wood"] = make_toon_watercolor_mat("Mat_Sketch_Wood", "#C49C72", "#9E7650", "#735234", 0.18, 26.0)
    M["sketch_cat"] = make_toon_watercolor_mat("Mat_Sketch_Cat", "#F0A248", "#D47E28", "#A35816", 0.16, 36.0)

    # === MORPH 2: Subdivision-Sculpted Painterly 3D Ghibli Coast ===
    M["g3d_plumage"] = make_pbr_mat(
        "Mat_G3D_Plumage", "#F5EFE3", roughness=0.64, subsurface=0.28,
        bump_scale=28.0, bump_strength=0.14, rim_hex="#FFE2A8", rim_strength=0.35
    )
    M["g3d_slate"] = make_pbr_mat(
        "Mat_G3D_Slate", "#465666", roughness=0.58, subsurface=0.05,
        bump_scale=32.0, bump_strength=0.16, rim_hex="#FFD59A", rim_strength=0.22
    )
    M["g3d_beak"] = make_pbr_mat(
        "Mat_G3D_Beak", "#EC9B38", roughness=0.34, subsurface=0.18, coat=0.25,
        bump_scale=18.0, bump_strength=0.05, rim_hex="#FFE6AD", rim_strength=0.25
    )
    M["g3d_pouch"] = make_pbr_mat(
        "Mat_G3D_Pouch", "#F5B84E", roughness=0.40, subsurface=0.35,
        bump_scale=16.0, bump_strength=0.06, rim_hex="#FFE29E", rim_strength=0.28
    )
    M["g3d_feet"] = make_pbr_mat("Mat_G3D_Feet", "#DF7426", roughness=0.48, subsurface=0.15)
    M["g3d_scarf"] = make_pbr_mat(
        "Mat_G3D_Scarf", "#D9442E", roughness=0.72, subsurface=0.12,
        bump_scale=45.0, bump_strength=0.14, rim_hex="#FF9070", rim_strength=0.30
    )
    M["g3d_frame"] = make_pbr_mat("Mat_G3D_BikeFrame", "#2B3A46", roughness=0.30, metallic=0.65, coat=0.4)
    M["g3d_metal"] = make_pbr_mat("Mat_G3D_Metal", "#D4DCE4", roughness=0.22, metallic=0.92)
    M["g3d_brass"] = make_pbr_mat("Mat_G3D_Brass", "#E6B348", roughness=0.24, metallic=0.92, coat=0.2)
    M["g3d_leather"] = make_pbr_mat("Mat_G3D_Leather", "#6E3A1E", roughness=0.56, bump_scale=40.0, bump_strength=0.08)
    M["g3d_tire"] = make_pbr_mat("Mat_G3D_Tire", "#1D2228", roughness=0.82)
    M["g3d_sidewall"] = make_pbr_mat("Mat_G3D_Sidewall", "#C8A068", roughness=0.72)
    M["g3d_eye_w"] = make_pbr_mat("Mat_G3D_EyeW", "#FFFFFF", roughness=0.12, coat=0.8)
    M["g3d_eye_p"] = make_pbr_mat("Mat_G3D_EyeP", "#0E1318", roughness=0.06, coat=0.9)
    M["g3d_lens"] = make_pbr_mat("Mat_G3D_GoggleLens", "#55C4E0", roughness=0.08, metallic=0.35, coat=1.0, emission_hex="#1E7B9C", emission_strength=0.4)
    M["g3d_lamp"] = make_emission_mat("Mat_G3D_Headlamp", "#FFF0BE", 3.5)

    # World 2 Ghibli Coast materials
    M["ghibli_cobble"] = make_cobblestone_mat("Mat_Ghibli_Cobble")
    M["ghibli_stone"] = make_pbr_mat("Mat_Ghibli_Stone", "#D6C5AA", roughness=0.76, bump_scale=18.0, bump_strength=0.25)
    M["ghibli_ocean"] = make_ghibli_ocean_mat("Mat_Ghibli_Ocean")
    M["ghibli_stucco_ochre"] = make_pbr_mat("Mat_Ghibli_StuccoOchre", "#E8B77C", roughness=0.78, bump_scale=24.0, bump_strength=0.18)
    M["ghibli_stucco_cream"] = make_pbr_mat("Mat_Ghibli_StuccoCream", "#F2E2C4", roughness=0.76, bump_scale=24.0, bump_strength=0.16)
    M["ghibli_stucco_peach"] = make_pbr_mat("Mat_Ghibli_StuccoPeach", "#E49A78", roughness=0.78, bump_scale=24.0, bump_strength=0.16)
    M["ghibli_roof"] = make_pbr_mat("Mat_Ghibli_Terracotta", "#C85538", roughness=0.68, bump_scale=30.0, bump_strength=0.26)
    M["ghibli_shutter"] = make_pbr_mat("Mat_Ghibli_Shutter", "#4A785E", roughness=0.62)
    M["ghibli_awning_teal"] = make_pbr_mat("Mat_Ghibli_AwningTeal", "#3D8A99", roughness=0.72)
    M["ghibli_awning_red"] = make_pbr_mat("Mat_Ghibli_AwningRed", "#D4523A", roughness=0.72)
    M["ghibli_awning_cream"] = make_pbr_mat("Mat_Ghibli_AwningCream", "#F5ECE0", roughness=0.74)
    M["ghibli_cypress"] = make_pbr_mat("Mat_Ghibli_Cypress", "#284A34", roughness=0.78, bump_scale=20.0, bump_strength=0.35, subsurface=0.08)
    M["ghibli_cliff"] = make_pbr_mat("Mat_Ghibli_Cliff", "#8F8373", roughness=0.86, bump_scale=8.0, bump_strength=0.40)
    M["ghibli_petal"] = make_pbr_mat("Mat_Ghibli_Petal", "#FFB8CC", roughness=0.55, subsurface=0.4, emission_hex="#FF9EBC", emission_strength=0.35)
    M["ghibli_lantern_gold"] = make_emission_mat("Mat_Ghibli_LanternGold", "#FFD06B", 3.6)
    M["ghibli_lantern_coral"] = make_emission_mat("Mat_Ghibli_LanternCoral", "#FF7F5C", 3.2)
    M["ghibli_lantern_teal"] = make_emission_mat("Mat_Ghibli_LanternTeal", "#6EE2E8", 3.0)
    M["ghibli_balloon1"] = make_pbr_mat("Mat_Ghibli_Balloon1", "#E86A54", roughness=0.58)
    M["ghibli_balloon2"] = make_pbr_mat("Mat_Ghibli_Balloon2", "#F2C65E", roughness=0.58)
    M["ghibli_window_warm"] = make_emission_mat("Mat_Ghibli_WinWarm", "#FFCE82", 1.8)

    # === MORPH 3: Voxel Cyberpunk Rain Alley ===
    M["vox_plumage"] = make_pbr_mat(
        "Mat_Vox_Plumage", "#E6EEF5", roughness=0.30, coat=0.65,
        rim_hex="#00F0FF", rim_strength=0.65
    )
    M["vox_slate"] = make_pbr_mat(
        "Mat_Vox_Slate", "#2D3C4E", roughness=0.28, metallic=0.35, coat=0.7,
        rim_hex="#00F0FF", rim_strength=0.45
    )
    M["vox_beak"] = make_pbr_mat("Mat_Vox_Beak", "#EE9E3C", roughness=0.24, coat=0.75, rim_hex="#F5A623", rim_strength=0.45)
    M["vox_pouch"] = make_pbr_mat("Mat_Vox_Pouch", "#F6B84C", roughness=0.26, coat=0.70, rim_hex="#F5A623", rim_strength=0.40)
    M["vox_scarf"] = make_pbr_mat("Mat_Vox_Scarf", "#E83828", roughness=0.42, coat=0.35, rim_hex="#FF5A40", rim_strength=0.55)
    M["vox_bike"] = make_pbr_mat("Mat_Vox_BikeCarbon", "#1A2433", roughness=0.22, metallic=0.82, coat=0.85)
    M["vox_visor_cyan"] = make_emission_mat("Mat_Vox_VisorCyan", "#00F0FF", 10.0)
    M["vox_rim_cyan"] = make_emission_mat("Mat_Vox_RimCyan", "#00F0FF", 11.0)
    M["vox_headlamp"] = make_emission_mat("Mat_Vox_Headlamp", "#FFD06B", 14.0)
    M["vox_splash"] = make_pbr_mat(
        "Mat_Vox_PuddleSplash", "#7BF8FF", roughness=0.05, metallic=0.1, coat=1.0,
        emission_hex="#00F0FF", emission_strength=4.2
    )
    # World 3 Cyberpunk materials
    M["cyber_asphalt"] = make_wet_puddle_asphalt_mat("Mat_Cyber_WetAsphalt")
    M["cyber_bldg_cyan"] = make_cyber_window_facade_mat("Mat_Cyber_BldgCyan", "#66E6FF")
    M["cyber_bldg_amber"] = make_cyber_window_facade_mat("Mat_Cyber_BldgAmber", "#FFB84D")
    M["cyber_dark_metal"] = make_pbr_mat("Mat_Cyber_DarkMetal", "#1E2D40", roughness=0.30, metallic=0.75, coat=0.6)
    M["cyber_neon_cyan"] = make_emission_mat("Mat_Cyber_NeonCyan", "#00F0FF", 10.5)
    M["cyber_neon_amber"] = make_emission_mat("Mat_Cyber_NeonAmber", "#F5A623", 10.0)
    M["cyber_neon_magenta"] = make_emission_mat("Mat_Cyber_NeonMagenta", "#FF3D8A", 8.5)
    M["cyber_rain"] = make_emission_mat("Mat_Cyber_RainStreak", "#A6EEFF", 2.0)
    M["cyber_mist"] = make_volume_mist_mat("Mat_Cyber_VolumetricMist", density=0.014)
    M["cyber_pier"] = make_pbr_mat("Mat_Cyber_PierDeck", "#162030", roughness=0.12, metallic=0.4, coat=0.9)
    # Subtle silky blended headlamp volumetric cone material (ZERO dither noise in EEVEE Next!)
    mat_cone, nt_c, out_c = _new_mat("Mat_Cyber_HeadlampBeam")
    if hasattr(mat_cone, "surface_render_method"):
        mat_cone.surface_render_method = "BLENDED"
    tc_c = nt_c.nodes.new("ShaderNodeTexCoord")
    sep_c = nt_c.nodes.new("ShaderNodeSeparateXYZ")
    nt_c.links.new(tc_c.outputs["Generated"], sep_c.inputs["Vector"])
    lw_c = nt_c.nodes.new("ShaderNodeLayerWeight")
    lw_c.inputs["Blend"].default_value = 0.45
    inv_f = nt_c.nodes.new("ShaderNodeMath")
    inv_f.operation = "SUBTRACT"
    inv_f.inputs[0].default_value = 1.0
    nt_c.links.new(lw_c.outputs["Facing"], inv_f.inputs[1])
    fade_z = nt_c.nodes.new("ShaderNodeMapRange")
    fade_z.clamp = True
    fade_z.inputs["From Min"].default_value = 0.0
    fade_z.inputs["From Max"].default_value = 1.0
    fade_z.inputs["To Min"].default_value = 0.0
    fade_z.inputs["To Max"].default_value = 0.22
    nt_c.links.new(sep_c.outputs["Z"], fade_z.inputs["Value"])
    mul_a = nt_c.nodes.new("ShaderNodeMath")
    mul_a.operation = "MULTIPLY"
    nt_c.links.new(inv_f.outputs["Value"], mul_a.inputs[0])
    nt_c.links.new(fade_z.outputs["Result"], mul_a.inputs[1])
    tr_c = nt_c.nodes.new("ShaderNodeBsdfTransparent")
    em_c = nt_c.nodes.new("ShaderNodeEmission")
    em_c.inputs["Color"].default_value = hex_to_rgba("#FFD578")
    em_c.inputs["Strength"].default_value = 2.8
    ms_c = nt_c.nodes.new("ShaderNodeMixShader")
    nt_c.links.new(mul_a.outputs["Value"], ms_c.inputs["Fac"])
    nt_c.links.new(tr_c.outputs["BSDF"], ms_c.inputs[1])
    nt_c.links.new(em_c.outputs["Emission"], ms_c.inputs[2])
    nt_c.links.new(ms_c.outputs["Shader"], out_c.inputs["Surface"])
    M["cyber_beam"] = mat_cone

    # === MORPH 4: Faceted Gold-Foil & Parchment Origami Astral Universe ===
    M["ori_parchment"] = make_pbr_mat(
        "Mat_Ori_Parchment", "#FFF7E6", roughness=0.40, subsurface=0.22,
        bump_scale=55.0, bump_strength=0.06, emission_hex="#FFECC2", emission_strength=0.38
    )
    M["ori_gold_foil"] = make_pbr_mat(
        "Mat_Ori_GoldFoil", "#F7C948", roughness=0.18, metallic=0.95, coat=0.50,
        bump_scale=38.0, bump_strength=0.10, emission_hex="#F0AF2A", emission_strength=0.75
    )
    M["ori_gold_glow"] = make_emission_mat("Mat_Ori_GoldGlow", "#FFD45E", 6.0)
    M["ori_scarf"] = make_pbr_mat(
        "Mat_Ori_Scarf", "#E84430", roughness=0.38, metallic=0.20,
        emission_hex="#D93822", emission_strength=0.45
    )
    M["ori_crane"] = make_pbr_mat(
        "Mat_Ori_Crane", "#FFF6E0", roughness=0.38, metallic=0.12,
        emission_hex="#FFE2A0", emission_strength=0.95
    )
    M["ori_lantern"] = make_emission_mat("Mat_Ori_SkyLantern", "#FFBF4D", 5.5)
    M["ori_portal_gold"] = make_emission_mat("Mat_Ori_PortalGold", "#FFD264", 6.2)
    M["ori_portal_cyan"] = make_emission_mat("Mat_Ori_PortalCyan", "#4EE8FF", 5.6)
    M["ori_portal_violet"] = make_emission_mat("Mat_Ori_PortalViolet", "#9C7AFF", 5.4)

    # Also add rich dark glass material for Ghibli house recessed windows!
    M["ghibli_win_glass"] = make_pbr_mat(
        "Mat_Ghibli_WinGlass", "#263B4C", roughness=0.14, metallic=0.25, coat=0.9,
        emission_hex="#FFCB78", emission_strength=0.32
    )
    M["ghibli_win_frame"] = make_pbr_mat("Mat_Ghibli_WinFrame", "#F4EAD8", roughness=0.65)

    return M


def create_five_worlds():
    """Create 5 distinct Blender World datablocks (one per dimension, crisp 60-30-10 HEX palettes)."""
    worlds = {}

    # World 0: Deep Blueprint Navy (#071422)
    w0 = bpy.data.worlds.new("World_0_Blueprint")
    nt0 = w0.node_tree
    nt0.nodes.clear()
    bg0 = nt0.nodes.new("ShaderNodeBackground")
    bg0.inputs["Color"].default_value = hex_to_rgba("#071422")
    bg0.inputs["Strength"].default_value = 1.0
    out0 = nt0.nodes.new("ShaderNodeOutputWorld")
    nt0.links.new(bg0.outputs["Background"], out0.inputs["Surface"])
    worlds[0] = w0

    # World 1: Warm Cream Watercolor Sketchbook Paper (#F5EAD6) with delicate paper grain
    w1 = bpy.data.worlds.new("World_1_Sketchbook")
    nt1 = w1.node_tree
    nt1.nodes.clear()
    tc1 = nt1.nodes.new("ShaderNodeTexCoord")
    n1 = nt1.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 34.0
    n1.inputs["Detail"].default_value = 6.0
    nt1.links.new(tc1.outputs["Generated"], n1.inputs["Vector"])
    r1 = nt1.nodes.new("ShaderNodeValToRGB")
    r1.color_ramp.elements[0].position = 0.25
    r1.color_ramp.elements[0].color = hex_to_rgba("#F3E8D2")
    r1.color_ramp.elements[1].position = 0.78
    r1.color_ramp.elements[1].color = hex_to_rgba("#FFF8EA")
    nt1.links.new(n1.outputs["Fac"], r1.inputs["Fac"])
    bg1 = nt1.nodes.new("ShaderNodeBackground")
    bg1.inputs["Strength"].default_value = 1.45
    nt1.links.new(r1.outputs["Color"], bg1.inputs["Color"])
    out1 = nt1.nodes.new("ShaderNodeOutputWorld")
    nt1.links.new(bg1.outputs["Background"], out1.inputs["Surface"])
    worlds[1] = w1

    # World 2: Sunlit Mediterranean Ghibli Sky (#3B8ED0 azure zenith + luminous horizon + billowing painted clouds!)
    w2 = bpy.data.worlds.new("World_2_GhibliCoast")
    nt2 = w2.node_tree
    nt2.nodes.clear()
    tc2 = nt2.nodes.new("ShaderNodeTexCoord")
    sep2 = nt2.nodes.new("ShaderNodeSeparateXYZ")
    nt2.links.new(tc2.outputs["Generated"], sep2.inputs["Vector"])

    # Sky vertical gradient (luminous warm turquoise-gold horizon -> rich Ghibli coastal blue #3B8ED0!)
    sky_ramp = nt2.nodes.new("ShaderNodeValToRGB")
    e0 = sky_ramp.color_ramp.elements[0]
    e0.position = 0.0
    e0.color = hex_to_rgba("#AEE0F5")  # crisp coastal horizon mist
    e1 = sky_ramp.color_ramp.elements[1]
    e1.position = 0.35
    e1.color = hex_to_rgba("#2782C8")  # deep vibrant Ghibli coastal blue
    emid = sky_ramp.color_ramp.elements.new(0.08)
    emid.color = hex_to_rgba("#52B2E5")
    nt2.links.new(sep2.outputs["Z"], sky_ramp.inputs["Fac"])

    # Procedural billowing Ghibli cumulus clouds!
    map_c = nt2.nodes.new("ShaderNodeMapping")
    map_c.inputs["Scale"].default_value = (1.8, 1.8, 4.8)
    nt2.links.new(tc2.outputs["Generated"], map_c.inputs["Vector"])

    cloud_n = nt2.nodes.new("ShaderNodeTexNoise")
    cloud_n.inputs["Scale"].default_value = 2.8
    cloud_n.inputs["Detail"].default_value = 7.0
    cloud_n.inputs["Roughness"].default_value = 0.56
    nt2.links.new(map_c.outputs["Vector"], cloud_n.inputs["Vector"])

    cloud_mask = nt2.nodes.new("ShaderNodeValToRGB")
    cloud_mask.color_ramp.elements[0].position = 0.48
    cloud_mask.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    cloud_mask.color_ramp.elements[1].position = 0.66
    cloud_mask.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt2.links.new(cloud_n.outputs["Fac"], cloud_mask.inputs["Fac"])

    # Keep clouds strictly above horizon
    above = nt2.nodes.new("ShaderNodeMapRange")
    above.clamp = True
    above.inputs["From Min"].default_value = 0.01
    above.inputs["From Max"].default_value = 0.09
    nt2.links.new(sep2.outputs["Z"], above.inputs["Value"])

    cmul = nt2.nodes.new("ShaderNodeMath")
    cmul.operation = "MULTIPLY"
    nt2.links.new(cloud_mask.outputs["Color"], cmul.inputs[0])
    nt2.links.new(above.outputs["Result"], cmul.inputs[1])

    sky_mix = nt2.nodes.new("ShaderNodeMix")
    sky_mix.data_type = "RGBA"
    sky_mix.inputs["B"].default_value = hex_to_rgba("#FFF7E4")  # sunlit warm cream cumulus clouds!
    nt2.links.new(cmul.outputs["Value"], sky_mix.inputs["Factor"])
    nt2.links.new(sky_ramp.outputs["Color"], sky_mix.inputs["A"])

    bg2 = nt2.nodes.new("ShaderNodeBackground")
    bg2.inputs["Strength"].default_value = 1.55
    nt2.links.new(sky_mix.outputs["Result"], bg2.inputs["Color"])
    out2 = nt2.nodes.new("ShaderNodeOutputWorld")
    nt2.links.new(bg2.outputs["Background"], out2.inputs["Surface"])
    worlds[2] = w2

    # World 3: Stormy Midnight Cyberpunk Rain Sky (#0B1320 -> moody glowing teal-blue horizon haze)
    w3 = bpy.data.worlds.new("World_3_CyberRain")
    nt3 = w3.node_tree
    nt3.nodes.clear()
    tc3 = nt3.nodes.new("ShaderNodeTexCoord")
    sep3 = nt3.nodes.new("ShaderNodeSeparateXYZ")
    nt3.links.new(tc3.outputs["Generated"], sep3.inputs["Vector"])
    r3 = nt3.nodes.new("ShaderNodeValToRGB")
    r3.color_ramp.elements[0].position = 0.0
    r3.color_ramp.elements[0].color = hex_to_rgba("#1C4562")  # rich neon city mist haze at horizon
    r3.color_ramp.elements[1].position = 0.35
    r3.color_ramp.elements[1].color = hex_to_rgba("#091322")  # midnight rain sky
    nt3.links.new(sep3.outputs["Z"], r3.inputs["Fac"])
    bg3 = nt3.nodes.new("ShaderNodeBackground")
    bg3.inputs["Strength"].default_value = 1.05
    nt3.links.new(r3.outputs["Color"], bg3.inputs["Color"])
    out3 = nt3.nodes.new("ShaderNodeOutputWorld")
    nt3.links.new(bg3.outputs["Background"], out3.inputs["Surface"])
    worlds[3] = w3

    # World 4: Deep Starlit Indigo-Violet Astral Nebula (#090B1A / #2B235A + Voronoi Pinpoint Starfield!)
    w4 = bpy.data.worlds.new("World_4_AstralOrigami")
    nt4 = w4.node_tree
    nt4.nodes.clear()
    tc4 = nt4.nodes.new("ShaderNodeTexCoord")

    # Swirling cosmic violet-indigo nebula clouds
    neb_n = nt4.nodes.new("ShaderNodeTexNoise")
    neb_n.inputs["Scale"].default_value = 3.6
    neb_n.inputs["Detail"].default_value = 8.0
    neb_n.inputs["Distortion"].default_value = 1.6
    nt4.links.new(tc4.outputs["Generated"], neb_n.inputs["Vector"])

    neb_ramp = nt4.nodes.new("ShaderNodeValToRGB")
    neb_ramp.color_ramp.elements[0].position = 0.30
    neb_ramp.color_ramp.elements[0].color = hex_to_rgba("#070917")
    neb_ramp.color_ramp.elements[1].position = 0.78
    neb_ramp.color_ramp.elements[1].color = hex_to_rgba("#4E328A")
    e_mid = neb_ramp.color_ramp.elements.new(0.55)
    e_mid.color = hex_to_rgba("#241B52")
    nt4.links.new(neb_n.outputs["Fac"], neb_ramp.inputs["Fac"])

    # Pinpoint stars layer 1 (dense fine stars)
    st1 = nt4.nodes.new("ShaderNodeTexVoronoi")
    st1.inputs["Scale"].default_value = 145.0
    nt4.links.new(tc4.outputs["Generated"], st1.inputs["Vector"])
    st1_r = nt4.nodes.new("ShaderNodeValToRGB")
    st1_r.color_ramp.elements[0].position = 0.0
    st1_r.color_ramp.elements[0].color = (2.2, 2.1, 2.5, 1.0)
    st1_r.color_ramp.elements[1].position = 0.048
    st1_r.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt4.links.new(st1.outputs["Distance"], st1_r.inputs["Fac"])

    # Pinpoint stars layer 2 (brighter golden hero stars)
    st2 = nt4.nodes.new("ShaderNodeTexVoronoi")
    st2.inputs["Scale"].default_value = 46.0
    nt4.links.new(tc4.outputs["Generated"], st2.inputs["Vector"])
    st2_r = nt4.nodes.new("ShaderNodeValToRGB")
    st2_r.color_ramp.elements[0].position = 0.0
    st2_r.color_ramp.elements[0].color = (3.5, 2.8, 1.6, 1.0)
    st2_r.color_ramp.elements[1].position = 0.026
    st2_r.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt4.links.new(st2.outputs["Distance"], st2_r.inputs["Fac"])

    add_st = nt4.nodes.new("ShaderNodeMix")
    add_st.data_type = "RGBA"
    add_st.blend_type = "ADD"
    add_st.inputs["Factor"].default_value = 1.0
    nt4.links.new(st1_r.outputs["Color"], add_st.inputs["A"])
    nt4.links.new(st2_r.outputs["Color"], add_st.inputs["B"])

    add_neb = nt4.nodes.new("ShaderNodeMix")
    add_neb.data_type = "RGBA"
    add_neb.blend_type = "ADD"
    add_neb.inputs["Factor"].default_value = 1.0
    nt4.links.new(neb_ramp.outputs["Color"], add_neb.inputs["A"])
    nt4.links.new(add_st.outputs["Result"], add_neb.inputs["B"])

    bg4 = nt4.nodes.new("ShaderNodeBackground")
    bg4.inputs["Strength"].default_value = 1.15
    nt4.links.new(add_neb.outputs["Result"], bg4.inputs["Color"])
    out4 = nt4.nodes.new("ShaderNodeOutputWorld")
    nt4.links.new(bg4.outputs["Background"], out4.inputs["Surface"])
    worlds[4] = w4

    return worlds


def setup_render_and_compositor(scene, samples: int = 20):
    """Configure Blender 5.3 EEVEE Next + AgX + Compositor Fog Glow Glare."""
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100
    scene.render.fps = 30
    scene.render.fps_base = 1.0
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 0
    if hasattr(scene.render, "compositor_device"):
        scene.render.compositor_device = "GPU"

    # EEVEE Next GPU Raytracing & Volumetrics
    eevee = scene.eevee
    eevee.taa_render_samples = samples
    eevee.use_raytracing = True
    eevee.ray_tracing_method = "SCREEN"
    eevee.ray_tracing_options.use_denoise = True
    eevee.ray_tracing_options.trace_max_roughness = 0.55
    eevee.use_shadows = True
    eevee.use_volumetric_shadows = True
    eevee.volumetric_start = 0.4
    eevee.volumetric_end = 50.0
    eevee.volumetric_samples = 24

    # AgX Color Management
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"
    scene.view_settings.exposure = 0.05

    # Blender 5.3 Compositor Node Tree with Fog Glow Glare (GPU accelerated)
    ng = bpy.data.node_groups.new("PelicanCompositor", "CompositorNodeTree")
    ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = ng

    rl = ng.nodes.new("CompositorNodeRLayers")
    rl.location = (-400, 0)

    glare = ng.nodes.new("CompositorNodeGlare")
    glare.name = "HeroFogGlow"
    glare.location = (0, 0)
    glare.inputs["Type"].default_value = "Fog Glow"
    glare.inputs["Quality"].default_value = "Medium"
    glare.inputs["Threshold"].default_value = 0.85
    glare.inputs["Smoothness"].default_value = 0.25
    glare.inputs["Strength"].default_value = 0.55
    glare.inputs["Size"].default_value = 0.65

    out = ng.nodes.new("NodeGroupOutput")
    out.location = (380, 0)

    ng.links.new(rl.outputs["Image"], glare.inputs["Image"])
    ng.links.new(glare.outputs["Image"], out.inputs["Image"])

    return glare
