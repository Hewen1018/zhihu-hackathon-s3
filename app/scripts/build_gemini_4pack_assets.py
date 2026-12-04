"""
从用户提供的 Gemini 四宫格图里提取其中 3 张高质量可用画作并工程化拆分：
1. 左上 Q1 -> 403 陌生人越权守门护锁（guard）：归档、对齐 1024x1024 基准脚底、白毛保护抠图，
   并拆成 tail / body / arm_right（前伸拦截摆手） / head / collar 独立骨骼层，注册进 poses_rig_meta.json！
2. 左下 Q3 -> 手绘水彩复古露营巴士：水平镜像朝右行驶、白毛保护抠图、精准提取前/后两个正圆水彩车轮
   供前端 60fps 真实旋转，输出至 app/public/mascot/v7-travel/！
3. 右下 Q4 -> 手绘水彩雨天江南小画舫：水平镜像船头朝右、白毛保护抠图，输出至 app/public/mascot/v7-travel/！
（右上 Q2 经人工视觉验收存在双爪悬空感，有意跳过，改由代码对左侧探头做门轴弧线摆动优化。）
"""

from collections import deque
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SRC_SHEET = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\.user_uploaded\media_1796314427376_15c9aed1.jpg"
)
POSE_RAW_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴动态立绘")
STAGE_RAW_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴破框立绘")
POSE_OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-poses")
TRAVEL_OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-travel")
AUDIT_PATH = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\gemini_4pack_audit.png"
)


def exterior_flood_cutout(
    rgb: np.ndarray, bg_lum_thresh: int = 244, bg_chroma_thresh: int = 13
) -> np.ndarray:
    """严格外部漫水填充抠图 + 外圈 2px 温和去白边，100% 保护小雪狐奶油白毛和白爪。"""
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int32)
    g = rgb[:, :, 1].astype(np.int32)
    b = rgb[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    is_bg = (lum >= bg_lum_thresh) & (chroma <= bg_chroma_thresh)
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

    alpha = np.where(fg, 255.0, 0.0).astype(np.float32)
    out_rgb = rgb.astype(np.float32).copy()

    for rim_mask, strength in ((rim1, 1.0), (rim2, 0.45)):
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


def crop_part(rgba: np.ndarray, mask: np.ndarray, pad: int = 2) -> tuple[Image.Image, int, int, int, int]:
    part = rgba.copy()
    part[~mask, 3] = 0
    ys, xs = np.where(part[:, :, 3] > 8)
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(rgba.shape[1], int(xs.max()) + 1 + pad)
    y1 = min(rgba.shape[0], int(ys.max()) + 1 + pad)
    return Image.fromarray(part[y0:y1, x0:x1]), x0, y0, x1 - x0, y1 - y0


def build_guard_pose(sheet: Image.Image) -> tuple[Image.Image, dict]:
    """提取 Q1 守门护锁态，统一缩放到 1024x1024 并对齐既有 5 套立绘脚底(y=942)，拆出独立摆动拦截手+尾巴+头部！"""
    q1 = sheet.crop((0, 0, 512, 504))
    q1_rgba = exterior_flood_cutout(np.array(q1))
    ys, xs = np.where(q1_rgba[:, :, 3] > 20)
    tight = Image.fromarray(
        q1_rgba[int(ys.min()) : int(ys.max()) + 1, int(xs.min()) : int(xs.max()) + 1]
    )

    # 现有 5 套立绘在 1024 画布中的主高度约 875px（y ≈ 68..945，脚心 pivot 565, 912）
    target_h = 860
    scale = target_h / tight.height
    target_w = int(round(tight.width * scale))
    resized = tight.resize((target_w, target_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    # 水平使小狐狸身体居中对齐于 x=530（考虑左侧蓬松大尾巴，稍微偏左放置让身体重心与 565 对齐）
    paste_x = int(round(520 - target_w * 0.5))
    paste_y = 944 - target_h
    canvas.alpha_composite(resized, (paste_x, paste_y))

    # 归档白底高分立绘
    white_arch = Image.new("RGB", (1024, 1024), (255, 255, 255))
    white_arch.paste(canvas, (0, 0), canvas)
    white_arch.save(POSE_RAW_DIR / "06_守门护锁.png")

    rgba = np.array(canvas)
    h, w, _ = rgba.shape
    fg = rgba[:, :, 3] > 12

    # 精确定位橘橙色围巾区域（用来作为 head 与 body 的自然分界线）
    r = rgba[:, :, 0].astype(np.int32)
    g = rgba[:, :, 1].astype(np.int32)
    b = rgba[:, :, 2].astype(np.int32)
    is_scarf = fg & (r > 150) & (r - b > 65) & (g > 65) & (g < 175)
    sy, sx = np.where(is_scarf)
    scarf_top = int(np.percentile(sy, 12)) if len(sy) else 470
    scarf_mid = int(np.percentile(sy, 50)) if len(sy) else 520
    scarf_bot = int(np.percentile(sy, 88)) if len(sy) else 580
    print(f"[guard] scarf y: top={scarf_top}, mid={scarf_mid}, bot={scarf_bot}, fg_x=[{np.where(fg)[1].min()}..{np.where(fg)[1].max()}]")

    yy, xx = np.indices((h, w))

    # 1) 尾巴层（左侧蓬松大尾巴）：位于躯干左侧斜线之外
    # 在 1024 坐标中，Q1 左侧大尾巴约在 x < 380 且 y > 470；精确检测尾巴与左腿之间的细腰槽
    tail_line_x = 392 + (yy - 600) * (-0.12)
    tail_mask = fg & (yy >= 445) & (xx < tail_line_x)

    # 2) 前伸拦截小手（右侧伸出喊停的肉垫爪）：在围巾下方右侧清晰探出，独立旋转挥动绝不扯脸！
    # 扫描右侧臂根与腋下：围巾右端下方约 x >= 680, y ∈ [465..695]
    # 稍微向左多留 24px 圆弧肩窝（x >= 668），保证旋转 ±16° 时肩部永远无缝衔接！
    arm_cut_x = 682 - (yy - 560) * 0.18
    arm_right_mask = fg & (yy >= 458) & (yy <= 700) & (xx >= arm_cut_x)
    arm_pivot = [700, 615]

    # 3) 头部层（帽子 + 双耳 + 鼓腮奶凶小脸）：严格位于围巾中线之上
    head_mask = fg & (yy <= scarf_mid + 12) & (~arm_right_mask) & (~tail_mask)

    # 4) 围巾前景领口层（自然压住头颈与肩部交界，头晃动时完全无缝！）
    collar_mask = fg & (yy >= scarf_top - 8) & (yy <= scarf_bot + 16) & (xx >= 270) & (xx <= 720) & (~arm_right_mask)

    # 5) 身体层（胸口 + 怀抱复古小金锁 + 双脚）：去掉独立挥动的前伸右爪外段与左侧尾巴
    body_mask = fg & (yy >= scarf_top + 10) & (~tail_mask) & (~(arm_right_mask & (xx >= arm_cut_x + 18)))

    guard_dir = POSE_OUT_DIR / "guard"
    guard_dir.mkdir(parents=True, exist_ok=True)

    parts_meta = {}
    specs = [
        ("tail", tail_mask, [388, 825]),
        ("arm_right", arm_right_mask, arm_pivot),
        ("body", body_mask, [565, 912]),
        ("head", head_mask, [556, scarf_mid]),
        ("collar", collar_mask, [548, scarf_mid + 6]),
    ]
    for name, mask, pivot in specs:
        img_part, x, y, pw, ph = crop_part(rgba, mask)
        img_part.save(guard_dir / f"{name}.png")
        parts_meta[name] = {
            "file": f"/mascot/v7-poses/guard/{name}.png",
            "x": x,
            "y": y,
            "w": pw,
            "h": ph,
            "pivotX": pivot[0],
            "pivotY": pivot[1],
        }

    pose_entry = {
        "parts": parts_meta,
        "order": ["tail", "arm_right", "body", "head", "collar"],
    }
    return canvas, pose_entry


def build_travel_vehicles(sheet: Image.Image) -> dict:
    """提取 Q3 复古水彩露营巴士（镜像朝右 + 拆出双旋转正圆车轮）和 Q4 江南雨天画舫（镜像朝右）！"""
    TRAVEL_OUT_DIR.mkdir(parents=True, exist_ok=True)

    # === 1. 复古水彩露营巴士（Q3 水平镜像 -> 车头朝右！） ===
    bus_raw = sheet.crop((0, 504, 513, 1024)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    # 放大 2 倍得到清晰高分素材（1026 x 1040）
    scale_bus = 2.0
    bus_hi = bus_raw.resize(
        (int(bus_raw.width * scale_bus), int(bus_raw.height * scale_bus)),
        Image.Resampling.LANCZOS,
    )
    bus_hi.save(STAGE_RAW_DIR / "08_水彩露营巴士.png")

    bus_rgba = exterior_flood_cutout(np.array(bus_hi))
    # 把车顶行李架横杆与白色车顶之间被封闭的纯白镂空缝隙也干净抠透，让蓝天云朵从行李架下透过去！
    b_rgb = np.array(bus_hi)
    b_r = b_rgb[:, :, 0].astype(np.int32)
    b_g = b_rgb[:, :, 1].astype(np.int32)
    b_b = b_rgb[:, :, 2].astype(np.int32)
    b_lum = (b_r * 299 + b_g * 587 + b_b * 114) // 1000
    b_chr = np.maximum(np.maximum(b_r, b_g), b_b) - np.minimum(np.minimum(b_r, b_g), b_b)
    pure_white_rack = (b_lum >= 245) & (b_chr <= 12) & (bus_rgba[:, :, 3] > 200)
    # 仅在行李架与车顶之间的狭长缝隙区间（y ∈ [300..445], x ∈ [180..760]）做受限连通去白（绝不碰下方车窗与白车身）
    rack_seed = np.zeros_like(pure_white_rack)
    rack_seed[325:435, 220:720] = pure_white_rack[325:435, 220:720]
    # 仅移除明显高于车顶白漆线的纯白封闭孔洞（该孔洞面积不大且上下被深棕行李架/车顶线夹住）
    visited_r = np.zeros_like(pure_white_rack)
    rh, rw = pure_white_rack.shape
    for sy, sx in zip(*np.where(rack_seed)):
        if visited_r[sy, sx]:
            continue
        comp = []
        q_r: deque[tuple[int, int]] = deque([(int(sy), int(sx))])
        visited_r[sy, sx] = True
        min_y, max_y = int(sy), int(sy)
        while q_r:
            cy, cx = q_r.popleft()
            comp.append((cy, cx))
            if cy < min_y:
                min_y = cy
            if cy > max_y:
                max_y = cy
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 290 <= ny < 455 and 160 <= nx < 790 and not visited_r[ny, nx] and pure_white_rack[ny, nx]:
                    visited_r[ny, nx] = True
                    q_r.append((ny, nx))
        # 行李架空隙的典型高度 < 85px 且不延伸到 y >= 450（车顶白漆）
        if max_y < 448 and (max_y - min_y) < 80 and len(comp) > 60:
            for cy, cx in comp:
                bus_rgba[cy, cx, 3] = 0

    ys, xs = np.where(bus_rgba[:, :, 3] > 15)
    bx0, by0, bx1, by1 = int(xs.min()) - 4, int(ys.min()) - 4, int(xs.max()) + 5, int(ys.max()) + 5
    bx0, by0 = max(0, bx0), max(0, by0)
    bx1, by1 = min(bus_rgba.shape[1], bx1), min(bus_rgba.shape[0], by1)

    bus_cropped = bus_rgba[by0:by1, bx0:bx1].copy()
    bh, bw, _ = bus_cropped.shape

    # 实测原尺寸车轮圆心：rear=(102.0, 408.9, r=42.1), front=(329.0, 407.5, r=43.5)
    # 换算到放大 2x 并裁切后的坐标系：
    wheels_info = []
    bus_body = bus_cropped.copy()
    yy, xx = np.indices((bh, bw))

    for wname, orig_cx, orig_cy, orig_r in (
        ("rear", 102.0, 408.9, 42.5),
        ("front", 329.0, 407.5, 43.8),
    ):
        cx = orig_cx * scale_bus - bx0
        cy = orig_cy * scale_bus - by0
        r_px = orig_r * scale_bus

        dist = np.hypot(xx - cx, yy - cy)
        # 提取干净的正圆车轮图（外扩 1px 含深棕手绘胎边，抗锯齿过渡）
        wheel_alpha_factor = np.clip((r_px + 1.5 - dist) / 2.0, 0.0, 1.0)
        w_half = int(np.ceil(r_px + 4))
        wx0 = max(0, int(round(cx)) - w_half)
        wy0 = max(0, int(round(cy)) - w_half)
        wx1 = min(bw, int(round(cx)) + w_half)
        wy1 = min(bh, int(round(cy)) + w_half)

        wheel_patch = bus_cropped[wy0:wy1, wx0:wx1].copy()
        sub_factor = wheel_alpha_factor[wy0:wy1, wx0:wx1]
        wheel_patch[:, :, 3] = np.clip(
            wheel_patch[:, :, 3].astype(np.float32) * sub_factor, 0, 255
        ).astype(np.uint8)

        # 确保车轮图严格以 (cx, cy) 为中心正方形，旋转时零偏心抖动！
        sq = w_half * 2
        wheel_sq = Image.new("RGBA", (sq, sq), (0, 0, 0, 0))
        ox = int(round(w_half - (cx - wx0)))
        oy = int(round(w_half - (cy - wy0)))
        wheel_sq.paste(Image.fromarray(wheel_patch), (ox, oy))
        wheel_sq.save(TRAVEL_OUT_DIR / f"bus_wheel_{wname}.png")

        # 在车身图层中：把露出车身底盘下方的轮胎下半弧抠透明，轮拱内侧保留深色阴影底，这样车轮转起来毫无重影！
        below_chassis = (yy > cy - 4) & (dist <= r_px + 2)
        bus_body[below_chassis, 3] = 0
        # 轮拱内部填充柔和深棕轮眉阴影，防旋转透底
        inside_arch = (yy <= cy - 4) & (dist <= r_px - 2) & (bus_body[:, :, 3] > 20)
        bus_body[inside_arch, :3] = np.array([56, 42, 34], dtype=np.uint8)

        wheels_info.append(
            {
                "name": wname,
                "file": f"/mascot/v7-travel/bus_wheel_{wname}.png",
                "cxPct": round(cx / bw * 100, 3),
                "cyPct": round(cy / bh * 100, 3),
                "sizePctW": round(sq / bw * 100, 3),
                "sizePctH": round(sq / bh * 100, 3),
            }
        )

    Image.fromarray(bus_body).save(TRAVEL_OUT_DIR / "bus_body.png")
    Image.fromarray(bus_cropped).save(TRAVEL_OUT_DIR / "bus_full.png")
    print(f"[bus] trimmed size={bw}x{bh}, wheels={wheels_info}")

    # === 2. 手绘水彩雨天江南小画舫（Q4 水平镜像 -> 船头朝右！） ===
    boat_raw = sheet.crop((512, 504, 1024, 1024)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    boat_hi = boat_raw.resize((boat_raw.width * 2, boat_raw.height * 2), Image.Resampling.LANCZOS)
    boat_hi.save(STAGE_RAW_DIR / "09_水彩雨天画舫.png")

    boat_rgba = exterior_flood_cutout(np.array(boat_hi))
    ys2, xs2 = np.where(boat_rgba[:, :, 3] > 15)
    gx0, gy0, gx1, gy1 = max(0, int(xs2.min()) - 4), max(0, int(ys2.min()) - 4), min(boat_rgba.shape[1], int(xs2.max()) + 5), min(boat_rgba.shape[0], int(ys2.max()) + 5)
    boat_trimmed = Image.fromarray(boat_rgba[gy0:gy1, gx0:gx1])
    boat_trimmed.save(TRAVEL_OUT_DIR / "boat_full.png")
    print(f"[boat] trimmed size={boat_trimmed.size}")

    travel_meta = {
        "bus": {
            "bodyFile": "/mascot/v7-travel/bus_body.png",
            "width": bw,
            "height": bh,
            "wheels": wheels_info,
        },
        "boat": {
            "file": "/mascot/v7-travel/boat_full.png",
            "width": boat_trimmed.width,
            "height": boat_trimmed.height,
        },
    }
    (TRAVEL_OUT_DIR / "travel_meta.json").write_text(
        json.dumps(travel_meta, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return travel_meta


def make_checker(w: int, h: int, c1=(44, 72, 68), c2=(56, 88, 84), cell=20) -> Image.Image:
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    yy, xx = np.indices((h, w))
    m = ((yy // cell) + (xx // cell)) % 2 == 0
    arr[m] = c1
    arr[~m] = c2
    return Image.fromarray(arr).convert("RGBA")


def render_audit(guard_canvas: Image.Image, guard_entry: dict, travel_meta: dict):
    pw, ph = 520, 440
    sheet = Image.new("RGBA", (pw * 2 + 30, ph * 2 + 50), (245, 241, 232, 255))
    draw = ImageDraw.Draw(sheet)

    # 1) Guard 完整暗底抠图检查
    p1 = make_checker(pw, ph)
    p1.alpha_composite(guard_canvas.resize((390, 390), Image.Resampling.LANCZOS), (65, 34))
    sheet.paste(p1, (10, 10))
    draw.text((22, 16), "1. Guard 403 Cutout on Dark Checker (Check White Fur)", fill=(255, 255, 255, 255))

    # 2) Guard 独立摆手+歪头动画测试（测试前伸拦截爪摆动 +18deg 绝不拉扯脸颊！）
    p2 = make_checker(pw, ph, c1=(248, 244, 236), c2=(240, 234, 222))
    comp = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    for pname in guard_entry["order"]:
        pm = guard_entry["parts"][pname]
        im_p = Image.open(POSE_OUT_DIR / "guard" / f"{pname}.png").convert("RGBA")
        if pname == "arm_right":
            # 绕肩部 pivot 旋转 +18 度
            tmp = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
            tmp.paste(im_p, (pm["x"], pm["y"]))
            tmp = tmp.rotate(18, resample=Image.Resampling.BICUBIC, center=(pm["pivotX"], pm["pivotY"]))
            comp.alpha_composite(tmp)
        else:
            comp.alpha_composite(im_p, (pm["x"], pm["y"]))
    p2.alpha_composite(comp.resize((390, 390), Image.Resampling.LANCZOS), (65, 34))
    sheet.paste(p2, (pw + 20, 10))
    draw.text((pw + 32, 16), "2. Guard Rig Test: Stop-Paw Rotated +18deg (Zero Seam)", fill=(36, 43, 40, 255))

    # 3) 露营巴士镜像朝右 + 旋转 45 度车轮装配验收
    p3 = make_checker(pw, ph)
    bus_body = Image.open(TRAVEL_OUT_DIR / "bus_body.png").convert("RGBA")
    bw, bh = bus_body.size
    bus_comp = bus_body.copy()
    for wi in travel_meta["bus"]["wheels"]:
        w_im = Image.open(TRAVEL_OUT_DIR / f"bus_wheel_{wi['name']}.png").convert("RGBA")
        w_rot = w_im.rotate(-45, resample=Image.Resampling.BICUBIC)
        cx = int(round(wi["cxPct"] / 100.0 * bw))
        cy = int(round(wi["cyPct"] / 100.0 * bh))
        bus_comp.alpha_composite(w_rot, (cx - w_rot.width // 2, cy - w_rot.height // 2))
    scale = min(440 / bw, 350 / bh)
    bus_vis = bus_comp.resize((int(bw * scale), int(bh * scale)), Image.Resampling.LANCZOS)
    p3.alpha_composite(bus_vis, ((pw - bus_vis.width) // 2, (ph - bus_vis.height) // 2 + 12))
    sheet.paste(p3, (10, ph + 30))
    draw.text((22, ph + 36), "3. Watercolor Bus (Right-Facing + Wheels Rotated 45deg)", fill=(255, 255, 255, 255))

    # 4) 雨天江南小画舫镜像朝右暗底验收
    p4 = make_checker(pw, ph)
    boat_im = Image.open(TRAVEL_OUT_DIR / "boat_full.png").convert("RGBA")
    sb = min(430 / boat_im.width, 330 / boat_im.height)
    boat_vis = boat_im.resize((int(boat_im.width * sb), int(boat_im.height * sb)), Image.Resampling.LANCZOS)
    p4.alpha_composite(boat_vis, ((pw - boat_vis.width) // 2, (ph - boat_vis.height) // 2 + 12))
    sheet.paste(p4, (pw + 20, ph + 30))
    draw.text((pw + 32, ph + 36), "4. Watercolor Rain Boat (Right-Facing Cutout Check)", fill=(255, 255, 255, 255))

    sheet.convert("RGB").save(AUDIT_PATH)
    print(f"Saved audit sheet -> {AUDIT_PATH}")


def main():
    sheet = Image.open(SRC_SHEET).convert("RGB")
    guard_canvas, guard_entry = build_guard_pose(sheet)

    meta_path = POSE_OUT_DIR / "poses_rig_meta.json"
    poses_meta = json.loads(meta_path.read_text(encoding="utf-8"))
    poses_meta["poses"]["guard"] = guard_entry
    meta_path.write_text(json.dumps(poses_meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Registered 'guard' pose in poses_rig_meta.json")

    travel_meta = build_travel_vehicles(sheet)
    render_audit(guard_canvas, guard_entry, travel_meta)


if __name__ == "__main__":
    main()
