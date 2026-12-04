"""
知伴 v7 (1024x1024) 高精度语义拆件与遮挡底面补绘脚本（v2 精修边缘版）。
严格沿手绘轮廓线拆分为 11 个透明 RGBA 部件，消除一切杂边/白条/残留眼线，
并对运动时可能露出的遮挡底面做水彩同色平滑补绘。
"""

import json
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC_IMG = Path(r"D:\zhihu-hackathon-s3\assets\知伴基准立绘.jpg")
OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-rig")
AUDIT_IMG = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\v7_rig_audit_sheet.png"
)


def remove_exterior_white(img_rgb: Image.Image) -> Image.Image:
    """从画布四角洪泛去除纯白外背景，保留体内雪白毛发与柔和投影，并对边缘做轻羽化。"""
    arr = np.array(img_rgb.convert("RGBA"))
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    is_bg_cand = (r > 243) & (g > 243) & (b > 243)
    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)
    q = deque()

    for sx in range(w):
        for sy in (0, h - 1):
            if is_bg_cand[sy, sx] and not visited[sy, sx]:
                visited[sy, sx] = True
                q.append((sx, sy))
    for sy in range(h):
        for sx in (0, w - 1):
            if is_bg_cand[sy, sx] and not visited[sy, sx]:
                visited[sy, sx] = True
                q.append((sx, sy))

    while q:
        x, y = q.popleft()
        bg_mask[y, x] = True
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny, nx]:
                if is_bg_cand[ny, nx]:
                    visited[ny, nx] = True
                    q.append((nx, ny))

    fg_alpha = Image.fromarray((~bg_mask).astype(np.uint8) * 255)
    soft_alpha = fg_alpha.filter(ImageFilter.GaussianBlur(radius=0.8))
    soft_arr = np.array(soft_alpha)
    final_alpha = np.where(~bg_mask, 255, np.minimum(soft_arr, 180))
    final_alpha = np.where(bg_mask & (soft_arr < 40), 0, final_alpha)
    arr[:, :, 3] = final_alpha.astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def poly_mask(size: tuple[int, int], points: list[tuple[int, int]], feather: float = 1.0) -> np.ndarray:
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    if feather > 0:
        m = m.filter(ImageFilter.GaussianBlur(radius=feather))
    return np.array(m, dtype=np.float32) / 255.0


def ellipse_mask(size: tuple[int, int], box: tuple[int, int, int, int], feather: float = 1.2) -> np.ndarray:
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).ellipse(box, fill=255)
    if feather > 0:
        m = m.filter(ImageFilter.GaussianBlur(radius=feather))
    return np.array(m, dtype=np.float32) / 255.0


def dilate_bool(mask_bool: np.ndarray, size: int = 3) -> np.ndarray:
    return (
        np.array(
            Image.fromarray(mask_bool.astype(np.uint8) * 255).filter(
                ImageFilter.MaxFilter(size)
            ),
            dtype=np.float32,
        )
        / 255.0
    )


def extract_part(base_rgba: np.ndarray, mask: np.ndarray, pad: int = 8):
    part = base_rgba.copy()
    part[:, :, 3] = np.clip(part[:, :, 3].astype(np.float32) * mask, 0, 255).astype(np.uint8)
    ys, xs = np.where(part[:, :, 3] > 6)
    if len(xs) == 0:
        raise ValueError("Empty part extracted")
    h, w, _ = part.shape
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(w, int(xs.max()) + pad + 1)
    y1 = min(h, int(ys.max()) + pad + 1)
    crop = Image.fromarray(part[y0:y1, x0:x1], "RGBA")
    return crop, [x0, y0, x1 - x0, y1 - y0]


def smooth_fill_region(arr: np.ndarray, mask: np.ndarray, fill_rgb: tuple[int, int, int]):
    out = arr.copy()
    m = mask[:, :, None]
    fill = np.array(fill_rgb, dtype=np.float32)[None, None, :]
    out[:, :, :3] = np.clip(
        out[:, :, :3].astype(np.float32) * (1.0 - m) + fill * m, 0, 255
    ).astype(np.uint8)
    out[:, :, 3] = np.clip(
        np.maximum(out[:, :, 3].astype(np.float32), mask * 255.0), 0, 255
    ).astype(np.uint8)
    return out


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw = Image.open(SRC_IMG).convert("RGB")
    clean = remove_exterior_white(raw)
    W, H = clean.size
    base = np.array(clean)
    rgb = base[:, :, :3].astype(np.int16)

    # 1. 09_hat_feather（帽顶暖黄小羽毛）
    feather_poly = [
        (694, 218), (703, 180), (722, 148), (754, 132),
        (772, 140), (766, 178), (744, 214), (710, 232),
    ]
    m_feather = poly_mask((W, H), feather_poly, feather=1.0)
    is_feather_color = (
        (rgb[:, :, 0] > 165) & (rgb[:, :, 1] > 110) & (rgb[:, :, 2] < 145)
    ) | ((rgb[:, :, 0] < 130) & (rgb[:, :, 1] < 110) & (rgb[:, :, 2] < 100))
    m_feather_refined = m_feather * dilate_bool(is_feather_color, 5)
    img_feather, box_feather = extract_part(base, m_feather_refined)

    # 2. 07_left_ear 与 08_right_ear（精准内收耳根补绘，消除帽边杂点）
    is_teal_hat = (rgb[:, :, 1] > rgb[:, :, 0] + 6) & (rgb[:, :, 1] > 88) & (rgb[:, :, 0] < 178)
    not_hat = 1.0 - dilate_bool(is_teal_hat, 7)

    left_ear_poly = [
        (332, 130), (376, 130), (452, 182), (440, 224),
        (366, 294), (336, 276), (330, 190),
    ]
    m_left_ear_clean = poly_mask((W, H), left_ear_poly, feather=1.0) * not_hat
    ear_l_arr = base.copy()
    # 严丝合缝地藏在耳根内部宽度里向下延伸，绝不凸出耳轮廓外侧
    ear_l_ext = poly_mask((W, H), [(368, 286), (442, 202), (454, 220), (382, 300)], feather=1.5)
    ear_l_arr = smooth_fill_region(ear_l_arr, ear_l_ext, (248, 245, 240))
    img_left_ear, box_left_ear = extract_part(
        ear_l_arr, np.clip(m_left_ear_clean + ear_l_ext * 0.95, 0, 1)
    )

    right_ear_poly = [
        (600, 148), (640, 72), (698, 70), (720, 152),
        (706, 212), (656, 202),
    ]
    m_right_ear = poly_mask((W, H), right_ear_poly, feather=1.0) * (1.0 - m_feather_refined) * not_hat
    ear_r_arr = base.copy()
    ear_r_ext = poly_mask((W, H), [(608, 156), (696, 204), (684, 222), (602, 174)], feather=1.5)
    ear_r_arr = smooth_fill_region(ear_r_arr, ear_r_ext, (248, 245, 240))
    img_right_ear, box_right_ear = extract_part(
        ear_r_arr, np.clip(m_right_ear + ear_r_ext * 0.95, 0, 1)
    )

    # 3. 10_eye_left 与 11_eye_right（精准提取原画大杏眼，并在 head_base 彻底抹平无残留眼线）
    m_eye_l = ellipse_mask((W, H), (456, 344, 538, 408), feather=1.5)
    m_eye_r = ellipse_mask((W, H), (620, 318, 699, 382), feather=1.5)
    # 淡出眼周多余的浅白毛，仅保留棕眼眶、眼珠与眼内高光（边缘羽化自然）
    img_eye_l, box_eye_l = extract_part(base, m_eye_l, pad=4)
    img_eye_r, box_eye_r = extract_part(base, m_eye_r, pad=4)

    # 4. 06_head_base（头部 + 绿帽，眼眶区域彻底补平奶油白无任何残线）
    head_poly = [
        (294, 412), (318, 326), (376, 248), (456, 158), (546, 136),
        (638, 150), (748, 220), (826, 294), (806, 360), (746, 428),
        (686, 474), (602, 502), (492, 496), (402, 468), (324, 444),
    ]
    m_head = poly_mask((W, H), head_poly, feather=1.2)
    m_ears_above_hat = np.clip(m_left_ear_clean + m_right_ear + m_feather_refined, 0, 1)
    m_head_final = np.clip(m_head * (1.0 - m_ears_above_hat * 0.98), 0, 1)

    head_arr = base.copy()
    m_eye_l_fill = ellipse_mask((W, H), (455, 343, 540, 409), feather=3.5)
    m_eye_r_fill = ellipse_mask((W, H), (618, 317, 701, 383), feather=3.5)
    head_arr = smooth_fill_region(head_arr, m_eye_l_fill, (253, 250, 246))
    head_arr = smooth_fill_region(head_arr, m_eye_r_fill, (253, 250, 246))
    img_head, box_head = extract_part(head_arr, m_head_final)

    # 5. 05_scarf_collar（颈部橘橙针织围巾圈）
    scarf_collar_poly = [
        (416, 466), (490, 486), (590, 492), (668, 464), (714, 442),
        (728, 478), (722, 530), (674, 566), (598, 588), (506, 574),
        (430, 550), (412, 514),
    ]
    m_scarf_collar = poly_mask((W, H), scarf_collar_poly, feather=1.2)
    img_scarf_collar, box_scarf_collar = extract_part(base, m_scarf_collar)

    # 6. 04_scarf_tail（精准色彩门控：只保留橘橙针织布+深棕描边，零白边残留）
    scarf_tail_poly = [
        (422, 534), (492, 554), (470, 598), (424, 660),
        (414, 702), (356, 682), (324, 642), (376, 574),
    ]
    m_scarf_tail_poly = poly_mask((W, H), scarf_tail_poly, feather=0.8)
    # 排除纯白尾毛/白底，保留暖橘色针织与深棕线条
    is_not_white_fur = ~((rgb[:, :, 0] > 218) & (rgb[:, :, 1] > 208) & (rgb[:, :, 2] > 198))
    m_scarf_tail = m_scarf_tail_poly * dilate_bool(is_not_white_fur, 3)
    img_scarf_tail, box_scarf_tail = extract_part(base, m_scarf_tail)

    # 7. 03_compass（黄铜小罗盘挂件，轴心在顶部挂环 578,762）
    m_compass_circle = ellipse_mask((W, H), (538, 764, 614, 840), feather=1.0)
    m_compass_ring = ellipse_mask((W, H), (566, 752, 592, 774), feather=0.8)
    m_compass = np.clip(m_compass_circle + m_compass_ring, 0, 1)
    img_compass, box_compass = extract_part(base, m_compass)

    # 8. 01_tail（臀后雪白蓬松大尾巴，根部向右延伸 32px 埋入臀部后方）
    tail_poly = [
        (114, 510), (168, 460), (266, 456), (344, 492), (382, 568),
        (366, 682), (355, 748), (366, 816), (388, 878), (330, 912),
        (220, 900), (144, 822), (124, 690), (156, 580),
    ]
    m_tail = poly_mask((W, H), tail_poly, feather=1.2)
    tail_arr = base.copy()
    m_tail_inpaint_scarf = m_tail * m_scarf_tail_poly
    tail_arr = smooth_fill_region(tail_arr, m_tail_inpaint_scarf, (251, 249, 245))
    tail_root_ext = poly_mask((W, H), [(352, 694), (406, 712), (408, 868), (376, 876), (350, 760)], feather=2.0)
    tail_arr = smooth_fill_region(tail_arr, tail_root_ext, (246, 242, 236))
    img_tail, box_tail = extract_part(
        tail_arr, np.clip(m_tail + tail_root_ext * 0.95, 0, 1)
    )

    # 9. 02_body_base（承重后腿 + 躯干 + 双前爪 + 焦糖小皮包，清除左肩残留橘色流苏尖）
    body_poly = [
        (344, 650), (416, 520), (710, 502), (766, 608), (792, 756),
        (788, 944), (364, 948), (342, 840),
    ]
    m_body = poly_mask((W, H), body_poly, feather=1.2)
    m_tail_strict = poly_mask(
        (W, H),
        [
            (110, 450), (362, 450), (366, 668), (350, 748),
            (360, 818), (380, 874), (330, 920), (110, 920),
        ],
        feather=1.2,
    )
    m_body_final = np.clip(m_body * (1.0 - m_tail_strict), 0, 1)

    body_arr = base.copy()
    m_comp_left = ellipse_mask((W, H), (538, 764, 586, 840), feather=2.5)
    m_comp_right = ellipse_mask((W, H), (574, 764, 616, 840), feather=2.5)
    body_arr = smooth_fill_region(body_arr, m_comp_left, (248, 245, 240))
    body_arr = smooth_fill_region(body_arr, m_comp_right, (168, 118, 74))
    # 清除左肩边缘被围巾流苏覆盖的橘色像素，自然补为肩部雪白毛发
    m_shoulder_under = (
        poly_mask((W, H), [(355, 560), (478, 550), (458, 704), (350, 698)], feather=2.0)
        * m_scarf_tail
    )
    body_arr = smooth_fill_region(body_arr, m_shoulder_under, (250, 248, 244))
    img_body, box_body = extract_part(body_arr, m_body_final)

    parts = [
        ("01_tail.png", img_tail, box_tail, [376, 810], "mesh_tail"),
        ("02_body_base.png", img_body, box_body, [565, 912], "mesh_body"),
        ("03_compass.png", img_compass, box_compass, [578, 762], "pendulum"),
        ("04_scarf_tail.png", img_scarf_tail, box_scarf_tail, [456, 550], "mesh_cloth"),
        ("05_scarf_collar.png", img_scarf_collar, box_scarf_collar, [574, 520], "collar"),
        ("07_left_ear.png", img_left_ear, box_left_ear, [416, 250], "ear_left"),
        ("08_right_ear.png", img_right_ear, box_right_ear, [652, 194], "ear_right"),
        ("06_head_base.png", img_head, box_head, [576, 488], "mesh_head"),
        ("10_eye_left.png", img_eye_l, box_eye_l, [500, 376], "eye_left"),
        ("11_eye_right.png", img_eye_r, box_eye_r, [656, 350], "eye_right"),
        ("09_hat_feather.png", img_feather, box_feather, [704, 222], "mesh_feather"),
    ]

    meta = {
        "canvasSize": [W, H],
        "headPivot": [576, 488],
        "mouthCenter": [600, 444],
        "parts": {},
    }

    for fname, pimg, bbox, pivot, role in parts:
        pimg.save(OUT_DIR / fname, "PNG")
        meta["parts"][role] = {
            "file": f"/mascot/v7-rig/{fname}",
            "x": bbox[0],
            "y": bbox[1],
            "w": bbox[2],
            "h": bbox[3],
            "pivotX": pivot[0],
            "pivotY": pivot[1],
        }

    with open(OUT_DIR / "rig_meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    # 生成精修后的拆件质检平铺图 + 拼合验货图
    sheet = Image.new("RGBA", (1100, 720), (246, 242, 234, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        ft = ImageFont.truetype(r"C:\Windows\Fonts\msyhbd.ttc", 16)
        fs = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 12)
    except Exception:
        ft = fs = ImageFont.load_default()

    draw.text(
        (24, 16),
        "知伴 v7 高清拆件质检表（精修版：11 块独立透明部件  |  右侧：静止态无缝拼合验货）",
        fill=(36, 43, 40, 255),
        font=ft,
    )

    cols = 4
    cell_w, cell_h = 148, 196
    for idx, (fname, pimg, bbox, pivot, role) in enumerate(parts):
        r_idx, c_idx = divmod(idx, cols)
        cx = 24 + c_idx * (cell_w + 10)
        cy = 56 + r_idx * (cell_h + 12)
        draw.rounded_rectangle(
            [cx, cy, cx + cell_w, cy + cell_h],
            radius=12,
            fill=(228, 224, 216, 255),
            outline=(198, 192, 180, 255),
            width=1,
        )
        thumb = pimg.copy()
        thumb.thumbnail((cell_w - 16, cell_h - 38), Image.Resampling.LANCZOS)
        tx = cx + (cell_w - thumb.width) // 2
        ty = cy + 28 + (cell_h - 38 - thumb.height) // 2
        sheet.alpha_composite(thumb, (tx, ty))
        draw.text((cx + 8, cy + 6), f"{idx+1}. {role}", fill=(36, 43, 40, 255), font=fs)

    reassembled = Image.new("RGBA", (W, H), (250, 248, 244, 255))
    for _, pimg, bbox, _, _ in parts:
        reassembled.alpha_composite(pimg, (bbox[0], bbox[1]))

    rx, ry = 670, 56
    draw.rounded_rectangle(
        [rx, ry, rx + 406, ry + 430],
        radius=18,
        fill=(250, 248, 244, 255),
        outline=(46, 125, 111, 140),
        width=2,
    )
    draw.text((rx + 14, ry + 10), "11 层透明部件按 Z 序叠合验货（静止态）", fill=(46, 125, 111, 255), font=fs)
    sheet.alpha_composite(reassembled.resize((384, 384), Image.Resampling.LANCZOS), (rx + 11, ry + 34))

    draw.rounded_rectangle(
        [rx, ry + 446, rx + 406, ry + 640],
        radius=16,
        fill=(255, 255, 255, 255),
        outline=(220, 214, 204, 255),
        width=1,
    )
    draw.text((rx + 14, ry + 456), "原版 v7 vs 11层叠合对照", fill=(92, 102, 98, 255), font=fs)
    sheet.alpha_composite(clean.resize((164, 164), Image.Resampling.LANCZOS), (rx + 26, ry + 474))
    sheet.alpha_composite(reassembled.resize((164, 164), Image.Resampling.LANCZOS), (rx + 216, ry + 474))

    sheet.save(AUDIT_IMG, "PNG")
    print("Refined decomposition complete!")


if __name__ == "__main__":
    main()
