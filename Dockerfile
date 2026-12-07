FROM node:24.23.0-alpine3.23@sha256:5628fc5dfc8988bba1d56977ef27a39c4d42e3f33f6cf59c207e19e1379c8b35 AS build

WORKDIR /workspace

ARG SVA_STUDIO_DISTRIBUTION=studio
ARG SVA_STUDIO_PLUGIN_IDS
ARG SVA_STUDIO_PLUGIN_SET_FINGERPRINT
ARG SVA_IMAGE_REVISION

ENV PNPM_HOME=/pnpm
ENV PATH="${PNPM_HOME}:${PATH}"
ENV CI=true
ENV NX_DAEMON=false
ENV NX_ADD_PLUGINS=false
ENV SVA_STUDIO_DISTRIBUTION=${SVA_STUDIO_DISTRIBUTION}
ENV SVA_STUDIO_PLUGIN_IDS=${SVA_STUDIO_PLUGIN_IDS}
ENV VITE_SVA_STUDIO_DISTRIBUTION=${SVA_STUDIO_DISTRIBUTION}
ENV VITE_SVA_STUDIO_PLUGIN_IDS=${SVA_STUDIO_PLUGIN_IDS}
ENV VITE_GIT_SHA=${SVA_IMAGE_REVISION}
ENV STUDIO_CHANGELOG_PREBUILT=true

RUN apk add --no-cache bash
RUN npm install -g pnpm@11.3.0

COPY . .

# Remove stale incremental metadata from the host checkout.
# Otherwise tsc may skip emit although dist/ folders are absent in Docker context.
RUN find apps packages -name "*.tsbuildinfo" -type f -delete

RUN pnpm install --frozen-lockfile

# Keep devDependencies available for the build toolchain, but build the
# deployable artifact under production runtime semantics.
ENV NODE_ENV=production

# Build workspace libraries in dependency order for the deployed runtime packages.
# --skip-nx-cache ensures builds are never skipped due to a stale cache
RUN pnpm nx run core:build --skip-nx-cache
RUN pnpm nx run monitoring-client:build --skip-nx-cache
RUN pnpm nx run plugin-sdk:build --skip-nx-cache
RUN pnpm nx run plugin-ssf:build --skip-nx-cache
RUN pnpm nx run data:build --skip-nx-cache
RUN pnpm nx run auth-runtime:build --skip-nx-cache
RUN pnpm nx run sva-mainserver:build --skip-nx-cache
RUN pnpm nx run routing:build --skip-nx-cache
# The app build must invoke Vite directly. The Nx Vite executor currently only
# emits the client bundle for this TanStack Start app, while `vite build`
# produces client, SSR service bundle and Nitro server output in one pass.
RUN pnpm nx run sva-studio-react:build --skip-nx-cache
# Fix ESM relative imports/exports: add .js extensions to extensionless local paths.
# Some TypeScript emits extensionless ESM in dist/, which fails under Node ESM in runtime images.
RUN node -e "\
const fs = require('fs'); const path = require('path'); \
const distRoots = fs.readdirSync('packages', { withFileTypes: true }) \
  .filter((entry) => entry.isDirectory()) \
  .map((entry) => path.join('packages', entry.name, 'dist')) \
  .filter((dir) => fs.existsSync(dir)); \
const hasRuntimeExt = (p) => /\.(mjs|cjs|js|json)$/i.test(p); \
const needsPatch = (p) => p.startsWith('./') || p.startsWith('../'); \
const resolvePatchedSpecifier = (filePath, specifier) => { \
  if (!needsPatch(specifier) || hasRuntimeExt(specifier)) return specifier; \
  const baseDir = path.dirname(filePath); \
  const absPath = path.resolve(baseDir, specifier); \
  if (fs.existsSync(absPath + '.js')) return specifier + '.js'; \
  if (fs.existsSync(absPath + '.mjs')) return specifier + '.mjs'; \
  if (fs.existsSync(absPath)) { \
    try { \
      if (fs.statSync(absPath).isDirectory()) { \
        if (fs.existsSync(path.join(absPath, 'index.js'))) return specifier + '/index.js'; \
        if (fs.existsSync(path.join(absPath, 'index.mjs'))) return specifier + '/index.mjs'; \
      } \
    } catch {} \
  } \
  return specifier + '.js'; \
}; \
const patchFile = (filePath) => { \
  const source = fs.readFileSync(filePath, 'utf8'); \
  let patched = source.replace(/(from\\s+['\"])(\\.\\.?\\/[^'\"]+)(['\"])/g, (m, a, b, c) => a + resolvePatchedSpecifier(filePath, b) + c); \
  patched = patched.replace(/(import\\s+['\"])(\\.\\.?\\/[^'\"]+)(['\"])/g, (m, a, b, c) => a + resolvePatchedSpecifier(filePath, b) + c); \
  if (patched !== source) { \
    fs.writeFileSync(filePath, patched, 'utf8'); \
    console.log('patched', filePath); \
  } \
}; \
const walk = (dir) => { \
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { \
    const fullPath = path.join(dir, entry.name); \
    if (entry.isDirectory()) walk(fullPath); \
    else if (entry.isFile() && fullPath.endsWith('.js')) patchFile(fullPath); \
  } \
}; \
for (const distRoot of distRoots) walk(distRoot);"
RUN pnpm exec tsx scripts/ci/check-production-jsx-runtime.ts /workspace/apps/sva-studio-react
# pnpm 11 shared-lockfile deploy corrupts remote tarball IDs with workspace peers.
# Remove --legacy when modern deploy preserves those dependency IDs correctly.
# Legacy deploy changes the builder install state to production; restore only builder tools.
RUN pnpm --filter sva-studio-react deploy --legacy --prod /workspace/.deploy/sva-studio-react \
    && pnpm install --frozen-lockfile --prod=false
RUN pnpm exec tsx scripts/ci/studio-distribution-artifact.ts prune-deploy \
      /workspace/.deploy/sva-studio-react "${SVA_STUDIO_DISTRIBUTION}"
RUN node -e 'const manifest = require("./apps/sva-studio-react/.output/server/generated/studio-distribution.json"); const expected = process.env.SVA_STUDIO_DISTRIBUTION === "custom" ? process.env.SVA_STUDIO_PLUGIN_SET_FINGERPRINT : undefined; if (manifest.distribution !== process.env.SVA_STUDIO_DISTRIBUTION || manifest.pluginSetFingerprint !== expected) { throw new Error("studio_plugin_set_image_metadata_mismatch"); }'

# Copy built dist/ artifacts of workspace packages into deployed pnpm package locations.
# Important: /node_modules/@sva/* are symlinks, so we target real .pnpm directories.
RUN find /workspace/.deploy/sva-studio-react/node_modules/.pnpm \
      -type d \
      -path '*/node_modules/@sva/*' | while read destdir; do \
      pkgname=$(basename "$destdir"); \
      src="/workspace/packages/${pkgname}/dist"; \
      if [ -d "$src" ]; then \
        echo "Copying dist for @sva/${pkgname} -> ${destdir}/dist"; \
        mkdir -p "${destdir}/dist"; \
        cp -r "$src/." "${destdir}/dist/"; \
      fi; \
    done

FROM node:24.23.0-alpine3.23@sha256:5628fc5dfc8988bba1d56977ef27a39c4d42e3f33f6cf59c207e19e1379c8b35 AS runtime

ARG SVA_IMAGE_REVISION
ARG SVA_STUDIO_DISTRIBUTION=studio
ARG SVA_STUDIO_PLUGIN_IDS
ARG SVA_STUDIO_PLUGIN_SET_FINGERPRINT

LABEL org.opencontainers.image.source="https://github.com/smart-village-solutions/sva-studio"
LABEL org.opencontainers.image.revision="${SVA_IMAGE_REVISION}"
LABEL com.sva-studio.distribution="${SVA_STUDIO_DISTRIBUTION}"
LABEL com.sva-studio.plugin-set-fingerprint="${SVA_STUDIO_PLUGIN_SET_FINGERPRINT}"

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV SVA_STUDIO_DISTRIBUTION=${SVA_STUDIO_DISTRIBUTION}
ENV GIT_SHA=${SVA_IMAGE_REVISION}

RUN apk upgrade --no-cache libcrypto3 libssl3 zlib \
  && apk add --no-cache aws-cli bash curl ca-certificates postgresql-client \
  && aws --version \
  && pg_dump --version \
  && pg_restore --version
RUN mkdir -p artifacts/tools/goose packages/data/scripts packages/data/migrations
RUN mkdir -p packages/plugin-ssf/migrations

COPY --from=build --chown=node:node /workspace/.deploy/sva-studio-react/node_modules ./node_modules
COPY --from=build --chown=node:node /workspace/apps/sva-studio-react/.output ./.output
COPY --from=build --chown=node:node /workspace/entrypoint.sh ./entrypoint.sh
COPY --from=build --chown=node:node /workspace/deploy/portainer/bootstrap-entrypoint.sh ./bootstrap-entrypoint.sh
COPY --from=build --chown=node:node /workspace/deploy/portainer/migrate-entrypoint.sh ./migrate-entrypoint.sh
COPY --from=build --chown=node:node /workspace/deploy/portainer/migrate-graphile-worker.mjs ./migrate-graphile-worker.mjs
COPY --from=build --chown=node:node /workspace/deploy/portainer/verify-iam-schema.mjs ./verify-iam-schema.mjs
COPY --from=build --chown=node:node /workspace/deploy/portainer/migrate-waste-tenants.mjs ./migrate-waste-tenants.mjs
COPY --from=build --chown=node:node /workspace/deploy/portainer/migrate-ssf-plugin.mjs ./migrate-ssf-plugin.mjs
COPY --from=build --chown=node:node /workspace/deploy/portainer/ssf-plugin-database-config.mjs ./ssf-plugin-database-config.mjs
COPY --from=build --chown=node:node /workspace/deploy/portainer/waste-tenant-migration-catalog.mjs ./waste-tenant-migration-catalog.mjs
COPY --from=build --chown=node:node /workspace/provisioner-entrypoint.sh ./provisioner-entrypoint.sh
COPY --from=build --chown=node:node /workspace/apps/sva-studio-react/src/lib/ssf-provisioning-worker.mjs ./ssf-provisioning-worker.mjs
COPY --from=build --chown=node:node /workspace/deploy/portainer/candidate-preflight.mjs ./candidate-preflight.mjs
COPY --from=build --chown=node:node /workspace/otel-bootstrap.mjs ./otel-bootstrap.mjs
COPY --from=build --chown=node:node /workspace/packages/data/goose.config.json ./packages/data/goose.config.json
COPY --from=build --chown=node:node /workspace/packages/data/scripts/goosew.sh ./packages/data/scripts/goosew.sh
COPY --from=build --chown=node:node /workspace/packages/data/migrations ./packages/data/migrations
COPY --from=build --chown=node:node /workspace/packages/plugin-ssf/migrations ./packages/plugin-ssf/migrations
RUN case "${SVA_STUDIO_DISTRIBUTION}" in \
      studio) rm -rf packages/plugin-ssf migrate-ssf-plugin.mjs ssf-plugin-database-config.mjs ssf-provisioning-worker.mjs ;; \
      ssf) rm -f migrate-waste-tenants.mjs waste-tenant-migration-catalog.mjs ;; \
      custom) \
        node -e 'const manifest = require("./.output/server/generated/studio-distribution.json"); if (!manifest.includedPluginIds.includes("ssf")) { require("node:fs").rmSync("packages/plugin-ssf", { recursive: true, force: true }); for (const file of ["migrate-ssf-plugin.mjs", "ssf-plugin-database-config.mjs"]) require("node:fs").rmSync(file, { force: true }); } if (!manifest.includedPluginIds.includes("waste-management")) { for (const file of ["migrate-waste-tenants.mjs", "waste-tenant-migration-catalog.mjs"]) require("node:fs").rmSync(file, { force: true }); }' ;; \
      *) echo "invalid_studio_distribution:${SVA_STUDIO_DISTRIBUTION}" >&2; exit 1 ;; \
    esac
RUN chmod +x entrypoint.sh bootstrap-entrypoint.sh migrate-entrypoint.sh provisioner-entrypoint.sh packages/data/scripts/goosew.sh
# Populate the wrapper's checksum-verified cache while the image build has egress.
# Executing Goose also rejects an incompatible binary or unexpected version.
RUN expected_version="$(node -p 'require("./packages/data/goose.config.json").version')" \
  && test "$(bash packages/data/scripts/goosew.sh --version)" = "goose version: ${expected_version}"
RUN chown -R node:node /app

USER node

EXPOSE 3000

ENTRYPOINT ["./entrypoint.sh"]
CMD ["node", "--import", "./otel-bootstrap.mjs", ".output/server/index.mjs"]
