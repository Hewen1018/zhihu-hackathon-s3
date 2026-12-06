"use client";

import { useEffect, useRef, useState } from "react";
import * as PIXI from "pixi.js";
import type { FoxMood } from "@/lib/types";

function getFallbackPoseSrc(mood: FoxMood): string {
  switch (mood) {
    case "privacy":
      return "/mascot/v7-poses/02_privacy.png";
    case "thinking":
      return "/mascot/v7-poses/03_thinking.png";
    case "present":
      return "/mascot/v7-poses/04_happy.png";
    case "care":
      return "/mascot/v7-poses/05_care.png";
    default:
      return "/mascot/v7-poses/01_welcome.png";
  }
}

interface PartMeta {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pivotX: number;
  pivotY: number;
}

interface RigMeta {
  canvasSize: [number, number];
  headPivot: [number, number];
  mouthCenter: [number, number];
  parts: Record<string, PartMeta>;
}

type ActionPoseKey =
  | "welcome"
  | "privacy"
  | "guard"
  | "thinking"
  | "present"
  | "care";
type PoseKey = "idle" | ActionPoseKey;

interface PoseRigDef {
  parts: Record<string, PartMeta>;
  order: string[];
  teacupRim?: [number, number];
}

interface PosesRigMeta {
  canvasSize: [number, number];
  footPivot: [number, number];
  headPivot: [number, number];
  poses: Record<ActionPoseKey, PoseRigDef>;
}

interface PixiZhihanRigProps {
  mood: FoxMood;
  actionSeq?: number;
  facing?: 1 | -1;
  vx?: number;
  eyeOffset?: { x: number; y: number };
  isSpeaking?: boolean;
  mouthOpen?: number;
  isWalking?: boolean;
  size?: number;
}

const ACTION_POSE_KEYS: ActionPoseKey[] = [
  "welcome",
  "privacy",
  "guard",
  "thinking",
  "present",
  "care",
];

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.55;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

interface BuiltSpritePart {
  sp: PIXI.Sprite;
  pm: PartMeta;
}

interface BuiltMeshPart {
  mesh: PIXI.MeshPlane;
  orig: Float32Array;
  pm: PartMeta;
}

interface BuiltPoseRig {
  container: PIXI.Container;
  parts: Record<string, BuiltSpritePart>;
  tailMesh?: BuiltMeshPart;
  bodyMesh?: BuiltMeshPart;
  headGroup?: PIXI.Container;
  headMesh?: BuiltMeshPart;
  collarMesh?: BuiltMeshPart;
  scarfTailMesh?: BuiltMeshPart;
  teacupRim?: [number, number];
}

/**
 * 「知伴 v7」独立部件骨骼 + 多阶段时间轴编排 WebGL 引擎：
 * - 零伪造红点：绝不在水彩原画嘴巴上叠加几何红点
 * - 零面部拉扯：welcome/present/privacy/thinking/care 全部拆分独立手臂、头帽、躯干、尾巴与暖茶杯图层，摆臂 ±22° 绝不拉扯脸颊一像素
 * - 完整 0~5 秒连贯演出：每套情绪自带「起势蓄力 -> 多拍主体大动作 -> 自然收势」，保密态迅速抬手捂眼并持续保持，待机态每隔 8~13 秒自主穿插张望/甩尾/伸展活跃气氛
 */
export function PixiZhihanRig({
  mood,
  actionSeq = 0,
  facing = 1,
  vx = 0,
  eyeOffset = { x: 0, y: 0 },
  isSpeaking = false,
  mouthOpen = 0,
  isWalking = false,
  size = 172,
}: PixiZhihanRigProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [rigReady, setRigReady] = useState(false);

  const propsRef = useRef({
    mood,
    actionSeq,
    facing,
    vx,
    eyeOffset,
    isSpeaking,
    mouthOpen,
    isWalking,
  });
  propsRef.current = {
    mood,
    actionSeq,
    facing,
    vx,
    eyeOffset,
    isSpeaking,
    mouthOpen,
    isWalking,
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let destroyed = false;
    let app: PIXI.Application | null = null;

    setRigReady(false);

    async function boot() {
      try {
        const [metaRes, posesRes] = await Promise.all([
          fetch("/mascot/v7-rig/rig_meta.json"),
          fetch("/mascot/v7-poses/poses_rig_meta.json?v4"),
        ]);
        if (!metaRes.ok || destroyed) return;
        const meta = (await metaRes.json()) as RigMeta;
        const posesMeta = posesRes.ok
          ? ((await posesRes.json()) as PosesRigMeta)
          : null;

        const pixiApp = new PIXI.Application();
        await pixiApp.init({
          width: size,
          height: size,
          backgroundAlpha: 0,
          antialias: true,
          resolution: Math.min(2, window.devicePixelRatio || 1),
          autoDensity: true,
        });

        if (destroyed) {
          pixiApp.destroy(true);
          return;
        }

        app = pixiApp;
        host!.innerHTML = "";
        pixiApp.canvas.style.width = `${size}px`;
        pixiApp.canvas.style.height = `${size}px`;
        pixiApp.canvas.style.display = "block";
        host!.appendChild(pixiApp.canvas);

      // 并行预加载：11 层待机原画 + 5 套动作全部独立部件透明纹理
      const idleTextures: Record<string, PIXI.Texture> = {};
      const posePartTextures: Record<string, PIXI.Texture> = {};

      const loadTasks: Array<Promise<void>> = Object.keys(meta.parts).map(
        async (role) => {
          idleTextures[role] = await PIXI.Assets.load<PIXI.Texture>(
            meta.parts[role].file
          );
        }
      );

      if (posesMeta) {
        for (const k of ACTION_POSE_KEYS) {
          const def = posesMeta.poses[k];
          if (!def) continue;
          for (const pm of Object.values(def.parts)) {
            loadTasks.push(
              PIXI.Assets.load<PIXI.Texture>(pm.file).then((tex) => {
                posePartTextures[pm.file] = tex;
              })
            );
          }
        }
      }

      await Promise.all(loadTasks);
      if (destroyed) return;

      const [canvasW, canvasH] = meta.canvasSize;
      const footX = posesMeta?.footPivot?.[0] ?? 565;
      const footY = posesMeta?.footPivot?.[1] ?? 912;
      const [hx, hy] = meta.headPivot;
      const scale = size / canvasW;

      const root = new PIXI.Container();
      root.position.set(size / 2, size / 2);
      root.scale.set(scale, scale);
      pixiApp.stage.addChild(root);

      const world = new PIXI.Container();
      world.position.set(-canvasW / 2, -canvasH / 2);
      root.addChild(world);

      // 统一柔和地面投影（欢快轻跃时会真实随之缩小变淡，落地时恢复饱满）
      const groundShadowGfx = new PIXI.Graphics();
      world.addChild(groundShadowGfx);

      // 公共脚底锚点容器：所有动作以双脚为支点蓄力、轻跃、落稳
      const rigAnchor = new PIXI.Container();
      rigAnchor.pivot.set(footX, footY);
      rigAnchor.position.set(footX, footY);
      world.addChild(rigAnchor);

      // === 1. 构建待机 11 层精细骨骼容器 ===
      const idleLayer = new PIXI.Container();
      rigAnchor.addChild(idleLayer);

      const makeIdleMesh = (role: string, vxSeg = 6, vySeg = 6) => {
        const pm = meta.parts[role];
        const mesh = new PIXI.MeshPlane({
          texture: idleTextures[role],
          verticesX: vxSeg,
          verticesY: vySeg,
        });
        mesh.position.set(pm.x, pm.y);
        const orig = new Float32Array(
          mesh.geometry.getBuffer("aPosition").data as Float32Array
        );
        return { mesh, pm, orig };
      };

      const makeSpriteFromMeta = (
        pm: PartMeta,
        tex: PIXI.Texture
      ): BuiltSpritePart => {
        const sp = new PIXI.Sprite(tex);
        sp.pivot.set(pm.pivotX - pm.x, pm.pivotY - pm.y);
        sp.position.set(pm.pivotX, pm.pivotY);
        return { sp, pm };
      };

      const idleTail = makeIdleMesh("mesh_tail", 6, 6);
      idleLayer.addChild(idleTail.mesh);

      const idleBody = makeIdleMesh("mesh_body", 6, 6);
      idleLayer.addChild(idleBody.mesh);

      const idleCompass = makeSpriteFromMeta(
        meta.parts.pendulum,
        idleTextures.pendulum
      );
      idleLayer.addChild(idleCompass.sp);

      const idleScarfTail = makeIdleMesh("mesh_cloth", 4, 6);
      idleLayer.addChild(idleScarfTail.mesh);

      const idleCollar = makeSpriteFromMeta(
        meta.parts.collar,
        idleTextures.collar
      );
      idleLayer.addChild(idleCollar.sp);

      const idleHeadGroup = new PIXI.Container();
      idleHeadGroup.position.set(hx, hy);
      idleLayer.addChild(idleHeadGroup);

      const idleEarL = makeSpriteFromMeta(
        meta.parts.ear_left,
        idleTextures.ear_left
      );
      idleEarL.sp.position.set(
        idleEarL.pm.pivotX - hx,
        idleEarL.pm.pivotY - hy
      );
      idleHeadGroup.addChild(idleEarL.sp);

      const idleEarR = makeSpriteFromMeta(
        meta.parts.ear_right,
        idleTextures.ear_right
      );
      idleEarR.sp.position.set(
        idleEarR.pm.pivotX - hx,
        idleEarR.pm.pivotY - hy
      );
      idleHeadGroup.addChild(idleEarR.sp);

      const idleHeadMesh = makeIdleMesh("mesh_head", 6, 6);
      idleHeadMesh.mesh.position.set(
        idleHeadMesh.pm.x - hx,
        idleHeadMesh.pm.y - hy
      );
      idleHeadGroup.addChild(idleHeadMesh.mesh);

      const idleEyeL = makeSpriteFromMeta(
        meta.parts.eye_left,
        idleTextures.eye_left
      );
      idleEyeL.sp.position.set(
        idleEyeL.pm.pivotX - hx,
        idleEyeL.pm.pivotY - hy
      );
      idleHeadGroup.addChild(idleEyeL.sp);

      const idleEyeR = makeSpriteFromMeta(
        meta.parts.eye_right,
        idleTextures.eye_right
      );
      idleEyeR.sp.position.set(
        idleEyeR.pm.pivotX - hx,
        idleEyeR.pm.pivotY - hy
      );
      idleHeadGroup.addChild(idleEyeR.sp);

      const idleEyeLidGfx = new PIXI.Graphics();
      idleHeadGroup.addChild(idleEyeLidGfx);

      const idleFeather = makeIdleMesh("mesh_feather", 4, 6);
      idleFeather.mesh.position.set(
        idleFeather.pm.x - hx,
        idleFeather.pm.y - hy
      );
      idleHeadGroup.addChild(idleFeather.mesh);

      // === 2. 构建五套情绪动作的独立部件骨骼层 ===
      const poseRigs: Partial<Record<ActionPoseKey, BuiltPoseRig>> = {};

      if (posesMeta) {
        for (const k of ACTION_POSE_KEYS) {
          const def = posesMeta.poses[k];
          if (!def) continue;
          const container = new PIXI.Container();
          container.alpha = 0;
          container.visible = false;
          rigAnchor.addChild(container);

          const builtParts: Record<string, BuiltSpritePart> = {};
          let tailMesh: BuiltMeshPart | undefined;
          let bodyMesh: BuiltMeshPart | undefined;
          let headGroup: PIXI.Container | undefined;
          let headMesh: BuiltMeshPart | undefined;
          let collarMesh: BuiltMeshPart | undefined;
          let scarfTailMesh: BuiltMeshPart | undefined;

          const useSoftRig =
            k === "welcome" || k === "present" || k === "guard";

          const buildMesh = (
            tex: PIXI.Texture,
            pm: PartMeta,
            vxSeg: number,
            vySeg: number
          ): BuiltMeshPart => {
            const mesh = new PIXI.MeshPlane({
              texture: tex,
              verticesX: vxSeg,
              verticesY: vySeg,
            });
            mesh.position.set(pm.x, pm.y);
            const orig = new Float32Array(
              mesh.geometry.getBuffer("aPosition").data as Float32Array
            );
            return { mesh, orig, pm };
          };

          for (const role of def.order) {
            const pm = def.parts[role];
            if (!pm) continue;
            const tex = posePartTextures[pm.file];
            if (!tex) continue;

            if (role === "tail") {
              tailMesh = buildMesh(tex, pm, 6, 6);
              container.addChild(tailMesh.mesh);
            } else if (useSoftRig && role === "body") {
              bodyMesh = buildMesh(tex, pm, 6, 8);
              container.addChild(bodyMesh.mesh);
            } else if (useSoftRig && role === "head") {
              headGroup = new PIXI.Container();
              headGroup.position.set(pm.pivotX, pm.pivotY);
              headMesh = buildMesh(tex, pm, 8, 8);
              headMesh.mesh.position.set(pm.x - pm.pivotX, pm.y - pm.pivotY);
              headGroup.addChild(headMesh.mesh);
              container.addChild(headGroup);
            } else if (useSoftRig && role === "collar") {
              collarMesh = buildMesh(tex, pm, 10, 6);
              container.addChild(collarMesh.mesh);
            } else if (useSoftRig && role === "scarf_tail") {
              scarfTailMesh = buildMesh(tex, pm, 6, 8);
              container.addChild(scarfTailMesh.mesh);
            } else {
              const built = makeSpriteFromMeta(pm, tex);
              container.addChild(built.sp);
              builtParts[role] = built;
            }
          }

          poseRigs[k] = {
            container,
            parts: builtParts,
            tailMesh,
            bodyMesh,
            headGroup,
            headMesh,
            collarMesh,
            scarfTailMesh,
            teacupRim: def.teacupRim,
          };
        }
      }

      // 暖茶袅袅上升热气特效层（仅在 care 态绘制，绝不画任何伪造红点！）
      const steamGfx = new PIXI.Graphics();
      rigAnchor.addChild(steamGfx);

      // === 3. 物理状态机 + 多阶段时间轴 + 待机自主活跃气氛小剧场 ===
      const resolvePose = (m: FoxMood): PoseKey => {
        if (m !== "idle" && poseRigs[m as ActionPoseKey]) {
          return m as ActionPoseKey;
        }
        return "idle";
      };

      const initialPose = resolvePose(propsRef.current.mood);
      const weights: Record<PoseKey, number> = {
        idle: initialPose === "idle" ? 1 : 0,
        welcome: initialPose === "welcome" ? 1 : 0,
        privacy: initialPose === "privacy" ? 1 : 0,
        guard: initialPose === "guard" ? 1 : 0,
        thinking: initialPose === "thinking" ? 1 : 0,
        present: initialPose === "present" ? 1 : 0,
        care: initialPose === "care" ? 1 : 0,
      };

      type IdleMiniAct = "none" | "look_around" | "tail_party" | "cozy_stretch";

      const phys = {
        time: 0,
        gazeX: 0,
        gazeY: 0,
        tailPos: 0,
        tailVel: 0,
        featherPos: 0,
        featherVel: 0,
        compassAngle: 0,
        compassOmega: 0,
        earLPos: 0,
        earLVel: 0,
        earRPos: 0,
        earRVel: 0,
        scarfPos: 0,
        scarfVel: 0,
        headYawSmooth: 0,
        nextTwitchAt: 2.6,
        twitchSide: 1,
        nextBlinkAt: 2.2,
        blinkProgress: 0,
        blinking: false,
        doubleBlinkQueued: false,
        prevVx: 0,

        activeTarget: initialPose as PoseKey,
        lastActionSeq: propsRef.current.actionSeq,
        poseElapsed: 0, // 当前动作已连续演出时长（秒），驱动 0->5s 完整连贯编排！
        transClock: 1,
        transDir: 1,

        // 待机自主小动作调度（不用用户点，隔 8~13 秒自然活跃气氛！）
        idleAct: "none" as IdleMiniAct,
        idleActElapsed: 0,
        idleActDuration: 2.8,
        nextIdleActAt: 7.5 + Math.random() * 4.0,
      };

      const eyeLBaseX = idleEyeL.pm.pivotX - hx;
      const eyeLBaseY = idleEyeL.pm.pivotY - hy;
      const eyeRBaseX = idleEyeR.pm.pivotX - hx;
      const eyeRBaseY = idleEyeR.pm.pivotY - hy;

      const updateTailMesh = (
        tm: BuiltMeshPart,
        tailFreq: number,
        breathFreq: number,
        boost = 1
      ) => {
        const buf = tm.mesh.geometry.getBuffer("aPosition");
        const data = buf.data as Float32Array;
        const orig = tm.orig;
        const tw = tm.pm.w;
        const th = tm.pm.h;
        for (let i = 0; i < data.length; i += 2) {
          const ox = orig[i];
          const oy = orig[i + 1];
          const u = ox / tw;
          const v = oy / th;
          const distFromRoot = Math.max(0, (1 - u) * 0.72 + (1 - v) * 0.48);
          const flex = Math.pow(distFromRoot, 1.55);
          const lagWave =
            Math.sin(phys.time * tailFreq - distFromRoot * 1.4) * 5.5 * boost;
          data[i] = ox + (phys.tailPos * boost + lagWave) * flex * 0.95;
          data[i + 1] =
            oy -
            Math.abs(phys.tailPos * boost) * flex * 0.22 +
            Math.sin(phys.time * breathFreq) * 2.5 * flex;
        }
        buf.update();
      };

      // 柔体躯干网格：双脚稳踩地面（v=1 零位移），上身随核心摆动、呼吸起伏与微弹
      const updateBodyMesh = (
        bm: BuiltMeshPart,
        breathVal: number,
        swayX: number,
        bounceY: number,
        bobY: number
      ) => {
        const buf = bm.mesh.geometry.getBuffer("aPosition");
        const data = buf.data as Float32Array;
        const orig = bm.orig;
        const bw = bm.pm.w;
        const bh = bm.pm.h;
        for (let i = 0; i < data.length; i += 2) {
          const ox = orig[i];
          const oy = orig[i + 1];
          const u = ox / bw;
          const v = oy / bh;
          const wUpper = Math.pow(Math.max(0, 1 - v / 0.88), 1.25);
          data[i] =
            ox +
            swayX * wUpper +
            (u - 0.5) * breathVal * 6.0 * wUpper;
          data[i + 1] =
            oy + (-breathVal * 4.5 + bounceY - bobY) * wUpper;
        }
        buf.update();
      };

      // 2.5D 立体头部柔体形变：真实左右转脸（yaw）+ 轻微颔首（pitch）+ 语音驱动自然下颌微动
      const updateHeadMesh25D = (
        hm: BuiltMeshPart,
        yaw: number,
        pitch: number,
        mouthAmp: number
      ) => {
        const buf = hm.mesh.geometry.getBuffer("aPosition");
        const data = buf.data as Float32Array;
        const orig = hm.orig;
        const hw = hm.pm.w;
        const hh = hm.pm.h;
        for (let i = 0; i < data.length; i += 2) {
          const ox = orig[i];
          const oy = orig[i + 1];
          const u = ox / hw;
          const v = oy / hh;
          const du = u - 0.5;
          const dv = v - 0.52;
          // 球面中心凸出、耳尖与帽檐反向视差，做出自然立体的 2.5D 转头摇头！
          const centerBell = Math.max(0, 1 - (du * du * 3.1 + dv * dv * 2.8));
          const parallaxX = yaw * (centerBell * 16.5 - (1 - centerBell) * 5.2);
          const parallaxY =
            pitch * (centerBell * 9.0 - (1 - centerBell) * 3.0) +
            Math.abs(yaw) * du * 4.0 * Math.sign(yaw);

          // 说话时仅让嘴部下方小区域柔滑微动（绝不拉扯眼睛或脸颊）
          let jawDrop = 0;
          if (mouthAmp > 0.02 && v > 0.62 && v < 0.88 && Math.abs(du) < 0.22) {
            const jx = 1 - Math.abs(du) / 0.22;
            const jy = Math.sin(((v - 0.62) / 0.26) * Math.PI);
            jawDrop = mouthAmp * 5.2 * jx * jy;
          }

          // 下缘颈毛护裙（v > 0.88）略微收敛，保证始终稳藏在围巾后方
          const skirtDamp = v > 0.86 ? 1 - ((v - 0.86) / 0.14) * 0.45 : 1;
          data[i] = ox + parallaxX * skirtDamp;
          data[i + 1] = oy + parallaxY * skirtDamp + jawDrop;
        }
        buf.update();
      };

      // 针织围巾圈柔体网格：上沿紧贴左右下颌联动旋转位移 + 受压一侧真实收缩起褶皱，舒展一侧平滑拉伸！
      const updateCollarMeshFolds = (
        cm: BuiltMeshPart,
        headRot: number,
        headDx: number,
        headDy: number,
        headYaw: number,
        torsoSwayX: number,
        torsoY: number,
        foldEnergy: number
      ) => {
        const buf = cm.mesh.geometry.getBuffer("aPosition");
        const data = buf.data as Float32Array;
        const orig = cm.orig;
        const cw = cm.pm.w;
        const ch = cm.pm.h;
        const cx = cm.pm.pivotX - cm.pm.x;
        const cy = cm.pm.pivotY - cm.pm.y;

        for (let i = 0; i < data.length; i += 2) {
          const ox = orig[i];
          const oy = orig[i + 1];
          const u = ox / cw;
          const v = oy / ch;

          // 上沿（v=0）紧随头颌运动，下沿（v=1）柔和过渡到胸肩躯干，彻底消除颈部断层
          const topW = Math.pow(1 - v, 1.3);
          const botW = 1 - topW;
          const localAngle = headRot * (0.64 * topW + 0.16 * botW);
          const cosA = Math.cos(localAngle);
          const sinA = Math.sin(localAngle);
          const relX = ox - cx;
          const relY = oy - cy;
          const rotX = cx + relX * cosA - relY * sinA;
          const rotY = cy + relX * sinA + relY * cosA;

          const shiftX =
            (headDx * 0.72 + headYaw * 7.5) * topW + torsoSwayX * 0.88 * botW;
          const shiftY = headDy * 0.72 * topW + torsoY * botW;

          // 针织布料挤压褶皱：头偏向哪一侧，那一侧围巾轻度纵向压缩并产生柔和针织波纹褶皱
          const side = (u - 0.5) * 2; // -1 左，+1 右
          const pressDir = headRot * 9.0 + headYaw * 0.55;
          const pressAmt = side * pressDir; // >0 表示被下颌压住的一侧，<0 表示被轻拉的一侧
          const midBand = Math.sin(v * Math.PI);
          const squeezeY =
            pressAmt > 0
              ? pressAmt * (0.45 - v) * 8.5 * (0.4 + 0.6 * midBand)
              : pressAmt * (0.35 - v) * 3.8 * midBand;
          const puffX =
            pressAmt > 0 ? Math.sign(side) * pressAmt * 4.2 * midBand : 0;

          // 多峰柔软毛线褶皱波（随摆动幅度与节奏自然起伏）
          const rippleStrength = 1.4 + Math.abs(headRot) * 22 + Math.abs(headYaw) * 2.8 + foldEnergy * 2.4;
          const wrinkleX =
            Math.sin(u * Math.PI * 3.6 + phys.time * 3.4 - headRot * 8) *
            rippleStrength *
            0.55 *
            midBand;
          const wrinkleY =
            Math.cos(u * Math.PI * 3.2 - headRot * 9.5 + phys.time * 2.6) *
            rippleStrength *
            0.72 *
            (0.28 + 0.72 * midBand);

          data[i] = rotX + shiftX + puffX + wrinkleX;
          data[i + 1] = rotY + shiftY + squeezeY + wrinkleY;
        }
        buf.update();
      };

      // 左侧垂坠围巾尾柔体网格：右上根部紧扣围巾领圈，左下流苏带惯性滞后飘摆与波浪折纹！
      const updateScarfTailMesh = (
        sm: BuiltMeshPart,
        rootDx: number,
        rootDy: number,
        swingPos: number,
        waveEnergy: number
      ) => {
        const buf = sm.mesh.geometry.getBuffer("aPosition");
        const data = buf.data as Float32Array;
        const orig = sm.orig;
        const sw = sm.pm.w;
        const sh = sm.pm.h;
        for (let i = 0; i < data.length; i += 2) {
          const ox = orig[i];
          const oy = orig[i + 1];
          const u = ox / sw;
          const v = oy / sh;
          // 根部在右上方 (u=1, v=0)，尾端流苏在左下方 (u=0, v=1)
          const dist = Math.min(1, Math.max(0, (1 - u) * 0.55 + v * 0.75));
          const flex = Math.pow(dist, 1.55);
          const wave =
            Math.sin(phys.time * 4.8 - dist * 2.8) *
            (3.6 + waveEnergy * 6.5);
          const curl =
            Math.cos(phys.time * 3.9 - dist * 2.2) *
            (1.8 + waveEnergy * 3.2);
          data[i] = ox + rootDx + (swingPos + wave) * flex;
          data[i + 1] =
            oy +
            rootDy +
            (curl - Math.abs(swingPos) * 0.16) * flex;
        }
        buf.update();
      };

      pixiApp.ticker.add((ticker) => {
        const dt = Math.min(0.032, ticker.deltaMS / 1000);
        phys.time += dt;
        const p = propsRef.current;

        const targetPose = resolvePose(p.mood);
        const seqChanged = p.actionSeq !== phys.lastActionSeq;
        if (targetPose !== phys.activeTarget || (seqChanged && targetPose !== "idle")) {
          phys.activeTarget = targetPose;
          phys.lastActionSeq = p.actionSeq;
          phys.poseElapsed = 0;
          phys.transClock = 0;
          phys.transDir =
            targetPose === "thinking" || targetPose === "privacy" ? -1 : 1;
          phys.idleAct = "none";
        } else {
          phys.poseElapsed += dt;
        }

        // 平滑交叉融合权重
        const blendStep = 1 - Math.exp(-10.5 * dt);
        const allKeys: PoseKey[] = ["idle", ...ACTION_POSE_KEYS];
        let totalW = 0;
        for (const k of allKeys) {
          const goal = k === targetPose ? 1 : 0;
          weights[k] += (goal - weights[k]) * blendStep;
          if (weights[k] < 0.002 && goal === 0) weights[k] = 0;
          if (weights[k] > 0.998 && goal === 1) weights[k] = 1;
          totalW += weights[k];
        }
        if (totalW > 0.001) {
          for (const k of allKeys) weights[k] /= totalW;
        }

        if (phys.transClock < 1) {
          phys.transClock = Math.min(1, phys.transClock + dt / 0.38);
        }

        // === 待机自主活跃气氛小动作调度器 ===
        if (targetPose === "idle" && weights.idle > 0.9 && !p.isWalking) {
          if (phys.idleAct === "none") {
            if (phys.time >= phys.nextIdleActAt) {
              const pool: IdleMiniAct[] = [
                "look_around",
                "tail_party",
                "cozy_stretch",
              ];
              phys.idleAct = pool[Math.floor(Math.random() * pool.length)];
              phys.idleActElapsed = 0;
              phys.idleActDuration =
                phys.idleAct === "look_around"
                  ? 3.2
                  : phys.idleAct === "tail_party"
                    ? 2.6
                    : 2.5;
            }
          } else {
            phys.idleActElapsed += dt;
            if (phys.idleActElapsed >= phys.idleActDuration) {
              phys.idleAct = "none";
              phys.nextIdleActAt = phys.time + 8.5 + Math.random() * 5.0;
            }
          }
        } else {
          phys.idleAct = "none";
        }

        // === 公共身体动势（含过渡蓄力 + 开心两拍真实弹性轻跳！） ===
        let anchorScaleX = 1;
        let anchorScaleY = 1;
        let anchorRot = 0;
        let anchorOffsetY = 0;

        // 切动作蓄力微蹲与弹性落稳
        if (phys.transClock < 1) {
          const t = phys.transClock;
          if (t < 0.3) {
            const u = Math.sin((t / 0.3) * Math.PI * 0.5);
            anchorScaleY *= 1 - 0.048 * u;
            anchorScaleX *= 1 + 0.038 * u;
            anchorRot += phys.transDir * 0.022 * u;
          } else {
            const u = (t - 0.3) / 0.7;
            const rebound = Math.sin(u * Math.PI) * Math.exp(-2.8 * u);
            const rel = (1 - u) * (1 - u);
            anchorScaleY *= 1 - 0.048 * rel + 0.034 * rebound;
            anchorScaleX *= 1 + 0.038 * rel - 0.026 * rebound;
            anchorRot += phys.transDir * 0.022 * rel;
          }
        }

        // 开心报喜（present）：0~4.4s 柔和有弹性的两拍轻跃 + 缓冲落稳
        let hopHeight = 0;
        if (weights.present > 0.05) {
          const pe = phys.poseElapsed;
          const pw = weights.present;
          if (pe < 0.34) {
            const u = easeInOutSine(pe / 0.34);
            anchorScaleY *= 1 - 0.065 * u * pw;
            anchorScaleX *= 1 + 0.052 * u * pw;
          } else if (pe < 1.02) {
            const u = (pe - 0.34) / 0.68;
            const arc = Math.sin(u * Math.PI);
            hopHeight = arc * 26 * pw;
            anchorScaleY *= 1 + 0.042 * arc * pw;
            anchorScaleX *= 1 - 0.032 * arc * pw;
          } else if (pe < 1.24) {
            const u = Math.sin(((pe - 1.02) / 0.22) * Math.PI);
            anchorScaleY *= 1 - 0.055 * u * pw;
            anchorScaleX *= 1 + 0.042 * u * pw;
          } else if (pe < 1.88) {
            const u = (pe - 1.24) / 0.64;
            const arc = Math.sin(u * Math.PI);
            hopHeight = arc * 20 * pw;
            anchorScaleY *= 1 + 0.036 * arc * pw;
            anchorScaleX *= 1 - 0.026 * arc * pw;
          } else if (pe < 2.2) {
            const u = Math.sin(((pe - 1.88) / 0.32) * Math.PI);
            anchorScaleY *= 1 - 0.034 * u * pw;
            anchorScaleX *= 1 + 0.026 * u * pw;
          }
        }

        // 热情欢迎（welcome）：轻柔起势 + 随挥手核心轻摇
        if (weights.welcome > 0.05) {
          const pe = phys.poseElapsed;
          const pw = weights.welcome;
          if (pe < 0.42) {
            const u = Math.sin((pe / 0.42) * Math.PI);
            anchorScaleY *= 1 - 0.036 * u * pw;
            anchorScaleX *= 1 + 0.028 * u * pw;
          } else if (pe < 3.2) {
            const env = Math.exp(-(pe - 0.42) * 0.24);
            const beat = Math.sin((pe - 0.42) * 4.8) * env;
            anchorRot += beat * 0.016 * pw;
            anchorScaleY *= 1 + Math.abs(beat) * 0.012 * pw;
          }
        }

        // 403 越权守门护锁（guard）：果断挺身前探站定 + 持续稳重警戒
        if (weights.guard > 0.05) {
          const pe = phys.poseElapsed;
          const pw = weights.guard;
          if (pe < 0.36) {
            const u = Math.sin((pe / 0.36) * Math.PI);
            anchorScaleY *= 1 + 0.048 * u * pw;
            anchorScaleX *= 1 - 0.032 * u * pw;
          }
        }

        // 温柔捧茶（care）：起势柔和前倾微靠，传递倾听陪伴感
        if (weights.care > 0.05) {
          const pe = phys.poseElapsed;
          const pw = weights.care;
          const leanIn = easeOutCubic(Math.min(1, pe / 0.7));
          anchorRot += -0.022 * leanIn * pw;
        }

        anchorOffsetY = -hopHeight;

        const walkLean = p.isWalking
          ? Math.sin(phys.time * 10.5) * 0.028 +
            Math.max(-0.04, Math.min(0.04, p.vx * 0.015))
          : 0;
        const speakNod =
          p.isSpeaking && p.mouthOpen > 0.1
            ? Math.sin(phys.time * 11) * 0.012
            : 0;

        rigAnchor.position.set(footX, footY + anchorOffsetY);
        rigAnchor.scale.set(anchorScaleX, anchorScaleY);
        rigAnchor.rotation = anchorRot + walkLean + speakNod;

        // 柔和统一地面投影（起跳时自然缩小变淡）
        const actionSum = 1 - weights.idle;
        const hopShadowScale = Math.max(0.76, 1 - hopHeight / 170);
        groundShadowGfx.clear();
        if (actionSum > 0.01) {
          groundShadowGfx.ellipse(
            548,
            926,
            278 * hopShadowScale,
            23 * hopShadowScale
          );
          groundShadowGfx.fill({
            color: 0x9c8e7c,
            alpha: 0.16 * actionSum * hopShadowScale,
          });
        }

        // === 公共呼吸、视线与尾巴弹簧 ===
        const isHappy = targetPose === "present" || targetPose === "welcome";
        const isCare = targetPose === "care";
        const isThinking = targetPose === "thinking";

        // 待机小剧场「左右张望」接管视线
        let actGazeX = p.eyeOffset.x;
        let actGazeY = p.eyeOffset.y;
        let actHeadExtra = 0;
        let actStretch = 0;
        let actTailBoost = 1;

        if (phys.idleAct === "look_around") {
          const u = phys.idleActElapsed / phys.idleActDuration;
          if (u < 0.35) {
            const k = easeInOutSine(u / 0.35);
            actGazeX = -0.95 * k;
            actGazeY = -0.15 * k;
            actHeadExtra = -0.13 * k;
          } else if (u < 0.75) {
            const k = easeInOutSine((u - 0.35) / 0.4);
            actGazeX = -0.95 + 1.85 * k;
            actGazeY = -0.15 + 0.05 * k;
            actHeadExtra = -0.13 + 0.25 * k;
          } else {
            const k = easeInOutSine((u - 0.75) / 0.25);
            actGazeX = 0.9 * (1 - k);
            actGazeY = -0.1 * (1 - k);
            actHeadExtra = 0.12 * (1 - k);
          }
        } else if (phys.idleAct === "tail_party") {
          const u = phys.idleActElapsed / phys.idleActDuration;
          const env = Math.sin(u * Math.PI);
          actTailBoost = 1 + 1.45 * env;
          actHeadExtra = Math.sin(u * Math.PI * 4) * 0.05 * env;
        } else if (phys.idleAct === "cozy_stretch") {
          const u = phys.idleActElapsed / phys.idleActDuration;
          actStretch = Math.sin(u * Math.PI);
        }

        phys.gazeX += (actGazeX - phys.gazeX) * Math.min(1, dt * 6.5);
        phys.gazeY += (actGazeY - phys.gazeY) * Math.min(1, dt * 6.5);

        const breathFreq = isCare ? 1.4 : isHappy ? 2.9 : 2.0;
        const breath = Math.sin(phys.time * breathFreq);
        const walkBob = p.isWalking
          ? Math.abs(Math.sin(phys.time * 10.5)) * 7
          : 0;

        const accelX = (p.vx - phys.prevVx) / Math.max(0.016, dt);
        phys.prevVx = p.vx;
        const clampedAccel = Math.max(-28, Math.min(28, accelX));

        const tailFreq =
          phys.idleAct === "tail_party"
            ? 6.4
            : isHappy
              ? 5.6
              : isCare
                ? 1.4
                : isThinking
                  ? 1.65
                  : 2.05;
        const tailAmp =
          phys.idleAct === "tail_party"
            ? 28
            : isHappy
              ? 25
              : isCare
                ? 9
                : 13;
        const tailTarget =
          Math.sin(phys.time * tailFreq) * tailAmp - p.vx * 14;
        const tailForce = (tailTarget - phys.tailPos) * 44 - phys.tailVel * 6.0;
        phys.tailVel += tailForce * dt;
        phys.tailPos += phys.tailVel * dt;

        // === A. 驱动 11 层活态待机骨骼（含自主张望/甩尾/伸展，无红点！） ===
        idleLayer.alpha = weights.idle;
        idleLayer.visible = weights.idle > 0.004;

        if (idleLayer.visible) {
          if (!phys.blinking && phys.time >= phys.nextBlinkAt) {
            phys.blinking = true;
            phys.blinkProgress = 0;
            phys.doubleBlinkQueued = Math.random() < 0.28;
          }
          let blinkClosed = 0;
          if (phys.blinking) {
            phys.blinkProgress += dt * 7.2;
            if (phys.blinkProgress >= 1) {
              phys.blinking = false;
              if (phys.doubleBlinkQueued) {
                phys.doubleBlinkQueued = false;
                phys.nextBlinkAt = phys.time + 0.14;
              } else {
                phys.nextBlinkAt = phys.time + 2.5 + Math.random() * 2.8;
              }
            } else {
              blinkClosed = Math.sin(phys.blinkProgress * Math.PI);
            }
          }

          let earLImpulse = 0;
          let earRImpulse = 0;
          if (phys.time >= phys.nextTwitchAt) {
            if (phys.twitchSide > 0) earRImpulse = 1.8;
            else earLImpulse = -1.8;
            phys.twitchSide *= -1;
            phys.nextTwitchAt = phys.time + 3.2 + Math.random() * 3.6;
          }

          const featherTarget =
            -phys.gazeX * 15 -
            p.vx * 12 +
            Math.sin(phys.time * 2.4) * 4 +
            actStretch * -10;
          const fForce =
            (featherTarget - phys.featherPos) * 68 - phys.featherVel * 6.8;
          phys.featherVel += fForce * dt;
          phys.featherPos += phys.featherVel * dt;

          const compassDrive =
            -clampedAccel * 0.012 +
            Math.sin(phys.time * breathFreq) * 0.014 +
            (phys.idleAct === "tail_party"
              ? Math.sin(phys.time * 6.4) * 0.08
              : 0);
          const alpha =
            -18.5 * Math.sin(phys.compassAngle) -
            2.5 * phys.compassOmega +
            compassDrive;
          phys.compassOmega += alpha * dt;
          phys.compassAngle += phys.compassOmega * dt;
          phys.compassAngle = Math.max(
            -0.45,
            Math.min(0.45, phys.compassAngle)
          );

          const targetEarL =
            Math.sin(phys.time * 1.4) * 0.025 - actStretch * 0.12;
          const targetEarR =
            -Math.sin(phys.time * 1.4) * 0.025 + actStretch * 0.12;
          phys.earLVel +=
            ((targetEarL - phys.earLPos) * 95 - phys.earLVel * 8.5) * dt +
            earLImpulse * dt * 20;
          phys.earLPos += phys.earLVel * dt;
          phys.earRVel +=
            ((targetEarR - phys.earRPos) * 95 - phys.earRVel * 8.5) * dt +
            earRImpulse * dt * 20;
          phys.earRPos += phys.earRVel * dt;

          // 躯干呼吸 + 自主伸展
          {
            const buf = idleBody.mesh.geometry.getBuffer("aPosition");
            const data = buf.data as Float32Array;
            const orig = idleBody.orig;
            const bw = idleBody.pm.w;
            const bh = idleBody.pm.h;
            for (let i = 0; i < data.length; i += 2) {
              const ox = orig[i];
              const oy = orig[i + 1];
              const u = ox / bw;
              const v = oy / bh;
              const wUpper = Math.max(0, 1 - v / 0.82);
              data[i] =
                ox +
                (u - 0.5) * (breath * 6.5 + actStretch * 10) * wUpper +
                phys.gazeX * 8.5 * wUpper * wUpper;
              data[i + 1] =
                oy + (-breath * 5.2 - actStretch * 14 - walkBob) * wUpper;
            }
            buf.update();
          }

          updateTailMesh(idleTail, tailFreq, breathFreq, actTailBoost);

          // 围巾飘动
          {
            const buf = idleScarfTail.mesh.geometry.getBuffer("aPosition");
            const data = buf.data as Float32Array;
            const orig = idleScarfTail.orig;
            const sh = idleScarfTail.pm.h;
            for (let i = 0; i < data.length; i += 2) {
              const ox = orig[i];
              const oy = orig[i + 1];
              const v = oy / sh;
              const weight = v * v;
              const flutter =
                Math.sin(phys.time * 2.6 - v * 2.6) *
                (7.0 + Math.abs(p.vx) * 10 + (actTailBoost - 1) * 5);
              data[i] = ox + (flutter - p.vx * 8) * weight + phys.gazeX * 4;
              data[i + 1] =
                oy -
                (breath * 4.2 + actStretch * 11) * (1 - v * 0.5) -
                walkBob * 0.7;
            }
            buf.update();
          }

          idleCompass.sp.position.set(
            idleCompass.pm.pivotX + phys.gazeX * 3.5,
            idleCompass.pm.pivotY - breath * 2.4 - actStretch * 6 - walkBob * 0.5
          );
          idleCompass.sp.rotation = phys.compassAngle;

          idleCollar.sp.position.set(
            idleCollar.pm.pivotX + phys.gazeX * 6.5,
            idleCollar.pm.pivotY - breath * 4.5 - actStretch * 11 - walkBob * 0.8
          );
          idleCollar.sp.rotation = phys.gazeX * 0.044 + actHeadExtra * 0.48;

          idleHeadGroup.position.set(
            hx + phys.gazeX * 10,
            hy - breath * 5.2 - actStretch * 15 - walkBob
          );
          idleHeadGroup.rotation =
            phys.gazeX * 0.068 +
            actHeadExtra +
            Math.sin(phys.time * breathFreq * 0.5) * 0.018;

          {
            const buf = idleHeadMesh.mesh.geometry.getBuffer("aPosition");
            const data = buf.data as Float32Array;
            const orig = idleHeadMesh.orig;
            const hw = idleHeadMesh.pm.w;
            const hh = idleHeadMesh.pm.h;
            for (let i = 0; i < data.length; i += 2) {
              const ox = orig[i];
              const oy = orig[i + 1];
              const u = ox / hw - 0.5;
              const v = oy / hh - 0.5;
              const centerBell = Math.max(0, 1 - (u * u + v * v) * 2.4);
              data[i] =
                ox + phys.gazeX * (centerBell * 11 - (1 - centerBell) * 4);
              data[i + 1] =
                oy + phys.gazeY * (centerBell * 7 - (1 - centerBell) * 2.5);
            }
            buf.update();
          }

          idleEarL.sp.position.set(
            idleEarL.pm.pivotX - hx - phys.gazeX * 5,
            idleEarL.pm.pivotY - hy - phys.gazeY * 3
          );
          idleEarL.sp.rotation = phys.earLPos;

          idleEarR.sp.position.set(
            idleEarR.pm.pivotX - hx - phys.gazeX * 5,
            idleEarR.pm.pivotY - hy - phys.gazeY * 3
          );
          idleEarR.sp.rotation = phys.earRPos;

          {
            const buf = idleFeather.mesh.geometry.getBuffer("aPosition");
            const data = buf.data as Float32Array;
            const orig = idleFeather.orig;
            const fh = idleFeather.pm.h;
            for (let i = 0; i < data.length; i += 2) {
              const ox = orig[i];
              const oy = orig[i + 1];
              const tipWeight = Math.pow(Math.max(0, 1 - oy / fh), 1.6);
              data[i] = ox + phys.featherPos * tipWeight;
              data[i + 1] = oy + Math.abs(phys.featherPos) * 0.12 * tipWeight;
            }
            buf.update();
          }

          const eyeShiftX = phys.gazeX * 8;
          const eyeShiftY = phys.gazeY * 4.5;
          idleEyeL.sp.position.set(eyeLBaseX + eyeShiftX, eyeLBaseY + eyeShiftY);
          idleEyeR.sp.position.set(eyeRBaseX + eyeShiftX, eyeRBaseY + eyeShiftY);

          const stretchSquint = actStretch > 0.35 ? (actStretch - 0.35) / 0.65 : 0;
          const closedAmt = Math.max(blinkClosed, stretchSquint);
          const openScaleY = Math.max(0.06, 1 - closedAmt * 0.94);
          idleEyeL.sp.scale.set(1, openScaleY);
          idleEyeR.sp.scale.set(1, openScaleY);
          idleEyeL.sp.alpha = 1 - closedAmt * 0.88;
          idleEyeR.sp.alpha = 1 - closedAmt * 0.88;

          idleEyeLidGfx.clear();
          if (closedAmt > 0.15) {
            const drawLid = (cx: number, cy: number, tilt: number) => {
              idleEyeLidGfx.moveTo(cx - 26, cy + tilt * -3);
              idleEyeLidGfx.quadraticCurveTo(cx, cy - 14, cx + 26, cy + tilt * 3);
              idleEyeLidGfx.stroke({
                width: 6.5,
                color: 0x4a3426,
                cap: "round",
                alpha: closedAmt,
              });
            };
            drawLid(eyeLBaseX + eyeShiftX, eyeLBaseY + eyeShiftY + 4, -1);
            drawLid(eyeRBaseX + eyeShiftX, eyeRBaseY + eyeShiftY + 4, 1);
          }
        }

        // === B. 驱动五套情绪动作的独立部件连贯演出（零面部拉扯！） ===
        let careTeacupOffsetY = 0;

        for (const k of ACTION_POSE_KEYS) {
          const rig = poseRigs[k];
          if (!rig) continue;
          const w = weights[k];
          rig.container.alpha = w;
          rig.container.visible = w > 0.004;
          if (!rig.container.visible) continue;

          const pe = phys.poseElapsed;

          // 公共灵活大尾巴
          if (rig.tailMesh) {
            updateTailMesh(
              rig.tailMesh,
              tailFreq,
              breathFreq,
              k === "present" || k === "welcome" ? 1.25 : 0.95
            );
          }

          // 公共躯干轻柔呼吸（非柔体姿态走 Sprite；welcome/present/guard 走下方柔体网格）
          const bodyPart = rig.parts.body;
          if (bodyPart) {
            bodyPart.sp.position.set(
              bodyPart.pm.pivotX,
              bodyPart.pm.pivotY - walkBob
            );
            bodyPart.sp.scale.set(1 + breath * 0.008, 1 - breath * 0.01);
          }

          const headPart = rig.parts.head;
          const collarPart = rig.parts.collar;
          const speakAmp = p.isSpeaking ? p.mouthOpen : 0;

          // --- 1) 热情欢迎（v4 柔体联动）：躯干核心微倾 -> 滞后自然挥手 -> 2.5D 轻歪头 + 围巾褶皱 + 围巾尾惯性飘摆 ---
          if (k === "welcome") {
            const armR = rig.parts.arm_right;
            let armAngle = 0;
            let armLiftY = 0;
            let torsoSwayX = 0;
            let headRot = 0;
            let headYaw = phys.gazeX * 0.42;
            let headPitch = phys.gazeY * 0.25;
            let headDx = phys.gazeX * 5;
            let headDy = -breath * 4.2 - walkBob;
            let foldEnergy = 0.25;

            if (pe < 0.48) {
              // 0 ~ 0.48s：顺滑抬臂，上身自然向右侧微迎
              const u = easeOutCubic(pe / 0.48);
              armAngle = 0.46 * (1 - u) - 0.1 * u;
              armLiftY = 12 * (1 - u) - 4 * u;
              torsoSwayX = 6 * u;
              headRot = -0.042 * u;
              headYaw += 0.22 * u;
              headDy -= 3.5 * u;
              foldEnergy = 0.65;
            } else if (pe < 3.15) {
              // 0.48 ~ 3.15s：温和有呼吸感的三拍弧线挥手（带自然衰减与相位差，告别生硬节拍器！）
              const wt = pe - 0.48;
              const env = Math.min(1, wt / 0.24) * Math.exp(-wt * 0.2);
              const wave = Math.sin(wt * 5.2);
              const lagWave = Math.sin(wt * 5.2 - 0.45); // 头部慢半拍呼应手臂，动作瞬间活起来
              armAngle = -0.04 + wave * 0.26 * env;
              armLiftY = -4 - Math.cos(wt * 5.2) * 5.5 * env;
              torsoSwayX = 5 + lagWave * 7.5 * env;
              headRot = -lagWave * 0.062 * env; // 自然舒适的 ±3.6° 歪头
              headYaw += lagWave * 0.34 * env;
              headDx += torsoSwayX * 0.82;
              headDy += -Math.abs(lagWave) * 3.2 * env;
              foldEnergy = 0.55 + Math.abs(lagWave) * 0.9 * env;
            } else {
              // 3.15s+：轻缓落臂 + 温暖微笑点头收势
              const u = easeInOutSine(Math.min(1, (pe - 3.15) / 1.15));
              armAngle = -0.04 * (1 - u) + 0.24 * u;
              armLiftY = -4 * (1 - u) + 6 * u;
              torsoSwayX = 5 * (1 - u);
              const nod = Math.sin(clamp01((pe - 3.35) / 0.85) * Math.PI);
              headRot = 0.025 * nod;
              headPitch += 0.38 * nod;
              headDy += nod * 6.5;
              foldEnergy = 0.28 + nod * 0.45;
            }

            // 驱动围巾尾二阶阻尼弹簧（受头部转动、躯干晃动与挥手牵引，滞后 0.12s 飘动！）
            const scarfTarget = -headRot * 210 - torsoSwayX * 1.45 - armAngle * 22;
            phys.scarfVel += ((scarfTarget - phys.scarfPos) * 56 - phys.scarfVel * 5.6) * dt;
            phys.scarfPos += phys.scarfVel * dt;

            if (rig.bodyMesh) {
              updateBodyMesh(rig.bodyMesh, breath, torsoSwayX, 0, walkBob);
            }
            if (armR) {
              armR.sp.position.set(
                armR.pm.pivotX + torsoSwayX * 0.85,
                armR.pm.pivotY - breath * 3.5 + armLiftY - walkBob * 0.8
              );
              armR.sp.rotation = armAngle;
            }
            if (rig.headGroup && rig.headMesh) {
              rig.headGroup.position.set(
                rig.headMesh.pm.pivotX + headDx,
                rig.headMesh.pm.pivotY + headDy
              );
              rig.headGroup.rotation = headRot + phys.gazeX * 0.024;
              updateHeadMesh25D(rig.headMesh, headYaw, headPitch, speakAmp);
            }
            if (rig.collarMesh) {
              updateCollarMeshFolds(
                rig.collarMesh,
                headRot + phys.gazeX * 0.024,
                headDx,
                headDy,
                headYaw,
                torsoSwayX,
                -breath * 3.8 - walkBob * 0.8,
                foldEnergy
              );
            }
            if (rig.scarfTailMesh) {
              updateScarfTailMesh(
                rig.scarfTailMesh,
                torsoSwayX * 0.82 + headDx * 0.18,
                -breath * 3.8 - walkBob * 0.8 + headDy * 0.25,
                phys.scarfPos,
                foldEnergy
              );
            }
          }

          // --- 2) 开心报喜（v4 柔体联动）：躯干柔弹摇摆 + 错拍自然欢呼双臂 + 2.5D 喜悦摆头 + 围巾实时起褶飘动 ---
          else if (k === "present") {
            const armL = rig.parts.arm_left;
            const armR = rig.parts.arm_right;
            let lAng = 0;
            let rAng = 0;
            let lLiftY = 0;
            let rLiftY = 0;
            let torsoSwayX = 0;
            let torsoBounceY = 0;
            let headRot = 0;
            let headYaw = phys.gazeX * 0.3;
            let headPitch = 0;
            let headDx = 0;
            let headDy = -breath * 4.2;
            let foldEnergy = 0.35;

            if (pe < 0.34) {
              // 蓄力轻蹲微收双臂
              const u = easeInOutSine(pe / 0.34);
              lAng = -0.24 * u;
              rAng = 0.24 * u;
              lLiftY = 8 * u;
              rLiftY = 8 * u;
              torsoBounceY = 6 * u;
              headDy += 6.5 * u;
              headPitch = 0.22 * u;
              foldEnergy = 0.65;
            } else if (pe < 2.85) {
              // 错拍自然欢呼：核心轻摆带动双臂一前一后（0.24 rad 微相位差，彻底摆脱僵硬雨刮器感！）
              const ct = pe - 0.34;
              const env = Math.min(1, ct / 0.22) * Math.exp(-ct * 0.22);
              const pumpL = Math.sin(ct * 6.2);
              const pumpR = Math.sin(ct * 6.2 - 0.26);
              const coreSway = Math.sin(ct * 3.1 - 0.2);
              const headLag = Math.sin(ct * 3.1 - 0.62);

              lAng = 0.06 + pumpL * 0.22 * env;
              rAng = -0.06 - pumpR * 0.22 * env;
              lLiftY = -4 - Math.max(0, pumpL) * 7.5 * env;
              rLiftY = -4 - Math.max(0, pumpR) * 7.5 * env;

              torsoSwayX = coreSway * 10.5 * env;
              torsoBounceY = -Math.abs(pumpL) * 4.0 * env;
              headRot = headLag * 0.068 * env; // 自然 ±3.9° 喜悦轻歪
              headYaw += headLag * 0.42 * env;
              headPitch = -Math.abs(pumpL) * 0.16 * env;
              headDx = torsoSwayX * 0.86 + headLag * 4.0 * env;
              headDy += torsoBounceY * 0.9 - Math.abs(headLag) * 3.0 * env;
              foldEnergy = 0.7 + Math.abs(headLag) * 1.15 * env;
            } else {
              // 开心满足的柔和收势呼吸轻晃
              const st = pe - 2.85;
              const decay = Math.exp(-st * 0.85);
              const gentle = Math.sin(st * 3.4) * decay;
              lAng = 0.04 + gentle * 0.1;
              rAng = -0.04 - gentle * 0.1;
              torsoSwayX = gentle * 5.5;
              headRot = gentle * 0.036;
              headYaw += gentle * 0.22;
              headDx = torsoSwayX * 0.85;
              foldEnergy = 0.25 + Math.abs(gentle) * 0.55;
            }

            const scarfTarget = -headRot * 230 - torsoSwayX * 1.65 - lAng * 26;
            phys.scarfVel += ((scarfTarget - phys.scarfPos) * 58 - phys.scarfVel * 5.2) * dt;
            phys.scarfPos += phys.scarfVel * dt;

            if (rig.bodyMesh) {
              updateBodyMesh(rig.bodyMesh, breath, torsoSwayX, torsoBounceY, walkBob);
            }
            if (armL) {
              armL.sp.position.set(
                armL.pm.pivotX + torsoSwayX * 0.82,
                armL.pm.pivotY - breath * 3.5 + lLiftY + torsoBounceY * 0.85
              );
              armL.sp.rotation = lAng;
            }
            if (armR) {
              armR.sp.position.set(
                armR.pm.pivotX + torsoSwayX * 0.82,
                armR.pm.pivotY - breath * 3.5 + rLiftY + torsoBounceY * 0.85
              );
              armR.sp.rotation = rAng;
            }
            if (rig.headGroup && rig.headMesh) {
              rig.headGroup.position.set(
                rig.headMesh.pm.pivotX + headDx,
                rig.headMesh.pm.pivotY + headDy
              );
              rig.headGroup.rotation = headRot;
              updateHeadMesh25D(rig.headMesh, headYaw, headPitch, speakAmp);
            }
            if (rig.collarMesh) {
              updateCollarMeshFolds(
                rig.collarMesh,
                headRot,
                headDx,
                headDy,
                headYaw,
                torsoSwayX,
                -breath * 3.8 + torsoBounceY * 0.85,
                foldEnergy
              );
            }
            if (rig.scarfTailMesh) {
              updateScarfTailMesh(
                rig.scarfTailMesh,
                torsoSwayX * 0.82 + headDx * 0.16,
                -breath * 3.8 + torsoBounceY * 0.85,
                phys.scarfPos,
                foldEnergy
              );
            }
          }

          // --- 3) 自然保密：0~0.55 秒果断抬双爪捂眼 -> 之后稳稳一直保持绝不偷看！ ---
          else if (k === "privacy") {
            const armL = rig.parts.arm_left;
            const armR = rig.parts.arm_right;
            const liftU = easeOutBack(Math.min(1, pe / 0.55));
            const settleBreath = Math.sin(phys.time * 1.85);
            const gentleSway =
              pe > 0.7 ? Math.sin((pe - 0.7) * 1.15) * 0.032 : 0;

            if (headPart) {
              headPart.sp.position.set(
                headPart.pm.pivotX,
                headPart.pm.pivotY + 6 * liftU - settleBreath * 3.2
              );
              headPart.sp.rotation = -0.03 * liftU + gentleSway;
            }
            if (armL) {
              armL.sp.position.set(
                armL.pm.pivotX - 16 * (1 - liftU),
                armL.pm.pivotY + 26 * (1 - liftU) - settleBreath * 3.0
              );
              armL.sp.rotation = -0.44 * (1 - liftU) + gentleSway * 0.8;
            }
            if (armR) {
              armR.sp.position.set(
                armR.pm.pivotX + 16 * (1 - liftU),
                armR.pm.pivotY + 26 * (1 - liftU) - settleBreath * 3.0
              );
              armR.sp.rotation = 0.44 * (1 - liftU) + gentleSway * 0.8;
            }
          }

          // --- 3b) 403 越权守门拒绝（v4 2.5D 真实摇头 + 围巾起褶联动 + 顺滑拦截摆爪） ---
          else if (k === "guard") {
            const armR = rig.parts.arm_right;
            const padlockFront = rig.parts.padlock_front;
            const alertBreath = Math.sin(phys.time * 2.1);

            let armAngle = 0;
            let armLiftY = 0;
            let torsoSwayX = 0;
            let headRot = 0;
            let headYaw = phys.gazeX * 0.26;
            let headPitch = 0;
            let headDx = phys.gazeX * 3.5;
            let headDy = -alertBreath * 3.2;
            let foldEnergy = 0.25;

            if (pe < 0.36) {
              // 起势：稳稳探身护锁，右爪顺滑抬前喊停
              const u = easeOutCubic(pe / 0.36);
              armAngle = 0.36 * (1 - u) - 0.1 * u;
              armLiftY = 8 * (1 - u) - 3 * u;
              torsoSwayX = -6 * u;
              headRot = -0.028 * u;
              headYaw += -0.35 * u;
              foldEnergy = 0.6;
            } else if (pe < 2.95) {
              // 核心“No”动作：以真实 2.5D 水平摇头（yaw ±0.85）为主、柔和轻倾斜（±3.2°）为辅，
              // 配合略微滞后的摆手拒绝 + 躯干微倾 + 围巾实时挤压起褶 + 围巾尾惯性甩动！
              const wt = pe - 0.36;
              const env = Math.min(1, wt / 0.2) * Math.exp(-wt * 0.26);
              const shakeYaw = Math.sin(wt * 6.4) * env;
              const wavePaw = Math.sin(wt * 6.4 - 0.42) * env;
              const bodyCounter = Math.sin(wt * 6.4 - 0.65) * env;

              headYaw += shakeYaw * 0.88;
              headRot = -shakeYaw * 0.054; // 仅 ±3.1° 柔和倾角，不再出现纸片硬掰感
              headDx += -shakeYaw * 5.5 + bodyCounter * 4.5;
              headDy += Math.abs(shakeYaw) * 1.8;

              torsoSwayX = -4 * (1 - wt / 2.6) + bodyCounter * 6.5;
              armAngle = -0.04 + wavePaw * 0.23;
              armLiftY = -3 - Math.cos(wt * 6.4 - 0.42) * 4.2 * env;
              foldEnergy = 0.55 + Math.abs(shakeYaw) * 1.25;
            } else {
              // 稳定抱锁守卫待机：柔和警觉呼吸 + 偶尔轻微摇头示意不行
              const gt = pe - 2.95;
              const pulse = Math.sin(gt * 1.9);
              armAngle = -0.04 + Math.sin(gt * 2.2) * 0.055;
              armLiftY = -2 + Math.cos(gt * 2.2) * 1.8;
              torsoSwayX = Math.sin(gt * 1.1) * 2.2;
              headYaw += pulse * 0.16;
              headRot = -pulse * 0.018;
              headDx += torsoSwayX * 0.8;
              foldEnergy = 0.2 + Math.abs(pulse) * 0.25;
            }

            const scarfTarget = -headYaw * 16 - headRot * 190 - torsoSwayX * 1.4 - armAngle * 18;
            phys.scarfVel += ((scarfTarget - phys.scarfPos) * 62 - phys.scarfVel * 5.8) * dt;
            phys.scarfPos += phys.scarfVel * dt;

            if (rig.bodyMesh) {
              updateBodyMesh(rig.bodyMesh, alertBreath, torsoSwayX, 0, walkBob);
            }
            if (armR) {
              armR.sp.position.set(
                armR.pm.pivotX + torsoSwayX * 0.82,
                armR.pm.pivotY - alertBreath * 3.0 + armLiftY
              );
              armR.sp.rotation = armAngle;
            }
            if (rig.headGroup && rig.headMesh) {
              rig.headGroup.position.set(
                rig.headMesh.pm.pivotX + headDx,
                rig.headMesh.pm.pivotY + headDy
              );
              rig.headGroup.rotation = headRot + phys.gazeX * 0.02;
              updateHeadMesh25D(rig.headMesh, headYaw, headPitch, speakAmp);
            }
            if (rig.collarMesh) {
              updateCollarMeshFolds(
                rig.collarMesh,
                headRot + phys.gazeX * 0.02,
                headDx,
                headDy,
                headYaw,
                torsoSwayX,
                -alertBreath * 3.2,
                foldEnergy
              );
            }
            if (rig.scarfTailMesh) {
              updateScarfTailMesh(
                rig.scarfTailMesh,
                torsoSwayX * 0.8 + headDx * 0.18,
                -alertBreath * 3.2 + headDy * 0.25,
                phys.scarfPos,
                foldEnergy
              );
            }
            if (padlockFront) {
              // 金锁环前景精准贴合躯干胸口位置，围巾在其背后自由起褶绝不穿模
              padlockFront.sp.position.set(
                padlockFront.pm.pivotX + torsoSwayX * 0.56,
                padlockFront.pm.pivotY - alertBreath * 2.8 - walkBob * 0.65
              );
            }
            if (collarPart) {
              collarPart.sp.position.set(
                collarPart.pm.pivotX,
                collarPart.pm.pivotY - alertBreath * 3.2
              );
            }
          }

          // --- 4) 认真思考：0~0.55 秒明显歪头抬爪托腮 -> 节拍轻叩下巴思索 ---
          else if (k === "thinking") {
            const armT = rig.parts.arm_think;
            const enterU = easeOutBack(Math.min(1, pe / 0.55));
            const ponderWave = pe > 0.55 ? Math.sin((pe - 0.55) * 1.7) : 0;
            // 托腮爪尖每 1.3 秒轻叩一次下巴，活灵活现！
            const tapCycle = pe > 0.65 ? Math.pow(Math.max(0, Math.sin((pe - 0.65) * 4.8)), 4) : 0;

            if (headPart) {
              headPart.sp.position.set(
                headPart.pm.pivotX + 6 * enterU,
                headPart.pm.pivotY - breath * 3.5
              );
              headPart.sp.rotation = (0.145 + ponderWave * 0.045) * enterU;
            }
            if (armT) {
              armT.sp.position.set(
                armT.pm.pivotX,
                armT.pm.pivotY + 28 * (1 - enterU) - breath * 3.0 - tapCycle * 6
              );
              armT.sp.rotation =
                -0.28 * (1 - enterU) + ponderWave * 0.03 + tapCycle * 0.04;
            }
          }

          // --- 5) 温柔捧茶安抚：0~0.7 秒稳稳端茶向前轻递 + 2 次温柔倾听点头 + 热气 ---
          else if (k === "care") {
            const cup = rig.parts.teacup_arms;
            const offerU = easeOutBack(Math.min(1, pe / 0.72));
            const slowBreath = Math.sin(phys.time * 1.45);

            // 两次非常温柔的倾听点头（0.9~2.3s 与 3.0~4.4s）
            let nodAmt = 0;
            if (pe >= 0.9 && pe < 2.3) {
              nodAmt = Math.sin(((pe - 0.9) / 1.4) * Math.PI);
            } else if (pe >= 3.0 && pe < 4.4) {
              nodAmt = Math.sin(((pe - 3.0) / 1.4) * Math.PI) * 0.85;
            }

            const cupLiftY = 34 * (1 - offerU) - 10 * offerU + slowBreath * 4.2;
            const cupScale = 0.92 + 0.11 * offerU;
            careTeacupOffsetY = cupLiftY;

            if (headPart) {
              headPart.sp.position.set(
                headPart.pm.pivotX,
                headPart.pm.pivotY - slowBreath * 3.2 + nodAmt * 11
              );
              headPart.sp.rotation =
                -0.045 * offerU - nodAmt * 0.065 + Math.sin(phys.time * 1.1) * 0.018;
            }
            if (cup) {
              cup.sp.position.set(cup.pm.pivotX, cup.pm.pivotY + cupLiftY);
              cup.sp.scale.set(cupScale, cupScale);
              cup.sp.rotation = Math.sin(phys.time * 1.45) * 0.018;
            }
          }
        }

        // === C. 仅在温柔捧茶（care）时绘制 3 缕温润上升茶雾（严格贴合茶杯实时高度！） ===
        steamGfx.clear();
        const careW = weights.care;
        const teacupRim = poseRigs.care?.teacupRim;
        if (careW > 0.05 && teacupRim) {
          const [rx, ry] = teacupRim;
          const liveRy = ry + careTeacupOffsetY;
          for (let s = 0; s < 3; s++) {
            const phase = (phys.time * 0.44 + s * 0.33) % 1;
            const fade = Math.sin(phase * Math.PI) * careW * 0.56;
            if (fade <= 0.02) continue;
            const xBase = rx + (s - 1) * 18;
            const y0 = liveRy - 6 - phase * 26;
            const y1 = y0 - 36;
            const y2 = y0 - 78;
            const sway1 = Math.sin(phys.time * 2.2 + s * 2.1) * 11;
            const sway2 = Math.cos(phys.time * 1.8 + s * 1.7) * 14;

            steamGfx.moveTo(xBase, y0);
            steamGfx.bezierCurveTo(
              xBase + sway1,
              y1,
              xBase - sway2,
              y2 + 16,
              xBase + sway1 * 0.6,
              y2
            );
            steamGfx.stroke({
              width: 5.5 - phase * 2.2,
              color: 0xf7efe0,
              cap: "round",
              alpha: fade,
            });
          }
        }

        root.scale.set(scale, scale);
      });

      if (!destroyed) {
        setRigReady(true);
      }
      } catch {
        // WebGL 或弱网加载失败时保留透明高清立绘兜底，确保手机端绝不空白消失
      }
    }

    void boot();

    return () => {
      destroyed = true;
      if (app) {
        app.destroy(true, { children: true, texture: false });
        app = null;
      }
    };
  }, [size]);

  return (
    <div
      style={{ width: size, height: size }}
      className="relative select-none"
    >
      <img
        src={getFallbackPoseSrc(mood)}
        alt="知伴小雪狐"
        draggable={false}
        style={{ width: size, height: size }}
        className={`pointer-events-none absolute inset-0 object-contain transition-opacity duration-200 ${
          rigReady ? "opacity-0" : "opacity-100"
        }`}
      />
      <div
        ref={hostRef}
        style={{ width: size, height: size }}
        className={`absolute inset-0 transition-opacity duration-200 ${
          rigReady ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
