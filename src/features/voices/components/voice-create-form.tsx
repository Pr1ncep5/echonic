"use client";

import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useForm } from "@tanstack/react-form";
import { AlignLeft, Layers, Tag } from "lucide-react";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VOICE_CATEGORIES, VOICE_CATEGORY_LABELS } from "@/features/voices/data/voice-categories";
import { LanguageCombobox } from "@/features/voices/components/language-combobox";
import { SampleInput } from "@/features/voices/components/sample-input";
import { CreateVoiceRequestError, useCreateVoice } from "@/features/voices/hooks/use-create-voice";
import {
  VOICE_DESCRIPTION_MAX_LENGTH,
  VOICE_NAME_MAX_LENGTH,
} from "@/features/voices/data/upload-limits";

const voiceCreateFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(VOICE_NAME_MAX_LENGTH, `Name must be at most ${VOICE_NAME_MAX_LENGTH} characters`),
  file: z
    .instanceof(File, { message: "An audio file is required" })
    .nullable()
    .refine((f) => f !== null, "An audio file is required"),
  category: z.string().min(1, "A category is required"),
  language: z.string().min(1, "A language is required"),
  description: z
    .string()
    .max(
      VOICE_DESCRIPTION_MAX_LENGTH,
      `Description must be at most ${VOICE_DESCRIPTION_MAX_LENGTH} characters`,
    ),
  consent: z.boolean().refine((given) => given, "Confirm that you may clone this voice"),
});

type VoiceCreateFormValues = z.input<typeof voiceCreateFormSchema>;

interface VoiceCreateFormProps {
  scrollable?: boolean;
  footer?: (submit: React.ReactNode) => React.ReactNode;
  /** `code` is set for failures the caller handles specially, e.g. SUBSCRIPTION_REQUIRED. */
  onError?: (message: string, code?: string) => void;
}

export function VoiceCreateForm({ scrollable, footer, onError }: VoiceCreateFormProps) {
  const [isTrimming, setIsTrimming] = useState(false);
  const createVoice = useCreateVoice();

  const defaultValues: VoiceCreateFormValues = {
    name: "",
    file: null,
    category: "GENERAL",
    language: "en-US",
    description: "",
    consent: false,
  };

  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: voiceCreateFormSchema,
    },
    onSubmit: async ({ value }) => {
      if (!value.file) return;

      try {
        await createVoice.mutateAsync({
          name: value.name,
          file: value.file,
          category: value.category,
          language: value.language,
          description: value.description || undefined,
        });

        toast.success("Voice created successfully!");
        form.reset();
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create voice";

        if (onError) {
          onError(message, error instanceof CreateVoiceRequestError ? error.code : undefined);
        } else {
          toast.error(message);
        }
      }
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className={cn("flex min-w-0 flex-col", scrollable ? "min-h-0 flex-1" : "gap-6")}
    >
      <div
        className={cn(
          scrollable
            ? "no-scrollbar flex flex-col gap-6 overflow-y-auto px-4"
            : "flex flex-col gap-6",
        )}
      >
        <form.Field name="file">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            const handleFileChange = (file: File | null) => {
              // The trim editor belongs to the sample it was opened on.
              setIsTrimming(false);
              field.handleChange(file);
            };

            return (
              <Field data-invalid={isInvalid}>
                <SampleInput
                  file={field.state.value}
                  onFileChange={handleFileChange}
                  isInvalid={isInvalid}
                  isTrimming={isTrimming}
                  onTrimmingChange={setIsTrimming}
                />
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="name">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-0 flex h-full w-11 items-center justify-center">
                    <Tag className="size-4 text-muted-foreground" />
                  </div>
                  <Input
                    id={field.name}
                    placeholder="Voice name"
                    aria-label="Voice name"
                    maxLength={VOICE_NAME_MAX_LENGTH}
                    aria-invalid={isInvalid}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    className="pl-10"
                  />
                </div>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="category">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-0 flex h-full w-11 items-center justify-center">
                    <Layers className="size-4 text-muted-foreground" />
                  </div>
                  <Select value={field.state.value} onValueChange={field.handleChange}>
                    <SelectTrigger className="w-full pl-10">
                      <SelectValue placeholder="Select category..." />
                    </SelectTrigger>
                    <SelectContent>
                      {VOICE_CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {VOICE_CATEGORY_LABELS[cat]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="language">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <LanguageCombobox
                  value={field.state.value}
                  onChange={field.handleChange}
                  isInvalid={isInvalid}
                />
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="description">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-0 flex h-full w-11 items-center justify-center">
                    <AlignLeft className="size-4 text-muted-foreground" />
                  </div>
                  <Textarea
                    id={field.name}
                    placeholder="Describe this voice..."
                    aria-label="Description"
                    maxLength={VOICE_DESCRIPTION_MAX_LENGTH}
                    aria-invalid={isInvalid}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    className="min-h-20 pl-10"
                    rows={3}
                  />
                </div>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="consent">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <label htmlFor={field.name} className="flex items-start gap-3 text-sm leading-snug">
                  <Checkbox
                    id={field.name}
                    className="mt-0.5"
                    checked={field.state.value}
                    aria-invalid={isInvalid}
                    onCheckedChange={(checked) => field.handleChange(checked === true)}
                    onBlur={field.handleBlur}
                  />
                  <span className="text-muted-foreground">
                    This is my own voice, or I have the speaker&apos;s permission to clone it. I
                    won&apos;t use it to impersonate anyone or to mislead.
                  </span>
                </label>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Subscribe
          selector={(s) => ({
            isSubmitting: s.isSubmitting,
          })}
        >
          {({ isSubmitting }) => {
            const submitButton = (
              <Button type="submit" disabled={isSubmitting || isTrimming}>
                {isSubmitting
                  ? "Creating..."
                  : isTrimming
                    ? "Finish trimming first"
                    : "Create voice"}
              </Button>
            );

            return footer ? footer(submitButton) : submitButton;
          }}
        </form.Subscribe>
      </div>
    </form>
  );
}
