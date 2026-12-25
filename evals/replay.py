"""Saves each reply of the local model, and gives it again when the same request comes back.

Ollama cannot answer several requests at once with qwen3.5, so running commands side by side saves
nothing. The model has no randomness though: the same request gets the same reply. After a change
in the code, only the commands whose requests changed need the model again.

A changed prompt, tool, date or model is another request. Errors are never saved.
"""

import hashlib
import json
import time
from pathlib import Path

import ollama

FOLDER = Path(__file__).resolve().parent / ".replies"


class Replay:
    def __init__(self, fresh: bool = False):
        self.fresh = fresh
        self.requests = 0
        self.replayed = 0
        self.saved_seconds = 0.0  # what the replayed replies took when they were new
        self.versions = {m.model: m.digest for m in ollama.Client().list().models}
        self.real = ollama.AsyncClient.chat
        FOLDER.mkdir(exist_ok=True)

    def install(self) -> None:
        replay = self

        async def chat(client, **request):
            return replay._reply(client, request)

        ollama.AsyncClient.chat = chat

    def _path(self, request: dict) -> Path:
        # Call ids are random and mean nothing to the model.
        messages = [
            {k: v for k, v in message.items() if k != "tool_call_id"}
            | {"tool_calls": [call["function"] for call in message.get("tool_calls") or []]}
            for message in request["messages"]
        ]
        same = request | {"messages": messages, "version": self.versions.get(request["model"])}
        text = json.dumps(same, sort_keys=True, default=str)
        return FOLDER / f"{hashlib.sha256(text.encode()).hexdigest()}.json"

    async def _reply(self, client, request: dict):
        self.requests += 1
        path = self._path(request)
        if path.exists() and not self.fresh:
            saved = json.loads(path.read_text())
            self.replayed += 1
            self.saved_seconds += saved["seconds"]
            for part in saved["parts"]:
                yield ollama.ChatResponse.model_validate(part)
            return
        started = time.monotonic()
        parts = []
        async for part in await self.real(client, **request):
            parts.append(part.model_dump(mode="json"))
            yield part
        seconds = time.monotonic() - started
        path.write_text(json.dumps({"seconds": seconds, "parts": parts}, ensure_ascii=False))
