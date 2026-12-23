# ==============================================================================
# Pharos İç Sistemler Platformu — Frontend Production Dockerfile
# ==============================================================================
FROM node:20-slim

RUN apt-get update -y && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Bağımlılıkları kur (TLS doğrulaması her zaman aktif)
COPY package*.json ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Kaynak kodları kopyala
COPY . .

# Bu iki değer derleme sırasında uygulamaya yazılır
ARG INTERNAL_API_URL=http://backend:3001
ARG NEXT_PUBLIC_ETHICS_URL=
ENV INTERNAL_API_URL=${INTERNAL_API_URL}
ENV NEXT_PUBLIC_ETHICS_URL=${NEXT_PUBLIC_ETHICS_URL}
ENV NODE_ENV=production

# Üretim derlemesi
RUN npm run build

RUN chown -R node:node /app
USER node

EXPOSE 3000

CMD ["npm", "start"]
