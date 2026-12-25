import { useDropzone } from "react-dropzone";
import { AudioLines, FolderOpen, Mic, Upload } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SamplePreview } from "@/features/voices/components/sample-preview";
import { VoiceRecorder } from "@/features/voices/components/voice-recorder";
import { MAX_UPLOAD_SIZE_BYTES } from "@/features/voices/data/upload-limits";

interface SampleInputProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  isInvalid?: boolean;
  isTrimming: boolean;
  onTrimmingChange: (isTrimming: boolean) => void;
}

function FileDropzone({
  file,
  onFileChange,
  isInvalid,
  isTrimming,
  onTrimmingChange,
}: SampleInputProps) {
  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    accept: { "audio/*": [] },
    maxSize: MAX_UPLOAD_SIZE_BYTES,
    multiple: false,
    onDrop: (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        onFileChange(acceptedFiles[0]);
      }
    },
  });

  if (file) {
    return (
      <SamplePreview
        file={file}
        onFileChange={onFileChange}
        isTrimming={isTrimming}
        onTrimmingChange={onTrimmingChange}
      />
    );
  }

  return (
    <div
      {...getRootProps()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border px-6 py-10 transition-colors",
        isDragReject || isInvalid ? "border-destructive" : isDragActive ? "border-primary" : "",
      )}
    >
      <input {...getInputProps()} />
      <div className="flex size-12 items-center justify-center rounded-xl bg-muted">
        <AudioLines className="size-5 text-muted-foreground" />
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <p className="text-base font-semibold tracking-tight">Upload your audio file</p>

        <p className="text-center text-sm text-muted-foreground">
          Supports all audio formats, max size 20MB
        </p>
      </div>

      <Button type="button" variant="outline" size="sm">
        <FolderOpen className="size-3.5" />
        Upload file
      </Button>
    </div>
  );
}

/** The audio sample a Custom voice is cloned from: uploaded or recorded. */
export function SampleInput(props: SampleInputProps) {
  return (
    <Tabs defaultValue="upload">
      <TabsList className="h-11! w-full">
        <TabsTrigger value="upload">
          <Upload className="size-3.5" />
          Upload
        </TabsTrigger>

        <TabsTrigger value="record">
          <Mic className="size-3.5" />
          Record
        </TabsTrigger>
      </TabsList>

      <TabsContent value="upload">
        <FileDropzone {...props} />
      </TabsContent>

      <TabsContent value="record">
        <VoiceRecorder {...props} />
      </TabsContent>
    </Tabs>
  );
}
