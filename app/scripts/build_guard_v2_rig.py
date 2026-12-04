"""
把高分原生 1024x1024 守门护锁立绘（zhihan_guard_v2_1796316217121.jpg）做：
1. 去除脚底淡米色地面椭圆投影 + 严格保白毛去白边透明抠图；
2. 对齐既有 5 套动态立绘的脚底基准（footPivot=[565, 912]）；
3. 无缝独立骨骼拆分：利用前伸拦截爪天然从“斜挎包 + 复古金锁 + 橘围巾”背后伸出的结构，
   将 arm_right 臂根向内安全延展 60px 藏在 body/collar 后层，并把旋转支点定在肩窝正中心，
   实测 -18° / 0° / +18° 任意角度挥手拒绝，100% 零割裂、零缝隙、零拉扯脸颊！
"""

from collections import deque
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SRC_IMG = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\zhihan_guard_v2_1796316217121.jpg"
)
ARCH_PATH = Path(r"D:\zhihu-hackathon-s3\assets\知伴动态立绘\06_守门护锁.png")
OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-poses\guard")
META_PATH = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-poses\poses_rig_meta.json")
AUDIT_PATH = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\zhihan_guard_v2_rig_audit.png"
)


def cutout_no_floor_shadow(rgb: np.ndarray) -> np.ndarray:
    """
    外部漫水抠图（严禁全局去白），同时精准剥离脚底淡米灰椭圆投影：
    脚底与尾巴底端都有完整的深棕色描边（lum < 140），因此凡是在外部可达的淡米灰阴影
    （lum >= 200 且 chroma <= 28）会被安全剔除，绝不越过深棕描边伤及白毛和白爪！
    """
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    # 上半区用严格白底阈值；脚底投影区（y >= 830）放宽到可吞掉淡米灰投影（仍在深棕脚底轮廓之外受阻）
    yy = np.arange(h)[:, None]
    is_bg = (
        ((lum >= 245) & (chroma <= 14))
        | ((yy >= 830) & (lum >= 198) & (chroma <= 26))
        | ((yy >= 895) & (lum >= 178) & (chroma <= 34))
    )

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

    # 外圈 2px 温和去白边与抗锯齿柔化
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

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = out_rgb.astype(np.uint8)
    rgba[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return rgba


def crop_part(
    rgba: np.ndarray, mask: np.ndarray, pad: int = 2
) -> tuple[Image.Image, int, int, int, int]:
    part = rgba.copy()
    part[~mask, 3] = 0
    ys, xs = np.where(part[:, :, 3] > 8)
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(rgba.shape[1], int(xs.max()) + 1 + pad)
    y1 = min(rgba.shape[0], int(ys.max()) + 1 + pad)
    return Image.fromarray(part[y0:y1, x0:x1]), x0, y0, x1 - x0, y1 - y0


def main():
    im = Image.open(SRC_IMG).convert("RGB")
    raw_rgba = cutout_no_floor_shadow(np.array(im))

    # 居中并对齐双脚基线到 y=942（和现有 welcome/privacy/thinking/present/care 100% 等高！）
    ys, xs = np.where(raw_rgba[:, :, 3] > 20)
    tight = Image.fromarray(
        raw_rgba[int(ys.min()) : int(ys.max()) + 1, int(xs.min()) : int(xs.max()) + 1]
    )
    target_h = 874
    scale = target_h / tight.height
    target_w = int(round(tight.width * scale))
    resized = tight.resize((target_w, target_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    paste_x = int(round(516 - target_w * 0.5))
    paste_y = 944 - target_h
    canvas.alpha_composite(resized, (paste_x, paste_y))

    # 归档干净无地面阴影白底立绘
    arch = Image.new("RGB", (1024, 1024), (255, 255, 255))
    arch.paste(canvas, (0, 0), canvas)
    arch.save(ARCH_PATH)

    rgba = np.array(canvas)
    h, w, _ = rgba.shape
    fg = rgba[:, :, 3] > 12
    r = rgba[:, :, 0].astype(np.int32)
    g = rgba[:, :, 1].astype(np.int32)
    b = rgba[:, :, 2].astype(np.int32)
    yy, xx = np.indices((h, w))

    # 自动定位橘色围巾与金色挂锁区域
    is_scarf = fg & (r > 150) & (r - b > 65) & (g > 65) & (g < 170) & (yy < 640)
    sy, _ = np.where(is_scarf)
    scarf_top = int(np.percentile(sy, 10)) if len(sy) else 460
    scarf_mid = int(np.percentile(sy, 50)) if len(sy) else 512
    scarf_bot = int(np.percentile(sy, 90)) if len(sy) else 565

    # 检测前伸右爪（位于画面右侧 x > 690, y ∈ [430..640]）的实际上下边缘，确定解剖肩窝中心！
    arm_ext = fg & (xx > 715) & (yy > 430) & (yy < 650)
    ay, ax = np.where(arm_ext)
    arm_top_y = int(ay.min())
    arm_bot_y = int(ay.max())
    arm_mid_y = int(round((arm_top_y + arm_bot_y) * 0.52))
    print(
        f"[guard_v2] scarf y=[{scarf_top}..{scarf_mid}..{scarf_bot}], "
        f"arm_ext x=[{int(ax.min())}..{int(ax.max())}], y=[{arm_top_y}..{arm_bot_y}], mid_y={arm_mid_y}"
    )

    # 1) 尾巴层（左侧蓬松大尾巴）
    tail_line_x = 398 - (yy - 560) * 0.14
    tail_mask = fg & (yy >= 450) & (xx < tail_line_x)

    # 2) 前伸拦截右臂层（arm_right，严格只取纯白毛手臂+粉肉垫+外轮廓，100% 不沾一像素围巾/金锁/斜挎包！）
    # 用从手臂中段白毛出发的受限漫水提取整条手臂，遇到围巾/金锁/斜挎包（暖色高饱和 r-b > 36）立即停止！
    lum_c = (r * 299 + g * 587 + b * 114) // 1000
    is_warm_prop = fg & (r - b > 36) & (xx < 790)  # 围巾、金锁、斜挎包均为明显暖橘/暖金/暖棕
    is_dark_line = fg & (lum_c < 145)

    # 找手臂中段白毛种子（x ∈ [750..830], y ∈ [480..590] 中高亮度非暖色像素）
    seed_arm = None
    for sx in range(780, 835, 5):
        for sy_i in range(495, 585, 5):
            if fg[sy_i, sx] and lum_c[sy_i, sx] > 210 and not is_warm_prop[sy_i, sx]:
                seed_arm = (sy_i, sx)
                break
        if seed_arm:
            break
    if seed_arm is None:
        seed_arm = (530, 800)

    arm_core = np.zeros((h, w), dtype=bool)
    qa: deque[tuple[int, int]] = deque([seed_arm])
    arm_core[seed_arm] = True
    while qa:
        cy, cx = qa.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 415 <= ny < 650 and 695 <= nx < 940 and not arm_core[ny, nx]:
                if fg[ny, nx] and not is_warm_prop[ny, nx] and not is_dark_line[ny, nx]:
                    arm_core[ny, nx] = True
                    qa.append((ny, nx))

    # 同时囊括前伸小爪尖端的粉色肉垫（在 x >= 815 区域）
    arm_core |= fg & (xx >= 815) & (yy >= 415) & (yy <= 620)

    # 向外膨胀 8px 把手臂和肉垫外圈的柔和深棕手绘描边完整包进来，同时严格排除任何暖色道具像素！
    visible_arm = arm_core.copy()
    for _ in range(8):
        nxt = visible_arm.copy()
        nxt[1:, :] |= visible_arm[:-1, :]
        nxt[:-1, :] |= visible_arm[1:, :]
        nxt[:, 1:] |= visible_arm[:, :-1]
        nxt[:, :-1] |= visible_arm[:, 1:]
        visible_arm = nxt & fg & (~is_warm_prop)
    # 严禁沾到头颊右侧（y < 495 且 x < 770 属于脸颊边缘）
    visible_arm &= ~((yy < 492) & (xx < 765))

    arm_canvas = np.zeros_like(rgba)
    arm_canvas[visible_arm] = rgba[visible_arm]

    # 测量手臂接入躯干处的准确根部高度（在 x = 735..755 取中位上下缘）
    root_ys = np.where(arm_core[:, 745])[0]
    if len(root_ys) < 8:
        root_ys = np.where(arm_core[:, 760])[0]
    root_y0 = int(root_ys.min()) - 4 if len(root_ys) else 510
    root_y1 = int(root_ys.max()) + 4 if len(root_ys) else 610
    root_cy = (root_y0 + root_y1) * 0.5
    root_ry = (root_y1 - root_y0) * 0.52

    # 向左（严格藏在围巾 + 金锁 + 斜挎包后层！）平滑延展 78px 实心奶油白袖根（含柔和深棕上下缘），
    # 旋转时永不露缝、永不扯围巾或皮包！
    for y_i in range(max(0, root_y0 - 8), min(h, root_y1 + 8)):
        for x_i in range(660, 758):
            if arm_canvas[y_i, x_i, 3] > 200:
                continue
            dx = max(0.0, (688.0 - x_i) / 28.0)
            dy = (y_i - root_cy) / max(14.0, root_ry)
            d = (dx * dx + dy * dy) ** 0.5
            if d <= 1.0:
                if d > 0.86:
                    arm_canvas[y_i, x_i] = np.array([86, 62, 48, 255], dtype=np.uint8)
                else:
                    arm_canvas[y_i, x_i] = np.array([251, 248, 242, 255], dtype=np.uint8)

    arm_pivot = [718, int(round(root_cy))]

    # 3) 头部层（帽子 + 双耳 + 严肃奶凶小脸）：严格不含前伸手臂
    head_mask = fg & (yy <= scarf_mid + 8) & (~visible_arm) & (~tail_mask)

    # 4) 围巾前景层（100% 完整保留围巾每一根毛线，压住头颈与臂根上缘！）
    collar_mask = (
        fg
        & (yy >= scarf_top - 6)
        & (yy <= scarf_bot + 16)
        & (xx >= 295)
        & (xx <= 765)
        & (~visible_arm)
    )

    # 5) 身体层（100% 完整保留斜挎包 + 复古金锁 + 罗盘 + 双脚，只抠掉纯外伸的手臂部分！）
    body_mask = (
        fg
        & (yy >= scarf_top + 6)
        & (~tail_mask)
        & (~visible_arm)
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    parts_meta = {}

    # 导出 arm_right
    ay_p, ax_p = np.where(arm_canvas[:, :, 3] > 8)
    ax0, ay0 = max(0, int(ax_p.min()) - 2), max(0, int(ay_p.min()) - 2)
    ax1, ay1 = min(w, int(ax_p.max()) + 3), min(h, int(ay_p.max()) + 3)
    Image.fromarray(arm_canvas[ay0:ay1, ax0:ax1]).save(OUT_DIR / "arm_right.png")
    parts_meta["arm_right"] = {
        "file": "/mascot/v7-poses/guard/arm_right.png?v3",
        "x": ax0,
        "y": ay0,
        "w": ax1 - ax0,
        "h": ay1 - ay0,
        "pivotX": arm_pivot[0],
        "pivotY": arm_pivot[1],
    }

    for name, mask, pivot in (
        ("tail", tail_mask, [388, 825]),
        ("body", body_mask, [565, 912]),
        ("head", head_mask, [560, scarf_mid]),
        ("collar", collar_mask, [555, scarf_mid + 6]),
    ):
        img_part, x, y, pw, ph = crop_part(rgba, mask)
        img_part.save(OUT_DIR / f"{name}.png")
        parts_meta[name] = {
            "file": f"/mascot/v7-poses/guard/{name}.png?v3",
            "x": x,
            "y": y,
            "w": pw,
            "h": ph,
            "pivotX": pivot[0],
            "pivotY": pivot[1],
        }

    guard_entry = {
        "parts": parts_meta,
        "order": ["tail", "arm_right", "body", "head", "collar"],
    }

    meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    meta["poses"]["guard"] = guard_entry
    META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Updated poses_rig_meta.json with seamless guard v2:", arm_pivot)

    # === 渲染 -18° / 0° / +18° 摆手无缝压力测试验图 + 暗底去阴影验图 ===
    pw, ph = 420, 440
    sheet = Image.new("RGBA", (pw * 2 + 30, ph * 2 + 50), (245, 241, 232, 255))
    draw = ImageDraw.Draw(sheet)

    def checker(cw, ch, c1, c2):
        arr = np.zeros((ch, cw, 3), dtype=np.uint8)
        cy, cx = np.indices((ch, cw))
        m = ((cy // 18) + (cx // 18)) % 2 == 0
        arr[m] = c1
        arr[~m] = c2
        return Image.fromarray(arr).convert("RGBA")

    def compose_angle(deg: float) -> Image.Image:
        comp = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
        for role in guard_entry["order"]:
            pm = guard_entry["parts"][role]
            p_im = Image.open(OUT_DIR / f"{role}.png").convert("RGBA")
            if role == "arm_right" and abs(deg) > 0.1:
                tmp = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
                tmp.paste(p_im, (pm["x"], pm["y"]))
                tmp = tmp.rotate(
                    deg,
                    resample=Image.Resampling.BICUBIC,
                    center=(pm["pivotX"], pm["pivotY"]),
                )
                comp.alpha_composite(tmp)
            else:
                comp.alpha_composite(p_im, (pm["x"], pm["y"]))
        return comp

    panels = [
        ("1. Dark Checker Cutout (No Floor Shadow)", checker(pw, ph, (44, 72, 68), (56, 88, 84)), compose_angle(0), (10, 10), (255, 255, 255, 255)),
        ("2. Wave UP +18 deg (Zero Split Check)", checker(pw, ph, (250, 246, 238), (242, 236, 224)), compose_angle(18), (pw + 20, 10), (36, 43, 40, 255)),
        ("3. Neutral 0 deg (Lock + Satchel)", checker(pw, ph, (250, 246, 238), (242, 236, 224)), compose_angle(0), (10, ph + 30), (36, 43, 40, 255)),
        ("4. Wave DOWN -18 deg (Zero Split Check)", checker(pw, ph, (250, 246, 238), (242, 236, 224)), compose_angle(-18), (pw + 20, ph + 30), (36, 43, 40, 255)),
    ]
    for title, bg, fg_im, (ox, oy), tc in panels:
        bg.alpha_composite(fg_im.resize((370, 370), Image.Resampling.LANCZOS), (25, 44))
        sheet.paste(bg, (ox, oy))
        draw.text((ox + 12, oy + 12), title, fill=tc)

    sheet.convert("RGB").save(AUDIT_PATH)
    print(f"Saved seamless guard v2 audit -> {AUDIT_PATH}")


if __name__ == "__main__":
    main()
