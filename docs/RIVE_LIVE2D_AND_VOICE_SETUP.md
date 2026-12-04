# 2D 骨骼模型（Rive / Live2D）与 10 岁男童自然语音接入指南

> 本文档面向「知伴 · SyncTrip」团队：代码侧的 Rive 运行时加载器、跨页安静走位舞台、以及硅基流动 `CosyVoice2` / `Fish Audio` 童声后端均已接通，只需按下面两步放入模型文件或填入密钥即可直接生效。

---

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

## 二、如何 3 分钟接入“10 岁可爱稚嫩小男孩”自然音色

微软 `YunxiNeural` 机械音已彻底移除。当前后端 [api/tts/route.ts](file:///D:/zhihu-hackathon-s3/app/src/app/api/tts/route.ts) 原生支持 **硅基流动 `CosyVoice2-0.5B`** 与 **`Fish Audio`**（均支持零样本声音复刻，呼吸感和少儿稚嫩感很自然）。

### 推荐方案：硅基流动 SiliconFlow（注册送免费额度）

1. **拿 API Key**：注册登录硅基流动控制台，创建一个 API Key。
2. **准备 5–15 秒 10 岁小男孩干净录音**：找一段清晰、无背景音乐的小男孩说话音频（MP3/WAV）及对应的台词文字。
3. **在 `app/.env.local` 填入 Key**（参考 [app/.env.example](file:///D:/zhihu-hackathon-s3/app/.env.example)，`.env.local` 不会被传到 GitHub）：
   ```env
   SILICONFLOW_API_KEY=你的硅基流动Key
   SILICONFLOW_TTS_MODEL=FunAudioLLM/CosyVoice2-0.5B
   SILICONFLOW_VOICE_URI=
   ```
4. **一键上传克隆音色 URI**：重启本地服务后，调用已写好的 `POST /api/tts/clone`（传入 `audio` 文件和 `referenceText`），或在硅基流动官网控制台上传，拿到返回的 `speech:...` URI 后填进 `SILICONFLOW_VOICE_URI=...`，重启服务即刻全站发声（同句自动本地缓存 MP3，不重复扣费）。

### 备选方案：Fish Audio

若使用 Fish Audio，在 `app/.env.local` 填入以下两行即可自动走 Fish Audio 通道：
```env
FISH_AUDIO_API_KEY=你的FishAudioKey
FISH_AUDIO_REFERENCE_ID=你选定或克隆的10岁男童音色ID
```
