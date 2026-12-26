FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY src/ ./src/
COPY migrations/ ./migrations/
COPY catalog.public.json ./
USER node
EXPOSE 8080
CMD ["node","src/index.js"]
