FROM node:22-slim AS screens
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir --require-hashes -r backend/requirements.txt
COPY backend/btl backend/btl
COPY results results
COPY --from=screens /app/frontend/out frontend/out
RUN useradd --create-home app && mkdir -p /app/backend/data && chown app /app/backend/data
USER app
WORKDIR /app/backend
ENV PORT=8000 PYTHONUNBUFFERED=1
EXPOSE 8000
# One worker on purpose: each sandbox lives in this process.
CMD ["sh", "-c", "uvicorn btl.api:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
