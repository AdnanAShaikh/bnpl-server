FROM node:22-slim

ENV NODE_ENV=production

WORKDIR /app

COPY package*.json ./

COPY prisma ./prisma
COPY prisma.config.ts ./

RUN npm ci

COPY . .

EXPOSE 5000

USER node

CMD ["sh", "-c", "prisma migrate deploy && node src/server.js"]
