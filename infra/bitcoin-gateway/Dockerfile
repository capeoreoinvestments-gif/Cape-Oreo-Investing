FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY server.mjs ./server.mjs
USER node
EXPOSE 10000
CMD ["node", "server.mjs"]
