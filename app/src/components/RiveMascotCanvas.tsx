"use client";

import { useEffect } from "react";
import { useRive, useStateMachineInput } from "@rive-app/react-canvas";
import type { FoxMood } from "@/lib/types";

interface RiveMascotCanvasProps {
  mood: FoxMood;
  isSpeaking: boolean;
  isWalking: boolean;
  eyeOffset: { x: number; y: number };
  waveTriggerSeq: number;
  size?: number;
}

const MOOD_INDEX: Record<FoxMood, number> = {
  idle: 0,
  privacy: 1,
  guard: 6,
  thinking: 2,
  present: 3,
  care: 4,
  welcome: 5,
};

/**
 * Rive (.riv) 2D 骨骼运行时渲染器：
 * 只要将制作或导出的骨骼文件放入 app/public/mascot/zhihan.riv，
 * 本组件会自动接管渲染并同步 mood / isSpeaking / isWalking / lookX / lookY / wave 状态机输入。
 */
export function RiveMascotCanvas({
  mood,
  isSpeaking,
  isWalking,
  eyeOffset,
  waveTriggerSeq,
  size = 136,
}: RiveMascotCanvasProps) {
  const STATE_MACHINE = "State Machine 1";

  const { RiveComponent, rive } = useRive({
    src: "/mascot/zhihan.riv",
    stateMachines: STATE_MACHINE,
    autoplay: true,
  });

  const moodInput = useStateMachineInput(rive, STATE_MACHINE, "mood");
  const speakingInput = useStateMachineInput(rive, STATE_MACHINE, "isSpeaking");
  const walkingInput = useStateMachineInput(rive, STATE_MACHINE, "isWalking");
  const lookXInput = useStateMachineInput(rive, STATE_MACHINE, "lookX");
  const lookYInput = useStateMachineInput(rive, STATE_MACHINE, "lookY");
  const waveInput = useStateMachineInput(rive, STATE_MACHINE, "wave");

  useEffect(() => {
    if (moodInput) moodInput.value = MOOD_INDEX[mood];
  }, [mood, moodInput]);

  useEffect(() => {
    if (speakingInput) speakingInput.value = isSpeaking;
  }, [isSpeaking, speakingInput]);

  useEffect(() => {
    if (walkingInput) walkingInput.value = isWalking;
  }, [isWalking, walkingInput]);

  useEffect(() => {
    if (lookXInput) lookXInput.value = Math.round(eyeOffset.x * 100);
    if (lookYInput) lookYInput.value = Math.round(eyeOffset.y * 100);
  }, [eyeOffset, lookXInput, lookYInput]);

  useEffect(() => {
    if (waveTriggerSeq > 0 && waveInput) {
      waveInput.fire();
    }
  }, [waveTriggerSeq, waveInput]);

  return (
    <div style={{ width: size, height: size }} className="select-none">
      <RiveComponent className="w-full h-full" />
    </div>
  );
}
