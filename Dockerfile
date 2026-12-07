# Cloud Run's GitHub trigger builds from the repository root.
# The API source lives in backend/.
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/src/ ./src/
COPY backend/database/ ./database/
COPY backend/.sequelizerc ./
COPY backend/server.js ./

RUN mkdir -p uploads

ENV PORT=8080
EXPOSE 8080

CMD ["sh", "-c", "npx sequelize-cli db:migrate && node server.js"]
