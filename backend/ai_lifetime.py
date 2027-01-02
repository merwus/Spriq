"""Stop study inference when its browser request ends; never inspect or buffer content."""
from __future__ import annotations

from contextvars import ContextVar
from threading import Event



# Streaming dialogue owns its own disconnect watcher. Never interpose on it.
STUDY_POSTS = frozenset({
    "/api/code/generate", "/api/code/mentor", "/api/code/pet-chat",
    "/api/interview/analyze", "/api/learning/tutor", "/api/defense/generate",
    "/api/notes/generate", "/api/notes/from-media", "/api/conversation/warmup",
})
class ClientStop(Event):
    # Per-request, safe to copy into AnyIO worker threads by context. Contains
    # only a coarse capacity signal; never put prompts, answers or IDs here.
    capacity: str | None = None


def mark_capacity(reason: str) -> None:
    stop = request_stop.get()
    if isinstance(stop, ClientStop) and reason in {"busy", "verifying"}:
        stop.capacity = reason


request_stop: ContextVar[Event | None] = ContextVar("spriq_ai_request_stop", default=None)


class GenerationStop(Event):
    """The model thread polls both its own wall-clock budget and HTTP lifetime."""
    def __init__(self) -> None:
        super().__init__()
        self._request = request_stop.get()

    def is_set(self) -> bool:
        return super().is_set() or (self._request is not None and self._request.is_set())


class AIRequestLifetime:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] not in STUDY_POSTS:
            return await self.app(scope, receive, send)

        # The standalone model installer imports the engine without backend dependencies.
        import anyio

        stop = ClientStop()
        end_body, end_transport = anyio.Event(), anyio.Event()
        context = request_stop.set(stop)

        async def route_receive():
            # Until EOF the route alone consumes the request, including multipart
            # and transport size checks. After EOF there is exactly one reader.
            if end_body.is_set():
                await end_transport.wait()
                return {"type": "http.disconnect"}
            message = await receive()
            if message["type"] == "http.disconnect":
                stop.set()
                end_transport.set()
                end_body.set()
            elif message["type"] == "http.request" and not message.get("more_body", False):
                end_body.set()
            return message

        async def route_send(message):
            if message["type"] == "http.response.start" and message["status"] == 200 and stop.capacity:
                # The safety-checked route intentionally supplied course material,
                # not an AI success. Its original status and body remain authoritative.
                message = {**message, "headers": [*message.get("headers", ()),
                           (b"x-spriq-ai-capacity", stop.capacity.encode("ascii"))]}
            await send(message)

        async def watch():
            await end_body.wait()
            if end_transport.is_set():
                return
            try:
                # The only legal event after the final request body is disconnect.
                await receive()
            except (OSError, anyio.BrokenResourceError, anyio.EndOfStream):
                pass
            finally:
                stop.set()
                end_transport.set()

        try:
            async with anyio.create_task_group() as tasks:
                tasks.start_soon(watch)
                try:
                    await self.app(scope, route_receive, route_send)
                finally:
                    tasks.cancel_scope.cancel()
        finally:
            stop.set()
            request_stop.reset(context)
