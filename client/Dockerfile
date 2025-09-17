FROM node:18-alpine

RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    freetype-dev \
    harfbuzz \
    ca-certificates \
    ttf-freefont

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser \
    PLAYWRIGHT_BROWSERS_PATH=/home/nodejs/.cache/ms-playwright

WORKDIR /app

COPY package*.json ./

RUN npm ci --only=production

COPY client.js ./

RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# System chromium is used, no need for Playwright browsers

USER nodejs

EXPOSE 3000

CMD ["node", "client.js"]