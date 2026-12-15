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

# Next.js istemci API adresi ve Etik Subdomain ayarları derleme anında (build-time) gömülür
ARG NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
ARG NEXT_PUBLIC_ETHICS_URL=
ARG NEXT_PUBLIC_ETHICS_HOST=etik.emlakkatilimtfs.com.tr
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_ETHICS_URL=${NEXT_PUBLIC_ETHICS_URL}
ENV NEXT_PUBLIC_ETHICS_HOST=${NEXT_PUBLIC_ETHICS_HOST}
ENV NODE_ENV=production

# Üretim derlemesi
RUN npm run build

RUN chown -R node:node /app
USER node

EXPOSE 3000

CMD ["npm", "start"]
