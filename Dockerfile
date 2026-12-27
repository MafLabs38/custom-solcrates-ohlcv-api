# The image that runs in production, published by .github/workflows/ci.yml on every merge into develop.
# For the debugger in development, docker-compose.yml starts the same image with --inspect.
FROM node:26-alpine AS build
WORKDIR /app
# better-sqlite3 is compiled when no prebuilt binary matches.
RUN apk add --no-cache python3 py3-setuptools make g++
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY scripts ./scripts

FROM node:26-alpine
WORKDIR /app
# npm is of no use at run time, and it brings its own vulnerable packages.
RUN apk upgrade --no-cache && apk add --no-cache dumb-init wget \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
    && mkdir -p /app/data /app/logs && chown node:node /app/data /app/logs
COPY --from=build /app /app
USER node
EXPOSE 3002
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/index.js"]
