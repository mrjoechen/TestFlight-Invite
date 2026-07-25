FROM node:22-alpine

# Build tools required by better-sqlite3 (native module) on Alpine (musl libc)
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Install dependencies first (separate layer for better caching)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source (secrets/data excluded via .dockerignore)
COPY . .

# Ensure data directory exists (overridden by volume mount at runtime)
RUN mkdir -p /app/data

# Run as non-root for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && chown -R appuser:appgroup /app
USER appuser

EXPOSE 3000

CMD ["node", "server.js"]
