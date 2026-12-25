const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

/** The part of `channels` between two times in seconds, mixed down to one channel. */
export function sliceToMono(
  channels: readonly Float32Array[],
  sampleRate: number,
  startSeconds: number,
  endSeconds: number,
): Float32Array {
  const length = channels[0]?.length ?? 0;
  const from = Math.max(0, startSeconds);
  // The duration is rounded, not the end: rounding both ends could drop a sample, and a
  // stretch of exactly the minimum length would then be refused as too short.
  const samples = Math.max(0, Math.round((endSeconds - from) * sampleRate));
  const start = Math.min(length, Math.round(from * sampleRate));
  const end = Math.min(length, start + samples);

  const mono = new Float32Array(end - start);
  for (const channel of channels) {
    for (let index = start; index < end; index++) {
      mono[index - start] = (mono[index - start] ?? 0) + (channel[index] ?? 0) / channels.length;
    }
  }
  return mono;
}

/** The longest audio that `encodeWav` fits in this many bytes. */
export function maxWavSeconds(maxBytes: number, sampleRate: number): number {
  return Math.floor((maxBytes - HEADER_BYTES) / (sampleRate * BYTES_PER_SAMPLE));
}

/** Mono samples in the range -1 to 1 as a 16-bit PCM WAV file. */
export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index++) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true); // size of the format chunk
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true); // bytes per second
  view.setUint16(32, BYTES_PER_SAMPLE, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  writeText(36, "data");
  view.setUint32(40, dataBytes, true);

  for (let index = 0; index < samples.length; index++) {
    // Louder than full scale would wrap around into noise, so it is clipped instead.
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(
      HEADER_BYTES + index * BYTES_PER_SAMPLE,
      Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff),
      true,
    );
  }

  return buffer;
}
