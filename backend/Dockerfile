FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY src/ ./src/
COPY database/ ./database/
COPY .sequelizerc ./
COPY server.js ./

RUN mkdir -p uploads

# Cloud Run injects PORT, usually 8080, and sends traffic to 0.0.0.0.
ENV PORT=8080
EXPOSE 8080

CMD ["sh", "-c", "npx sequelize-cli db:migrate && node server.js"]
