import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const apiKey = process.env.SILICONFLOW_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "请先在 app/.env.local 配置 SILICONFLOW_API_KEY 后再上传参考音频。" },
      { status: 400 }
    );
  }

  try {
    const form = await req.formData();
    const audioFile = form.get("audio");
    const referenceText = String(form.get("referenceText") || "").trim();
    const customName =
      String(form.get("customName") || "zhihan_boy_10y").trim() ||
      "zhihan_boy_10y";

    if (!(audioFile instanceof File)) {
      return NextResponse.json(
        { error: "请上传 5-15 秒的 10 岁男童参考音频文件（MP3/WAV）。" },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await audioFile.arrayBuffer());
    const mime = audioFile.type || "audio/mpeg";
    const base64Audio = `data:${mime};base64,${buf.toString("base64")}`;
    const model =
      process.env.SILICONFLOW_TTS_MODEL || "FunAudioLLM/CosyVoice2-0.5B";

    const sfRes = await fetch(
      "https://api.siliconflow.cn/v1/uploads/audio/voice",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          customName,
          audio: base64Audio,
          text: referenceText,
        }),
        signal: AbortSignal.timeout(15000),
      }
    );

    const data = (await sfRes.json()) as { uri?: string; message?: string };
    if (!sfRes.ok || !data.uri) {
      return NextResponse.json(
        { error: data.message || `上传音色失败 (${sfRes.status})` },
        { status: sfRes.status || 500 }
      );
    }

    return NextResponse.json({
      uri: data.uri,
      envHint: `SILICONFLOW_VOICE_URI=${data.uri}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "音色克隆请求失败" },
      { status: 500 }
    );
  }
}
