"use client";

import type { FoxMood } from "./types";

export interface VoiceCallbacks {
  onStart?: () => void;
  onAmplitude?: (amp: number) => void;
  onEnd?: () => void;
  onAutoplayBlocked?: () => void;
  onUnconfigured?: (message: string) => void;
}

class FoxVoiceController {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private rafId: number | null = null;
  private pulseTimer: number | null = null;
  private currentUrl: string | null = null;
  private seq = 0;

  stop() {
    this.seq += 1;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
  }

  async speak(text: string, mood: FoxMood, cb: VoiceCallbacks = {}) {
    const clean = text.trim().slice(0, 220);
    if (!clean || typeof window === "undefined") {
      cb.onEnd?.();
      return;
    }

    this.stop();
    const mySeq = this.seq;

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, mood }),
      });

      if (mySeq !== this.seq) return;

      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("audio/")) {
        const blob = await res.blob();
        if (mySeq !== this.seq) return;
        await this.playAudioBlob(blob, mySeq, cb);
        return;
      }

      const info = (await res.json().catch(() => ({}))) as {
        configured?: boolean;
        message?: string;
        error?: string;
      };
      if (info.configured === false) {
        cb.onUnconfigured?.(info.message || "尚未配置 10 岁男童自然语音密钥");
      }
    } catch {
      // 网络异常或未配语音时静默结束，绝不制造假口型闪烁
    }

    if (mySeq !== this.seq) return;
    cb.onAmplitude?.(0);
    cb.onEnd?.();
  }

  private runSilentLipPulse(
    text: string,
    mySeq: number,
    cb: VoiceCallbacks
  ) {
    const durationMs = Math.min(3400, Math.max(1200, text.length * 75));
    const startedAt = performance.now();
    cb.onStart?.();
    this.pulseTimer = window.setInterval(() => {
      if (mySeq !== this.seq) return;
      const elapsed = performance.now() - startedAt;
      if (elapsed >= durationMs) {
        if (this.pulseTimer !== null) {
          window.clearInterval(this.pulseTimer);
          this.pulseTimer = null;
        }
        cb.onAmplitude?.(0);
        cb.onEnd?.();
        return;
      }
      const wave = 0.22 + 0.48 * Math.abs(Math.sin(elapsed * 0.015));
      cb.onAmplitude?.(wave);
    }, 80);
  }

  private async playAudioBlob(
    blob: Blob,
    mySeq: number,
    cb: VoiceCallbacks
  ): Promise<boolean> {
    const url = URL.createObjectURL(blob);
    this.currentUrl = url;
    const audio = new Audio(url);
    this.audio = audio;

    let analyser: AnalyserNode | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;

    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) {
        if (!this.audioCtx) {
          this.audioCtx = new Ctx();
        }
        if (this.audioCtx.state === "suspended") {
          await this.audioCtx.resume().catch(() => {});
        }
        const source = this.audioCtx.createMediaElementSource(audio);
        analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(this.audioCtx.destination);
        dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
    } catch {
      analyser = null;
    }

    const pump = () => {
      if (mySeq !== this.seq || !this.audio || this.audio.paused) return;
      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length / 255;
        cb.onAmplitude?.(Math.min(1, avg * 2.6));
      } else {
        const t = performance.now() * 0.018;
        cb.onAmplitude?.(0.3 + 0.45 * Math.abs(Math.sin(t)));
      }
      this.rafId = requestAnimationFrame(pump);
    };

    audio.onended = () => {
      if (mySeq !== this.seq) return;
      if (this.rafId !== null) cancelAnimationFrame(this.rafId);
      cb.onAmplitude?.(0);
      cb.onEnd?.();
    };

    try {
      await audio.play();
      if (mySeq !== this.seq) {
        audio.pause();
        return true;
      }
      cb.onStart?.();
      this.rafId = requestAnimationFrame(pump);
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        cb.onAutoplayBlocked?.();
        cb.onEnd?.();
        return true;
      }
      return false;
    }
  }
}

export const foxVoice = new FoxVoiceController();
