import time
from collections import defaultdict, deque
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from .config import get_settings

_hits = defaultdict(deque)


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        s = get_settings()
        if path.startswith("/api/public") or path in ("/api/auth/login", "/api/auth/register", "/api/auth/forgot-password"):
            limit = s.public_rate_limit_per_minute
        elif path.startswith("/api/"):
            limit = s.rate_limit_per_minute
        else:
            return await call_next(request)
        key = f"{request.client.host if request.client else 'unknown'}:{path.split('/')[2] if len(path.split('/'))>2 else path}"
        now = time.time()
        q = _hits[key]
        while q and q[0] < now - 60:
            q.popleft()
        if len(q) >= limit:
            return JSONResponse(status_code=429, content={"detail": "Too many requests, please retry shortly"})
        q.append(now)
        return await call_next(request)
