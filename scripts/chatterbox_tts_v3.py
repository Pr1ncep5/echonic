"""Chatterbox TTS API - Text-to-speech with voice cloning on Modal."""

import os
import re
from pathlib import Path

import modal

# Two models share one GPU. English goes to Turbo, which performs Tags such as [laugh] but
# ignores exaggeration and cfg_weight. Every other language goes to Multilingual V3, which
# has exaggeration and cfg_weight but no Tags.

# Needs R2_ACCOUNT_ID and R2_BUCKET_NAME, which the app's .env already has. To deploy:
# uv run --no-project --env-file .env modal deploy scripts/chatterbox_tts_v3.py

# Use this to test locally:
# uv run --no-project --env-file .env modal run scripts/chatterbox_tts_v3.py \
#   --prompt "Hello from Chatterbox [chuckle]." \
#   --voice-key "voices/system/<voice-id>"
# uv run --no-project --env-file .env modal run scripts/chatterbox_tts_v3.py \
#   --prompt "Bonjour et bienvenue !" --language fr \
#   --voice-key "voices/system/<voice-id>"

# Use this to test CURL:
# curl -X POST "https://<your-modal-endpoint>/generate" \
#   -H "Content-Type: application/json" \
#   -H "X-Api-Key: <your-api-key>" \
#   -d '{"prompt": "Hello from Chatterbox [chuckle].", "voice_key": "voices/system/<voice-id>"}' \
#   --output output.wav

# R2 cloud bucket mount (read-only, replaces Modal Volume).
# The "cloudflare-r2" secret must hold the R2 keys under the names AWS_ACCESS_KEY_ID and
# AWS_SECRET_ACCESS_KEY: Modal only reads those two, because R2 speaks the S3 protocol.
# Under any other name the mount fails with "Failed to mount cloud bucket".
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

# Multilingual V3 is in no PyPI release (0.1.6 and 0.1.7 only have V2), so the package is
# installed from GitHub. The project was retired in August 2026; the commit is pinned so a
# rebuild always gets the same code.
CHATTERBOX_COMMIT = "ab55923c27757c90cfcc407baa57dc25a7d25217"

# Modal setup
image = (
    modal.Image.debian_slim(python_version="3.13")
    .apt_install("git")
    .uv_pip_install(
        f"chatterbox-tts @ git+https://github.com/resemble-ai/chatterbox.git@{CHATTERBOX_COMMIT}",
        "fastapi[standard]==0.124.4",
        "peft==0.18.0",
    )
)
# A different name from chatterbox_tts.py ("chatterbox-tts"), so deploying this file adds a
# second app next to the one in production and never replaces it. Rename it back when V3
# takes over.
app = modal.App("chatterbox-tts-v3", image=image)

# At 0.3 and lower Turbo can speak up to 30 seconds of nonsense. 0 it skips, as if it were 1,
# and Multilingual divides by it, which crashes the GPU for every request that follows.
MIN_TEMPERATURE = 0.5

# Both models stop after 1000 speech tokens (about 40 seconds) however long the text is, and
# Turbo can speak nonsense before that. So longer text is spoken in chunks that are joined
# afterwards. Chinese, Japanese and Korean say far more per character.
CHUNK_CHARS = 300
CHUNK_CHARS_DENSE = 100
DENSE_LANGUAGES = {"zh", "ja", "ko"}

# After Latin, Arabic and Hindi sentence ends a space is required, so "3.14" stays whole;
# Chinese and Japanese sentence ends have no space after them.
SENTENCE_END = re.compile(r"(?<=[.!?…؟।])\s+|(?<=[。！？])\s*")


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
    from typing import Literal

    import torch
    import torchaudio as ta
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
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
        # The 23 languages of Chatterbox Multilingual. "en" is spoken by Turbo.
        language: Literal[
            "ar", "da", "de", "el", "en", "es", "fi", "fr", "he", "hi", "it", "ja",
            "ko", "ms", "nl", "no", "pl", "pt", "ru", "sv", "sw", "tr", "zh",
        ] = "en"  # fmt: skip
        # Used by Multilingual only; Turbo ignores both.
        exaggeration: float = Field(default=0.5, ge=0.25, le=2.0)
        cfg_weight: float = Field(default=0.5, ge=0.0, le=1.0)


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
        self.turbo = ChatterboxTurboTTS.from_pretrained(device="cuda")
        self.multilingual = ChatterboxMultilingualTTS.from_pretrained(device="cuda", t3_model="v3")
        # Each model keeps the Voice of the request it is working on. Without the lock, two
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
                    request.language,
                    request.exaggeration,
                    request.cfg_weight,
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
        language: str = "en",
        exaggeration: float = 0.5,
        cfg_weight: float = 0.5,
    ):
        audio_prompt_path = find_voice(voice_key)
        temperature = max(temperature, MIN_TEMPERATURE)
        limit = CHUNK_CHARS_DENSE if language in DENSE_LANGUAGES else CHUNK_CHARS
        # A prompt of only whitespace gives no chunks.
        chunks = split_into_chunks(prompt, limit) or [prompt]
        # Both models read the Voice's sample once, not once per chunk.
        with self.lock:
            if language == "en":
                sample_rate = self.turbo.sr
                self.turbo.prepare_conditionals(
                    audio_prompt_path, exaggeration=0.0, norm_loudness=norm_loudness
                )
                wav = torch.cat(
                    [
                        self.turbo.generate(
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
            else:
                sample_rate = self.multilingual.sr
                self.multilingual.prepare_conditionals(audio_prompt_path, exaggeration=exaggeration)
                # Multilingual has no top_k and no loudness normalisation.
                wav = torch.cat(
                    [
                        self.multilingual.generate(
                            chunk,
                            language_id=language,
                            exaggeration=exaggeration,
                            cfg_weight=cfg_weight,
                            temperature=temperature,
                            top_p=top_p,
                            repetition_penalty=repetition_penalty,
                        )
                        for chunk in chunks
                    ],
                    dim=-1,
                )

        buffer = io.BytesIO()
        ta.save(buffer, wav, sample_rate, format="wav")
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
    language: str = "en",
    exaggeration: float = 0.5,
    cfg_weight: float = 0.5,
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
        language=language,
        exaggeration=exaggeration,
        cfg_weight=cfg_weight,
    )

    output_file = pathlib.Path(output_path)
    output_file.parent.mkdir(parents=True, exist_ok=True)
    output_file.write_bytes(audio_bytes)
    print(f"Audio saved to {output_file}")