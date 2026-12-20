FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY frontend/ ./
RUN npm ci && npm run build
FROM python:3.14-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements-dev.txt .
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY backend backend
COPY data data
COPY ml ml
COPY --from=web /web/dist frontend/dist
CMD ["sh","-c","python -m backend.database && python -m uvicorn backend.main:app --host 0.0.0.0"]
