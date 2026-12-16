# The Meridian template and its Design Atlas, the demo behind DEMO_PASSWORD or the read-only public demo behind
# DEMO_READ_ONLY=1 (src/lib/demo-gate.ts, src/lib/demo-read-only.ts), built and served by `next start`. Deployed to
# CapRover from this repository's demo image workflow; never part of the zz-meridian package.
# The container refuses to start unless DEMO_PASSWORD or DEMO_READ_ONLY=1 is set (App Configs, Environment Variables).
# Not standalone: the template's next.config.ts and pnpm-workspace.yaml are read at run time, and the Atlas reads its
# specifications from source markdown and tokens at run time.
FROM node:24-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@11.9.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN sh .github/demo/apply.sh && \
    pnpm build && \
    rm -rf .next/cache && \
    mkdir -p /runtime && \
    cp package.json next.config.ts tsconfig.json pnpm-workspace.yaml README.md CONTRIBUTING.md CHANGELOG.md /runtime/ && \
    cp -r docs decisions tokens /runtime/ && \
    find app src/components -name README.md -exec sh -c 'for f; do mkdir -p "/runtime/$(dirname "$f")"; cp "$f" "/runtime/$f"; done' sh {} +

# Only the production dependencies reach the final image.
FROM node:24-alpine AS prod-deps
WORKDIR /app
RUN npm install -g pnpm@11.9.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=80 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
# The Atlas's source markdown, decisions, token files and the config files `next start` reads; never tests, .git or .env.
COPY --from=build --chown=node:node /runtime ./
ARG APP_RELEASE
ENV APP_RELEASE=${APP_RELEASE}
EXPOSE 80
USER node
CMD ["sh", "-c", "{ [ -n \"$DEMO_PASSWORD\" ] || [ \"$DEMO_READ_ONLY\" = \"1\" ]; } || { echo 'DEMO_PASSWORD is not set and DEMO_READ_ONLY is not 1; refusing to start' >&2; exit 1; }; exec node_modules/.bin/next start -p 80 -H 0.0.0.0"]
