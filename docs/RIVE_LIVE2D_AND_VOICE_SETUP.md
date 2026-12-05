# 知伴的 2D 骨骼与语音接入

## 一、如何替换成你们制作/找到的 2D 骨骼模型

### 方式 A：Rive 2D 骨骼文件（`.riv`，推荐，已内置自动检测）

1. 在 Rive 编辑器中为小雪狐制作骨骼绑定与动画状态机，**状态机名称保持默认 `State Machine 1`**，并暴露以下输入（Inputs）：
   - `mood`（Number）：`0=idle`（静待）、`1=privacy`（捂眼保密）、`2=thinking`（托腮思索）、`3=present`（挥手展示）、`4=care`（捧茶安抚）
   - `isSpeaking`（Boolean）：正在说话时为 `true`，驱动口型开合
   - `isWalking`（Boolean）：仅跨页或切 Tab 走位期间为 `true`
   - `lookX` / `lookY`（Number，范围 `-100 ~ 100`）：全局鼠标眼球/头部追踪
   - `wave`（Trigger）：点击小雪狐时触发挥手
2. 将导出的文件命名为 `zhihan.riv`，直接放到：
   `D:\zhihu-hackathon-s3\app\public\mascot\zhihan.riv`
3. 刷新网页，[LiveSnowFoxStage.tsx](file:///D:/zhihu-hackathon-s3/app/src/components/LiveSnowFoxStage.tsx) 会自动检测到该文件并无缝切换为 [RiveMascotCanvas.tsx](file:///D:/zhihu-hackathon-s3/app/src/components/RiveMascotCanvas.tsx) 渲染，**零代码改动**。

### 方式 B：Live2D 模型（`.moc3` + `.model3.json`）

如果后续找到或制作了 Live2D Cubism 模型：
1. 安装 `pixi.js` 与 `pixi-live2d-display`，将模型资源包放到 `app/public/mascot/live2d/`；
2. 参照 `RiveMascotCanvas.tsx` 的统一 Props（`mood`、`isSpeaking`、`isWalking`、`eyeOffset`、`waveTriggerSeq`）新增一个 `Live2DMascotCanvas.tsx` 并在 `LiveSnowFoxStage.tsx` 中切换即可。

*(注：在没有 `.riv` 文件之前，页面会自动使用内置的全身多关节骨骼 + 二阶弹簧物理 2D 过渡立绘 [FoxRigIllustration.tsx](file:///D:/zhihu-hackathon-s3/app/src/components/FoxRigIllustration.tsx)。)*

---

## 二、当前语音配置

服务端读取 `app/.env.local` 的 SILICONFLOW_API_KEY。模型为 FunAudioLLM/CosyVoice2-0.5B；SILICONFLOW_VOICE_URI 留空时使用该模型的 diana，显式配置可覆盖。角色台词见 [对话规范](synctrip.md)。

短台词按一次完整发言生成，让模型根据每个意群的作用改变重音和速度。私聊第一句轻一些，提办法时回到日常语速；公开商量时读清地点和集合时间，选项之间只短停。确需分片时先检查首尾静音，保留辅音与呼吸，只在无声边界做短淡入淡出。不要在每个逗号后机械补相同长度的空白。

试听时重点听三个位置：第二个分句有没有重新起腔、句中有没有意外断开的空白、最后几个字有没有越拖越慢。静音或合成失败时仍显示完整文字。
