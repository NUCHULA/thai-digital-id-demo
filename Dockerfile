FROM oven/bun:1.3-slim

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY server.ts ./
COPY public/ ./public/

ENV OIDC_MODE=mock
ENV PORT=10000

EXPOSE 10000

CMD ["bun", "run", "server.ts"]
