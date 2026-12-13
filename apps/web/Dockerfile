# syntax=docker/dockerfile:1
# aqarati-web: the Next.js standalone server on Node.js 24 (architecture 129.1). No secrets, no business data.
# Build context: the repository root (the design tokens live in packages/); Dockerfile.dockerignore keeps it to
# apps/web, the token build, the common-password list and the app's legal texts. Example:
#   docker build -f apps/web/Dockerfile --build-arg BUILD_ID=$(git rev-parse --short HEAD) -t aqarati-web:local .
# The browser files (.next/static) are also uploaded to the assets bucket by web-deploy.cloudbuild.yaml.

FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS deps
WORKDIR /repo/apps/web
COPY apps/web/package.json apps/web/package-lock.json apps/web/.npmrc ./
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM deps AS build
ARG BUILD_ID=local
ENV BUILD_ID=$BUILD_ID NEXT_TELEMETRY_DISABLED=1
COPY packages/design-tokens/css/ /repo/packages/design-tokens/css/
COPY packages/design-tokens/fonts/ /repo/packages/design-tokens/fonts/
COPY packages/design-tokens/assets/brand/aqarati-mark.svg /repo/packages/design-tokens/assets/brand/
COPY packages/design-tokens/assets/icons/aq/ /repo/packages/design-tokens/assets/icons/aq/
COPY packages/password-blocklist/assets/common-passwords.txt /repo/packages/password-blocklist/assets/
# Terms and Privacy (scripts/legal-texts.mjs): built into the server bundle, never copied into the runtime image.
COPY apps/mobile/assets/legal/ /repo/apps/mobile/assets/legal/
COPY apps/web/ ./
# Server source maps would put the original source into the runtime image.
RUN npm run build && find .next/standalone -name '*.map' -type f -delete

FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS runtime
ARG BUILD_ID=local
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 BUILD_ID=$BUILD_ID PORT=8080 HOSTNAME=0.0.0.0
# Debian's security fixes land before the pinned base image is rebuilt (libpam CVE-2025-6020, libzstd1
# CVE-2026-124851), and the scan step fails on any fixed high or critical one: take them all at build time.
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && rm -rf /var/lib/apt/lists/*
# The server needs only node: the package managers of the base image (and their dependencies) are removed.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone/ ./
COPY --from=build /repo/apps/web/.next/static/ .next/static/
COPY --from=build /repo/apps/web/public/ public/
# Every 5xx answer carries Cache-Control: no-store (scripts/no-store-on-error.mjs).
COPY --from=build /repo/apps/web/scripts/no-store-on-error.mjs ./no-store-on-error.mjs
USER node
EXPOSE 8080
CMD ["node", "--import", "./no-store-on-error.mjs", "server.js"]
