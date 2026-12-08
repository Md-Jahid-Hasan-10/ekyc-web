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
#
# ---------------------------------------------------------------------------
# IT IS COPIED TO /etc/nginx/templates/, NOT TO /etc/nginx/conf.d/.
#
# The nginx image's entrypoint runs envsubst over every file in
# /etc/nginx/templates/ and writes the result into /etc/nginx/conf.d/, so a
# file placed there can contain ${VARIABLE} placeholders that are resolved
# from the container's environment AT START.
#
# That is how the API origin reaches nginx. The SPA calls relative paths
# (/api/..., /verify/...) and never a hard-coded origin — vite.config.ts
# states the rule: "the same built bundle works in every environment without
# a rebuild, and it means a wrong backend URL can never be baked into the
# shipped JavaScript." The proxy that turns those relative paths into real
# backend calls is the dev server in development and THIS file in
# production, and the production one needs the origin from the environment
# or the rule is only half-kept.
#
# Measured on 09 Dec 2026: before this, nginx.conf had no proxy_pass at all,
# so every API call from the built bundle fell through to the SPA fallback
# and came back as index.html WITH A 200. The request SUCCEEDED and the
# user saw a JSON parse error — the worst shape a missing proxy can have.
# ---------------------------------------------------------------------------
COPY nginx.conf /etc/nginx/templates/default.conf.template

# The default API origin. The compose file overrides it. It is a default and
# not a requirement because it is a SERVICE NAME on the compose network, not
# a secret and not an address that can be wrong — but the override is what
# lets the same image be pointed at a staging API.
ENV EKYC_API_BASE_URL=http://api:8080

# The built bundle.
COPY --from=build /app/dist /usr/share/nginx/html

# The port. 8080 rather than 80, because the container runs as a NON-ROOT user and an
# unprivileged process cannot bind to a port below 1024.
EXPOSE 8080

# The non-root user. The nginx image ships an `nginx` user (uid 101) already; the image
# runs as it rather than as root, so a compromise of the web server is a compromise of an
# unprivileged process.
#
# ---------------------------------------------------------------------------
# /etc/nginx/conf.d MUST BE WRITABLE BY THE `nginx` USER — AND IT IS NOT BY
# DEFAULT.
#
# The nginx image's own entrypoint runs envsubst over /etc/nginx/templates/
# and writes the result into /etc/nginx/conf.d/. That script refuses to run
# when the output directory is not writable, and it says so:
#
#     20-envsubst-on-templates.sh: ERROR: /etc/nginx/templates exists, but
#     /etc/nginx/conf.d is not writable
#
# Measured on 09 Dec 2026, in CI, on the first run of the proxy change: the
# container came up but the TEMPLATE WAS NEVER RENDERED, so nginx served the
# SPA for every API call — the very defect the proxy was added to fix, back
# again, in a new shape. The health check failed and the smoke test caught it.
#
# /etc/nginx/conf.d is owned by root in the base image (verified with `ls -ld`
# against nginx:alpine: `drwxr-xr-x 2 root root`), and the container runs
# as uid 101. So the directory has to be given to the `nginx` user here.
#
# The SAME script also appends a `stream { include ... }` block to
# /etc/nginx/nginx.conf when the config has no stream block. That file is
# also root-owned, and the script's `touch` on it fails for the same reason
# — it logs "can not modify ... (read-only file system?)" and skips the
# block, which is harmless. It is listed here so nobody reads that warning
# as a second defect: it is the same ownership issue, and the fix covers it.
# ---------------------------------------------------------------------------
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/log/nginx \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid \
    && chown -R nginx:nginx /etc/nginx/conf.d /etc/nginx/templates

USER nginx

# The health check. The endpoint is a static file the SPA fallback serves, so a healthy
# response means nginx is up and the bundle is in place.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
