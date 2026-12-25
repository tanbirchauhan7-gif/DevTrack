FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
COPY . .
RUN npm run build
USER node
ENV CONTAINER=1 SERVE_WEB=1
EXPOSE 5000
CMD ["sh","-c","npm run migrate && npm run seed && exec node dist/server/main.js"]
