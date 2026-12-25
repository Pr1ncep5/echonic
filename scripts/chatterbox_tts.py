"""Chatterbox TTS API - Text-to-speech with voice cloning on Modal."""

import os
import re
from pathlib import Path

import modal

# Needs R2_ACCOUNT_ID and R2_BUCKET_NAME, which the app's .env already has. To deploy:
# uv run --no-project --env-file .env modal deploy scripts/chatterbox_tts.py

# Use this to test locally:
# uv run --no-project --env-file .env modal run scripts/chatterbox_tts.py \
#   --prompt "Hello from Chatterbox [chuckle]." \
#   --voice-key "voices/system/<voice-id>"

# Use this to test CURL:
# curl -X POST "https://<your-modal-endpoint>/generate" \
#   -H "Content-Type: application/json" \
#   -H "X-Api-Key: <your-api-key>" \
#   -d '{"prompt": "Hello from Chatterbox [chuckle].", "voice_key": "voices/system/<voice-id>"}' \
#   --output output.wav

# R2 cloud bucket mount (read-only, replaces Modal Volume)
# Only `modal deploy` and `modal run` need the two settings: Modal attaches the bucket before
# this file is loaded again on the server, where they are not set.
R2_BUCKET_NAME = os.environ["R2_BUCKET_NAME"] if modal.is_local() else "unused"
R2_ACCOUNT_ID = os.environ["R2_ACCOUNT_ID"] if modal.is_local() else "unused"
R2_MOUNT_PATH = "/r2"
r2_bucket = modal.CloudBucketMount(
    R2_BUCKET_NAME,
    bucket_endpoint_url=f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com",
    secret=modal.Secret.from_name("cloudflare-r2"),
    read_only=True,
)

# Modal setup
# 3.11 is the newest Python for this release: it needs a numpy that later ones cannot install.
image = modal.Image.debian_slim(python_version="3.11").uv_pip_install(
    "chatterbox-tts==0.1.6",
    "fastapi[standard]==0.124.4",
    "peft==0.18.0",
)
app = modal.App("chatterbox-tts", image=image)

# At 0.3 and lower Turbo can speak up to 30 seconds of nonsense. 0 it skips, as if it were 1.
MIN_TEMPERATURE = 0.5

# Turbo stops after 1000 speech tokens (about 40 seconds) however long the text is, and can
# speak nonsense before that. So longer text is spoken in chunks that are joined afterwards.
CHUNK_CHARS = 300
# The space is required, so "3.14" stays whole.
SENTENCE_END = re.compile(r"(?<=[.!?…])\s+")


def split_into_chunks(text: str, limit: int) -> list[str]:
    """Whole sentences packed into chunks of at most `limit` characters."""
    chunks: list[str] = []
    current = ""
    for sentence in SENTENCE_END.split(text):
        sentence = sentence.strip()
        # A sentence longer than a chunk is cut at a space, or mid-word if it has none.
        while len(sentence) > limit:
            cut = sentence.rfind(" ", 0, limit)
            cut = cut if cut > 0 else limit
            if current:
                chunks.append(current)
                current = ""
            chunks.append(sentence[:cut].strip())
            sentence = sentence[cut:].strip()
        if not sentence:
            continue
        if current and len(current) + 1 + len(sentence) > limit:
            chunks.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        chunks.append(current)
    return chunks


class VoiceNotFoundError(Exception):
    pass


def find_voice(voice_key: str) -> str:
    """The path of a Voice's sample. Refuses keys that lead out of the bucket, such as "../"."""
    bucket = Path(R2_MOUNT_PATH).resolve()
    path = (bucket / voice_key).resolve()
    if not path.is_relative_to(bucket) or not path.is_file():
        raise VoiceNotFoundError(f"Voice not found at '{voice_key}'")
    return str(path)


with image.imports():
    import io
    import threading

    import torch
    import torchaudio as ta
    from chatterbox.tts_turbo import ChatterboxTurboTTS
    from fastapi import (
        Depends,
        FastAPI,
        HTTPException,
        Security,
    )
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import StreamingResponse
    from fastapi.security import APIKeyHeader
    from pydantic import BaseModel, Field

    api_key_scheme = APIKeyHeader(
        name="x-api-key",
        scheme_name="ApiKeyAuth",
        auto_error=False,
    )

    def verify_api_key(x_api_key: str | None = Security(api_key_scheme)):
        expected = os.environ.get("CHATTERBOX_API_KEY", "")
        if not expected or x_api_key != expected:
            raise HTTPException(status_code=403, detail="Invalid API key")
        return x_api_key

    class TTSRequest(BaseModel):
        """Request model for text-to-speech generation."""

        prompt: str = Field(..., min_length=1, max_length=5000)
        voice_key: str = Field(..., min_length=1, max_length=300)
        temperature: float = Field(default=0.8, ge=0.0, le=2.0)
        top_p: float = Field(default=0.95, ge=0.0, le=1.0)
        top_k: int = Field(default=1000, ge=1, le=10000)
        repetition_penalty: float = Field(default=1.2, ge=1.0, le=2.0)
        norm_loudness: bool = Field(default=True)


@app.cls(
    gpu="a10g",
    scaledown_window=60 * 5,
    secrets=[
        modal.Secret.from_name("hf-token"),
        modal.Secret.from_name("chatterbox-api-key"),
        modal.Secret.from_name("cloudflare-r2"),
    ],
    volumes={R2_MOUNT_PATH: r2_bucket},
)
# Requests wait for each other, so Modal adds a server from the third one on. Up to 10 wait here
# meanwhile, since that is often faster than the new server's start.
@modal.concurrent(max_inputs=10, target_inputs=2)
class Chatterbox:
    @modal.enter()
    def load_model(self):
        self.model = ChatterboxTurboTTS.from_pretrained(device="cuda")
        # The model keeps the Voice of the request it is working on. Without the lock, two
        # requests at once could be spoken in each other's Voice.
        self.lock = threading.Lock()

    @modal.asgi_app()
    def serve(self):
        web_app = FastAPI(
            title="Chatterbox TTS API",
            description="Text-to-speech with voice cloning",
            docs_url="/docs",
            dependencies=[Depends(verify_api_key)],
        )
        web_app.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

        @web_app.post("/generate", responses={200: {"content": {"audio/wav": {}}}})
        def generate_speech(request: TTSRequest):
            try:
                audio_bytes = self.generate.local(
                    request.prompt,
                    request.voice_key,
                    request.temperature,
                    request.top_p,
                    request.top_k,
                    request.repetition_penalty,
                    request.norm_loudness,
                )
                return StreamingResponse(
                    io.BytesIO(audio_bytes),
                    media_type="audio/wav",
                )
            except VoiceNotFoundError as e:
                raise HTTPException(status_code=400, detail=str(e))
            except Exception as e:
                raise HTTPException(
                    status_code=500,
                    detail=f"Failed to generate audio: {e}",
                )

        return web_app

    @modal.method()
    def generate(
        self,
        prompt: str,
        voice_key: str,
        temperature: float = 0.8,
        top_p: float = 0.95,
        top_k: int = 1000,
        repetition_penalty: float = 1.2,
        norm_loudness: bool = True,
    ):
        audio_prompt_path = find_voice(voice_key)
        temperature = max(temperature, MIN_TEMPERATURE)
        # A prompt of only whitespace gives no chunks.
        chunks = split_into_chunks(prompt, CHUNK_CHARS) or [prompt]
        with self.lock:
            # Reads the Voice's sample once, not once per chunk.
            self.model.prepare_conditionals(
                audio_prompt_path, exaggeration=0.0, norm_loudness=norm_loudness
            )
            wav = torch.cat(
                [
                    self.model.generate(
                        chunk,
                        temperature=temperature,
                        top_p=top_p,
                        top_k=top_k,
                        repetition_penalty=repetition_penalty,
                    )
                    for chunk in chunks
                ],
                dim=-1,
            )

        buffer = io.BytesIO()
        ta.save(buffer, wav, self.model.sr, format="wav")
        buffer.seek(0)
        return buffer.read()


@app.local_entrypoint()
def test(
    prompt: str = "Chatterbox running on Modal [chuckle].",
    voice_key: str = "voices/system/default.wav",
    output_path: str = "/tmp/chatterbox-tts/output.wav",
    temperature: float = 0.8,
    top_p: float = 0.95,
    top_k: int = 1000,
    repetition_penalty: float = 1.2,
    norm_loudness: bool = True,
):
    import pathlib

    chatterbox = Chatterbox()
    audio_bytes = chatterbox.generate.remote(
        prompt=prompt,
        voice_key=voice_key,
        temperature=temperature,
        top_p=top_p,
        top_k=top_k,
        repetition_penalty=repetition_penalty,
        norm_loudness=norm_loudness,
    )

    output_file = pathlib.Path(output_path)
    output_file.parent.mkdir(parents=True, exist_ok=True)
    output_file.write_bytes(audio_bytes)
    print(f"Audio saved to {output_file}")
