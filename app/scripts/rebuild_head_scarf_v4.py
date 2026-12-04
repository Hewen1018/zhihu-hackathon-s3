"""
v4 无串层头颈 + 独立围巾 + 飘动围巾尾拆件脚本（适用于 guard / welcome / present）
解决三大具体问题：
1. 彻底清除 head.png 中的围巾/金锁串层与左颊缺口，并沿完整左右下颌弧线向下延展 38px 奶油白颈毛护裙
   （严格藏在围巾宽度内、绝不溢到围巾外缘），让左右下颌在任何摇头/歪头幅度下都与围巾零脱离、零露缝；
2. 彻底清除 collar.png 中的白尾巴、白下巴、金锁与四周残余黑须，得到纯正柔软针织橘围巾圈，支持 Pixi MeshPlane 褶皱形变；
3. 独立拆出左侧垂坠围巾尾（scarf_tail.png）并在 body.png 中抹净静态残影，让摇头/欢呼时围巾尾与围巾本体真实联动飘摆；
   guard 姿态额外将金锁（含抱锁左爪前缘）置为 padlock_front，位于围巾前景之上，避免围巾形变遮挡锁环。
"""

from collections import deque
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

POSES_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-poses")
META_PATH = POSES_DIR / "poses_rig_meta.json"
GUARD_SRC = Path(r"D:\zhihu-hackathon-s3\assets\知伴动态立绘\06_守门护锁.png")
AUDIT_PATH = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\v4_neck_scarf_audit.png"
)

VER = "v4"
W, H = 1024, 1024


def dilate(mask: np.ndarray, steps: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(steps):
        n = m.copy()
        n[1:, :] |= m[:-1, :]
        n[:-1, :] |= m[1:, :]
        n[:, 1:] |= m[:, :-1]
        n[:, :-1] |= m[:, 1:]
        m = n
    return m


def erode(mask: np.ndarray, steps: int = 1) -> np.ndarray:
    return ~dilate(~mask, steps)


def poly_mask(pts: list[tuple[float, float]]) -> np.ndarray:
    img = Image.new("L", (W, H), 0)
    ImageDraw.Draw(img).polygon(pts, fill=255)
    return np.array(img) > 127


def flood_fill(allowed: np.ndarray, seeds: list[tuple[int, int]]) -> np.ndarray:
    out = np.zeros_like(allowed, dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for sy, sx in seeds:
        if 0 <= sy < H and 0 <= sx < W and allowed[sy, sx] and not out[sy, sx]:
            out[sy, sx] = True
            q.append((sy, sx))
    while q:
        cy, cx = q.popleft()
        if cy > 0 and allowed[cy - 1, cx] and not out[cy - 1, cx]:
            out[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < H and allowed[cy + 1, cx] and not out[cy + 1, cx]:
            out[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and allowed[cy, cx - 1] and not out[cy, cx - 1]:
            out[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < W and allowed[cy, cx + 1] and not out[cy, cx + 1]:
            out[cy, cx + 1] = True
            q.append((cy, cx + 1))
    return out


def keep_largest_cc(mask: np.ndarray) -> np.ndarray:
    visited = np.zeros_like(mask, dtype=bool)
    best: np.ndarray | None = None
    best_cnt = 0
    ys, xs = np.where(mask)
    for y, x in zip(ys, xs):
        if visited[y, x]:
            continue
        comp = flood_fill(mask & (~visited), [(int(y), int(x))])
        visited |= comp
        cnt = int(comp.sum())
        if cnt > best_cnt:
            best_cnt = cnt
            best = comp
    return best if best is not None else np.zeros_like(mask, dtype=bool)


def crop_rgba(rgba: np.ndarray, pad: int = 2) -> tuple[Image.Image, list[int]]:
    ys, xs = np.where(rgba[:, :, 3] > 8)
    if len(ys) == 0:
        raise ValueError("Empty part mask!")
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(W, int(xs.max()) + 1 + pad)
    y1 = min(H, int(ys.max()) + 1 + pad)
    return Image.fromarray(rgba[y0:y1, x0:x1]), [x0, y0, x1 - x0, y1 - y0]


def cutout_white_bg_clean(rgb: np.ndarray) -> np.ndarray:
    """将白底归档图（如 06_守门护锁.png）洁净透明抠图，顺便清掉脚底灰影。"""
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    yy = np.arange(H)[:, None]

    # 脚底下方 y>=900 略放宽去灰影阈值，但深棕描边（lum<145）会严格阻挡，不伤白爪
    is_bg = (
        ((lum >= 245) & (chroma <= 14))
        | ((yy >= 885) & (lum >= 168) & (chroma <= 36))
    )
    seeds = []
    for x in range(W):
        seeds.append((0, x))
        seeds.append((H - 1, x))
    for y in range(H):
        seeds.append((y, 0))
        seeds.append((y, W - 1))
    visited = flood_fill(is_bg, seeds)
    fg = ~visited

    # 外圈 2px 抗锯齿去白边
    rim1 = fg & dilate(visited, 1)
    rim2 = fg & dilate(visited, 2) & (~rim1)
    alpha = np.where(fg, 255.0, 0.0).astype(np.float32)
    out_rgb = rgb.astype(np.float32).copy()
    for rim_mask, strength in ((rim1, 1.0), (rim2, 0.45)):
        ys, xs = np.where(rim_mask)
        if len(ys) == 0:
            continue
        p_lum = lum[ys, xs].astype(np.float32)
        p_chr = chroma[ys, xs].astype(np.float32)
        whiteness = np.clip((p_lum - 180.0) / 72.0, 0.0, 1.0) * np.clip(
            1.0 - p_chr / 42.0, 0.0, 1.0
        )
        new_a = np.clip(1.0 - whiteness * 0.9 * strength, 0.06, 1.0)
        alpha[ys, xs] = new_a * 255.0
        a_safe = np.maximum(new_a, 0.35)[:, None]
        out_rgb[ys, xs] = np.clip(
            (out_rgb[ys, xs] - (1.0 - new_a)[:, None] * 255.0) / a_safe, 0, 255
        )
    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    rgba[:, :, :3] = out_rgb.astype(np.uint8)
    rgba[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return rgba


def build_clean_head_with_full_jaw_skirt(
    base: np.ndarray,
    collar_mask: np.ndarray,
    extra_exclude: np.ndarray,
    max_head_y: int = 565,
) -> tuple[np.ndarray, list[int]]:
    """
    核心无脱节算法：
    1. 严格剔除所有橘围巾、挂锁、手臂、尾巴像素；
    2. 逐列测量围巾上沿曲线 y_top(x)，把下巴和左右下颌整条边界向下平滑延展 40px 奶油白颈毛护裙
       （水平方向严格内缩在围巾左右边界内 10px，绝不溢到围巾外侧露白边！）；
    3. 左右下颌末端柔和收弧，使头部无论左右歪 ±10° 还是上下呼吸，左右下颌都严丝合缝藏在围巾后方！
    """
    fg = base[:, :, 3] > 18
    r = base[:, :, 0].astype(np.int32)
    g = base[:, :, 1].astype(np.int32)
    b = base[:, :, 2].astype(np.int32)
    yy, xx = np.indices((H, W))

    # 找围巾各列的最上端像素（包含围巾上沿深棕描边）
    collar_top_y = np.full(W, -1, dtype=np.int32)
    for x in range(W):
        ys_c = np.where(collar_mask[:, x])[0]
        if len(ys_c) > 0:
            collar_top_y[x] = int(ys_c.min())

    valid_xs = np.where(collar_top_y > 0)[0]
    scarf_x0 = int(valid_xs.min())
    scarf_x1 = int(valid_xs.max())

    # 1) 从帽顶与额头中心漫水，遇到围巾/排除区立即止步 -> 100% 纯净头部，零围巾、零金锁、零缺口！
    # 先对 collar_mask 上沿轻微回缩 1px，避免吃掉下颌紧贴围巾的那一条白毛边缘
    barrier = erode(collar_mask, 1) | extra_exclude | (yy > max_head_y)
    # 特别保护头部下沿绝不沾橘色围巾像素（r-b > 42 且 y > 430）
    is_orange_leak = fg & (yy > 430) & (r - b > 42) & (r > 130) & (g < 185)
    head_allowed = fg & (~barrier) & (~is_orange_leak)

    # 从帽顶、左耳、右耳、鼻梁、左右脸颊多点播撒种子（因为深棕线条可能分隔帽子和白脸）
    # 直接使用区域筛选 + 去除下方与围巾外孤立碎片更稳妥
    head_raw = head_allowed.copy()
    # 剔除位于围巾下沿之下的任何像素（防止漏出胸口白毛）
    for x in range(scarf_x0 - 30, scarf_x1 + 31):
        if not (0 <= x < W):
            continue
        cx = int(np.clip(x, scarf_x0, scarf_x1))
        yt = collar_top_y[cx]
        if yt > 0:
            head_raw[yt + 3 :, x] = False

    # 左侧和右侧超出围巾范围的下沿截断（保护左颊和右颊完整毛尖，切掉下方手臂/尾巴）
    left_y_limit = int(np.percentile(collar_top_y[scarf_x0 : scarf_x0 + 35], 50)) + 4
    right_y_limit = int(np.percentile(collar_top_y[scarf_x1 - 35 : scarf_x1 + 1], 50)) + 4
    head_raw[(xx < scarf_x0) & (yy > left_y_limit + 12)] = False
    head_raw[(xx > scarf_x1) & (yy > right_y_limit + 12)] = False

    # 只保留主头部连通域（吞进 2px 描边），彻底清掉任何远处零碎小噪点
    head_mask = keep_largest_cc(dilate(head_raw, 1)) & fg & (~is_orange_leak)
    # 再次严格剔除落入围巾主体的像素
    head_mask &= ~erode(collar_mask, 2)

    head_rgba = np.zeros_like(base)
    head_rgba[head_mask] = base[head_mask]

    # 2) 沿完整左右下颌边界向下延展 42px 奶油白颈毛护裙（严格隐藏在围巾下方，左右两颊也足够饱满！）
    skirt_x0 = scarf_x0 + 6
    skirt_x1 = scarf_x1 - 6
    for x in range(skirt_x0, skirt_x1 + 1):
        yt = collar_top_y[x]
        if yt <= 0:
            continue
        # 检查此列在 yt 上方 45px 内确实有头部白毛像素
        ys_above = np.where(head_mask[max(0, yt - 45) : yt + 4, x])[0]
        if len(ys_above) == 0:
            continue
        y_start = max(0, yt - 45) + int(ys_above.max())

        # 取下颌上方 5~14px 处最明亮的奶油白毛色作为自然渐变底色
        sample_ys = np.arange(max(0, y_start - 14), max(1, y_start - 3))
        valid_s = [sy for sy in sample_ys if head_mask[sy, x] and (int(r[sy, x]) + int(g[sy, x]) + int(b[sy, x])) > 540]
        if valid_s:
            col_rgb = np.median(base[valid_s, x, :3], axis=0)
        else:
            col_rgb = np.array([250.0, 246.0, 240.0])

        # 靠近围巾左右两端平滑缩短延展深度，形成自然圆润下颈弧线，绝不露出围巾下缘！
        t_edge = min((x - skirt_x0) / 36.0, (skirt_x1 - x) / 36.0, 1.0)
        ext_depth = int(round(18 + 26 * (t_edge ** 0.65)))

        # 同时把 y_start 往下 2px 的残余暗边柔化为白毛过渡，避免黑线跟着露出来
        for dy in range(-1, ext_depth + 1):
            y_cur = y_start + dy
            if not (0 <= y_cur < H):
                continue
            if dy <= 2:
                # 若原像素是贴近围巾的暗棕描边且不在最外侧，柔和过渡进奶油白颈毛
                if head_rgba[y_cur, x, 3] < 220 or (
                    t_edge > 0.35
                    and (int(r[y_cur, x]) + int(g[y_cur, x]) + int(b[y_cur, x])) < 440
                ):
                    head_rgba[y_cur, x, :3] = col_rgb.astype(np.uint8)
                    head_rgba[y_cur, x, 3] = 255
            else:
                # 底部最后 4px 做温和羽化，略加柔和暖阴影模拟围巾投下的颈影
                shade = 1.0 - 0.04 * (dy / max(1, ext_depth))
                fade = 1.0 if dy < ext_depth - 4 else max(0.0, (ext_depth - dy) / 4.0)
                if fade > 0.05:
                    head_rgba[y_cur, x, :3] = np.clip(col_rgb * shade, 0, 255).astype(np.uint8)
                    head_rgba[y_cur, x, 3] = int(round(255 * fade))

    # 颈部旋转支点定在围巾上沿正中下方 16px，左右歪头时两颊等距优雅摆动
    mid_x = int(round((scarf_x0 + scarf_x1) * 0.5))
    mid_yt = int(np.median(collar_top_y[mid_x - 35 : mid_x + 35]))
    head_pivot = [mid_x, mid_yt + 16]
    return head_rgba, head_pivot


def extract_clean_collar_and_tail(
    base: np.ndarray,
    collar_roi: np.ndarray,
    tail_roi: np.ndarray,
    exclude_mask: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    提取 100% 纯净的橘色针织围巾圈（collar）与左侧垂坠围巾尾（scarf_tail）：
    - 绝不带入白尾巴、白下巴、金锁或四角残余描边须！
    - 同时将 scarf_tail 根部向上右延展 18px 藏在 collar 背后，飘动时永不脱节！
    """
    fg = base[:, :, 3] > 18
    r = base[:, :, 0].astype(np.int32)
    g = base[:, :, 1].astype(np.int32)
    b = base[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000

    # 纯正橘色针织像素（排掉白毛、绿帽、黄亮金锁）
    is_orange = fg & (r > 125) & (r - b > 46) & (g < r - 12) & (b < 140) & (~exclude_mask)
    # 围巾内部与外缘的深棕针织描边（严格限制在离橘色像素 <= 4px 且非白毛）
    is_dark_outline = fg & (lum < 155) & (~exclude_mask)

    # 1) 颈部围巾圈
    collar_orange = keep_largest_cc(is_orange & collar_roi)
    # 只吸收紧挨橘色毛线 <= 4px 的深棕针织描边（自动剔除白毛和外部黑须！）
    collar_mask = (collar_orange | (dilate(collar_orange, 4) & is_dark_outline)) & collar_roi & (~exclude_mask)
    # 再做一次微闭合填满围巾内部细缝，同时严格限制在原始前景内
    collar_mask = erode(dilate(collar_mask, 2), 2) & fg & (~exclude_mask)
    collar_mask = keep_largest_cc(collar_mask)

    collar_rgba = np.zeros_like(base)
    collar_rgba[collar_mask] = base[collar_mask]

    # 2) 左侧垂坠围巾尾（含底部流苏）
    tail_orange = is_orange & tail_roi & (~collar_mask)
    # 保留所有流苏和主体橘块（允许流苏之间有细描边间隔，先膨胀 4px 找连通再还原）
    tail_region = keep_largest_cc(dilate(tail_orange, 5) & tail_roi) & tail_roi
    scarf_tail_mask = (
        (tail_orange | (dilate(tail_orange, 5) & is_dark_outline))
        & tail_region
        & fg
        & (~exclude_mask)
    )
    scarf_tail_rgba = np.zeros_like(base)
    scarf_tail_rgba[scarf_tail_mask] = base[scarf_tail_mask]

    # 把围巾尾上根部向右上方柔和延展 20px 藏进 collar 背后，飘动甩尾时零断层！
    st_ys, st_xs = np.where(scarf_tail_mask)
    if len(st_ys) > 0:
        # 找围巾尾最靠右上（接近领圈接口）的像素群，往右上补一块柔和橘棕连接根
        top_cut = int(np.percentile(st_ys, 22))
        root_pts = np.where(scarf_tail_mask & (np.indices((H, W))[0] <= top_cut))
        if len(root_pts[0]) > 0:
            rx0 = int(np.percentile(root_pts[1], 15))
            rx1 = int(np.percentile(root_pts[1], 88))
            ry0 = int(root_pts[0].min())
            ry1 = int(root_pts[0].max())
            # 用接口附近的原橘色均值涂一块圆润布根藏在 collar 后面
            med_col = np.median(base[root_pts[0], root_pts[1], :3], axis=0).astype(np.uint8)
            for dy in range(-18, 12):
                for dx in range(-4, 24):
                    py = ry0 + dy + (ry1 - ry0) // 2
                    px = int(round((rx0 + rx1) * 0.5)) + dx
                    if 0 <= py < H and 0 <= px < W and collar_mask[py, px]:
                        if scarf_tail_rgba[py, px, 3] < 200:
                            scarf_tail_rgba[py, px, :3] = med_col
                            scarf_tail_rgba[py, px, 3] = 255

    return collar_rgba, collar_mask, scarf_tail_rgba, scarf_tail_mask


def clean_body_under_scarf(
    base: np.ndarray,
    body_mask: np.ndarray,
    collar_mask: np.ndarray,
    scarf_tail_mask: np.ndarray,
    torso_inner_mask: np.ndarray,
) -> np.ndarray:
    """
    清理 body.png 被围巾与围巾尾覆盖的区域：
    - 身体躯干内部（torso_inner_mask）原本画着围巾的地方填充干净的奶油白胸毛，防止围巾形变时露出静态“鬼影围巾”；
    - 躯干外部悬空飘出身体轮廓的围巾尾（例如流苏）在 body.png 中彻底抹透！
    """
    body_rgba = np.zeros_like(base)
    keep = body_mask & (~scarf_tail_mask)
    body_rgba[keep] = base[keep]

    # 抹除 body 顶部被 collar 覆盖的橘色像素，改填柔和白胸毛（留 2px 紧靠下沿避免任何漏空）
    collar_inner = erode(collar_mask, 2)
    replace_zone = collar_inner & torso_inner_mask & body_mask
    # 也把躯干内原 scarf_tail 覆盖处（位于胸肩之上的部分）用奶油白毛补平
    tail_on_torso = dilate(scarf_tail_mask, 1) & torso_inner_mask & body_mask

    fill_zone = replace_zone | tail_on_torso
    body_rgba[fill_zone, :3] = np.array([250, 247, 241], dtype=np.uint8)
    body_rgba[fill_zone, 3] = 255

    # 位于躯干外侧悬空的 scarf_tail 及其 2px 描边全部在 body 中清成透明
    outside_tail = dilate(scarf_tail_mask, 3) & (~torso_inner_mask)
    body_rgba[outside_tail, 3] = 0

    # 清掉可能残留在围巾上方的头部残渣（仅保留 collar 中线以下）
    ys_c = np.where(collar_mask)[0]
    if len(ys_c) > 0:
        c_top = int(np.percentile(ys_c, 15))
        body_rgba[: c_top + 10, :, 3] = 0

    return body_rgba


def rebuild_guard_v4(meta: dict) -> dict:
    raw_rgb = np.array(Image.open(GUARD_SRC).convert("RGB"))
    base = cutout_white_bg_clean(raw_rgb)
    fg = base[:, :, 3] > 18
    r = base[:, :, 0].astype(np.int32)
    g = base[:, :, 1].astype(np.int32)
    b = base[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    yy, xx = np.indices((H, W))

    # 1) 精准提取金锁前景（padlock_front：金锁锁环 + 锁体 + 抱锁白爪前缘，压在围巾右下沿前面）
    # 金锁为高亮度偏黄暖金色（y∈[495..755], x∈[545..765]），先以金锁锁体+锁环精确提取
    is_gold = (
        fg
        & (xx >= 540)
        & (xx <= 765)
        & (yy >= 492)
        & (yy <= 755)
        & (r > 155)
        & (g > 118)
        & (g - b > 32)
        & ((r - g) < 62)  # 区分偏黄的金锁 vs 偏红橘的围巾！
    )
    padlock_core = keep_largest_cc(dilate(is_gold, 3))
    # 锁环中间的小钥匙孔与暗描边一并包入（只限锁环/锁体范围内，不沾围巾）
    padlock_box = poly_mask(
        [(560, 505), (710, 492), (762, 575), (762, 745), (568, 755), (550, 620)]
    )
    is_dark = fg & (lum < 155)
    padlock_mask = (padlock_core | (dilate(padlock_core, 5) & is_dark)) & padlock_box & fg
    # 同时保留锁孔内部纯暗像素（x∈[640..695], y∈[625..705]）
    keyhole_zone = fg & (xx >= 635) & (xx <= 705) & (yy >= 620) & (yy <= 715) & (lum < 120)
    padlock_mask |= keyhole_zone
    # 顺便把搭在金锁左侧的白爪手指（x∈[525..620], y∈[580..680]）保留在 body，但只把压过围巾下沿的金锁环顶部做前景遮罩
    padlock_shackle_front = padlock_mask & (yy <= 620)
    padlock_front_rgba = np.zeros_like(base)
    padlock_front_rgba[padlock_shackle_front] = base[padlock_shackle_front]

    # 2) 读取已有经过审核的无缝 arm_right.png 与 tail.png（保持零断臂！）
    gdir = POSES_DIR / "guard"
    old_arm_meta = meta["poses"]["guard"]["parts"]["arm_right"]
    arm_img = Image.open(gdir / "arm_right.png").convert("RGBA")
    arm_full = np.zeros_like(base)
    ax0, ay0, aw, ah = old_arm_meta["x"], old_arm_meta["y"], old_arm_meta["w"], old_arm_meta["h"]
    arm_full[ay0 : ay0 + ah, ax0 : ax0 + aw] = np.array(arm_img)
    # 仅外伸的纯手臂部分作为排除区
    visible_arm = (arm_full[:, :, 3] > 20) & (xx >= 725)

    # 3) 尾巴（严禁高过 y=485 咬到左脸颊；并清除尾巴上被围巾尾压住的橙色残影，换为干净白尾毛！）
    tail_line_x = 394 - (yy - 560) * 0.14
    tail_mask = fg & (yy >= 460) & (xx < tail_line_x) & (xx < 402)
    # 预先粗略标记左侧围巾尾范围，避免把橙色围巾残影留进 tail.png
    rough_tail_scarf = (
        fg
        & (xx >= 312)
        & (xx <= 465)
        & (yy >= 520)
        & (yy <= 705)
        & (r > 125)
        & (r - b > 44)
    )
    tail_rgba = np.zeros_like(base)
    tail_rgba[tail_mask] = base[tail_mask]
    # 擦掉 tail_rgba 上残留的围巾尾像素与外缘描边，在身体左侧连续区域填白毛，悬空区域保持透明
    scarf_on_tail = dilate(rough_tail_scarf, 3) & tail_mask
    tail_rgba[scarf_on_tail, :3] = np.array([250, 246, 240], dtype=np.uint8)
    tail_rgba[scarf_on_tail, 3] = 255
    for y_t in range(545, 700):
        xs_t = np.where(tail_mask[y_t, :])[0]
        if len(xs_t) > 10:
            xr = int(xs_t.max())
            for dx in range(0, 24):
                nx = xr + dx
                if nx < 425:
                    tail_rgba[y_t, nx, :3] = np.array([250, 246, 240], dtype=np.uint8)
                    tail_rgba[y_t, nx, 3] = 255

    # 4) 纯净围巾圈（collar）+ 独立飘动围巾尾（scarf_tail）
    collar_roi = poly_mask(
        [(395, 452), (520, 480), (620, 478), (722, 434), (748, 495), (710, 565), (565, 592), (432, 558), (392, 505)]
    )
    tail_roi = poly_mask(
        [(312, 520), (475, 515), (475, 615), (410, 710), (312, 692)]
    )
    collar_rgba, collar_mask, scarf_tail_rgba, scarf_tail_mask = extract_clean_collar_and_tail(
        base,
        collar_roi=collar_roi,
        tail_roi=tail_roi,
        exclude_mask=padlock_mask | visible_arm | tail_mask,
    )

    # 4b) 修补 guard 围巾被金锁环挡住的小缺口：用左右邻近针织橘毛线纹理横向插值补实，
    #     让围巾在金锁后方是完整一条连续软织物，形变/偏转时锁环内部绝不露白缝！
    hole_zone = collar_roi & padlock_mask & (yy >= 492) & (yy <= 582)
    hy_list, hx_list = np.where(hole_zone)
    if len(hy_list) > 0:
        for y_row in np.unique(hy_list):
            row_c = np.where(collar_mask[y_row, :])[0]
            if len(row_c) < 10:
                continue
            # 只填位于围巾实际左右跨度内部的缺口行
            xs_in_row = hx_list[hy_list == y_row]
            for x_col in xs_in_row:
                left_c = row_c[row_c < x_col]
                right_c = row_c[row_c > x_col]
                if len(left_c) == 0 and len(right_c) == 0:
                    continue
                if len(left_c) > 0 and len(right_c) > 0:
                    xl, xr = int(left_c[-1]), int(right_c[0])
                    t = (x_col - xl) / max(1.0, float(xr - xl))
                    # 取离边界 4px 内的真实橘织物避免带入暗边
                    xl_s = max(int(left_c[0]), xl - 4)
                    xr_s = min(int(right_c[-1]), xr + 4)
                    c_mix = (
                        collar_rgba[y_row, xl_s, :3].astype(np.float32) * (1.0 - t)
                        + collar_rgba[y_row, xr_s, :3].astype(np.float32) * t
                    )
                    collar_rgba[y_row, x_col, :3] = np.clip(c_mix, 0, 255).astype(np.uint8)
                    collar_rgba[y_row, x_col, 3] = 255
                    collar_mask[y_row, x_col] = True
                elif len(left_c) > 0 and x_col - int(left_c[-1]) < 45:
                    xl_s = max(int(left_c[0]), int(left_c[-1]) - 4)
                    collar_rgba[y_row, x_col, :3] = collar_rgba[y_row, xl_s, :3]
                    collar_rgba[y_row, x_col, 3] = 255
                    collar_mask[y_row, x_col] = True

    # 5) 100% 纯净头部 + 全宽无缝下颌护裙
    head_rgba, head_pivot = build_clean_head_with_full_jaw_skirt(
        base,
        collar_mask=collar_mask,
        extra_exclude=visible_arm | padlock_mask | scarf_tail_mask,
        max_head_y=540,
    )

    # 6) 干净身体（清掉静态围巾鬼影 + 悬空流苏 + 脚底灰影，同时完整保住左胸侧奶油白毛与柔和棕描边！）
    body_mask = fg & (yy >= 465) & (~tail_mask) & (~visible_arm)
    # 贴合狐狸左肩到左腰真实外轮廓的躯干内部蒙版（不再一刀垂直切进胸毛里！）
    torso_inner = poly_mask(
        [(402, 500), (712, 495), (748, 660), (775, 935), (365, 935), (362, 720), (392, 588)]
    )
    body_rgba = clean_body_under_scarf(
        base, body_mask, collar_mask, scarf_tail_mask, torso_inner
    )
    # 沿左肩被围巾尾挡住的弧线（(410,550)->(394,650)）补一条柔和深棕肩线，围巾尾摆开时不露白边！
    d_body = Image.fromarray(body_rgba)
    drw_b = ImageDraw.Draw(d_body)
    drw_b.line([(416, 550), (402, 600), (395, 650)], fill=(86, 62, 48, 255), width=4)
    body_rgba = np.array(d_body)
    # 确保金锁和抱锁手在 body 中 100% 完整保留
    body_rgba[padlock_mask] = base[padlock_mask]

    # 保存全部 v4 图层
    c_ys, c_xs = np.where(collar_mask)
    collar_pivot = [int(round(np.mean(c_xs))), int(round(np.mean(c_ys)))]
    st_ys, st_xs = np.where(scarf_tail_mask)
    scarf_tail_pivot = [int(np.percentile(st_xs, 85)), int(np.percentile(st_ys, 15))]

    parts_meta = {}
    parts_meta["arm_right"] = {
        **old_arm_meta,
        "file": f"/mascot/v7-poses/guard/arm_right.png?{VER}",
    }

    for name, arr, piv in (
        ("tail", tail_rgba, [388, 825]),
        ("body", body_rgba, [565, 912]),
        ("scarf_tail", scarf_tail_rgba, scarf_tail_pivot),
        ("head", head_rgba, head_pivot),
        ("collar", collar_rgba, collar_pivot),
        ("padlock_front", padlock_front_rgba, [665, 560]),
    ):
        img_p, box = crop_rgba(arr)
        img_p.save(gdir / f"{name}.png", "PNG")
        parts_meta[name] = {
            "file": f"/mascot/v7-poses/guard/{name}.png?{VER}",
            "x": box[0],
            "y": box[1],
            "w": box[2],
            "h": box[3],
            "pivotX": piv[0],
            "pivotY": piv[1],
        }

    return {
        "parts": parts_meta,
        "order": ["tail", "arm_right", "body", "scarf_tail", "head", "collar", "padlock_front"],
    }


def rebuild_welcome_or_present_v4(pose_key: str, src_name: str, meta: dict) -> dict:
    base = np.array(Image.open(POSES_DIR / src_name).convert("RGBA"))
    fg = base[:, :, 3] > 18
    yy, xx = np.indices((H, W))
    pdir = POSES_DIR / pose_key
    old_parts = meta["poses"][pose_key]["parts"]

    # 沿用现有已精确调好的手臂与尾巴文件，仅升级 version 参数
    excl_arms = np.zeros((H, W), dtype=bool)
    if pose_key == "welcome":
        excl_arms = poly_mask([(715, 440), (895, 345), (895, 645), (710, 640)])
    else:
        excl_arms = poly_mask([(250, 415), (435, 495), (415, 610), (250, 610)]) | poly_mask(
            [(715, 435), (885, 355), (885, 645), (705, 640)]
        )

    # 1) 纯净围巾圈（collar）+ 独立飘动围巾尾（scarf_tail）
    collar_roi = poly_mask(
        [(398, 458), (508, 484), (605, 484), (712, 434), (736, 485), (718, 545), (655, 582), (575, 594), (475, 570), (412, 542), (396, 498)]
    )
    if pose_key == "welcome":
        tail_roi = poly_mask([(318, 520), (485, 515), (485, 605), (412, 705), (318, 685)])
    else:
        # present（04_happy.png）：左举臂压在围巾尾上方，围巾尾向左下伸出
        tail_roi = poly_mask([(252, 550), (425, 545), (425, 650), (355, 712), (252, 685)])

    # 排除背包棕色斜挎带（严格从围巾底边下方 y >= 572 开始，绝不切伤围巾下缘弧线！）
    strap_excl = poly_mask([(472, 572), (552, 582), (582, 705), (488, 705)])

    collar_rgba, collar_mask, scarf_tail_rgba, scarf_tail_mask = extract_clean_collar_and_tail(
        base,
        collar_roi=collar_roi,
        tail_roi=tail_roi,
        exclude_mask=excl_arms | strap_excl,
    )
    orig_tail_mask = scarf_tail_mask.copy()

    # present 姿态中左举臂盖住围巾尾上半段：沿围巾尾真实位置向右上自然续接至围巾左缘（藏在左举臂背后），
    # 欢呼大幅抬左臂时绝不露出平切口或错位色块！
    if pose_key == "present":
        st_im = Image.fromarray(scarf_tail_rgba)
        st_drw = ImageDraw.Draw(st_im)
        st_drw.polygon(
            [(298, 594), (398, 520), (448, 558), (368, 636)],
            fill=(198, 129, 75, 255),
        )
        # 加上柔和手绘深棕边线，匹配针织质感
        st_drw.line([(298, 594), (398, 520)], fill=(90, 58, 40, 255), width=4)
        st_drw.line([(368, 636), (448, 558)], fill=(90, 58, 40, 255), width=4)
        # 叠回原始真实手绘针织纹理在上层
        st_orig = Image.fromarray(scarf_tail_rgba)
        st_im.alpha_composite(st_orig)
        scarf_tail_rgba = np.array(st_im)
        scarf_tail_mask = scarf_tail_rgba[:, :, 3] > 18

    # 2) 100% 纯净头部 + 全宽无缝下颌护裙（左右下颌均平滑向下延展 42px 藏于围巾后！）
    head_rgba, head_pivot = build_clean_head_with_full_jaw_skirt(
        base,
        collar_mask=collar_mask,
        extra_exclude=excl_arms | orig_tail_mask,
        max_head_y=525,
    )

    # 3) 干净躯干（严格从原图 base 幂等重建，彻底抹除静态围巾鬼影与悬空流苏！）
    tail_line_x = 392 - (yy - 560) * 0.14
    body_tail_excl = fg & (yy >= 455) & (xx < tail_line_x)
    if pose_key == "welcome":
        body_mask = fg & (yy >= 470) & (~body_tail_excl) & (~excl_arms)
        torso_inner = poly_mask(
            [(402, 495), (712, 490), (748, 650), (792, 948), (355, 948), (364, 710), (398, 580)]
        )
    else:
        body_mask = fg & (yy >= 470) & (~body_tail_excl) & (~excl_arms)
        torso_inner = poly_mask(
            [(398, 495), (712, 490), (748, 650), (792, 948), (355, 948), (364, 710), (382, 565)]
        )
    body_rgba = clean_body_under_scarf(
        base, body_mask, collar_mask, orig_tail_mask, torso_inner
    )
    if pose_key == "welcome":
        d_body = Image.fromarray(body_rgba)
        drw_b = ImageDraw.Draw(d_body)
        drw_b.line([(422, 545), (406, 598), (396, 654)], fill=(86, 62, 48, 255), width=4)
        body_rgba = np.array(d_body)

    c_ys, c_xs = np.where(collar_mask)
    collar_pivot = [int(round(np.mean(c_xs))), int(round(np.mean(c_ys)))]
    st_ys, st_xs = np.where(scarf_tail_mask)
    scarf_tail_pivot = [int(np.percentile(st_xs, 85)), int(np.percentile(st_ys, 15))]

    parts_meta = {}
    for keep_role in ("tail", "arm_left", "arm_right"):
        if keep_role in old_parts:
            parts_meta[keep_role] = {
                **old_parts[keep_role],
                "file": f"/mascot/v7-poses/{pose_key}/{keep_role}.png?{VER}",
            }

    for name, arr, piv in (
        ("body", body_rgba, [565, 912]),
        ("scarf_tail", scarf_tail_rgba, scarf_tail_pivot),
        ("head", head_rgba, head_pivot),
        ("collar", collar_rgba, collar_pivot),
    ):
        img_p, box = crop_rgba(arr)
        img_p.save(pdir / f"{name}.png", "PNG")
        parts_meta[name] = {
            "file": f"/mascot/v7-poses/{pose_key}/{name}.png?{VER}",
            "x": box[0],
            "y": box[1],
            "w": box[2],
            "h": box[3],
            "pivotX": piv[0],
            "pivotY": piv[1],
        }

    if pose_key == "present":
        # 04_happy 中左举臂压在围巾尾上方！
        order = ["tail", "scarf_tail", "arm_left", "arm_right", "body", "head", "collar"]
    else:
        order = ["tail", "arm_right", "body", "scarf_tail", "head", "collar"]

    return {"parts": parts_meta, "order": order}


def render_composite_pose(pose_def: dict, pose_key: str, head_deg: float, collar_deg: float, tail_deg: float) -> Image.Image:
    """在 1024x1024 透明画布上按顺序拼装并旋转头/围巾/围巾尾，核验任意角度零缝隙与零串层。"""
    canvas = Image.new("RGBA", (W, H), (249, 245, 237, 255))
    pdir = POSES_DIR / pose_key

    for role in pose_def["order"]:
        pm = pose_def["parts"][role]
        fname = pm["file"].split("/")[-1].split("?")[0]
        im = Image.open(pdir / fname).convert("RGBA")

        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        layer.paste(im, (pm["x"], pm["y"]))

        deg = 0.0
        if role == "head":
            deg = head_deg
        elif role == "collar":
            deg = collar_deg
        elif role == "scarf_tail":
            deg = tail_deg
        elif role == "arm_right":
            deg = -head_deg * 2.2
        elif role == "arm_left":
            deg = head_deg * 2.0

        if abs(deg) > 0.01:
            layer = layer.rotate(
                -deg,
                resample=Image.Resampling.BICUBIC,
                center=(pm["pivotX"], pm["pivotY"]),
            )
        canvas.alpha_composite(layer)

    return canvas


def build_audit_sheet(meta: dict):
    """生成 3 行 x 5 列高清核验图：head单层 / collar+tail单层 / 左歪-6.5° / 0° / 右歪+6.5°。"""
    cell = 340
    cols = 5
    rows = 3
    sheet = Image.new("RGB", (cell * cols, cell * rows), (245, 241, 233))
    draw = ImageDraw.Draw(sheet)

    def make_checker(sz: int) -> Image.Image:
        ch = Image.new("RGB", (sz, sz), (235, 231, 224))
        d = ImageDraw.Draw(ch)
        for yy in range(0, sz, 20):
            for xx in range(0, sz, 20):
                if ((xx // 20) + (yy // 20)) % 2 == 0:
                    d.rectangle([xx, yy, xx + 19, yy + 19], fill=(248, 246, 242))
        return ch

    for r_idx, pose_key in enumerate(("guard", "welcome", "present")):
        pdef = meta["poses"][pose_key]
        pdir = POSES_DIR / pose_key

        # Col 0: pure head.png
        bg0 = make_checker(cell)
        hm = pdef["parts"]["head"]
        h_im = Image.open(pdir / "head.png").convert("RGBA")
        h_im.thumbnail((cell - 28, cell - 28), Image.Resampling.LANCZOS)
        bg0.paste(h_im, ((cell - h_im.width) // 2, (cell - h_im.height) // 2), h_im)
        sheet.paste(bg0, (0, r_idx * cell))
        draw.text((8, r_idx * cell + 6), f"{pose_key} head v4", fill=(40, 40, 40))

        # Col 1: collar + scarf_tail alone
        bg1 = make_checker(cell)
        c_full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for role in ("scarf_tail", "collar"):
            pm = pdef["parts"][role]
            im = Image.open(pdir / f"{role}.png").convert("RGBA")
            c_full.alpha_composite(im, (pm["x"], pm["y"]))
        crop_ct = c_full.crop((240, 420, 770, 740))
        crop_ct.thumbnail((cell - 20, cell - 20), Image.Resampling.LANCZOS)
        bg1.paste(crop_ct, ((cell - crop_ct.width) // 2, (cell - crop_ct.height) // 2), crop_ct)
        sheet.paste(bg1, (cell, r_idx * cell))
        draw.text((cell + 8, r_idx * cell + 6), f"{pose_key} collar+tail", fill=(40, 40, 40))

        # Col 2, 3, 4: -6.5 deg, 0 deg, +6.5 deg (zoomed around head+collar+arms!)
        for c_off, (hd, cd, td, label) in enumerate(
            (
                (-6.5, -3.4, 9.0, "tilt -6.5deg"),
                (0.0, 0.0, 0.0, "neutral 0deg"),
                (6.5, 3.4, -9.0, "tilt +6.5deg"),
            )
        ):
            comp = render_composite_pose(pdef, pose_key, hd, cd, td)
            zoom = comp.crop((180, 120, 920, 860)).resize((cell, cell), Image.Resampling.LANCZOS)
            sheet.paste(zoom.convert("RGB"), ((2 + c_off) * cell, r_idx * cell))
            draw.text(((2 + c_off) * cell + 8, r_idx * cell + 6), f"{pose_key} {label}", fill=(40, 40, 40))

    sheet.save(AUDIT_PATH)
    print(f"Saved audit sheet -> {AUDIT_PATH}")


def main():
    meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    meta["poses"]["guard"] = rebuild_guard_v4(meta)
    meta["poses"]["welcome"] = rebuild_welcome_or_present_v4("welcome", "01_welcome.png", meta)
    meta["poses"]["present"] = rebuild_welcome_or_present_v4("present", "04_happy.png", meta)
    META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Updated poses_rig_meta.json with v4 guard/welcome/present layers.")
    build_audit_sheet(meta)


if __name__ == "__main__":
    main()
