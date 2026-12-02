# syntax=docker/dockerfile:1

# The frontend image.
#
# TWO STAGES: the build happens in Node, and what ships is nginx serving the static
# bundle. The Node runtime does not go into the final image — the app is a set of static
# files and an SPA fallback, and there is no reason to ship a JavaScript runtime that has
# nothing to do at request time.
#
# The Node version is 22-alpine. Decision D14 originally pinned node:18-alpine on the
# stated grounds that "Router 7 requires Node >= 20 and will not install" — but react-router-dom
# 7.18.7 and vitest 5.1.2 are now the pinned versions, and those require Node 20+. The
# build machine runs Node v22.23.4, so 22-alpine is the version that actually matches the
# toolchain. D14 was amended to record this.

# ---------------------------------------------------------------------------------------
# Stage 1 — build
# ---------------------------------------------------------------------------------------
FROM node:22-alpine AS build

# The working directory. It has to be set EXPLICITLY. Without it the build stage's working
# directory is `/`, so `COPY . .` lands the source in `/`, `vite` writes its output to
# `/dist`, and the next stage's `COPY --from=build /app/dist` fails with "not found" —
# a build failure that only shows up in the image build, never in `npm run build` locally.
WORKDIR /app

# `npm ci` needs both the manifest and the lockfile, and nothing else. Copying them first
# means the install layer is cached until a dependency actually changes — a source-only
# change does not re-run the install.
COPY package.json package-lock.json ./

# The npm cache is mounted rather than copied into a layer. The cache is a build artefact,
# not part of the image, and a cache mount keeps it out of the layer history entirely.
RUN --mount=type=cache,target=/root/.npm \
    npm ci

COPY . .

# The build runs `tsc -b` first, so a type error fails the image build rather than
# shipping a bundle that fails at runtime in a customer's browser.
RUN npm run build

# ---------------------------------------------------------------------------------------
# Stage 2 — serve
# ---------------------------------------------------------------------------------------
FROM nginx:alpine AS serve

# The nginx configuration. It sets the SPA fallback, the cache headers and the security
# headers, none of which the default nginx image gets right on its own.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# The built bundle.
COPY --from=build /app/dist /usr/share/nginx/html

# The port. 8080 rather than 80, because the container runs as a NON-ROOT user and an
# unprivileged process cannot bind to a port below 1024.
EXPOSE 8080

# The non-root user. The nginx image ships an `nginx` user (uid 101) already; the image
# runs as it rather than as root, so a compromise of the web server is a compromise of an
# unprivileged process.
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/log/nginx \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid

USER nginx

# The health check. The endpoint is a static file the SPA fallback serves, so a healthy
# response means nginx is up and the bundle is in place.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
