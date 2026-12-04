"""
处理顶部趴边与左侧斜探的「原地捂眼」同构图水彩图：
1. 归档到 D:\zhihu-hackathon-s3\assets\知伴破框立绘\；
2. 与现有 01_左侧斜探半身_v2.png / 02_顶部半露眼扒边_v2.png 做帽檐/耳尖像素级对齐（零抖动）；
3. 保白毛外部漫水抠图（右侧无描边切口加防漏墙）+ 顶部底边抹横线延展防呼吸断缝；
4. 输出 app/public/mascot/v7-stage/top_perch_privacy.png 与 side_peek_privacy.png 及验图。
"""

from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SRC_TOP = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\zhihan_top_perch_privacy_1796358105680.jpg"
)
SRC_SIDE = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\zhihan_side_peek_privacy_v2_1796358123305.jpg"
)
RAW_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴破框立绘")
OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-stage")
AUDIT_PATH = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\inplace_privacy_stage_audit.png"
)


def exterior_flood_cutout(
    rgb: np.ndarray,
    extra_wall_mask: np.ndarray | None = None,
    bg_lum_thresh: int = 245,
    bg_chroma_thresh: int = 12,
) -> np.ndarray:
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    is_bg = (lum >= bg_lum_thresh) & (chroma <= bg_chroma_thresh)
    if extra_wall_mask is not None:
        is_bg = is_bg & (~extra_wall_mask)

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and not visited[cy - 1, cx] and is_bg[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and not visited[cy + 1, cx] and is_bg[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and not visited[cy, cx - 1] and is_bg[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and not visited[cy, cx + 1] and is_bg[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))

    fg = ~visited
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

    protect = extra_wall_mask if extra_wall_mask is not None else np.zeros((h, w), dtype=bool)
    protect_dil = protect.copy()
    protect_dil[:, 1:] |= protect[:, :-1]
    protect_dil[:, :-1] |= protect[:, 1:]
    protect_dil[1:, :] |= protect[:-1, :]
    protect_dil[:-1, :] |= protect[1:, :]

    alpha = np.where(fg, 255.0, 0.0).astype(np.float32)
    out_rgb = rgb.astype(np.float32).copy()
    for rim_mask, strength in ((rim1 & (~protect_dil), 1.0), (rim2 & (~protect_dil), 0.45)):
        ys, xs = np.where(rim_mask)
        if len(ys) == 0:
            continue
        p_lum = lum[ys, xs].astype(np.float32)
        p_chr = chroma[ys, xs].astype(np.float32)
        whiteness = np.clip((p_lum - 185.0) / 68.0, 0.0, 1.0) * np.clip(
            1.0 - p_chr / 45.0, 0.0, 1.0
        )
        new_a = np.clip(1.0 - whiteness * 0.88 * strength, 0.08, 1.0)
        alpha[ys, xs] = new_a * 255.0
        a_safe = np.maximum(new_a, 0.35)[:, None]
        out_rgb[ys, xs] = np.clip(
            (out_rgb[ys, xs] - (1.0 - new_a)[:, None] * 255.0) / a_safe, 0, 255
        )

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = out_rgb.astype(np.uint8)
    rgba[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return rgba


def shift_rgb(arr: np.ndarray, dx: int, dy: int) -> np.ndarray:
    h, w, c = arr.shape
    out = np.full((h, w, c), 255, dtype=np.uint8)
    sx0 = max(0, -dx)
    sy0 = max(0, -dy)
    dx0 = max(0, dx)
    dy0 = max(0, dy)
    cw = w - abs(dx)
    ch = h - abs(dy)
    if cw > 0 and ch > 0:
        out[dy0 : dy0 + ch, dx0 : dx0 + cw] = arr[sy0 : sy0 + ch, sx0 : sx0 + cw]
    return out


def align_top_perch_privacy():
    ref = np.array(Image.open(RAW_DIR / "02_顶部半露眼扒边_v2.png").convert("RGB"))
    im = Image.open(SRC_TOP).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    im.save(RAW_DIR / "02b_顶部趴边捂眼.png")
    src = np.array(im)

    # 检测水平底线位置并自动对齐到 ledgeY = 681
    lum_s = src.mean(axis=2)
    dark_s = lum_s < 180
    mid_counts = [(y, int(dark_s[y, 320:700].sum())) for y in range(560, 780)]
    mid_counts.sort(key=lambda t: -t[1])
    src_ledge_y = mid_counts[0][0]
    dy = 681 - src_ledge_y

    # 水平对齐（比较帽子区域 y=160..420 的非白重心）
    ref_xs = np.where((ref[160:420].min(axis=2) < 235))[1]
    src_xs = np.where((src[160:420].min(axis=2) < 235))[1]
    dx = int(round(ref_xs.mean() - src_xs.mean()))
    print(f"[top_perch_privacy] src_ledge_y={src_ledge_y} -> shift dx={dx}, dy={dy}")

    aligned = shift_rgb(src, dx, dy)
    rgba = exterior_flood_cutout(aligned)
    ledge_y = 681
    rgba[ledge_y + 1 :, :, 3] = 0

    # 抹除底边水平横线（保留正中棕色小鼻头）并向下平滑延展 18px 奶油白过渡，确保呼吸浮动零断缝！
    lum_a = aligned.mean(axis=2)
    cheek_color = np.array([251, 248, 242, 255], dtype=np.uint8)
    for xx in range(210, 815):
        if rgba[ledge_y - 10, xx, 3] < 200:
            continue
        if lum_a[ledge_y - 10, xx] > 145:
            sample = rgba[ledge_y - 10, xx].copy()
            rgba[ledge_y - 6 : ledge_y + 18, xx] = sample
        else:
            rgba[ledge_y + 2 : ledge_y + 18, xx] = cheek_color

    Image.fromarray(rgba).save(OUT_DIR / "top_perch_privacy.png")
    return rgba


def align_side_peek_privacy():
    ref = np.array(Image.open(RAW_DIR / "01_左侧斜探半身_v2.png").convert("RGB"))
    im = Image.open(SRC_SIDE).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    im.save(RAW_DIR / "01b_左侧斜探捂眼.png")
    src = np.array(im)

    # 检测右侧垂直切口 x，并自动对齐到 edgeX = 791！
    nonwhite = src.min(axis=2) < 245
    from collections import Counter
    rightmost = [int(np.where(nonwhite[y])[0][-1]) for y in range(420, 940) if nonwhite[y].any()]
    src_edge_x = Counter(rightmost).most_common(1)[0][0]
    dx = 791 - src_edge_x

    # 垂直对齐帽子/耳朵区域（y=50..380）
    ref_ys = np.where((ref[50:380].min(axis=2) < 235))[0]
    src_ys = np.where((src[50:380].min(axis=2) < 235))[0]
    dy = int(round(ref_ys.mean() - src_ys.mean()))
    print(f"[side_peek_privacy] src_edge_x={src_edge_x} -> shift dx={dx}, dy={dy}")

    aligned = shift_rgb(src, dx, dy)
    edge_x = 791
    lum_a = aligned.mean(axis=2)
    # 找到沿 x=791 实体的起止 y 范围，设 1px 临时防漏墙防止右侧白底灌进白爪与胸口白毛！
    col_fg = np.where(lum_a[:, edge_x - 3 : edge_x + 1].min(axis=1) < 238)[0]
    y_top = int(col_fg.min()) if len(col_fg) else 370
    y_bot = int(col_fg.max()) if len(col_fg) else 940
    wall = np.zeros((1024, 1024), dtype=bool)
    wall[y_top : y_bot + 1, edge_x] = True

    rgba = exterior_flood_cutout(aligned, extra_wall_mask=wall)
    rgba[:, edge_x + 1 :, 3] = 0
    print(
        f"[side_peek_privacy] wall y=[{y_top}..{y_bot}], "
        f"chest_alpha={rgba[700, 760, 3]}, paw_alpha={rgba[450, 740, 3]}"
    )

    Image.fromarray(rgba).save(OUT_DIR / "side_peek_privacy.png")
    return rgba


def make_checker(w: int, h: int, c1=(44, 72, 68), c2=(56, 88, 84), cell=20) -> Image.Image:
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    yy, xx = np.indices((h, w))
    m = ((yy // cell) + (xx // cell)) % 2 == 0
    arr[m] = c1
    arr[~m] = c2
    return Image.fromarray(arr).convert("RGBA")


def main():
    top_p = align_top_perch_privacy()
    side_p = align_side_peek_privacy()

    pw, ph = 480, 440
    sheet = Image.new("RGBA", (pw * 2 + 30, ph + 40), (245, 241, 232, 255))
    draw = ImageDraw.Draw(sheet)

    p1 = make_checker(pw, ph)
    p1.alpha_composite(Image.fromarray(top_p).resize((390, 390), Image.Resampling.LANCZOS), (45, 36))
    sheet.paste(p1, (10, 10))
    draw.text((22, 16), "1. Top-Perch In-Place Cover Eyes (Dark Checker)", fill=(255, 255, 255, 255))

    p2 = make_checker(pw, ph)
    p2.alpha_composite(Image.fromarray(side_p).resize((390, 390), Image.Resampling.LANCZOS), (45, 36))
    sheet.paste(p2, (pw + 20, 10))
    draw.text((pw + 32, 16), "2. Side-Peek In-Place Cover Eyes (Dark Checker)", fill=(255, 255, 255, 255))

    sheet.convert("RGB").save(AUDIT_PATH)
    print(f"Saved audit sheet -> {AUDIT_PATH}")


if __name__ == "__main__":
    main()
