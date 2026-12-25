"""Speech-to-text with the time of each word, as an API on Modal.

Optional: without it, the features of the app that need it are switched off.

It takes the same API key as Chatterbox, from the Modal secret "chatterbox-api-key", which
holds CHATTERBOX_API_KEY. It has no access to our storage: callers send the audio.

    modal run scripts/speech_service.py --path recording.wav   # try it, without deploying
    modal deploy scripts/speech_service.py

    curl -X POST "https://<your-modal-endpoint>/transcribe?language=en" \
        -H "X-Api-Key: <your-api-key>" --data-binary @recording.wav
"""

from typing import TypedDict

import modal

MODEL = "openai/whisper-large-v3-turbo"
# Pinned, so that a rebuild always gets the same model.
MODEL_REVISION = "41f01f3fe87f28c78e2fbf8b568835947dd65ed9"
SAMPLE_RATE = 16_000  # What Whisper listens at.

# The longest text the app accepts gives an uncompressed WAV of about 35 MB.
MAX_AUDIO_BYTES = 64 * 1024 * 1024
# That text takes about 6 minutes to say. A small file can hold hours of audio, all on the GPU.
MAX_AUDIO_SECONDS = 15 * 60

# What browsers record and our own WAV files. ffmpeg also reads formats that point to other files
# or addresses (playlists, for example), which must never be opened for a caller.
AUDIO_FORMATS = "wav,matroska,webm,mov,mp4,ogg,mp3,flac,aac"

image = (
    modal.Image.debian_slim(python_version="3.13")
    .apt_install("ffmpeg")
    .uv_pip_install(
        "torch==2.16.0",
        "transformers==5.27.1",
        "accelerate==1.16.0",
        "fastapi==0.168.4",
    )
    # Part of the image, so that a cold start does not download 1.6 GB.
    .run_commands(f"hf download {MODEL} --revision {MODEL_REVISION}")
    .env({"HF_HUB_OFFLINE": "1"})
)
app = modal.App("echonic-speech", image=image)

with image.imports():
    import os
    import secrets
    import subprocess
    import tempfile
    import threading
    from collections.abc import Callable
    from typing import Annotated

    import numpy as np
    import torch
    from fastapi import Depends, FastAPI, HTTPException, Query, Request, Security
    from fastapi.concurrency import run_in_threadpool
    from fastapi.security import APIKeyHeader
    from transformers import pipeline
    from transformers.models.whisper.tokenization_whisper import LANGUAGES


class Word(TypedDict):
    text: str
    # Seconds from the start of the audio.
    start: float
    end: float


class Transcription(TypedDict):
    text: str
    words: list[Word]


class UnreadableAudioError(Exception):
    pass


class AudioTooLongError(Exception):
    pass


def decode(audio: bytes) -> "np.ndarray":
    """The audio as mono samples at the rate Whisper listens at."""
    # A file rather than a pipe: MP4, which Safari records, can only be read by seeking in it.
    with tempfile.NamedTemporaryFile() as file:
        file.write(audio)
        file.flush()
        result = subprocess.run(
            [
                *("ffmpeg", "-nostdin", "-loglevel", "error"),
                *("-protocol_whitelist", "file", "-format_whitelist", AUDIO_FORMATS),
                *("-i", file.name, "-vn", "-t", str(MAX_AUDIO_SECONDS + 1)),
                *("-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "f32le", "-"),
            ],
            capture_output=True,
        )
    if result.returncode != 0 or not result.stdout:
        raise UnreadableAudioError(result.stderr.decode(errors="replace").strip())
    samples = np.frombuffer(result.stdout, dtype=np.float32)
    if len(samples) > MAX_AUDIO_SECONDS * SAMPLE_RATE:
        raise AudioTooLongError
    return samples


def create_api(transcribe: "Callable[[bytes, str | None], Transcription]") -> "FastAPI":
    def verify_api_key(
        api_key: Annotated[
            str | None,
            Security(APIKeyHeader(name="x-api-key", scheme_name="ApiKeyAuth", auto_error=False)),
        ],
    ):
        expected = os.environ["CHATTERBOX_API_KEY"]
        # An empty secret would otherwise match a request without a key.
        if not expected or not secrets.compare_digest((api_key or "").encode(), expected.encode()):
            raise HTTPException(status_code=403, detail="Invalid API key")

    api = FastAPI(
        title="Echonic speech API",
        description="Speech-to-text with word timings",
        dependencies=[Depends(verify_api_key)],
    )

    @api.post(
        "/transcribe",
        operation_id="transcribe",
        responses={
            413: {"description": "The audio is too large or too long"},
            422: {"description": "The audio cannot be read"},
        },
        openapi_extra={
            "requestBody": {
                "required": True,
                "content": {
                    "application/octet-stream": {"schema": {"type": "string", "format": "binary"}}
                },
            }
        },
    )
    async def handle_transcribe(
        request: Request,
        language: Annotated[
            str | None,
            Query(description="Two-letter code. Detected if omitted or not supported."),
        ] = None,
    ) -> Transcription:
        audio = bytearray()
        async for part in request.stream():
            audio += part
            if len(audio) > MAX_AUDIO_BYTES:
                raise HTTPException(status_code=413, detail="The audio is too large")

        try:
            return await run_in_threadpool(transcribe, bytes(audio), language)
        except UnreadableAudioError as error:
            raise HTTPException(status_code=422, detail="The audio cannot be read") from error
        except AudioTooLongError as error:
            raise HTTPException(status_code=413, detail="The audio is too long") from error

    return api


@app.cls(
    gpu="t4",
    scaledown_window=60 * 5,
    secrets=[modal.Secret.from_name("chatterbox-api-key")],
)
@modal.concurrent(max_inputs=4)
class Speech:
    @modal.enter()
    def load_model(self):
        self.recognise = pipeline(
            "automatic-speech-recognition",
            model=MODEL,
            revision=MODEL_REVISION,
            dtype=torch.float16,
            device="cuda",
        )
        # The model works on one recording at a time; the others wait here.
        self.lock = threading.Lock()

    @modal.method()
    def transcribe(self, audio: bytes, language: str | None = None) -> Transcription:
        samples = decode(audio)
        options = {"task": "transcribe"}
        if language in LANGUAGES:
            options["language"] = language

        with self.lock:
            result = self.recognise(samples, return_timestamps="word", generate_kwargs=options)

        words: list[Word] = []
        for chunk in result["chunks"]:
            start, end = chunk["timestamp"]
            text = chunk["text"].strip()
            if text and start is not None:
                # The last word can come back without an end.
                words.append({"text": text, "start": start, "end": start if end is None else end})
        return {"text": result["text"].strip(), "words": words}

    @modal.asgi_app()
    def serve(self):
        return create_api(self.transcribe.local)


@app.local_entrypoint()
def main(path: str, language: str = ""):
    from pathlib import Path

    result = Speech().transcribe.remote(Path(path).read_bytes(), language or None)
    print(result["text"])
    for word in result["words"]:
        print(f"{word['start']:7.2f} {word['end']:7.2f}  {word['text']}")
