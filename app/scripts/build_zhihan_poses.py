r"""
知伴 v7 五套情绪动作立绘：归档 + 像素级对齐 + 干净透明抠图 + 验收合图生成脚本。

输入：
  - 基准参考图：D:\zhihu-hackathon-s3\assets\知伴基准立绘.jpg
  - 5 套最新生成的动作图（artifacts 目录）

输出：
  1. 归档高清原图：D:\zhihu-hackathon-s3\assets\知伴动态立绘\01_热情欢迎.jpg ... 05_温柔捧茶.jpg
  2. 对齐且无白边透明 PNG：D:\zhihu-hackathon-s3\app\public\mascot\v7-poses\01_welcome.png ... 05_care.png + poses_meta.json
  3. 质检对照图：artifacts/zhihan_5poses_audit_sheet.png
"""

import json
import shutil
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

BASE_REF = Path(r"D:\zhihu-hackathon-s3\assets\知伴基准立绘.jpg")
ART_DIR = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196"
)
ARCHIVE_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴动态立绘")
OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-poses")
AUDIT_SHEET = ART_DIR / "zhihan_5poses_audit_sheet.png"

POSES = [
    {
        "key": "welcome",
        "archiveName": "01_热情欢迎.jpg",
        "outFile": "01_welcome.png",
        "src": ART_DIR / "01_welcome_1796296954772.jpg",
        "stripFloorShadow": False,
        "label": "01 热情欢迎",
        "mouthCenter": [592, 440],
        "waveShoulder": [702, 540],
        "teacupRim": None,
    },
    {
        "key": "privacy",
        "archiveName": "02_害羞保密.jpg",
        "outFile": "02_privacy.png",
        "src": ART_DIR / "02_privacy_clean_1796296976469.jpg",
        "stripFloorShadow": False,
        "label": "02 害羞保密",
        "mouthCenter": [588, 434],
        "waveShoulder": None,
        "teacupRim": None,
    },
    {
        "key": "thinking",
        "archiveName": "03_认真思考.jpg",
        "outFile": "03_thinking.png",
        "src": ART_DIR / "03_thinking_v2_1796296977888.jpg",
        "stripFloorShadow": False,
        "label": "03 认真思考",
        "mouthCenter": [595, 440],
        "waveShoulder": None,
        "teacupRim": None,
    },
    {
        "key": "present",
        "archiveName": "04_开心报喜.jpg",
        "outFile": "04_happy.png",
        "src": ART_DIR / "zhiban_pose04_happy_celebration_clean_1796297107277.jpg",
        "stripFloorShadow": False,
        "label": "04 开心报喜",
        "mouthCenter": [586, 444],
        "waveShoulder": None,
        "teacupRim": None,
    },
    {
        "key": "care",
        "archiveName": "05_温柔捧茶.jpg",
        "outFile": "05_care.png",
        "src": ART_DIR / "zhihu_fox_pose05_teacup_v3_1796297131148.jpg",
        "stripFloorShadow": True,
        "label": "05 温柔捧茶",
        "mouthCenter": [590, 440],
        "waveShoulder": None,
        "teacupRim": [632, 560],
    },
]


def find_best_shift(ref_gray: np.ndarray, tgt_gray: np.ndarray, max_shift: int = 16) -> tuple[int, int]:
    """用共享的帽子 + 围巾 + 脚掌区域做粗-细模板对齐，返回 (dx, dy) 使 tgt 像素贴合 ref。"""
    # 采样 4 个稳定锚框：帽冠+帽檐、焦糖小包、双后脚掌
    h, w = ref_gray.shape
    mask = np.zeros((h, w), dtype=bool)
    mask[140:300, 360:740] = True  # 青绿渔夫帽
    mask[660:840, 540:760] = True  # 焦糖小皮包
    mask[850:920, 440:740] = True  # 双后脚掌

    # 降采样 2x 加速搜索
    r_small = ref_gray[::2, ::2]
    t_small = tgt_gray[::2, ::2]
    m_small = mask[::2, ::2]
    sh, sw = r_small.shape

    best_score = 1e18
    best_dx, best_dy = 0, 0
    step_max = max_shift // 2

    for dy in range(-step_max, step_max + 1):
        for dx in range(-step_max, step_max + 1):
            y0_r = max(0, dy)
            y1_r = min(sh, sh + dy)
            x0_r = max(0, dx)
            x1_r = min(sw, sw + dx)
            y0_t = y0_r - dy
            y1_t = y1_r - dy
            x0_t = x0_r - dx
            x1_t = x1_r - dx

            sub_m = m_small[y0_r:y1_r, x0_r:x1_r]
            if not np.any(sub_m):
                continue
            diff = np.abs(
                r_small[y0_r:y1_r, x0_r:x1_r][sub_m]
                - t_small[y0_t:y1_t, x0_t:x1_t][sub_m]
            )
            score = float(diff.mean())
            if score < best_score:
                best_score = score
                best_dx = dx * 2
                best_dy = dy * 2

    # 在最佳点附近 [-2, 2] 全分辨率精调
    fine_best = 1e18
    fdx_best, fdy_best = best_dx, best_dy
    for dy in range(best_dy - 2, best_dy + 3):
        for dx in range(best_dx - 2, best_dx + 3):
            y0_r = max(0, dy)
            y1_r = min(h, h + dy)
            x0_r = max(0, dx)
            x1_r = min(w, w + dx)
            y0_t = y0_r - dy
            y1_t = y1_r - dy
            x0_t = x0_r - dx
            x1_t = x1_r - dx

            sub_m = mask[y0_r:y1_r, x0_r:x1_r]
            diff = np.abs(
                ref_gray[y0_r:y1_r, x0_r:x1_r][sub_m]
                - tgt_gray[y0_t:y1_t, x0_t:x1_t][sub_m]
            )
            score = float(diff.mean())
            if score < fine_best:
                fine_best = score
                fdx_best, fdy_best = dx, dy

    return fdx_best, fdy_best


def shift_image_white(img: Image.Image, dx: int, dy: int) -> Image.Image:
    if dx == 0 and dy == 0:
        return img
    out = Image.new("RGB", img.size, (255, 255, 255))
    out.paste(img, (dx, dy))
    return out


def remove_exterior_bg(img_rgb: Image.Image, strip_floor_shadow: bool = False) -> Image.Image:
    """
    从画布四边洪泛移除纯白背景；
    若 strip_floor_shadow=True，在底部投影带（y >= 835）也一并沿深棕轮廓外侧清除浅灰地面投影，
    同时保证深棕手绘轮廓线与体内奶油白毛发 100% 完整无损，并做抗锯齿去白边净化。
    """
    arr = np.array(img_rgb.convert("RGBA"))
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)

    maxc = np.maximum(np.maximum(r, g), b)
    minc = np.minimum(np.minimum(r, g), b)
    chroma = maxc - minc
    lum = (r * 299 + g * 587 + b * 114) // 1000

    # 普通白底洪泛条件（停在深棕描边外侧）
    is_bg_cand = (r > 240) & (g > 240) & (b > 240)

    if strip_floor_shadow:
        # 底部地面投影：淡暖灰 (RGB 约 175..245，低饱和度)，深棕脚掌轮廓线 lum < 115 会牢牢阻挡洪泛！
        yy = np.arange(h)[:, None]
        in_shadow_band = yy >= 840
        is_shadow_cand = in_shadow_band & (lum > 165) & (chroma < 35)
        is_bg_cand = is_bg_cand | is_shadow_cand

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

    # 边缘平滑抗锯齿：对前景外圈 1px 的极浅白雾做轻微 alpha 柔化与颜色净化，消除深色背景下的白边毛刺
    fg_u8 = (~bg_mask).astype(np.uint8) * 255
    eroded = np.array(Image.fromarray(fg_u8).filter(ImageFilter.MinFilter(3))) > 128
    border_ring = (~bg_mask) & (~eroded)

    alpha = fg_u8.astype(np.float32)
    # 仅对外轮廓 1px 上极亮 (>225) 的纯白过渡像素做半透明柔化
    bright_border = border_ring & (lum > 225) & (chroma < 20)
    alpha[bright_border] = np.clip((255.0 - lum[bright_border]) * 6.5, 0.0, 210.0)

    # 轻度高斯平滑保持细腻水彩边缘
    alpha_img = Image.fromarray(alpha.astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(radius=0.6)
    )
    final_alpha = np.array(alpha_img)
    final_alpha[bg_mask] = 0
    arr[:, :, 3] = final_alpha
    return Image.fromarray(arr, "RGBA")


def make_checkerboard(w: int, h: int, tile: int = 16) -> Image.Image:
    ys, xs = np.indices((h, w))
    grid = ((xs // tile) + (ys // tile)) % 2
    c1 = np.array([218, 214, 206, 255], dtype=np.uint8)
    c2 = np.array([196, 192, 184, 255], dtype=np.uint8)
    arr = np.where(grid[:, :, None] == 0, c1, c2)
    return Image.fromarray(arr, "RGBA")


def main():
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    ref_img = Image.open(BASE_REF).convert("RGB").resize((1024, 1024), Image.LANCZOS)
    ref_gray = np.array(ref_img.convert("L"), dtype=np.float32)

    meta = {
        "canvasSize": [1024, 1024],
        "footPivot": [565, 912],
        "headPivot": [576, 488],
        "poses": {},
    }

    audit_tiles: list[tuple[str, Image.Image, Image.Image]] = []

    for item in POSES:
        src_path: Path = item["src"]
        if not src_path.exists():
            raise FileNotFoundError(f"Missing generated image: {src_path}")

        # 1. 归档到 assets/知伴动态立绘/
        shutil.copy2(src_path, ARCHIVE_DIR / item["archiveName"])

        # 2. 统一缩放到 1024x1024 并做像素对齐
        raw_img = Image.open(src_path).convert("RGB")
        if raw_img.size != (1024, 1024):
            raw_img = raw_img.resize((1024, 1024), Image.LANCZOS)

        tgt_gray = np.array(raw_img.convert("L"), dtype=np.float32)
        dx, dy = find_best_shift(ref_gray, tgt_gray, max_shift=18)
        aligned_rgb = shift_image_white(raw_img, dx, dy)

        # 3. 干净透明抠图
        clean_rgba = remove_exterior_bg(
            aligned_rgb, strip_floor_shadow=bool(item["stripFloorShadow"])
        )
        out_path = OUT_DIR / item["outFile"]
        clean_rgba.save(out_path, "PNG")

        # 计算前景 bbox
        alpha_arr = np.array(clean_rgba)[:, :, 3]
        ys, xs = np.where(alpha_arr > 20)
        bbox = [
            int(xs.min()),
            int(ys.min()),
            int(xs.max() - xs.min() + 1),
            int(ys.max() - ys.min() + 1),
        ]

        # 同步偏移特征点
        mouth = [item["mouthCenter"][0] + dx, item["mouthCenter"][1] + dy]
        wave_shoulder = (
            [item["waveShoulder"][0] + dx, item["waveShoulder"][1] + dy]
            if item["waveShoulder"]
            else None
        )
        teacup_rim = (
            [item["teacupRim"][0] + dx, item["teacupRim"][1] + dy]
            if item["teacupRim"]
            else None
        )

        meta["poses"][item["key"]] = {
            "file": f"/mascot/v7-poses/{item['outFile']}",
            "label": item["label"],
            "alignShift": [dx, dy],
            "bbox": bbox,
            "mouthCenter": mouth,
            "waveShoulder": wave_shoulder,
            "teacupRim": teacup_rim,
        }

        print(
            f"[{item['key']}] shift=({dx:+d}, {dy:+d}) bbox={bbox} -> {out_path.name}"
        )

        # 准备质检拼图：透明棋盘格预览 + 与 v7 基准图 50/50 叠印对齐图
        thumb_rgba = clean_rgba.resize((300, 300), Image.LANCZOS)
        checker = make_checkerboard(300, 300, 12)
        checker.alpha_composite(thumb_rgba)

        overlay = Image.blend(
            ref_img.resize((300, 300), Image.LANCZOS),
            aligned_rgb.resize((300, 300), Image.LANCZOS),
            0.5,
        ).convert("RGBA")
        audit_tiles.append((f"{item['label']} (dx={dx:+d},dy={dy:+d})", checker, overlay))

    with open(OUT_DIR / "poses_meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    # 拼装两行 5 列验收图（上行：透明底棋盘格；下行：与基准图 50% 叠印对齐检查）
    sheet_w = 5 * 320 + 20
    sheet_h = 2 * 350 + 50
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (248, 245, 238, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        ft = ImageFont.truetype(r"C:\Windows\Fonts\msyhbd.ttc", 16)
    except Exception:
        ft = ImageFont.load_default()

    draw.text(
        (20, 12),
        "知伴五套情绪动作：上行=透明RGBA棋盘格质检 ｜ 下行=与基准立绘50%叠印对齐质检",
        fill=(36, 43, 40, 255),
        font=ft,
    )

    for idx, (title, checker, overlay) in enumerate(audit_tiles):
        x = 20 + idx * 320
        draw.text((x, 48), title, fill=(46, 125, 111, 255), font=ft)
        sheet.paste(checker, (x, 76))
        sheet.paste(overlay, (x, 396))

    sheet.save(AUDIT_SHEET, "PNG")
    print(f"Saved audit sheet: {AUDIT_SHEET}")


if __name__ == "__main__":
    main()
