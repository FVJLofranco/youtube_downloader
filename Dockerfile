# YouTube MP4 downloader - works on any Docker host (VM, Railway, Render, Fly.io...)
FROM node:22-slim

# The Linux yt-dlp build is a Python zipapp, so it needs python3.
# ca-certificates lets it talk to YouTube over HTTPS.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install deps first for better layer caching.
# youtube-dl-exec's postinstall asks the GitHub *API* for the latest yt-dlp, which
# is rate-limited on shared build servers (Render, etc.), so skip it and download
# the binary straight from the release URL (not rate-limited) instead.
COPY package.json package-lock.json ./
RUN YOUTUBE_DL_SKIP_DOWNLOAD=1 npm ci
RUN mkdir -p node_modules/youtube-dl-exec/bin \
    && curl -fsSL --retry 5 --retry-delay 3 \
       -o node_modules/youtube-dl-exec/bin/yt-dlp \
       https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    && chmod +x node_modules/youtube-dl-exec/bin/yt-dlp

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# Bind to all interfaces so the container is reachable from outside.
CMD ["sh", "-c", "npx next start -H 0.0.0.0 -p ${PORT}"]
