r"""
知伴 v7 破框形态（① 左侧探头 / ② 顶部扒边 / ⑥ 拉绳空降）抠图、去参考线、前后遮挡分层与验收脚本。

输出：
  1. 归档原图：D:\zhihu-hackathon-s3\assets\知伴破框立绘\
  2. 透明分层 PNG 与元数据：D:\zhihu-hackathon-s3\app\public\mascot\v7-stage\
     - side_peek_back.png（卡片左侧后景：探出的头+帽+半身，精确止于 edgeX）
     - side_peek_paws.png（卡片前景：两只搭在卡片左边框上的小爪子）
     - top_perch_back.png（卡片顶部后景：帽+头+围巾，精确止于 ledgeY）
     - top_perch_front.png（卡片前景：搭在卡片顶边上的双爪与流苏尖）
     - rope_drop.png（抓复古挂绳空降全身透明图 + 精确绳顶 X 锚点 ropeTopX）
     - stage_meta.json
  3. 模拟实装验收图：artifacts/zhihan_stage_poses_audit.png
"""

import json
import shutil
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ART_DIR = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196"
)
ARCHIVE_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴破框立绘")
OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-stage")
AUDIT_IMG = ART_DIR / "zhihan_stage_poses_audit.png"

SRC_SIDE = ART_DIR / "fox_left_side_edge_peek_1796306915747.jpg"
SRC_TOP = ART_DIR / "zhiban_top_edge_perch_1796306908753.jpg"
SRC_ROPE = ART_DIR / "zhiban_rope_drop_in_1796306913225.jpg"

W, H = 1024, 1024


def flood_remove_white(img_rgb: Image.Image) -> Image.Image:
    """从画布四边洪泛移除纯白背景，保留完整手绘深棕描边与雪白毛发。"""
    arr = np.array(img_rgb.convert("RGBA"))
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    lum = (r * 299 + g * 587 + b * 114) // 1000
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    is_bg = (r > 238) & (g > 238) & (b > 238)
    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)
    q = deque()

    for sx in range(w):
        for sy in (0, h - 1):
            if is_bg[sy, sx] and not visited[sy, sx]:
                visited[sy, sx] = True
                q.append((sx, sy))
    for sy in range(h):
        for sx in (0, w - 1):
            if is_bg[sy, sx] and not visited[sy, sx]:
                visited[sy, sx] = True
                q.append((sx, sy))

    while q:
        x, y = q.popleft()
        bg_mask[y, x] = True
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny, nx]:
                if is_bg[ny, nx]:
                    visited[ny, nx] = True
                    q.append((nx, ny))

    fg_u8 = (~bg_mask).astype(np.uint8) * 255
    eroded = np.array(Image.fromarray(fg_u8).filter(ImageFilter.MinFilter(3))) > 128
    border = (~bg_mask) & (~eroded)

    alpha = fg_u8.astype(np.float32)
    bright_border = border & (lum > 224) & (chroma < 22)
    alpha[bright_border] = np.clip((255.0 - lum[bright_border]) * 6.5, 0.0, 210.0)
    alpha_img = Image.fromarray(alpha.astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(radius=0.55)
    )
    final_a = np.array(alpha_img)
    final_a[bg_mask] = 0
    arr[:, :, 3] = final_a
    return Image.fromarray(arr, "RGBA")


def poly_mask(points: list[tuple[int, int]], feather: float = 1.0) -> np.ndarray:
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    if feather > 0:
        m = m.filter(ImageFilter.GaussianBlur(radius=feather))
    return np.array(m, dtype=np.float32) / 255.0


def process_side_peek():
    raw = Image.open(SRC_SIDE).convert("RGB").resize((W, H), Image.LANCZOS)
    arr = np.array(raw).copy()

    # 自动精测原画右侧竖直辅助参考线的 X 坐标（扫描顶部 y=5..90 的深色竖线）
    top_band = arr[5:95, 650:820].mean(axis=2)
    col_means = top_band.mean(axis=0)
    edge_x = 650 + int(np.argmin(col_means))
    print(f"[side_peek] detected vertical border line at edge_x={edge_x}")

    # 清除超出角色上下范围的多余竖直细黑线（y < 145 或 y > 902）
    arr[:145, edge_x - 8 : edge_x + 9] = 255
    arr[900:, edge_x - 8 : edge_x + 9] = 255

    clean = flood_remove_white(Image.fromarray(arr))
    c_arr = np.array(clean)

    # 拆分为两层实现真实卡片前后遮挡：
    # 1) paws_front: 压在卡片左边框前景上的两只小爪子（上爪 y~420..532, 下爪 y~570..675）
    upper_paw = poly_mask(
        [(edge_x - 45, 422), (edge_x + 55, 422), (edge_x + 55, 535), (edge_x - 45, 535)],
        feather=1.2,
    )
    lower_paw = poly_mask(
        [(edge_x - 62, 568), (edge_x + 58, 568), (edge_x + 58, 678), (edge_x - 62, 678)],
        feather=1.2,
    )
    # 爪子只取延伸到 edge_x 附近及右侧的抓取部分，自然过渡
    xx = np.arange(W)[None, :]
    paw_x_grad = np.clip((xx - (edge_x - 28)) / 24.0, 0.0, 1.0)
    m_paws = np.clip(upper_paw + lower_paw, 0, 1) * paw_x_grad

    paws_arr = c_arr.copy()
    paws_arr[:, :, 3] = np.clip(paws_arr[:, :, 3].astype(np.float32) * m_paws, 0, 255).astype(np.uint8)

    # 2) back: 藏在卡片后面的探头部分（严格裁剪在 edge_x + 1 左侧，绝不溢出卡片正面！）
    back_arr = c_arr.copy()
    back_arr[:, edge_x + 1 :, 3] = 0
    # 顺带把紧贴 edge_x 边缘那 3px 残余灰线压轻，让卡片白边框成为自然边界
    back_arr[:, edge_x - 2 : edge_x + 1, 3] = (
        back_arr[:, edge_x - 2 : edge_x + 1, 3].astype(np.float32) * 0.45
    ).astype(np.uint8)

    # 同时保存整张无辅助线的透明合并版 + 分层版
    clean.save(OUT_DIR / "side_peek_full.png", "PNG")
    Image.fromarray(back_arr, "RGBA").save(OUT_DIR / "side_peek_back.png", "PNG")
    Image.fromarray(paws_arr, "RGBA").save(OUT_DIR / "side_peek_paws.png", "PNG")

    ys, xs = np.where(c_arr[:, :, 3] > 20)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
    return {"edgeX": edge_x, "bbox": bbox}


def process_top_perch():
    raw = Image.open(SRC_TOP).convert("RGB").resize((W, H), Image.LANCZOS)
    arr = np.array(raw).copy()

    # 自动精测原画左右两端水平辅助线的 Y 坐标（扫描左侧 x=230..320, y=600..720）
    left_band = arr[600:720, 230:320].mean(axis=2)
    row_means = left_band.mean(axis=1)
    ledge_y = 600 + int(np.argmin(row_means))
    print(f"[top_perch] detected horizontal ledge line at ledge_y={ledge_y}")

    # 清除左右延伸出去的多余水平黑线（左侧 x < 332，右侧 x > 744）
    arr[ledge_y - 8 : ledge_y + 9, :332] = 255
    arr[ledge_y - 8 : ledge_y + 9, 742:] = 255
    # 顺手清除流苏与左爪之间极短的一小段悬空横线（x=408..434）
    arr[ledge_y - 5 : ledge_y + 6, 408:434] = 255

    clean = flood_remove_white(Image.fromarray(arr))
    c_arr = np.array(clean)

    # 拆分为两层实现真实卡片顶边前后遮挡：
    # 1) back: 藏在卡片顶边后上方的脑袋、渔夫帽、围巾（严格裁剪在 ledge_y + 1 以上）
    back_arr = c_arr.copy()
    back_arr[ledge_y + 2 :, :, 3] = 0

    # 2) front: 搭在卡片顶边前景的两只毛茸茸小爪 + 垂落流苏尖（y >= ledge_y - 36 的前景爪部）
    yy = np.arange(H)[:, None]
    front_grad = np.clip((yy - (ledge_y - 38)) / 26.0, 0.0, 1.0)
    front_arr = c_arr.copy()
    front_arr[:, :, 3] = np.clip(front_arr[:, :, 3].astype(np.float32) * front_grad, 0, 255).astype(np.uint8)

    clean.save(OUT_DIR / "top_perch_full.png", "PNG")
    Image.fromarray(back_arr, "RGBA").save(OUT_DIR / "top_perch_back.png", "PNG")
    Image.fromarray(front_arr, "RGBA").save(OUT_DIR / "top_perch_front.png", "PNG")

    ys, xs = np.where(c_arr[:, :, 3] > 20)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
    return {"ledgeY": ledge_y, "bbox": bbox}


def process_rope_drop():
    raw = Image.open(SRC_ROPE).convert("RGB").resize((W, H), Image.LANCZOS)
    clean = flood_remove_white(raw)
    c_arr = np.array(clean)

    # 精测顶部 y=0..25 处麻绳中心 X 坐标，方便前端无缝向上延伸绳子到浏览器顶边！
    top_strip = c_arr[0:25, :, 3]
    xs_rope = np.where(top_strip > 120)[1]
    rope_top_x = int(np.median(xs_rope)) if len(xs_rope) > 0 else 784
    print(f"[rope_drop] detected rope top center X={rope_top_x}")

    clean.save(OUT_DIR / "rope_drop.png", "PNG")

    ys, xs = np.where(c_arr[:, :, 3] > 20)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
    return {"ropeTopX": rope_top_x, "bbox": bbox}


def build_audit_sheet(meta: dict):
    """生成模拟真实白色网页卡片实装的 3 合 1 视觉验收图！"""
    sheet = Image.new("RGBA", (1260, 480), (247, 245, 240, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        ft = ImageFont.truetype(r"C:\Windows\Fonts\msyhbd.ttc", 16)
        fs = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 13)
    except Exception:
        ft = fs = ImageFont.load_default()

    draw.text(
        (24, 14),
        "「知伴」破框三态真实前后遮挡验收（已清除原图辅助黑线，验证卡片精准贴合与爪子压边立体感）",
        fill=(36, 43, 40, 255),
        font=ft,
    )

    # Panel 1: Side Peek on simulated white card
    p1 = Image.new("RGBA", (380, 390), (244, 241, 234, 255))
    d1 = ImageDraw.Draw(p1)
    scale1 = 220 / 1024.0
    card_left = 175
    fox_x = int(card_left - meta["side_peek"]["edgeX"] * scale1)
    fox_y = 82
    sp_back = Image.open(OUT_DIR / "side_peek_back.png").resize((220, 220), Image.LANCZOS)
    sp_paws = Image.open(OUT_DIR / "side_peek_paws.png").resize((220, 220), Image.LANCZOS)
    p1.alpha_composite(sp_back, (fox_x, fox_y))
    # Draw white card ON TOP of back layer!
    d1.rounded_rectangle((card_left, 56, 360, 336), radius=20, fill=(255, 255, 255, 255), outline=(224, 218, 206, 255), width=2)
    d1.text((card_left + 18, 84), "这一趟，你想怎么玩？", fill=(36, 43, 40, 255), font=ft)
    d1.rounded_rectangle((card_left + 18, 120, 342, 152), radius=10, fill=(238, 247, 244, 255), outline=(46, 125, 111, 255), width=1)
    d1.text((card_left + 28, 129), "趁湖边人少，早点拍晨光", fill=(35, 100, 89, 255), font=fs)
    d1.rounded_rectangle((card_left + 18, 166, 342, 198), radius=10, fill=(250, 248, 244, 255), outline=(229, 223, 211, 255), width=1)
    d1.text((card_left + 28, 175), "睡到自然醒，出门吃面", fill=(92, 102, 98, 255), font=fs)
    # Draw paws IN FRONT OF white card!
    p1.alpha_composite(sp_paws, (fox_x, fox_y))
    draw.text((24, 52), "① 卡片左侧·小心探头（双爪压前景）", fill=(46, 125, 111, 255), font=ft)
    sheet.paste(p1, (24, 78))

    # Panel 2: Top Perch on simulated white card
    p2 = Image.new("RGBA", (380, 390), (244, 241, 234, 255))
    d2 = ImageDraw.Draw(p2)
    scale2 = 210 / 1024.0
    card_top = 176
    fox2_x = 85
    fox2_y = int(card_top - meta["top_perch"]["ledgeY"] * scale2)
    tp_back = Image.open(OUT_DIR / "top_perch_back.png").resize((210, 210), Image.LANCZOS)
    tp_front = Image.open(OUT_DIR / "top_perch_front.png").resize((210, 210), Image.LANCZOS)
    p2.alpha_composite(tp_back, (fox2_x, fox2_y))
    d2.rounded_rectangle((28, card_top, 352, 356), radius=22, fill=(255, 255, 255, 255), outline=(224, 218, 206, 255), width=2)
    d2.text((48, card_top + 32), "方案 A · 上午分头自由，中午合体", fill=(36, 43, 40, 255), font=ft)
    d2.text((48, card_top + 64), "想早起拍照的先出发，睡懒觉的休整好汇合", fill=(92, 102, 98, 255), font=fs)
    p2.alpha_composite(tp_front, (fox2_x, fox2_y))
    draw.text((436, 52), "② 卡片顶部·双臂扒边俯看（爪+流苏压顶边）", fill=(46, 125, 111, 255), font=ft)
    sheet.paste(p2, (436, 78))

    # Panel 3: Rope Drop-In from top edge
    p3 = Image.new("RGBA", (380, 390), (244, 241, 234, 255))
    d3 = ImageDraw.Draw(p3)
    scale3 = 230 / 1024.0
    rx_canvas = 75 + int(meta["rope_drop"]["ropeTopX"] * scale3)
    d3.line([(rx_canvas, 0), (rx_canvas, 98)], fill=(122, 86, 54, 255), width=4)
    rd = Image.open(OUT_DIR / "rope_drop.png").resize((230, 230), Image.LANCZOS)
    p3.alpha_composite(rd, (75, 92))
    draw.text((848, 52), "⑥ 页面顶部·抓罗盘绳空降（绳顶无缝续接）", fill=(46, 125, 111, 255), font=ft)
    sheet.paste(p3, (848, 78))

    sheet.save(AUDIT_IMG, "PNG")
    print("Saved stage audit sheet:", AUDIT_IMG)


def main():
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    shutil.copy2(SRC_SIDE, ARCHIVE_DIR / "01_左侧探头.jpg")
    shutil.copy2(SRC_TOP, ARCHIVE_DIR / "02_顶部扒边.jpg")
    shutil.copy2(SRC_ROPE, ARCHIVE_DIR / "06_拉绳空降.jpg")

    meta = {
        "canvasSize": [W, H],
        "side_peek": process_side_peek(),
        "top_perch": process_top_perch(),
        "rope_drop": process_rope_drop(),
    }

    with open(OUT_DIR / "stage_meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    build_audit_sheet(meta)


if __name__ == "__main__":
    main()
