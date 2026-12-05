import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";
import type { FoxMood } from "@/lib/types";

export const runtime = "nodejs";

const EDGE_VOICE =
  process.env.EDGE_TTS_VOICE || "zh-CN-XiaoyiNeural";

const TTSSchema = z.object({
  text: z.string().min(1).max(220),
  mood: z
    .enum([
      "idle",
      "welcome",
      "privacy",
      "guard",
      "thinking",
      "present",
      "care",
    ])
    .optional()
    .default("idle"),
});

const CACHE_DIR = path.join(process.cwd(), ".data", "tts-cache");

function detectProvider(): {
  configured: boolean;
  provider: "azure" | "siliconflow" | "fish" | "edge-neural";
  model: string;
} {
  if (process.env.SILICONFLOW_API_KEY) {
    return {
      configured: true,
      provider: "siliconflow",
      model:
        process.env.SILICONFLOW_TTS_MODEL || "FunAudioLLM/CosyVoice2-0.5B",
    };
  }
  if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) {
    return { configured: true, provider: "azure", model: "zh-CN-XiaoyiNeural" };
  }
  if (process.env.FISH_AUDIO_API_KEY) {
    return {
      configured: true,
      provider: "fish",
      model: "fish-speech",
    };
  }
  return {
    configured: true,
    provider: "edge-neural",
    model: EDGE_VOICE,
  };
}

function getSpeedForMood(mood: FoxMood): number {
  switch (mood) {
    case "care":
      return 0.94;
    case "welcome":
      return 1.05;
    case "present":
      return 1.04;
    case "guard":
      return 1.04;
    case "privacy":
      return 1.0;
    case "thinking":
      return 0.96;
    default:
      return 1.0;
  }
}

function getEdgeProsodyForMood(mood: FoxMood): { rate: string; pitch: string } {
  switch (mood) {
    case "welcome":
      return { rate: "+4%", pitch: "+4Hz" };
    case "present":
      return { rate: "+5%", pitch: "+5Hz" };
    case "guard":
      return { rate: "+4%", pitch: "+3Hz" };
    case "care":
      return { rate: "-4%", pitch: "+1Hz" };
    case "privacy":
      return { rate: "-2%", pitch: "+2Hz" };
    case "thinking":
      return { rate: "-3%", pitch: "+1Hz" };
    default:
      return { rate: "+1%", pitch: "+3Hz" };
  }
}

function sanitizeForSsml(input: string): string {
  return input
    .replace(/&/g, "和")
    .replace(/[<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function synthesizeEdgeVoice(
  text: string,
  mood: FoxMood
): Promise<Buffer> {
  const safeText = sanitizeForSsml(text);
  const prosody = getEdgeProsodyForMood(mood);
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(
      EDGE_VOICE,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );
    const { audioStream } = tts.toStream(safeText, {
      rate: prosody.rate,
      pitch: prosody.pitch,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } finally {
    try {
      tts.close();
    } catch {
      // ignore socket teardown error
    }
  }
}

export async function GET() {
  return NextResponse.json(detectProvider());
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = TTSSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { configured: true, provider: "none", message: "请求参数不合法" },
        { status: 400 }
      );
    }

    const status = detectProvider();
    const { text, mood } = parsed.data;
    const speed = getSpeedForMood(mood);
    const prosody = getEdgeProsodyForMood(mood);
    const voiceKey =
      status.provider === "siliconflow"
        ? process.env.SILICONFLOW_VOICE_URI || `${status.model}:diana`
        : status.provider === "fish"
          ? process.env.FISH_AUDIO_REFERENCE_ID || "default"
          : `${EDGE_VOICE}:${prosody.rate}:${prosody.pitch}`;

    const hash = crypto
      .createHash("sha256")
      .update(`${status.provider === "siliconflow" ? "sf-flow-v2" : status.provider}:${status.model}:${voiceKey}:${mood}:${speed}:${text}`)
      .digest("hex")
      .slice(0, 24);
    const cachedPath = path.join(
      CACHE_DIR,
      `${status.provider}-${hash}.mp3`
    );

    if (fs.existsSync(cachedPath)) {
      const buf = fs.readFileSync(cachedPath);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    let audioBuffer: Buffer | null = null;

    if (status.provider === "azure") {
      const region = process.env.AZURE_SPEECH_REGION!;
      if (!/^[a-z0-9]+$/.test(region)) throw new Error("语音区域配置无效");
      const style = mood === "welcome" ? "affectionate" : mood === "present" ? "cheerful" : mood === "guard" ? "serious" : "gentle";
      const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        },
        body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="zh-CN"><voice name="zh-CN-XiaoyiNeural"><mstts:express-as style="${style}" styledegree="1.15">${escaped}</mstts:express-as></voice></speak>`,
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error(`情感语音服务返回 ${response.status}`);
      audioBuffer = Buffer.from(await response.arrayBuffer());
    } else if (status.provider === "siliconflow") {
      const delivery: Record<FoxMood, string> = {
        idle: "自然交谈，语速轻快，只有关键词稍加重音。",
        welcome: "像刚见到朋友，开头轻快一点，后半句自然落下来。",
        privacy: "像私下商量事情，声音放轻，保持日常说话速度。",
        guard: "平静地说明安排，重要信息清楚，语气不生硬。",
        thinking: "像边看路线边跟朋友商量，选项之间轻轻转折。",
        present: "自然地介绍走法，选项有轻重，集合时间读清楚。",
        care: "轻声接话，第一小句稍缓，提出办法时恢复正常语速。",
      };
      const sfRes = await fetch("https://api.siliconflow.cn/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.SILICONFLOW_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: status.model,
          input: `${delivery[mood]}短停连读，句尾自然收住。<|endofprompt|>${text}`,
          voice: voiceKey,
          response_format: "mp3",
          speed: mood === "welcome" ? 1.06 : 1.03,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!sfRes.ok) {
        const errText = await sfRes.text().catch(() => "");
        return NextResponse.json({
          configured: true,
          provider: "siliconflow",
          error: `SiliconFlow TTS 请求失败 (${sfRes.status}): ${errText.slice(0, 120)}`,
        });
      }
      audioBuffer = Buffer.from(await sfRes.arrayBuffer());
    } else if (status.provider === "fish") {
      const fishRes = await fetch("https://api.fish.audio/v1/tts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.FISH_AUDIO_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          format: "mp3",
          reference_id: process.env.FISH_AUDIO_REFERENCE_ID || undefined,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!fishRes.ok) {
        const errText = await fishRes.text().catch(() => "");
        return NextResponse.json({
          configured: true,
          provider: "fish",
          error: `Fish Audio TTS 请求失败 (${fishRes.status}): ${errText.slice(0, 120)}`,
        });
      }
      audioBuffer = Buffer.from(await fishRes.arrayBuffer());
    } else {
      audioBuffer = await synthesizeEdgeVoice(text, mood);
    }

    if (!audioBuffer || audioBuffer.length < 256) {
      return NextResponse.json({
        configured: true,
        provider: status.provider,
        error: "语音接口返回音频为空",
      });
    }

    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(cachedPath, audioBuffer);

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    return NextResponse.json({
      configured: true,
      provider: "edge-neural",
      error: err instanceof Error ? err.message : "TTS 合成异常",
    });
  }
}
