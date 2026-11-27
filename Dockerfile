FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ffmpeg \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/

RUN npm ci

COPY . .

RUN npm run build && chmod -R a+rX /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=7860 \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    FFPROBE_PATH=/usr/bin/ffprobe \
    ZEN_DATA_DIR=/tmp/zenanime/data \
    ZEN_UPLOAD_DIR=/tmp/zenanime/uploads

EXPOSE 7860

CMD ["npm", "start"]
