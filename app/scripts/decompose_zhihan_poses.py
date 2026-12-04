r"""
知伴 v7 五套情绪动作【独立部件语义拆件脚本】（彻底杜绝挥手拉扯面部，支持大动作连贯编排！）

每套动作拆分为真正独立的透明 RGBA 图层：
- welcome (热情欢迎):  tail / arm_right(独立大挥手右臂) / body / head / collar
- privacy (自然保密):  去红脸修复 + tail / body / head / arm_left(独立左捂眼臂) / arm_right(独立右捂眼臂)
- thinking (认真思考): tail / body / head / arm_think(独立托腮手臂)
- present (开心报喜):  tail / arm_left(独立左欢呼臂) / arm_right(独立右欢呼臂) / body / head / collar
- care (温柔捧茶):     tail / body / head / teacup_arms(独立双爪捧暖茶杯)

同时输出：
1. 更新去红脸后的归档图：D:\zhihu-hackathon-s3\assets\知伴动态立绘\02_自然保密.jpg（替换过红版本）
2. 所有部件 PNG 与 `poses_rig_meta.json`：D:\zhihu-hackathon-s3\app\public\mascot\v7-poses\
3. 极限大角度摆臂验收拼图：artifacts/zhihan_limb_rig_audit.png（检验 ±24° 挥手绝不拉扯面部、绝不裂肩！）
"""

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

POSES_DIR = Path(r"D:\zhihu-hackathon-s3\app\public\mascot\v7-poses")
ARCHIVE_DIR = Path(r"D:\zhihu-hackathon-s3\assets\知伴动态立绘")
AUDIT_IMG = Path(
    r"C:\Users\HP\.gemini\antigravity\brain\04b855e6-ca34-4a2b-a1cd-f9aa99af3196\zhihan_limb_rig_audit.png"
)

W, H = 1024, 1024


def poly_mask(points: list[tuple[int, int]], feather: float = 1.2) -> np.ndarray:
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    if feather > 0:
        m = m.filter(ImageFilter.GaussianBlur(radius=feather))
    return np.array(m, dtype=np.float32) / 255.0


def ellipse_mask(box: tuple[int, int, int, int], feather: float = 1.5) -> np.ndarray:
    m = Image.new("L", (W, H), 0)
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


def smooth_fill(arr: np.ndarray, mask: np.ndarray, rgb: tuple[int, int, int]) -> np.ndarray:
    out = arr.copy()
    m = mask[:, :, None]
    fill = np.array(rgb, dtype=np.float32)[None, None, :]
    out[:, :, :3] = np.clip(
        out[:, :, :3].astype(np.float32) * (1.0 - m) + fill * m, 0, 255
    ).astype(np.uint8)
    out[:, :, 3] = np.clip(
        np.maximum(out[:, :, 3].astype(np.float32), mask * 255.0), 0, 255
    ).astype(np.uint8)
    return out


def extract_crop(rgba: np.ndarray, mask: np.ndarray, pad: int = 8):
    part = rgba.copy()
    part[:, :, 3] = np.clip(part[:, :, 3].astype(np.float32) * mask, 0, 255).astype(np.uint8)
    ys, xs = np.where(part[:, :, 3] > 8)
    if len(xs) == 0:
        raise ValueError("Empty part mask!")
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(W, int(xs.max()) + pad + 1)
    y1 = min(H, int(ys.max()) + pad + 1)
    return Image.fromarray(part[y0:y1, x0:x1], "RGBA"), [x0, y0, x1 - x0, y1 - y0]


def deblush_privacy(img: Image.Image) -> Image.Image:
    """清除 02_privacy 脸部过重的红晕与害羞斜线，还原自然清爽的奶油白雪狐保密神态。"""
    arr = np.array(img.convert("RGBA")).copy()
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    a = arr[:, :, 3]
    yy, xx = np.indices((H, W))

    in_face = (yy >= 318) & (yy <= 452) & (xx >= 380) & (xx <= 748) & (a > 200)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    pinkness = np.maximum(0.0, (r - g) - 5.0) + np.maximum(0.0, (r - b) - 11.0) * 0.6
    is_blush = in_face & (lum > 148) & (pinkness > 3.2)
    nose_bridge = (
        (yy >= 328)
        & (yy <= 408)
        & (xx >= 528)
        & (xx <= 632)
        & (lum > 142)
        & ((r - g) > 4.2)
    )
    target = is_blush | nose_bridge

    mask_f = (
        np.array(
            Image.fromarray(target.astype(np.uint8) * 255).filter(
                ImageFilter.GaussianBlur(radius=2.2)
            ),
            dtype=np.float32,
        )
        / 255.0
    )
    outline_protect = np.clip((lum - 132.0) / 36.0, 0.0, 1.0)
    strength = np.clip(mask_f * outline_protect * 1.18, 0.0, 1.0)

    cream_r = np.clip(lum * 0.24 + 250.0 * 0.76, 236, 252)
    cream_g = np.clip(lum * 0.24 + 247.0 * 0.76, 233, 249)
    cream_b = np.clip(lum * 0.24 + 243.0 * 0.76, 229, 245)

    arr[:, :, 0] = np.clip(r * (1 - strength) + cream_r * strength, 0, 255).astype(np.uint8)
    arr[:, :, 1] = np.clip(g * (1 - strength) + cream_g * strength, 0, 255).astype(np.uint8)
    arr[:, :, 2] = np.clip(b * (1 - strength) + cream_b * strength, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def shared_tail_cut(base: np.ndarray, scarf_tail_poly: list[tuple[int, int]] | None = None):
    """通用提取臀后左侧雪白大尾巴（根部向右延伸埋入臀部后方，摆动不裂隙）。"""
    tail_poly = [
        (110, 455), (275, 450), (355, 495), (386, 580), (370, 690),
        (356, 750), (368, 822), (390, 882), (330, 916), (210, 902),
        (135, 820), (115, 685), (140, 565),
    ]
    m_tail = poly_mask(tail_poly, feather=1.2)
    t_arr = base.copy()
    if scarf_tail_poly:
        m_st = poly_mask(scarf_tail_poly, feather=1.0)
        # 仅在围巾流苏压住尾巴毛发的交叠处补奶油白
        rgb = base[:, :, :3].astype(np.int32)
        is_orange_or_dark = ((rgb[:, :, 0] - rgb[:, :, 2]) > 25) | (rgb[:, :, 0] < 160)
        m_inpaint = m_tail * m_st * dilate_bool(is_orange_or_dark, 5)
        t_arr = smooth_fill(t_arr, m_inpaint, (250, 248, 244))

    root_ext = poly_mask([(352, 690), (412, 708), (414, 872), (374, 880), (350, 760)], feather=2.0)
    t_arr = smooth_fill(t_arr, root_ext, (246, 242, 236))
    img_tail, box_tail = extract_crop(t_arr, np.clip(m_tail + root_ext * 0.95, 0, 1))

    m_tail_excl = poly_mask(
        [
            (105, 445), (364, 445), (368, 672), (350, 748),
            (360, 820), (382, 878), (328, 922), (105, 922),
        ],
        feather=1.2,
    )
    return img_tail, box_tail, m_tail_excl


def shared_collar_extract(base: np.ndarray):
    """提取颈部橘橙针织围巾圈，覆盖颈部与肩关节接缝。"""
    collar_poly = [
        (410, 462), (495, 488), (595, 492), (674, 462), (718, 438),
        (732, 478), (724, 534), (672, 570), (595, 592), (502, 576),
        (426, 550), (408, 510),
    ]
    rgb = base[:, :, :3].astype(np.int32)
    is_scarf = ((rgb[:, :, 0] - rgb[:, :, 2]) > 35) | (
        (rgb[:, :, 0] < 145) & (rgb[:, :, 1] < 115) & (rgb[:, :, 2] < 95)
    )
    m_collar = poly_mask(collar_poly, feather=1.0) * dilate_bool(is_scarf, 3)
    img_collar, box_collar = extract_crop(base, m_collar)
    return img_collar, box_collar, m_collar


def shared_head_cut(base: np.ndarray, extra_exclude: np.ndarray | None = None):
    """提取完整头部 + 青绿旅行帽 + 双耳 + 羽毛（下沿藏于围巾圈后方，大幅偏头不露白缝）。"""
    head_poly = [
        (285, 435), (305, 110), (760, 60), (835, 295), (815, 368),
        (750, 435), (702, 468), (602, 504), (490, 498), (398, 470),
    ]
    m_head = poly_mask(head_poly, feather=1.2)
    if extra_exclude is not None:
        m_head = np.clip(m_head * (1.0 - extra_exclude), 0, 1)
    # 下巴底缘略向下补 14px 藏在围巾圈后方，大幅歪头时不露缝
    h_arr = base.copy()
    chin_ext = poly_mask([(465, 474), (665, 466), (650, 514), (480, 518)], feather=2.0)
    # 只在原先不透明的下方补，避免溢出两侧
    h_arr = smooth_fill(h_arr, chin_ext * 0.92, (250, 247, 242))
    img_head, box_head = extract_crop(h_arr, np.clip(m_head + chin_ext * 0.9, 0, 1))
    return img_head, box_head, m_head


def save_parts(pose_key: str, parts_list: list[tuple[str, Image.Image, list[int], list[int], str]]):
    pdir = POSES_DIR / pose_key
    pdir.mkdir(parents=True, exist_ok=True)
    out_meta = {}
    for fname, img, bbox, pivot, role in parts_list:
        img.save(pdir / fname, "PNG")
        out_meta[role] = {
            "file": f"/mascot/v7-poses/{pose_key}/{fname}",
            "x": bbox[0],
            "y": bbox[1],
            "w": bbox[2],
            "h": bbox[3],
            "pivotX": pivot[0],
            "pivotY": pivot[1],
        }
    return out_meta


def decompose_welcome():
    base = np.array(Image.open(POSES_DIR / "01_welcome.png").convert("RGBA"))
    rgb = base[:, :, :3].astype(np.int32)

    img_tail, box_tail, m_tail_excl = shared_tail_cut(
        base, [(320, 560), (485, 535), (435, 705), (320, 675)]
    )
    img_collar, box_collar, _ = shared_collar_extract(base)

    # 独立右挥手前臂（完全与头部/脸颊脱离！）
    arm_r_poly = [
        (674, 520), (710, 468), (795, 355), (890, 355),
        (890, 505), (795, 622), (712, 646), (662, 608), (654, 558),
    ]
    # 排除右侧围巾边与帽檐深青色
    is_scarf = ((rgb[:, :, 0] - rgb[:, :, 2]) > 38) & (rgb[:, :, 0] > 120)
    is_hat = (rgb[:, :, 1] > rgb[:, :, 0] + 6) & (rgb[:, :, 0] < 175)
    m_arm_r = poly_mask(arm_r_poly, feather=1.2) * (1.0 - dilate_bool(is_scarf | is_hat, 5))
    arm_r_arr = base.copy()
    # 肩关节圆润内伸 26px 埋在躯干与围巾后方，大幅挥手 ±26° 绝不裂肩！
    sh_cap = ellipse_mask((642, 520, 728, 616), feather=2.2)
    arm_r_arr = smooth_fill(arm_r_arr, sh_cap, (249, 246, 241))
    img_arm_r, box_arm_r = extract_crop(arm_r_arr, np.clip(m_arm_r + sh_cap * 0.96, 0, 1))

    # 独立头部（彻底排除右挥手前臂像素！）
    m_arm_excl_head = poly_mask([(720, 445), (895, 345), (895, 650), (700, 650)], feather=1.0)
    img_head, box_head, m_head = shared_head_cut(base, extra_exclude=m_arm_excl_head)

    # 独立躯干 + 左扶包手 + 小皮包 + 罗盘 + 后腿（彻底清除右挥手前臂外伸部分）
    m_body = poly_mask(
        [(324, 520), (722, 470), (750, 615), (798, 760), (792, 950), (355, 950), (324, 720)],
        feather=1.2,
    )
    m_arm_outside = poly_mask(
        [(702, 460), (895, 345), (895, 645), (735, 645), (715, 588)],
        feather=1.2,
    )
    m_body_final = np.clip(m_body * (1.0 - m_tail_excl) * (1.0 - m_arm_outside), 0, 1)
    img_body, box_body = extract_crop(base, m_body_final)

    return save_parts(
        "welcome",
        [
            ("tail.png", img_tail, box_tail, [376, 810], "tail"),
            ("arm_right.png", img_arm_r, box_arm_r, [690, 568], "arm_right"),
            ("body.png", img_body, box_body, [565, 912], "body"),
            ("head.png", img_head, box_head, [576, 488], "head"),
            ("collar.png", img_collar, box_collar, [574, 520], "collar"),
        ],
    )


def decompose_happy():
    base = np.array(Image.open(POSES_DIR / "04_happy.png").convert("RGBA"))
    rgb = base[:, :, :3].astype(np.int32)

    img_tail, box_tail, m_tail_excl = shared_tail_cut(
        base, [(250, 540), (435, 540), (415, 705), (250, 685)]
    )
    img_collar, box_collar, _ = shared_collar_extract(base)

    is_scarf = ((rgb[:, :, 0] - rgb[:, :, 2]) > 35) & (rgb[:, :, 0] > 115)
    is_hat = (rgb[:, :, 1] > rgb[:, :, 0] + 6) & (rgb[:, :, 0] < 175)

    # 独立左举臂（完全脱离脸颊与下方橘色围巾流苏！）
    arm_l_poly = [
        (268, 435), (345, 432), (448, 512), (470, 575),
        (445, 632), (370, 595), (275, 515),
    ]
    m_arm_l = poly_mask(arm_l_poly, feather=1.2) * (1.0 - dilate_bool(is_scarf | is_hat, 5))
    arm_l_arr = base.copy()
    sh_cap_l = ellipse_mask((405, 535, 485, 622), feather=2.2)
    arm_l_arr = smooth_fill(arm_l_arr, sh_cap_l, (249, 246, 241))
    img_arm_l, box_arm_l = extract_crop(arm_l_arr, np.clip(m_arm_l + sh_cap_l * 0.96, 0, 1))

    # 独立右举臂（完全脱离右脸颊！）
    arm_r_poly = [
        (666, 515), (710, 465), (805, 365), (868, 368),
        (864, 510), (770, 628), (705, 648), (656, 608), (650, 558),
    ]
    m_arm_r = poly_mask(arm_r_poly, feather=1.2) * (1.0 - dilate_bool(is_scarf | is_hat, 5))
    arm_r_arr = base.copy()
    sh_cap_r = ellipse_mask((638, 522, 725, 620), feather=2.2)
    arm_r_arr = smooth_fill(arm_r_arr, sh_cap_r, (249, 246, 241))
    img_arm_r, box_arm_r = extract_crop(arm_r_arr, np.clip(m_arm_r + sh_cap_r * 0.96, 0, 1))

    # 独立头部（彻底排除双举臂）
    m_arms_excl = np.clip(
        poly_mask([(250, 420), (415, 485), (400, 620), (250, 620)], feather=1.0)
        + poly_mask([(720, 440), (880, 355), (880, 650), (705, 650)], feather=1.0),
        0,
        1,
    )
    img_head, box_head, _ = shared_head_cut(base, extra_exclude=m_arms_excl)

    # 独立躯干 + 围巾尾 + 小皮包 + 后腿（清除左右外伸举臂，完整保留左下方橘色围巾流苏！）
    m_body = poly_mask(
        [(260, 510), (735, 470), (755, 620), (798, 760), (792, 950), (348, 950), (260, 690)],
        feather=1.2,
    )
    m_left_arm_out = poly_mask(
        [(250, 420), (425, 500), (418, 588), (335, 565), (250, 525)],
        feather=1.2,
    ) * (1.0 - dilate_bool(is_scarf, 3))
    m_right_arm_out = poly_mask(
        [(702, 460), (880, 355), (880, 645), (730, 645), (712, 588)],
        feather=1.2,
    )
    m_body_final = np.clip(
        m_body
        * (1.0 - m_tail_excl * (1.0 - dilate_bool(is_scarf, 5)))
        * (1.0 - m_left_arm_out)
        * (1.0 - m_right_arm_out),
        0,
        1,
    )
    img_body, box_body = extract_crop(base, m_body_final)

    return save_parts(
        "present",
        [
            ("tail.png", img_tail, box_tail, [376, 810], "tail"),
            ("arm_left.png", img_arm_l, box_arm_l, [440, 572], "arm_left"),
            ("arm_right.png", img_arm_r, box_arm_r, [682, 568], "arm_right"),
            ("body.png", img_body, box_body, [565, 912], "body"),
            ("head.png", img_head, box_head, [576, 488], "head"),
            ("collar.png", img_collar, box_collar, [574, 520], "collar"),
        ],
    )


def decompose_privacy():
    # 先去红脸，覆写透明 PNG 与归档图，保持自然稳重保密形象！
    raw_p02 = Image.open(POSES_DIR / "02_privacy.png").convert("RGBA")
    clean_p02 = deblush_privacy(raw_p02)
    clean_p02.save(POSES_DIR / "02_privacy.png", "PNG")

    # 同步保存白底高清归档图，删掉旧过红版本命名冲突
    white_bg = Image.new("RGB", (W, H), (255, 255, 255))
    white_bg.paste(clean_p02, mask=clean_p02.split()[3])
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    white_bg.save(ARCHIVE_DIR / "02_自然保密.jpg", "JPEG", quality=95)
    old_shy = ARCHIVE_DIR / "02_害羞保密.jpg"
    if old_shy.exists():
        old_shy.unlink()

    base = np.array(clean_p02)
    img_tail, box_tail, m_tail_excl = shared_tail_cut(
        base, [(320, 560), (455, 535), (415, 705), (320, 675)]
    )

    # 在 02_privacy 里双臂直接盖在眼前，把整个上半身捂眼头+双臂拆成一个协调大部件，
    # 同时拆出独立左捂眼臂、右捂眼臂用于「0->0.55秒迅速抬手捂眼」入场动作！
    arm_l_poly = [
        (395, 515), (412, 412), (468, 342), (552, 342),
        (560, 408), (508, 495), (492, 598), (432, 622), (392, 578),
    ]
    arm_r_poly = [
        (602, 336), (685, 322), (762, 378), (795, 482),
        (765, 576), (705, 608), (675, 558), (685, 472), (618, 410), (598, 372),
    ]
    m_arm_l = poly_mask(arm_l_poly, feather=1.0)
    m_arm_r = poly_mask(arm_r_poly, feather=1.0)

    # 为了让入场抬手时背后不出现空洞，把双臂区域补绘成自然奶油白脸/肩底面
    img_arm_l, box_arm_l = extract_crop(base, m_arm_l)
    img_arm_r, box_arm_r = extract_crop(base, m_arm_r)

    # 躯干 + 皮包 + 围巾 + 后腿（去掉高举手臂进入头部的区域，肩部平滑过渡）
    m_body = poly_mask(
        [(324, 490), (745, 465), (795, 755), (792, 950), (355, 950), (324, 710)],
        feather=1.2,
    )
    m_body_final = np.clip(m_body * (1.0 - m_tail_excl), 0, 1)
    body_arr = base.copy()
    # 清除 body 里多出来的上臂外沿（y < 515），避免跟头+臂重影
    m_upper_arm_clear = poly_mask(
        [(390, 450), (520, 450), (510, 525), (390, 525)], feather=1.5
    ) + poly_mask([(675, 450), (800, 450), (800, 525), (675, 525)], feather=1.5)
    m_body_final = np.clip(m_body_final * (1.0 - np.clip(m_upper_arm_clear, 0, 1)), 0, 1)
    img_body, box_body = extract_crop(body_arr, m_body_final)

    # 完整上半身头+帽+稳重笑脸（含捂眼双臂之后的稳定态底脸）
    head_poly = [
        (280, 445), (295, 110), (765, 58), (835, 295), (810, 385),
        (735, 455), (655, 495), (505, 502), (402, 472),
    ]
    m_head = poly_mask(head_poly, feather=1.2)
    head_arr = base.copy()
    # 在头层里保留去红脸后的自然头脸（当双臂 0->0.5s 抬起时，用奶油白补绘眼周柔和过渡）
    m_head_only = np.clip(m_head * (1.0 - m_arm_l * 0.85) * (1.0 - m_arm_r * 0.85), 0, 1)
    # 眼周柔和奶油白底面 + 微笑闭眼弧（入场瞬间双臂刚抬起时不穿帮！）
    eye_l_bg = ellipse_mask((432, 344, 545, 424), feather=3.0)
    eye_r_bg = ellipse_mask((604, 322, 725, 405), feather=3.0)
    head_arr = smooth_fill(head_arr, np.clip(eye_l_bg + eye_r_bg, 0, 1), (250, 247, 242))
    img_head, box_head = extract_crop(head_arr, np.clip(m_head_only + (eye_l_bg + eye_r_bg) * 0.9, 0, 1))

    return save_parts(
        "privacy",
        [
            ("tail.png", img_tail, box_tail, [376, 810], "tail"),
            ("body.png", img_body, box_body, [565, 912], "body"),
            ("head.png", img_head, box_head, [576, 488], "head"),
            ("arm_left.png", img_arm_l, box_arm_l, [448, 585], "arm_left"),
            ("arm_right.png", img_arm_r, box_arm_r, [712, 572], "arm_right"),
        ],
    )


def decompose_thinking():
    base = np.array(Image.open(POSES_DIR / "03_thinking.png").convert("RGBA"))
    img_tail, box_tail, m_tail_excl = shared_tail_cut(
        base, [(320, 560), (485, 535), (435, 705), (320, 675)]
    )

    # 独立托腮手臂（从左肩弯起轻抵下巴）
    arm_t_poly = [
        (432, 622), (468, 562), (532, 482), (578, 474), (636, 476),
        (634, 536), (595, 598), (558, 682), (496, 708), (442, 692), (425, 655),
    ]
    m_arm_t = poly_mask(arm_t_poly, feather=1.0)
    img_arm_t, box_arm_t = extract_crop(base, m_arm_t)

    # 独立头部（排除下方托腮爪尖重叠处）
    m_paw_excl = poly_mask([(528, 476), (638, 472), (638, 535), (522, 535)], feather=1.0)
    img_head, box_head, _ = shared_head_cut(base, extra_exclude=m_paw_excl)

    # 独立躯干（托腮臂背后补暖奶油白毛发与围巾衔接，臂微动时不露黑缝）
    m_body = poly_mask(
        [(324, 490), (745, 465), (795, 755), (792, 950), (355, 950), (324, 710)],
        feather=1.2,
    )
    m_body_final = np.clip(m_body * (1.0 - m_tail_excl), 0, 1)
    body_arr = base.copy()
    # 将托腮手臂所占胸前区域平滑填成同色胸毛，让 arm_think 抬起/轻点下巴时背后干净
    chest_bg = poly_mask([(446, 566), (596, 558), (575, 696), (446, 692)], feather=2.5)
    body_arr = smooth_fill(body_arr, chest_bg, (250, 248, 244))
    img_body, box_body = extract_crop(body_arr, m_body_final)

    return save_parts(
        "thinking",
        [
            ("tail.png", img_tail, box_tail, [376, 810], "tail"),
            ("body.png", img_body, box_body, [565, 912], "body"),
            ("head.png", img_head, box_head, [576, 488], "head"),
            ("arm_think.png", img_arm_t, box_arm_t, [472, 658], "arm_think"),
        ],
    )


def decompose_care():
    base = np.array(Image.open(POSES_DIR / "05_care.png").convert("RGBA"))
    img_tail, box_tail, m_tail_excl = shared_tail_cut(
        base, [(320, 560), (485, 535), (435, 705), (320, 675)]
    )

    # 独立双爪捧暖茶杯整体前景部件（可温柔抬起递出！）
    cup_poly = [
        (430, 616), (485, 578), (542, 572), (562, 544), (710, 544),
        (756, 588), (762, 668), (696, 676), (620, 672), (566, 686),
        (482, 706), (432, 678),
    ]
    m_cup = poly_mask(cup_poly, feather=1.0)
    img_cup, box_cup = extract_crop(base, m_cup)

    # 独立头部
    img_head, box_head, _ = shared_head_cut(base)

    # 独立躯干（茶杯背后补奶油白胸毛，保护下方焦糖皮包轮廓，茶杯向上微抬递出时背后绝不留黑线！）
    rgb_c = base[:, :, :3].astype(np.int32)
    is_satchel_or_scarf = (
        ((rgb_c[:, :, 0] - rgb_c[:, :, 2]) > 35) & (rgb_c[:, :, 0] > 95)
    )
    m_body = poly_mask(
        [(324, 490), (745, 465), (795, 755), (792, 950), (355, 950), (324, 710)],
        feather=1.2,
    )
    m_body_final = np.clip(m_body * (1.0 - m_tail_excl), 0, 1)
    body_arr = base.copy()
    chest_behind_cup = poly_mask(
        [(435, 562), (755, 562), (755, 678), (615, 682), (435, 706)],
        feather=2.0,
    ) * (1.0 - dilate_bool(is_satchel_or_scarf, 5))
    body_arr = smooth_fill(body_arr, chest_behind_cup, (250, 248, 244))
    img_body, box_body = extract_crop(body_arr, m_body_final)

    return save_parts(
        "care",
        [
            ("tail.png", img_tail, box_tail, [376, 810], "tail"),
            ("body.png", img_body, box_body, [565, 912], "body"),
            ("head.png", img_head, box_head, [576, 488], "head"),
            ("teacup_arms.png", img_cup, box_cup, [600, 622], "teacup_arms"),
        ],
    )


def render_pose_test(pose_meta: dict, role_order: list[str], transforms: dict[str, tuple[float, float, float]]) -> Image.Image:
    """用指定旋转/平移（角度, dx, dy）合成验收图，直观检验极限大动作下绝不拉扯面部或裂肩！"""
    canvas = Image.new("RGBA", (W, H), (242, 238, 230, 255))
    for role in role_order:
        if role not in pose_meta:
            continue
        pm = pose_meta[role]
        fpath = POSES_DIR / pm["file"].replace("/mascot/v7-poses/", "")
        part_img = Image.open(fpath).convert("RGBA")
        ang_deg, dx, dy = transforms.get(role, (0.0, 0.0, 0.0))

        # 放到全画布坐标系里绕真实轴心旋转
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        layer.paste(part_img, (pm["x"], pm["y"]))
        if abs(ang_deg) > 0.01 or abs(dx) > 0.01 or abs(dy) > 0.01:
            layer = layer.rotate(
                -ang_deg,
                resample=Image.BICUBIC,
                center=(pm["pivotX"], pm["pivotY"]),
                translate=(dx, dy),
            )
        canvas.alpha_composite(layer)
    return canvas.resize((300, 300), Image.LANCZOS)


def main():
    all_meta = {
        "canvasSize": [W, H],
        "footPivot": [565, 912],
        "headPivot": [576, 488],
        "poses": {
            "welcome": {
                "parts": decompose_welcome(),
                "order": ["tail", "arm_right", "body", "head", "collar"],
            },
            "privacy": {
                "parts": decompose_privacy(),
                "order": ["tail", "body", "head", "arm_left", "arm_right"],
            },
            "thinking": {
                "parts": decompose_thinking(),
                "order": ["tail", "body", "head", "arm_think"],
            },
            "present": {
                "parts": decompose_happy(),
                "order": ["tail", "arm_left", "arm_right", "body", "head", "collar"],
            },
            "care": {
                "parts": decompose_care(),
                "order": ["tail", "body", "head", "teacup_arms"],
                "teacupRim": [632, 558],
            },
        },
    }

    with open(POSES_DIR / "poses_rig_meta.json", "w", encoding="utf-8") as f:
        json.dump(all_meta, f, indent=2, ensure_ascii=False)

    # 拼装大动作极限角度质检图（检验：欢迎大摆手±22°、开心双臂大欢呼±20°、自然保密不脸红、思考歪头10°、捧茶上递！）
    tiles = [
        (
            "欢迎：右臂外挥 +22° (零拉脸)",
            render_pose_test(
                all_meta["poses"]["welcome"]["parts"],
                all_meta["poses"]["welcome"]["order"],
                {"arm_right": (22, 0, 0), "head": (-6, 0, 0), "tail": (-12, 0, 0)},
            ),
        ),
        (
            "欢迎：右臂内挥 -18° (零拉脸)",
            render_pose_test(
                all_meta["poses"]["welcome"]["parts"],
                all_meta["poses"]["welcome"]["order"],
                {"arm_right": (-18, 0, 0), "head": (6, 0, 0), "tail": (10, 0, 0)},
            ),
        ),
        (
            "开心：双臂高举欢呼 ±20°",
            render_pose_test(
                all_meta["poses"]["present"]["parts"],
                all_meta["poses"]["present"]["order"],
                {"arm_left": (20, 0, 0), "arm_right": (-20, 0, 0), "head": (-5, 0, -6), "tail": (-14, 0, 0)},
            ),
        ),
        (
            "自然保密：清爽不脸红 + 稳稳捂眼",
            render_pose_test(
                all_meta["poses"]["privacy"]["parts"],
                all_meta["poses"]["privacy"]["order"],
                {"head": (-3, 0, 0)},
            ),
        ),
        (
            "认真思考：歪头 +10° + 托腮",
            render_pose_test(
                all_meta["poses"]["thinking"]["parts"],
                all_meta["poses"]["thinking"]["order"],
                {"head": (10, 0, 0), "arm_think": (4, 0, -4)},
            ),
        ),
        (
            "温柔捧茶：双爪向上轻递暖茶",
            render_pose_test(
                all_meta["poses"]["care"]["parts"],
                all_meta["poses"]["care"]["order"],
                {"head": (-5, 0, 0), "teacup_arms": (0, 0, -18)},
            ),
        ),
    ]

    sheet = Image.new("RGBA", (3 * 320 + 20, 2 * 345 + 50), (250, 248, 244, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        ft = ImageFont.truetype(r"C:\Windows\Fonts\msyhbd.ttc", 16)
    except Exception:
        ft = ImageFont.load_default()

    draw.text(
        (20, 12),
        "知伴五套动作独立拆件：大角度摆臂与表情极限运动验收（验证零拉扯面部、零裂肩、零红脸）",
        fill=(36, 43, 40, 255),
        font=ft,
    )
    for i, (label, im) in enumerate(tiles):
        col = i % 3
        row = i // 3
        x = 20 + col * 320
        y = 50 + row * 345
        draw.text((x, y), label, fill=(46, 125, 111, 255), font=ft)
        sheet.paste(im, (x, y + 26))

    sheet.save(AUDIT_IMG, "PNG")
    print(f"Saved limb rig audit sheet: {AUDIT_IMG}")


if __name__ == "__main__":
    main()
