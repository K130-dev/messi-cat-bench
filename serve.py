"""Local static preview with HTTP byte ranges for seeking in MP4s."""
from pathlib import Path

from aiohttp import web

ROOT = Path(__file__).resolve().parent


async def respond(request):
    relative = request.match_info["path"] or "index.html"
    path = (ROOT / relative).resolve()
    if not path.is_relative_to(ROOT) or not path.is_file() or any(
        part.startswith(".") for part in path.relative_to(ROOT).parts
    ):
        raise web.HTTPNotFound()
    return web.FileResponse(path, headers={"Cache-Control": "no-cache"})


if __name__ == "__main__":
    app = web.Application()
    app.router.add_get("/{path:.*}", respond)
    web.run_app(app, host="127.0.0.1", port=3000)
