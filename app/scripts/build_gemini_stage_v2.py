"""
将 Gemini 生成的破框二版原生原画（01_左侧斜探半身_v2.png、02_顶部半露眼扒边_v2.png）
做白毛保护级透明抠图 + 去白边 + 按真实直线切口精准拆分前后景，输出到 app/public/mascot/v7-stage/，
并生成深色棋盘格 + 模拟白卡片 + 微动画位移验图。
"""

from collections import deque
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAW_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴破框立绘")
OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-stage")
AUDIT_PATH = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\gemini_stage_v2_audit.png"
)


def exterior_flood_cutout(
    rgb: np.ndarray,
    extra_wall_mask: np.ndarray | None = None,
    bg_lum_thresh: int = 245,
    bg_chroma_thresh: int = 12,
) -> np.ndarray:
    """
    严格从画布四条外边缘做外部漫水填充抠图，绝不做全局去白，彻底保护雪狐白毛和白爪。
    支持传入 extra_wall_mask（如无描边切口处的 1px 临时防漏墙）防止外部漫水灌进胸口白毛。
    并对最外圈 2px 做轻微抗锯齿羽化 + 去白边（颜色反解），消除深色背景下的白边毛刺。
    """
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    is_bg_candidate = (lum >= bg_lum_thresh) & (chroma <= bg_chroma_thresh)
    if extra_wall_mask is not None:
        is_bg_candidate = is_bg_candidate & (~extra_wall_mask)

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    # 从四条画布边界注入背景种子
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and not visited[cy - 1, cx] and is_bg_candidate[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and not visited[cy + 1, cx] and is_bg_candidate[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and not visited[cy, cx - 1] and is_bg_candidate[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and not visited[cy, cx + 1] and is_bg_candidate[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))

    fg = ~visited

    # 找到紧贴背景的外圈 1px、2px 边缘像素做抗锯齿去白边（只影响外轮廓浅灰/浅白混色像素，绝不动内部白毛）
    bg_dil1 = np.zeros_like(visited)
    bg_dil1[1:, :] |= visited[:-1, :]
    bg_dil1[:-1, :] |= visited[1:, :]
    bg_dil1[:, 1:] |= visited[:, :-1]
    bg_dil1[:, :-1] |= visited[:, 1:]
    rim1 = fg & bg_dil1

    bg_dil2 = bg_dil1.copy()
    bg_dil2[1:, :] |= bg_dil1[:-1, :]
    bg_dil2[:-1, :] |= bg_dil1[1:, :]
    bg_dil2[:, 1:] |= bg_dil1[:, :-1]
    bg_dil2[:, :-1] |= bg_dil1[:, 1:]
    rim2 = fg & bg_dil2 & (~rim1)

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = rgb
    alpha = np.where(fg, 255, 0).astype(np.float32)

    # 切口防漏墙位置本身应该是实心直线边缘，不做柔边去白，避免把切口处的白毛边缘吃薄
    protect = extra_wall_mask if extra_wall_mask is not None else np.zeros((h, w), dtype=bool)
    protect_dil = protect.copy()
    protect_dil[:, 1:] |= protect[:, :-1]
    protect_dil[:, :-1] |= protect[:, 1:]
    protect_dil[1:, :] |= protect[:-1, :]
    protect_dil[:-1, :] |= protect[1:, :]

    # 对非切口外轮廓 1px / 2px 浅灰白抗锯齿边做温和的 alpha 还原与色度提纯
    soft_rim1 = rim1 & (~protect_dil)
    soft_rim2 = rim2 & (~protect_dil)

    # 越接近纯白(255)且越低饱和的外轮廓 1px 像素，alpha 越低，同时反解白底混合色
    out_rgb = rgb.astype(np.float32).copy()
    for rim_mask, strength in ((soft_rim1, 1.0), (soft_rim2, 0.45)):
        ys, xs = np.where(rim_mask)
        if len(ys) == 0:
            continue
        p_lum = lum[ys, xs].astype(np.float32)
        p_chr = chroma[ys, xs].astype(np.float32)
        # 仅当像素明显偏白亮且偏无彩（白底混合抗锯齿边）时柔化
        whiteness = np.clip((p_lum - 185.0) / 68.0, 0.0, 1.0) * np.clip(
            1.0 - p_chr / 45.0, 0.0, 1.0
        )
        new_a = np.clip(1.0 - whiteness * 0.88 * strength, 0.08, 1.0)
        alpha[ys, xs] = new_a * 255.0
        # 温和反解白色底：C_orig = (C - (1 - a) * 255) / a
        a_safe = np.maximum(new_a, 0.35)[:, None]
        defringed = (out_rgb[ys, xs] - (1.0 - new_a)[:, None] * 255.0) / a_safe
        out_rgb[ys, xs] = np.clip(defringed, 0, 255)

    rgba[:, :, :3] = out_rgb.astype(np.uint8)
    rgba[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return rgba


def build_side_peek() -> dict:
    src = RAW_DIR / "01_左侧斜探半身_v2.png"
    im = Image.open(src).convert("RGB")
    rgb = np.array(im)
    h, w, _ = rgb.shape

    # 实测直线切口精确位于 x = 791；确认主体沿 x=791 的有效垂直区间
    edge_x = 791
    # 沿 x = 788..792 检查哪些行属于狐狸实体（围巾/胸口/爪根）
    # 已知 y=430..938 之间：上爪 y≈428..552，围巾/白胸 y≈552..652，下爪 y≈652..778，下胸阴影 y≈778..936
    # 为防止右侧纯白背景从 x=791 漏进胸口白毛，在 x=791 的 [y=450..936] 竖起 1px 临时防漏墙
    # 先精确扫描右侧底部斜边轮廓在 x=791 处的终点 y
    lum = rgb.mean(axis=2)
    y_bottom = 936
    for y in range(960, 880, -1):
        if lum[y, edge_x - 3 : edge_x + 1].min() < 235:
            y_bottom = y
            break
    y_top_wall = 445
    for y in range(410, 560):
        if lum[y, edge_x - 2 : edge_x + 2].min() < 220:
            y_top_wall = y
            break

    wall = np.zeros((h, w), dtype=bool)
    wall[y_top_wall : y_bottom + 1, edge_x] = True

    full_rgba = exterior_flood_cutout(rgb, extra_wall_mask=wall)

    # 再清理极少数可能残留在右边界右侧 x > edge_x 且不在两只爪子区域的零星孤立噪点
    # 两只爪子都在 x > edge_x 处：上爪 y∈[410..565]，下爪 y∈[640..790]
    ys_nonempty, xs_nonempty = np.where(full_rgba[:, :, 3] > 20)
    bbox = [
        int(xs_nonempty.min()),
        int(ys_nonempty.min()),
        int(xs_nonempty.max() - xs_nonempty.min() + 1),
        int(ys_nonempty.max() - ys_nonempty.min() + 1),
    ]

    # 双层拆分：
    # - back 层：严格保留 x <= edge_x（含 1px 切口），在网页中被 clipPath 严丝合缝藏在卡片背后！
    # - paws 层：只保留真正扒到卡片边框前景上的两只小爪（x >= edge_x - 2，上下两爪区域），
    #   在网页中覆盖卡片左边框，落位后与 back 层严丝合缝无缝拼成原画！
    back_rgba = full_rgba.copy()
    back_rgba[:, edge_x + 1 :, 3] = 0

    paws_rgba = np.zeros_like(full_rgba)
    # 精确覆盖上爪与下爪凸出部分（左扩 2px 防高分屏亚像素细缝）
    paws_rgba[410:568, edge_x - 1 :] = full_rgba[410:568, edge_x - 1 :]
    paws_rgba[638:792, edge_x - 1 :] = full_rgba[638:792, edge_x - 1 :]
    # 对 x = edge_x - 1 这一列过渡像素保留轻微羽化不留硬边
    paws_rgba[:, : edge_x - 1, 3] = 0

    Image.fromarray(full_rgba).save(OUT_DIR / "side_peek_full.png")
    Image.fromarray(back_rgba).save(OUT_DIR / "side_peek_back.png")
    Image.fromarray(paws_rgba).save(OUT_DIR / "side_peek_paws.png")

    print(
        f"[side_peek] edgeX={edge_x}, wall y=[{y_top_wall}..{y_bottom}], bbox={bbox}, "
        f"opaque_chest_check={full_rgba[610, 770, 3]}, opaque_paw1={full_rgba[485, 815, 3]}, opaque_paw2={full_rgba[710, 815, 3]}"
    )
    return {"edgeX": edge_x, "bbox": bbox}


def build_top_perch() -> dict:
    src = RAW_DIR / "02_顶部半露眼扒边_v2.png"
    im = Image.open(src).convert("RGB")
    rgb = np.array(im)
    h, w, _ = rgb.shape

    # 实测水平底边黑棕线精确位于 y = 679..683，中心 ledgeY = 681
    ledge_y = 681

    # 整张图外轮廓 100% 闭合（帽子/耳朵/脸颊/双爪/底边横线全有深棕描边），直接外部漫水即可完美保护白毛和双爪
    full_rgba = exterior_flood_cutout(rgb, extra_wall_mask=None)

    ys_nonempty, xs_nonempty = np.where(full_rgba[:, :, 3] > 20)
    bbox = [
        int(xs_nonempty.min()),
        int(ys_nonempty.min()),
        int(xs_nonempty.max() - xs_nonempty.min() + 1),
        int(ys_nonempty.max() - ys_nonempty.min() + 1),
    ]

    # === 关键双层拆分：让双爪稳稳扒在卡片上沿前景，小脑袋在后面自由探头/微呼吸/缩回卡片后！ ===
    # 找出左右两只完整爪子的区域：
    # 左爪：x ∈ [155..325], y ∈ [602..740]；右爪：x ∈ [695..865], y ∈ [602..740]
    # 先用精准边界扫描确认左右爪顶部弧线起止
    # 思路：
    # - top_perch_front.png：包含两只完整的扒边小爪（从爪子圆弧顶到指尖底部），稳稳盖在卡片上沿前景！
    # - top_perch_back.png：包含完整脑袋/帽子/双耳/眼睛/小鼻尖，严格裁剪在 y <= ledge_y + 1！
    #   同时把 back 图里被爪子盖住的一小片区域（y <= ledge_y）向下补柔和奶油白脸颊过渡，
    #   这样脑袋上下呼吸浮动 3-4px 时，两只爪子稳稳扒边不动，背后也绝不露黑洞或双爪重影！
    #
    # 先精确分离两只爪子的掩膜（在 y >= 600 的左右两侧，由深棕描边闭合围出的独立白爪区）
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    is_outline = lum < 155

    paw_mask = np.zeros((h, w), dtype=bool)
    # 找左右爪中心种子点（两只白爪内部绝对是高亮度白毛，坐标约 (665, 240) 和 (665, 780)）
    for seed_y, seed_x, x_lo, x_hi in (
        (670, 240, 150, 335),
        (670, 780, 685, 875),
    ):
        # 确认种子在白爪内部
        if is_outline[seed_y, seed_x]:
            for dy in range(-20, 21, 4):
                for dx in range(-20, 21, 4):
                    if not is_outline[seed_y + dy, seed_x + dx] and full_rgba[seed_y + dy, seed_x + dx, 3] > 200:
                        seed_y, seed_x = seed_y + dy, seed_x + dx
                        break
        vis = np.zeros((h, w), dtype=bool)
        q: deque[tuple[int, int]] = deque([(seed_y, seed_x)])
        vis[seed_y, seed_x] = True
        while q:
            cy, cx = q.popleft()
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 595 <= ny < 745 and x_lo <= nx < x_hi and not vis[ny, nx]:
                    if full_rgba[ny, nx, 3] > 10 and not is_outline[ny, nx]:
                        vis[ny, nx] = True
                        q.append((ny, nx))
        # 向外膨胀 8px 把爪子本身的完整深棕手绘描边全部包进来！
        dil = vis.copy()
        for _ in range(8):
            nxt = dil.copy()
            nxt[1:, :] |= dil[:-1, :]
            nxt[:-1, :] |= dil[1:, :]
            nxt[:, 1:] |= dil[:, :-1]
            nxt[:, :-1] |= dil[:, 1:]
            dil = nxt & (full_rgba[:, :, 3] > 0)
        # 严格限制在爪子包围盒内，不误带进中间脸颊下方的横线
        dil[:598, :] = False
        paw_mask |= dil

    # 额外确保 y > ledge_y + 2 的所有爪尖像素 100% 归入 front 层
    paw_mask[ledge_y + 2 :, :] |= full_rgba[ledge_y + 2 :, :, 3] > 0

    front_rgba = np.zeros_like(full_rgba)
    front_rgba[paw_mask] = full_rgba[paw_mask]

    # back 层：严格止于 y <= ledge_y + 18（多向下延伸 18px 奶油白吻部/脸颊过渡，
    # 配合前端 clipPath 精准裁剪在 ledgeY 处，这样脑袋上下呼吸浮动 5px 时绝不会露出断开的水平黑线或白缝！）
    back_rgba = full_rgba.copy()
    back_rgba[ledge_y + 1 :, :, 3] = 0

    # 1) 清除两只爪子在 back 层里的外侧像素（避免头部呼吸微动时 behind 露出双层残影爪）
    back_rgba[602:, :292, 3] = 0
    back_rgba[602:, 732:, 3] = 0

    # 2) 用柔和奶油白脸颊色平顺补齐爪内角交界区，同时去掉底部水平黑棕线（保留正中棕色小鼻头！）
    # 扫描小鼻头范围：居中 x ∈ [470..555]，y ∈ [645..684]
    cheek_color = np.array([252, 249, 244, 255], dtype=np.uint8)
    for x0, x1 in ((285, 326), (698, 738)):
        for yy in range(608, ledge_y + 1):
            for xx in range(x0, x1):
                if paw_mask[yy, xx]:
                    if (x0 < 500 and xx >= 292) or (x0 >= 500 and xx <= 731):
                        back_rgba[yy, xx] = cheek_color

    # 抹掉底部 y ∈ [676..682] 之间不属于小鼻头的水平黑棕描边（把鼻子两侧的细横线柔和换成脸颊底色）
    for xx in range(292, 732):
        # 检查该列紧上方 y=672 的脸颊颜色（跳过正中深色小鼻头区域）
        above_lum = int(lum[670, xx])
        if above_lum > 150:
            # 属于白脸颊/腮红底部，直接用 y=670 处真实水彩脸颊颜色向下平滑延展 18px（到 y=698）
            sample = back_rgba[670, xx].copy()
            if sample[3] > 200:
                back_rgba[675 : ledge_y + 18, xx] = sample
        else:
            # 属于正中棕色小鼻头：保留鼻头底部圆弧（不抹掉鼻头），仅在鼻头下方 y > 682 延展浅奶油吻部底色
            back_rgba[ledge_y + 2 : ledge_y + 18, xx] = cheek_color

    Image.fromarray(full_rgba).save(OUT_DIR / "top_perch_full.png")
    Image.fromarray(back_rgba).save(OUT_DIR / "top_perch_back.png")
    Image.fromarray(front_rgba).save(OUT_DIR / "top_perch_front.png")

    print(
        f"[top_perch] ledgeY={ledge_y}, bbox={bbox}, "
        f"opaque_forehead={full_rgba[480, 512, 3]}, front_paw_pixels={int(paw_mask.sum())}"
    )
    return {"ledgeY": ledge_y, "bbox": bbox}


def make_checker(w: int, h: int, c1=(46, 74, 70), c2=(58, 92, 86), cell=20) -> Image.Image:
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    yy, xx = np.indices((h, w))
    m = ((yy // cell) + (xx // cell)) % 2 == 0
    arr[m] = c1
    arr[~m] = c2
    return Image.fromarray(arr).convert("RGBA")


def render_audit_sheet(side_meta: dict, top_meta: dict):
    """生成 2x2 综合验图：深绿棋盘格去白边验收 + 真实白卡片贴边与呼吸微动验收"""
    pw, ph = 520, 480
    sheet = Image.new("RGBA", (pw * 2 + 30, ph * 2 + 50), (245, 241, 232, 255))
    draw = ImageDraw.Draw(sheet)

    side_full = Image.open(OUT_DIR / "side_peek_full.png").convert("RGBA")
    side_back = Image.open(OUT_DIR / "side_peek_back.png").convert("RGBA")
    side_paws = Image.open(OUT_DIR / "side_peek_paws.png").convert("RGBA")
    top_full = Image.open(OUT_DIR / "top_perch_full.png").convert("RGBA")
    top_back = Image.open(OUT_DIR / "top_perch_back.png").convert("RGBA")
    top_front = Image.open(OUT_DIR / "top_perch_front.png").convert("RGBA")

    # 1) 左上：图 1 深绿棋盘格抠图验收（看白毛是否完整、边缘有无白毛刺）
    p1 = make_checker(pw, ph)
    p1.alpha_composite(side_full.resize((420, 420), Image.Resampling.LANCZOS), (50, 35))
    sheet.paste(p1, (10, 10))
    draw.text((22, 18), "1. Side Peek Cutout on Dark Checker (Check White Fur & Edge)", fill=(255, 255, 255, 255))

    # 2) 右上：图 2 深绿棋盘格抠图验收
    p2 = make_checker(pw, ph)
    p2.alpha_composite(top_full.resize((420, 420), Image.Resampling.LANCZOS), (50, 35))
    sheet.paste(p2, (pw + 20, 10))
    draw.text((pw + 32, 18), "2. Top Perch Cutout on Dark Checker (Check White Fur & Edge)", fill=(255, 255, 255, 255))

    # 3) 左下：图 1 贴合真实网页白卡片左边框（后景严格藏于左边框后，前景两只爪压边框上）
    p3 = Image.new("RGBA", (pw, ph), (250, 248, 244, 255))
    d3 = ImageDraw.Draw(p3)
    card_left = 250
    fox_s = 280
    scale1 = fox_s / 1024.0
    edge_px = int(round(side_meta["edgeX"] * scale1))
    fx = card_left - edge_px
    fy = 100
    # 先放 back（模拟被卡片左边框遮挡）
    p3.alpha_composite(side_back.resize((fox_s, fox_s), Image.Resampling.LANCZOS), (fx, fy))
    # 画白卡片
    d3.rounded_rectangle([card_left, 55, pw - 24, ph - 30], radius=18, fill=(255, 255, 255, 255), outline=(221, 213, 197, 255), width=2)
    d3.text((card_left + 20, 82), "Preference Form Card", fill=(46, 125, 111, 255))
    d3.rounded_rectangle([card_left + 20, 120, pw - 44, 162], radius=10, fill=(244, 249, 247, 255), outline=(46, 125, 111, 255), width=1)
    # 再放前景两只小爪压到边框上
    p3.alpha_composite(side_paws.resize((fox_s, fox_s), Image.Resampling.LANCZOS), (fx, fy))
    sheet.paste(p3, (10, ph + 30))
    draw.text((22, ph + 38), "3. Side Peek Live Card Composite (Back Clipped + Front Paws Over Border)", fill=(36, 43, 40, 255))

    # 4) 右下：图 2 贴合真实网页白卡片上沿（含呼吸上浮 -4px 测试：双爪不动，脑袋轻抬无穿帮）
    p4 = Image.new("RGBA", (pw, ph), (250, 248, 244, 255))
    d4 = ImageDraw.Draw(p4)
    card_top = 240
    fox_s2 = 260
    scale2 = fox_s2 / 1024.0
    ledge_px = int(round(top_meta["ledgeY"] * scale2))
    fx2 = (pw - fox_s2) // 2
    fy2 = card_top - ledge_px
    # 先放脑袋（测试上浮 -4px 呼吸效果）
    p4.alpha_composite(top_back.resize((fox_s2, fox_s2), Image.Resampling.LANCZOS), (fx2, fy2 - 4))
    # 画白卡片盖住下方
    d4.rounded_rectangle([40, card_top, pw - 40, ph - 30], radius=18, fill=(255, 255, 255, 255), outline=(221, 213, 197, 255), width=2)
    d4.text((66, card_top + 28), "Main Header Card (Head Bob -4px Test)", fill=(46, 125, 111, 255))
    # 再放前景双爪稳稳扒在上沿
    p4.alpha_composite(top_front.resize((fox_s2, fox_s2), Image.Resampling.LANCZOS), (fx2, fy2))
    sheet.paste(p4, (pw + 20, ph + 30))
    draw.text((pw + 32, ph + 38), "4. Top Perch Live Card Composite (Paws Locked + Head Breathing)", fill=(36, 43, 40, 255))

    sheet.convert("RGB").save(AUDIT_PATH)
    print(f"Saved audit sheet -> {AUDIT_PATH}")


def main():
    meta_path = OUT_DIR / "stage_meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    side_meta = build_side_peek()
    top_meta = build_top_perch()

    meta["side_peek"] = side_meta
    meta["top_perch"] = top_meta
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Updated stage_meta.json:", json.dumps(meta, ensure_ascii=False))

    render_audit_sheet(side_meta, top_meta)


if __name__ == "__main__":
    main()
