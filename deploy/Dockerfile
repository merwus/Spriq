# Official multiarch indexes pinned by digest. Production target: Linux/amd64.
FROM python:3.12-slim-trixie@sha256:df5f432ededef71dda688441d1e57f631b2427541ac6cce5cf65da41745d3f76 AS python-base
FROM python-base AS pyodide
WORKDIR /build
COPY scripts/setup_pyodide.py scripts/
COPY src/services/pyodideAssets.json src/services/
# Cold builds fetch only the five size/SHA-256 pinned release artifacts; no user traffic.
RUN python scripts/setup_pyodide.py && python scripts/setup_pyodide.py --check

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig*.json vite.config.ts ./
COPY src ./src
COPY public ./public
COPY --from=pyodide /build/public/runtime ./public/runtime
RUN npm run build

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS web
# No private API/data in the public document tree. Do not mount the checkout here.
RUN setcap -r /usr/bin/caddy && addgroup -g 10002 spriqweb && adduser -S -D -H -u 10002 -G spriqweb spriqweb \
    && mkdir -p /data/caddy /config/caddy && chown -R 10002:10002 /data /config \
    && chmod 700 /data /config
COPY --from=frontend /build/dist /srv/spriq
COPY deploy/Caddyfile deploy/routes.caddy /etc/caddy/
USER 10002:10002
CMD ["caddy","run","--config","/etc/caddy/Caddyfile","--adapter","caddyfile"]

FROM python-base AS api
# Native shared libraries for the explicitly provisioned optional Linux llama runtime.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libcurl4t64 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 spriq && useradd --uid 10001 --gid spriq --no-create-home --shell /usr/sbin/nologin spriq
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONIOENCODING=utf-8
WORKDIR /opt/spriq
COPY deploy/requirements-linux-amd64.lock /tmp/requirements.lock
COPY backend/requirements.txt /tmp/requirements.txt
RUN python -m pip install --disable-pip-version-check --no-cache-dir --require-hashes --only-binary=:all: -r /tmp/requirements.lock \
    && python -m pip install --disable-pip-version-check --no-index --no-deps -r /tmp/requirements.txt \
    && python -m pip check
COPY backend/*.py backend/*manifest.json ./backend/
COPY scripts/setup_local_ai.py scripts/spriq_backup.py ./scripts/
RUN install -d -m 0700 -o 10001 -g 10001 /var/lib/spriq \
    /opt/spriq/backend/speech_runtime/local_ai /opt/spriq/backend/speech_runtime/local_ai/state
USER 10001:10001
WORKDIR /opt/spriq/backend
CMD ["python","-m","uvicorn","main:app","--host","127.0.0.1","--port","8000","--workers","1","--limit-concurrency","96","--proxy-headers","--forwarded-allow-ips=127.0.0.1","--no-access-log","--no-server-header"]
