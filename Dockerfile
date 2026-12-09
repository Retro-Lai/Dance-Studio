FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json server.js users.js ./
RUN npm ci --omit=dev
COPY scripts ./scripts
COPY public ./public
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
EXPOSE 8080
CMD ["node", "server.js"]
