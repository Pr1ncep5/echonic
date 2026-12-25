import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useTRPC } from "@/trpc/client";

const createVoiceErrorSchema = z.object({
  error: z.string().optional(),
  code: z.string().optional(),
});

/** `code` is set for failures the caller handles specially, e.g. SUBSCRIPTION_REQUIRED. */
export class CreateVoiceRequestError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Uploads an audio sample and creates a Custom voice from it. */
export function useCreateVoice() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      name,
      file,
      category,
      language,
      description,
    }: {
      name: string;
      file: File;
      category: string;
      language: string;
      description?: string;
    }) => {
      const params = new URLSearchParams({
        name,
        category,
        language,
        // Only sent after the form's consent checkbox has been ticked.
        consent: "true",
      });
      if (description) {
        params.set("description", description);
      }

      const response = await fetch(`/api/voices/create?${params.toString()}`, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!response.ok) {
        const body = createVoiceErrorSchema.safeParse(await response.json().catch(() => null));
        throw new CreateVoiceRequestError(
          body.data?.error ?? "Failed to create voice",
          body.data?.code,
        );
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: trpc.voices.getAll.queryKey() });
    },
  });
}
