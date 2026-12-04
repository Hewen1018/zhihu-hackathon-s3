r"""
知伴 v7 破框二版精修脚本（零生图额度）：
1. ② 顶部半露眼趴边（top_perch_v2）：
   - 将原图脑袋整体压低藏进卡片顶边后，只露出青绿渔夫帽 + 双尖耳 + 亮晶晶大眼睛（刚好停在眼下/小鼻尖上方！）
   - 同时保留两只圆润前爪稳稳压在卡片顶边框前景，呈现超萌的“趴窗沿露半个脑袋看你”效果！
2. ① 左侧斜身半身探头（side_peek_v2）：
   - 彻底裁除原图过长的下半身、后腿与焦糖皮包，只保留「头+帽+橘色围巾+一小截斜出肩膀」
   - 整体以贴边点为轴自然向外斜倾约 24°，配两只扶在卡片左边框前景的小爪子，彻底摆脱“竖着蹭页面”感！
3. 生成实装验收对比图：artifacts/zhihan_stage_v2_audit.png
"""

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-stage")
AUDIT_IMG = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\zhihan_stage_v2_audit.png"
)

W, H = 1024, 1024


def build_top_perch_half_head(meta: dict):
    """把顶部趴边压低成「只露出帽+耳+亮晶晶双眼」+ 双爪稳稳搭在顶边框上！"""
    full = Image.open(OUT_DIR / "top_perch_full.png").convert("RGBA")
    front_paws = Image.open(OUT_DIR / "top_perch_front.png").convert("RGBA")
    ledge_y = 673  # 原图 top_perch_full.png 的精确水平线 Y

    # 在原图中：双眼底部大约在 y=418，小鼻子在 y=435，嘴巴在 y=462，围巾在 y=490..610
    # 把脑袋下移 sink_y = 228px，让 y=445（刚好露完亮晶晶大眼睛+半截小鼻尖，藏住嘴巴和围巾）贴齐卡片顶边 ledge_y=673！
    sink_y = 224
    shifted_head = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shifted_head.paste(full, (0, sink_y))

    # 严格裁剪在 ledge_y + 1 以上，确保下半张脸、围巾、躯干完全藏进卡片后面！
    h_arr = np.array(shifted_head)
    h_arr[ledge_y + 2 :, :, 3] = 0
    # 排除原来下方残余的两只爪子（已被下移到 ledge_y 以下自然裁掉）
    top_v2_back = Image.fromarray(h_arr, "RGBA")

    # 前景两只搭边小爪：清理掉左侧原围巾流苏（半露眼藏住围巾时，只留两只干净圆润的小爪搭在卡片顶边上！）
    p_arr = np.array(front_paws).copy()
    # 左侧围巾流苏在 x < 415，两只前爪在 x=422..745
    p_arr[:, :416, 3] = 0
    # 稍微向外微微拉开并向下落 16px，让两只圆润小爪稳稳压在卡片边框上，把亮晶晶半张脸完整让出来！
    left_paw = p_arr[:, :588].copy()
    right_paw = p_arr[:, 588:].copy()
    paws_canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    paws_canvas.paste(Image.fromarray(left_paw, "RGBA"), (-26, 16))
    paws_canvas.paste(Image.fromarray(right_paw, "RGBA"), (588 + 24, 16))

    top_v2_back.save(OUT_DIR / "top_perch_back.png", "PNG")
    paws_canvas.save(OUT_DIR / "top_perch_front.png", "PNG")
    return {"ledgeY": ledge_y, "sinkY": sink_y}


def build_side_peek_upper_angled(meta: dict):
    """彻底去掉下半身、后腿与小皮包，做成「约 24° 斜身只探出上半身+脑袋+搭边小爪」！"""
    full = Image.open(OUT_DIR / "side_peek_full.png").convert("RGBA")
    edge_x = 742  # 原图 side_peek_full.png 的精确竖直线 X

    arr = np.array(full).copy()
    # 1) 在未旋转原图中，先干净截掉下半身（y > 662 的后腿、屁股、皮包）
    yy, xx = np.indices((H, W))
    cut_y = 602 + (xx - 340) * (662 - 602) / max(1, (edge_x - 340))
    keep_upper = np.clip((cut_y - yy) / 8.0, 0.0, 1.0)
    rgb = arr[:, :, :3].astype(np.int32)
    is_brown_bag = ((rgb[:, :, 0] - rgb[:, :, 2]) > 30) & (yy > 590) & (xx > 495) & (xx <= edge_x + 4)
    lum = (rgb[:, :, 0] * 299 + rgb[:, :, 1] * 587 + rgb[:, :, 2] * 114) // 1000
    is_white_paw = (lum > 185) & (yy >= 565) & (yy <= 665) & (xx >= 565)
    erase_bag = is_brown_bag & (~is_white_paw)

    arr[:, :, 3] = np.clip(arr[:, :, 3].astype(np.float32) * keep_upper, 0, 255).astype(np.uint8)
    arr[erase_bag, 3] = 0
    is_orange_scarf = ((rgb[:, :, 0] - rgb[:, :, 2]) > 32) & (rgb[:, :, 0] > 125)
    erase_lower_torso = (xx < 595) & (yy > 575) & (~is_orange_scarf)
    arr[erase_lower_torso, 3] = 0

    upper_img = Image.fromarray(arr, "RGBA")

    # 2) 将这个清爽的上半身绕右侧贴边支点 (edge_x, 560) 逆时针斜倾 24°（头明显向左外侧斜探出来！）
    #    rotate(+24) 在 PIL 中为逆时针，刚好把头部向左外侧斜探出，身体向右下收进卡片背后！
    tilted = upper_img.rotate(
        22,
        resample=Image.BICUBIC,
        center=(edge_x, 580),
        translate=(24, 18),
    )

    t_arr = np.array(tilted)
    # 3) 精准按竖直卡片边界 edge_x 切分为后景斜探上半身 + 前景抓边小爪！
    #    检查旋转后两只抓边爪向右伸出的位置（稍微向右多让出 18px 给卡片边缘抓取）
    new_edge_x = edge_x - 10

    back_arr = t_arr.copy()
    back_arr[:, new_edge_x + 1 :, 3] = 0

    # 前景爪子：取贴边伸到卡片正面的小爪（x >= new_edge_x - 22，y in 385..695）
    # 只取靠近边线且属于白色爪子的区域（避免把帽檐误算成前景爪！）
    tr = t_arr[:, :, 0].astype(np.int32)
    tg = t_arr[:, :, 1].astype(np.int32)
    tb = t_arr[:, :, 2].astype(np.int32)
    is_teal_hat = (tg > tr + 5) & (tr < 175)
    paw_zone = (
        (yy >= 405)
        & (yy <= 695)
        & (xx >= new_edge_x - 22)
        & (~is_teal_hat)
    )
    paw_grad = np.clip((xx - (new_edge_x - 22)) / 20.0, 0.0, 1.0)
    paws_arr = t_arr.copy()
    paws_arr[:, :, 3] = np.where(
        paw_zone,
        np.clip(paws_arr[:, :, 3].astype(np.float32) * paw_grad, 0, 255),
        0,
    ).astype(np.uint8)

    Image.fromarray(back_arr, "RGBA").save(OUT_DIR / "side_peek_back.png", "PNG")
    Image.fromarray(paws_arr, "RGBA").save(OUT_DIR / "side_peek_paws.png", "PNG")

    ys, xs = np.where(t_arr[:, :, 3] > 20)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
    return {"edgeX": new_edge_x, "bbox": bbox}


def main():
    meta_path = OUT_DIR / "stage_meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    top_res = build_top_perch_half_head(meta)
    side_res = build_side_peek_upper_angled(meta)

    meta["top_perch"]["ledgeY"] = top_res["ledgeY"]
    meta["side_peek"]["edgeX"] = side_res["edgeX"]
    meta["side_peek"]["bbox"] = side_res["bbox"]
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")

    # 生成真实卡片贴合验收图
    sheet = Image.new("RGBA", (860, 440), (247, 245, 240, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        ft = ImageFont.truetype(r"C:\Windows\Fonts\msyhbd.ttc", 16)
        fs = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 13)
    except Exception:
        ft = fs = ImageFont.load_default()

    draw.text(
        (24, 14),
        "破框二版精修验收：左=只斜探上半身(零下半身) ｜ 右=顶边只露半个脑袋到眼睛",
        fill=(36, 43, 40, 255),
        font=ft,
    )

    # Panel 1: Angled Upper-Body Side Peek
    p1 = Image.new("RGBA", (390, 360), (244, 241, 234, 255))
    d1 = ImageDraw.Draw(p1)
    s1 = 230 / 1024.0
    card_left = 185
    fx1 = int(card_left - meta["side_peek"]["edgeX"] * s1)
    fy1 = 62
    p1.alpha_composite(Image.open(OUT_DIR / "side_peek_back.png").resize((230, 230), Image.LANCZOS), (fx1, fy1))
    d1.rounded_rectangle((card_left, 44, 372, 326), radius=20, fill=(255, 255, 255, 255), outline=(224, 218, 206, 255), width=2)
    d1.text((card_left + 18, 76), "这一趟，你想怎么玩？", fill=(36, 43, 40, 255), font=ft)
    d1.rounded_rectangle((card_left + 18, 114, 354, 146), radius=10, fill=(238, 247, 244, 255), outline=(46, 125, 111, 255), width=1)
    d1.text((card_left + 28, 123), "趁湖边人少，早点拍晨光", fill=(35, 100, 89, 255), font=fs)
    p1.alpha_composite(Image.open(OUT_DIR / "side_peek_paws.png").resize((230, 230), Image.LANCZOS), (fx1, fy1))
    sheet.paste(p1, (24, 58))

    # Panel 2: Half-Head Eyes-Only Top Perch
    p2 = Image.new("RGBA", (390, 360), (244, 241, 234, 255))
    d2 = ImageDraw.Draw(p2)
    s2 = 220 / 1024.0
    card_top = 158
    fx2 = 85
    fy2 = int(card_top - meta["top_perch"]["ledgeY"] * s2)
    p2.alpha_composite(Image.open(OUT_DIR / "top_perch_back.png").resize((220, 220), Image.LANCZOS), (fx2, fy2))
    d2.rounded_rectangle((24, card_top, 366, 336), radius=22, fill=(255, 255, 255, 255), outline=(224, 218, 206, 255), width=2)
    d2.text((44, card_top + 34), "知伴 · SyncTrip", fill=(36, 43, 40, 255), font=ft)
    d2.text((44, card_top + 66), "只露出到眼睛的半个脑袋 + 双爪搭边！", fill=(92, 102, 98, 255), font=fs)
    p2.alpha_composite(Image.open(OUT_DIR / "top_perch_front.png").resize((220, 220), Image.LANCZOS), (fx2, fy2))
    sheet.paste(p2, (440, 58))

    sheet.save(AUDIT_IMG, "PNG")
    print("Saved v2 audit sheet:", AUDIT_IMG)


if __name__ == "__main__":
    main()
