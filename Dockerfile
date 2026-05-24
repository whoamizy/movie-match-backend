FROM node:24-alpine AS base

WORKDIR /app

RUN apk add --no-cache openssl

FROM base AS deps

COPY package*.json ./
RUN npm ci

FROM deps AS dev

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

EXPOSE 3000

CMD ["sh", "-c", "npx prisma db push --accept-data-loss && npm run start:dev"]

FROM deps AS build

COPY prisma ./prisma
RUN npx prisma generate

COPY . .
RUN npm run build

FROM base AS prod

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY prisma ./prisma
RUN npx prisma generate

COPY --from=build /app/dist ./dist

EXPOSE 3000

CMD ["sh", "-c", "npm run prisma:migrate:deploy && npm run start:prod"]
