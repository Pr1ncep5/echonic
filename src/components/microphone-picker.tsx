"use client";

import { ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Microphone } from "@/hooks/use-microphones";

const SYSTEM_DEFAULT = "default";

/** Chooses the microphone to record with. No `value` means the system's default one. */
export function MicrophonePicker({
  microphones,
  value,
  onChange,
  onOpen,
}: {
  microphones: Microphone[];
  value: Microphone | undefined;
  onChange: (deviceId: string | undefined) => void;
  onOpen: () => void;
}) {
  const label = value?.label ?? "Default microphone";

  return (
    <DropdownMenu onOpenChange={(open) => open && onOpen()}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-w-full text-muted-foreground"
          aria-label={`Microphone: ${label}`}
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="size-3.5 opacity-50" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="center" className="w-72">
        <DropdownMenuRadioGroup
          value={value?.deviceId ?? SYSTEM_DEFAULT}
          onValueChange={(id) => onChange(id === SYSTEM_DEFAULT ? undefined : id)}
        >
          <DropdownMenuRadioItem value={SYSTEM_DEFAULT}>Default microphone</DropdownMenuRadioItem>
          {microphones.map((microphone) => (
            <DropdownMenuRadioItem key={microphone.deviceId} value={microphone.deviceId}>
              {microphone.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {microphones.length === 0 && (
          <DropdownMenuLabel className="font-normal">
            Allow microphone access to choose another one.
          </DropdownMenuLabel>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
