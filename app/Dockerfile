FROM node:20-slim

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# 1. Install dependencies using China npmmirror for fast & reliable builds in Tencent CloudBase
COPY package.json package-lock.json ./
RUN npm config set registry https://registry.npmmirror.com \
  && npm ci --no-audit --no-fund

# 2. Copy application source & static assets
COPY . .

# 3. Build Next.js production bundle & prepare runtime data dir
RUN npm run build \
  && mkdir -p /app/.data

EXPOSE 3000

# 4. Bind explicitly to 0.0.0.0 and respect runtime PORT (default 3000)
CMD ["sh", "-c", "./node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
