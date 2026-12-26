FROM node:24-alpine AS build
RUN npm install --global pnpm@12.29.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile
COPY apps/api apps/api
RUN pnpm --filter @job-radar/api build \
  && pnpm --filter @job-radar/api deploy --prod --legacy /out

FROM node:24-alpine
RUN apk add --no-cache tzdata
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
