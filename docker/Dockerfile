# M7 演示镜像（多目标）：
#   server —— Wasp 生产 server bundle + Prisma 迁移 + Playwright Chromium（导出 Worker）
#   web    —— nginx 静态 client（vite build 产物）+ API 反向代理
# 构建：docker compose up --build（见 docker-compose.yml）；wasp build 与 vite build 均在镜像内完成。
# 说明：跟随 Wasp 官方自托管架构（server 容器 + 静态 client + 反代），镜像内复刻 .wasp/out 的拷贝结构。

# ---------- 构建层：wasp build + vite build + dbSeed bundle ----------
FROM node:24 AS wasp-builder

# Wasp CLI（锁 0.26.2，与本地开发一致）
RUN npm install --global @wasp.sh/wasp-cli@0.26.2

WORKDIR /app

# 先拷贝依赖清单与源码（不拷 node_modules/.wasp/.env*，均在镜像内生成）
COPY package.json package-lock.json ./
COPY tsconfig.json tsconfig.src.json tsconfig.wasp.json ./
COPY .wasproot vite.config.ts components.json main.wasp.ts ./
COPY src ./src
COPY public ./public
COPY legacy ./legacy
COPY migrations ./migrations
COPY schema.prisma ./

# 构建期 client env（REACT_APP_API_URL 为 nginx 公网入口）
ARG PUBLIC_URL=http://localhost:8080
ENV REACT_APP_API_URL=${PUBLIC_URL} \
    REACT_APP_WULIAO_LOCAL_DEMO=true

RUN wasp install && wasp build
# client 静态产物 → .wasp/out/web-app/build（含 200.html SPA fallback 与 legacy 静态文件）
RUN npx vite build
# 种子 bundle（compose 的 seed 服务执行 bundle/dbSeed.js）
RUN cd .wasp/out/server && npm run bundle && npm run bundle-db-seed && mkdir -p node_modules

# ---------- 运行层 A：server（API + 导出 Worker + 迁移） ----------
FROM node:24-slim AS server

# 导出 Worker 的 Playwright Chromium + 系统依赖（playwright 包来自拷入的 node_modules）
COPY --from=wasp-builder /app/node_modules /app/node_modules
WORKDIR /app/.wasp/out/server
RUN npx playwright install --with-deps chromium \
    && apt-get update \
    && apt-get install -y --no-install-recommends fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*

COPY --from=wasp-builder /app/.wasp/out/server/node_modules ./node_modules
COPY --from=wasp-builder /app/.wasp/out/server/bundle ./bundle
COPY --from=wasp-builder /app/.wasp/out/server/package*.json ./
COPY --from=wasp-builder /app/.wasp/out/db ../db

ENV NODE_ENV=production PORT=3001
EXPOSE 3001

# start-production = prisma migrate deploy && node bundle/server.js（见 .wasp/out/server/package.json）
ENTRYPOINT ["npm", "run", "start-production"]

# ---------- 运行层 B：web（nginx 静态 client + API 反代） ----------
FROM nginx:alpine AS web

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=wasp-builder /app/.wasp/out/web-app/build /usr/share/nginx/html

EXPOSE 80
