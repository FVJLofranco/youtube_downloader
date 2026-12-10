# YouTube MP4 downloader - works on any Docker host (VM, Railway, Render, Fly.io...)
FROM node:22-slim

# The Linux yt-dlp build is a Python zipapp, so it needs python3.
# ca-certificates lets it talk to YouTube over HTTPS.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install deps first for better layer caching. The postinstall scripts download
# the yt-dlp and ffmpeg binaries for Linux.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# Bind to all interfaces so the container is reachable from outside.
CMD ["sh", "-c", "npx next start -H 0.0.0.0 -p ${PORT}"]
