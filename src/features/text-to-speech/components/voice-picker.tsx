"use client";

import { useId, useState } from "react";
import { ChevronsUpDown, Pause, Play } from "lucide-react";
import { useSelector } from "@tanstack/react-form";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { VoiceAvatar } from "@/components/voice-avatar/voice-avatar";
import { VOICE_CATEGORY_LABELS } from "@/features/voices/data/voice-categories";
import { useAudioPlayback } from "@/hooks/use-audio-playback";
import { useTypedAppFormContext } from "@/hooks/use-app-form";

import { type TTSVoiceItem, useTTSVoices } from "../contexts/tts-voices-context";
import { ttsFormOptions } from "./text-to-speech-form";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

function languageName(tag: string) {
  try {
    return languageNames.of(tag) ?? tag;
  } catch {
    // `of` throws on a malformed tag, and one the create form offers is: es-ES_tradnl.
    return tag;
  }
}

/**
 * Every word typed must appear in the name, category or language. The default filter also
 * matches scattered letters, and searches the id that `value` holds.
 */
function matchesSearch(_value: string, search: string, keywords: string[] = []) {
  const text = keywords.join(" ").toLowerCase();
  const words = search.toLowerCase().split(/\s+/);
  return words.every((word) => text.includes(word)) ? 1 : 0;
}

function VoiceOption({
  voice,
  isSelected,
  onSelect,
}: {
  voice: TTSVoiceItem;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { isPlaying, isLoading, togglePlay } = useAudioPlayback(
    `/api/voices/${encodeURIComponent(voice.id)}`,
  );
  const category = VOICE_CATEGORY_LABELS[voice.category];
  const language = languageName(voice.language);

  return (
    <CommandItem
      // The id, because two Voices may have the same name.
      value={voice.id}
      keywords={[voice.name, category, language]}
      data-checked={isSelected}
      onSelect={onSelect}
    >
      <VoiceAvatar seed={voice.id} name={voice.name} className="size-7" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{voice.name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {category} · {language}
        </span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="rounded-full"
        aria-busy={isLoading}
        aria-label={isPlaying ? `Pause ${voice.name}` : `Play ${voice.name}`}
        // Playing a sample must not also choose the Voice and close the list, neither by
        // click nor by Enter, which the list otherwise takes for the highlighted Voice.
        onClick={(event) => {
          event.stopPropagation();
          togglePlay();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.stopPropagation();
        }}
      >
        {isLoading ? <Spinner /> : isPlaying ? <Pause /> : <Play />}
      </Button>
    </CommandItem>
  );
}

/** Chooses the Voice of the text-to-speech form: searchable, with a preview of each. */
export function VoicePicker() {
  const { customVoices, systemVoices, allVoices } = useTTSVoices();

  const form = useTypedAppFormContext(ttsFormOptions);
  const voiceId = useSelector(form.store, (s) => s.values.voiceId);
  const isSubmitting = useSelector(form.store, (s) => s.isSubmitting);

  const [open, setOpen] = useState(false);
  const contentId = useId();
  const labelId = useId();

  const selected = allVoices.find((voice) => voice.id === voiceId);
  // The form can hold a Voice that is in neither list, e.g. one deleted since.
  const placeholder = voiceId ? "Unavailable voice" : "Select a voice";

  const choose = (id: string) => {
    form.setFieldValue("voiceId", id);
    setOpen(false);
  };

  const group = (heading: string, voices: TTSVoiceItem[]) =>
    voices.length > 0 && (
      <CommandGroup heading={heading}>
        {voices.map((voice) => (
          <VoiceOption
            key={voice.id}
            voice={voice}
            isSelected={voice.id === voiceId}
            onSelect={() => choose(voice.id)}
          />
        ))}
      </CommandGroup>
    );

  return (
    <Field>
      <FieldLabel id={labelId}>Voice</FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            // Button-triggered popover is the standard (shadcn) combobox pattern
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="combobox"
            aria-controls={contentId}
            aria-expanded={open}
            aria-labelledby={labelId}
            disabled={isSubmitting}
            className="h-auto w-full justify-start gap-2 bg-background px-2 py-1.5 font-normal"
          >
            {selected && <VoiceAvatar seed={selected.id} name={selected.name} className="size-8" />}
            <span className="flex min-w-0 flex-1 flex-col text-left">
              <span className="truncate text-sm font-medium tracking-tight">
                {selected?.name ?? placeholder}
              </span>
              {selected && (
                <span className="truncate text-xs text-muted-foreground">
                  {VOICE_CATEGORY_LABELS[selected.category]}
                </span>
              )}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>

        <PopoverContent id={contentId} className="w-(--radix-popover-trigger-width) min-w-72 p-0">
          <Command label="Search voices" filter={matchesSearch} defaultValue={voiceId}>
            <CommandInput placeholder="Search voices..." />
            <CommandList>
              <CommandEmpty>No voice found.</CommandEmpty>
              {group("Custom voices", customVoices)}
              {customVoices.length > 0 && systemVoices.length > 0 && <CommandSeparator />}
              {group("System voices", systemVoices)}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </Field>
  );
}
