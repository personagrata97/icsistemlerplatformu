# ==============================================================================
# Pharos İç Sistemler Platformu — Backend Production Dockerfile
# ==============================================================================
FROM node:20-slim

# Prisma OpenSSL ve sağlık kontrolü için temel sistem paketleri
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Bağımlılıkları kur (TLS doğrulaması her zaman aktif)
COPY package*.json ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Kaynak kodları ve Prisma şemasını kopyala
COPY . .

# Hedef veritabanı sağlayıcısı (Docker üretiminde varsayılan: postgresql)
ARG DB_PROVIDER=postgresql
RUN if [ "$DB_PROVIDER" = "postgresql" ]; then \
      sed -i 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma; \
    fi

# Prisma Client üret ve NestJS üretim derlemesini al
RUN npx prisma generate && npm run build

# Yükleme dizinlerini oluştur ve root dışı kullanıcı yetkilerini ayarla
RUN mkdir -p /app/uploads /app/private_uploads && chown -R node:node /app

USER node

EXPOSE 3001

# Veri kaybı riski taşıyan --accept-data-loss KESİNLİKLE kullanılmaz.
# İlk kurulumda boş veritabanında tabloları güvenle oluşturur; yıkıcı şema değişikliğinde durur.
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/src/main"]
