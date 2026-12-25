import { useState } from "react";
import { Mic, Square } from "lucide-react";

import { cn } from "@/lib/utils";
import { useMicrophones } from "@/hooks/use-microphones";
import { MicrophonePicker } from "@/components/microphone-picker";
import { Button } from "@/components/ui/button";
import { SamplePreview } from "@/features/voices/components/sample-preview";
import { useAudioRecorder } from "@/features/voices/hooks/use-audio-recorder";

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function VoiceRecorder({
  file,
  onFileChange,
  isInvalid,
  isTrimming,
  onTrimmingChange,
}: {
  file: File | null;
  onFileChange: (file: File | null) => void;
  isInvalid?: boolean;
  isTrimming: boolean;
  onTrimmingChange: (isTrimming: boolean) => void;
}) {
  const {
    isRecording,
    elapsedTime,
    containerRef,
    error,
    startRecording,
    stopRecording,
    resetRecording,
  } = useAudioRecorder();
  const { microphones, requestAccess } = useMicrophones();
  const [microphoneId, setMicrophoneId] = useState<string>();
  // Falls back to the default while the chosen microphone is unplugged.
  const microphone = microphones.find(({ deviceId }) => deviceId === microphoneId);

  const handleStop = () => {
    stopRecording((blob) => {
      const recordedFile = new File([blob], "recording.wav", {
        type: "audio/wav",
      });
      onFileChange(recordedFile);
    });
  };

  const handleFileChange = (next: File | null) => {
    if (!next) resetRecording();
    onFileChange(next);
  };

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-destructive/50 bg-destructive/5 px-6 py-10">
        <p className="text-center text-sm text-destructive">{error}</p>
        <Button type="button" variant="outline" size="sm" onClick={resetRecording}>
          Try again
        </Button>
      </div>
    );
  }

  if (file) {
    return (
      <SamplePreview
        file={file}
        onFileChange={handleFileChange}
        isTrimming={isTrimming}
        onTrimmingChange={onTrimmingChange}
      />
    );
  }

  if (isRecording) {
    return (
      <div className="flex flex-col overflow-hidden rounded-2xl border">
        <div ref={containerRef} className="w-full" />
        <div className="flex items-center justify-between border-t p-4">
          <p className="text-[28px] font-semibold leading-[1.2] tracking-tight">
            {formatTime(elapsedTime)}
          </p>

          <Button type="button" variant="destructive" onClick={handleStop}>
            <Square className="size-3" />
            Stop
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border px-6 py-10",
        isInvalid && "border-destructive",
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-xl bg-muted">
        <Mic className="size-5 text-muted-foreground" />
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <p className="text-base font-semibold tracking-tight">Record your voice</p>
        <p className="text-center text-sm text-muted-foreground">
          Click record to start capturing audio
        </p>
      </div>

      <div className="flex max-w-full flex-col items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => startRecording(microphone?.deviceId)}
        >
          <Mic className="size-3.5" />
          Record
        </Button>
        <MicrophonePicker
          microphones={microphones}
          value={microphone}
          onChange={setMicrophoneId}
          onOpen={requestAccess}
        />
      </div>
    </div>
  );
}
