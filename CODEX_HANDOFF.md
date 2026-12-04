# 知伴 · SyncTrip — Codex 交接与全量进展总结（CODEX_HANDOFF.md）

> **给后续接手的 Codex**：
> 请先阅读本目录下的 `AGENTS.md`（总原则与红线）以及本文件。本文件总结了当前已完成的所有功能、视觉与语音效果、代码结构、实测结果以及后续可继续推进的事项。项目根目录固定为 `D:\zhihu-hackathon-s3`，网页应用位于 `D:\zhihu-hackathon-s3\app`（Next.js 15 + TypeScript + Tailwind + PixiJS + Framer Motion）。

---

## 一、项目定位与核心原则（不可偏离）

1. **产品定位**：面向 2—5 人、1—3 天短途朋友结伴出游的**多人协作协商与旅途随行网页应用**，解决“出发前不好意思直说预算/体力/忌口”和“旅途中突发状况需要重新商量”两个真实痛点。
2. **目标效果**：不是单人自导自演的演示页面，而是**真实可用**的多人协作工具——发起人建队后复制链接发给朋友，朋友在各自设备/浏览器独立打开加入、独立填报并参与共同决策。
3. **分阶段隐私与知情权原则（用户明确拍板）**：
   - **出发前（收集与生成方案阶段）**：每人私密填写的预算上限、连续步行时长、饮食忌口、绕路意愿严格互相保密；发起人和其他队员只能看到“谁已加入 / 谁已填写”，看不到任何私密数字或原因；方案生成后，**仅本人**能看到“你的私密条件如何生效”的回执，公共行程只写具体地点、集合时间与可坐下歇脚的位置。
   - **确认方案后（旅途进行阶段）**：行程已成为全队共同计划，禁止任何人私自暗改行程。中途有人累了、下雨或想换馆子，必须发起**全队公开的行程调整商量**，让所有同行人知情并表态，且系统同时给出两套备选方案：
     - **选项 1（`all_relaxed`）**：全员改轻松（午饭/集合时间是否变化明确标出）；
     - **选项 2（`split_rest_and_walk`）**：分段兼顾（想歇脚的人坐茶座休息，想继续走的按原路线游玩，16:30 准点汇合）；
     - 同时严格锁定已走完的前序天数，硬性过敏/忌口底线始终保留。
4. **演示城市与通用性**：支持任意目的地和 1—3 天行程；默认演示场景为**杭州 3 人 2 日游**。

---

## 二、与用户的协作和语言规范

1. **语言平实、直接、客观**：禁止迎合、吹捧、客套夸奖，也不要使用花哨隐喻。直接说明问题、改动内容、利弊和验证结果。
2. **通俗易懂**：避免无意义的术语堆砌，修改重要流程或结构前先简短说明。
3. **以实际验证为准**：改动后需运行 `npx tsc --noEmit`、`npm test`、`npm run build`，必要时在浏览器实测确认无控制台报错。
4. **安全红线**：`app/.env.local` 含 `ZHIHU_ACCESS_SECRET` 等本地密钥，严禁读取打印、暴露到前端或提交到 Git。

---

## 三、已完成的功能与实际效果清单

### 1. 真实多人协作、身份隔离与并发占位
- **建队与邀请**（`app/src/app/page.tsx`、`app/src/lib/store.ts`）：
  - 发起人填写目的地、出发日期、天数、总人数（如 3 人明确提示“含你在内，建队后还可邀请 2 位朋友”）、称呼与可选小队口令。
  - 建队后若有剩余名额，房间顶部突出展示「当前第一步 · 邀请朋友（复制链接）」。
- **邀请预览与精准占位**（`app/src/app/api/trips/[id]/join/route.ts`、`app/src/lib/session.ts`）：
  - 朋友点开链接先看到发起人、目的地、日期以及「你的回答谁能看到」说明。
  - 仅打开链接或输错口令不占名额；点「确认加入」才占 1 个名额；最后一个名额并发抢占时原子判定仅放进 1 人，其余显示满员提示。
  - 已加入成员使用 `HttpOnly` Cookie（`synctrip_m_<tripId>`）做服务端会话校验，重访自动回到本人页，无法伪造 `x-member-id` 偷看他人；发起人可移除误加成员并立刻释放名额。
- **单人试玩保留**：首页提供独立试玩入口，每次生成独立房间 ID，不提前剧透角色私密答案。

### 2. 出发前精准问卷、动态路线、私密回执与折叠方案
- **问卷细化**（`app/src/lib/types.ts`、`app/src/app/api/trips/[id]/private/route.ts`）：
  - 预算明确为每人整趟上限，住宿与往返大交通分开勾选；
  - 饮食区分「必须避开（过敏/红线，一票否决）」与「尽量避开（优先照顾）」；
  - 新增具体取舍题：**“想吃的口碑面馆要多坐 40 分钟车，你会怎么选？”**（专程去 / 顺路再吃 / 当天看状态 / 暂不表达先跳过）；
  - 不确定的题允许显式跳过（`skipped`），绝不默认当成“都可以”。
- **草案机制与动态规划**（`app/src/lib/planner.ts`、`app/src/app/api/trips/[id]/plans/generate/route.ts`）：
  - 默认等全员填完再出正式版；发起人提前生成时明确标为「草案（已有 X/Y 人填写）」，最后一人补完后可一键刷新为正式版。
  - 路线随私密答案真实变化：填了“连续走 20 分钟想歇脚”后，杭州湖边路线中段会插入可坐下歇脚点且单段步行 ≤ 20 分钟；选了“顺路再吃”后，第 1 天午餐改为湖畔就近用餐避免绕路 40 分钟；早起/晚起分歧明确写出上午各自安排与中午碰头时间地点；选 3 天给足完整 3 天。
  - 遇到硬性过敏且餐厅未核实时，支持一键「换一家更稳妥的餐厅」（`/plans/swap-meal`）或「先确认其他行程，这顿饭留待确定」（`/confirm`）。
- **仅本人可见的私密回执与折叠卡片**（`app/src/lib/privacy.ts`、`app/src/app/trip/[id]/page.tsx`）：
  - `toPublicTripView` 动态生成 `myPrivateReceipts`，仅当前访问者可见，绝不写入共享方案或泄露给队友。
  - 方案卡片默认先展示核心决策摘要（每天碰头时间、主要活动、最长单段步行、歇脚点与匿名心愿位置），点击按钮再展开完整逐站路线与知乎依据。

### 3. 确认方案后：旅途中全队公开的双方案商量机制
- **后端接口**：
  - `POST /api/trips/[id]/proposals`（发起全队商量，自动生成 `all_relaxed` 与 `split_rest_and_walk` 两套备选，锁定已过天数）
  - `DELETE /api/trips/[id]/proposals`（取消提议，维持原计划）
  - `POST /api/trips/[id]/proposals/respond`（每位成员独立表态支持选项 1 / 选项 2 / 维持原计划）
  - `POST /api/trips/[id]/proposals/apply`（按商量结果应用所选方案并递增版本号）
- **前端体验**（`app/src/app/trip/[id]/page.tsx`）：
  - 默认具名公开提议（也可选「由知伴代为温和转达」，两种都会对全队公开展示两套备选）。
  - 队内有待商量提议时，其他成员在任意标签页顶部都会看到跨页提醒条，点击直达查看两套备选的红绿路线对比与全员实时表态。

### 4. 原创小雪狐「知伴」柔体动效与 10 岁男童神经语音
- **原地捂眼不乱跳**（`app/src/components/FoxStageOverlayPoses.tsx`、`app/src/components/LiveSnowFoxStage.tsx`）：
  - 新增 `top_perch_privacy.png` 与 `side_peek_privacy.png`（脚本 `app/scripts/build_inplace_privacy_stage.py`）。
  - 点击私密区输入框时，顶边趴着就在顶边原地捂眼，左侧探头就在左侧原地捂眼，在私密区内切换输入框不闪烁，离开后原地放下爪子。
- **`v4` 无串层拆件与柔体物理**（`app/scripts/rebuild_head_scarf_v4.py`、`app/src/components/PixiZhihanRig.tsx`）：
  - 重做 `guard`、`welcome`、`present` 的 `v4` 图层：头部清除围巾/金锁串层并沿左右下颌完整延展 42px 颈毛护裙；围巾圈与左侧围巾尾拆分为独立图层；`guard` 金锁环前缘拆为 `padlock_front`。
  - 在 PixiJS 中为躯干、头部、围巾圈、围巾尾启用 `PIXI.MeshPlane` 柔体形变：实现 2.5D 水平摇头、围巾受压起褶皱、围巾尾二阶阻尼弹簧滞后飘摆、错拍自然欢呼手臂与躯干核心轻摆。
- **旅行载入动效**：`app/src/components/TravelLoadingBanner.tsx`（手绘水彩旋转双轮露营巴士 / 绿皮火车 / 雨天小画舫）。
- **10 岁男童治愈系神经语音**（`app/src/app/api/tts/route.ts`、`app/src/lib/foxVoice.ts`）：
  - 已集成 `msedge-tts`，默认使用微软神经语音 **`zh-CN-YunxiaNeural`**，无需配置商业密钥即可直接发声，按 7 种情绪分别调节语速与音高，自动缓存 MP3 至 `app/.data/tts-cache/`，音频振幅同步驱动柔和下颌微动。

---

## 四、已完成的验证结果

1. **类型检查**：`npx tsc --noEmit` 通过（0 错误）。
2. **单元测试**：`npm test` 全部通过（11/11，覆盖 `tests/core-rules.test.ts`、`tests/zhihu-transport.test.ts`、`tests/multiplayer-collab.test.ts`）。
3. **生产编译**：`npm run build` 通过（0 警告/错误）。
4. **浏览器实测**：
   - 四独立 Cookie 会话（A/B/C/D）完整跑通建队 → 邀请预览与隐私说明 → 输错口令不占位 → 独立加入与重访 → 第 4 人满员拦截 → B 填 20 分钟步行与海鲜过敏 → A 不可见私密词、B 独享私密回执、湖边路线插入歇脚点 → 旅途中 B 发起调整、A/C 全队公开查看两套备选并表态采用。
   - 实测顶部原地捂眼、左侧原地捂眼、`v4` 柔体 `present`/`guard` 画布渲染，以及 `POST /api/tts` 返回真实 `audio/mpeg`（已生成多条 28KB–95KB MP3 缓存），控制台 0 JS/WebGL 报错。

---

## 五、核心目录与文件速查

- `AGENTS.md` / `PROJECT_BRIEF.md`：项目总规则与方向大纲
- `app/src/app/page.tsx`：首页（真实多人建队 + 独立单人试玩入口）
- `app/src/app/trip/[id]/page.tsx`：小队主工作台（邀请门户、私密表达、共同方案、旅途公开商量）
- `app/src/lib/types.ts` / `store.ts` / `session.ts` / `privacy.ts` / `rules.ts` / `planner.ts`：核心数据模型、会话鉴权、隐私隔离与规划/商量引擎
- `app/src/app/api/trips/[id]/...`：所有房间、加入、成员移除、私密提交、方案生成、换餐厅、投票、追问、确认、公开商量提议（`proposals` / `respond` / `apply`）接口
- `app/src/app/api/tts/route.ts` & `app/src/lib/foxVoice.ts`：10 岁男童神经语音合成与前端播放
- `app/src/components/PixiZhihanRig.tsx` / `LiveSnowFoxStage.tsx` / `FoxStageOverlayPoses.tsx` / `FoxCompanionProvider.tsx`：小雪狐舞台与柔体骨骼引擎
- `app/scripts/rebuild_head_scarf_v4.py` / `build_inplace_privacy_stage.py`：素材拆件与多角度审计图脚本

---

## 六、建议 Codex 后续可推进的方向

1. **公网部署与真机多端联调**：目前默认运行在本地 `http://localhost:3000`（数据存 `app/.data/` JSON 文件）。如需发给朋友用手机真机测试或提交比赛线上链接，需部署到支持持久化存储或无状态兼容的环境，并核对知乎 API / AI Works 发布要求。
2. **移动端窄屏体验细调**：目前桌面端 `1280×860` 已充分验证，后续可在 `375×812` 手机视口下细查气泡位置、按钮折行与卡片间距。
3. **非杭州目的地体验深化**：目前杭州模板最丰富，其他城市已支持基础动态规划与知乎检索，可根据演示需要补充更多城市细节。
4. **路演与提交材料**：结合 `docs/` 里的已有文档，同步更新最新实机截图与演示剧本。
