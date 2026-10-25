FROM node:20-alpine AS builder

WORKDIR /app

ARG REACT_APP_API_URL
ENV VITE_API_URL=$REACT_APP_API_URL

COPY package.json package-lock.json* ./
RUN npm install --silent

COPY . .
RUN npm run build

# Production stage — nginx bilan serve
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html

# nginx config — SPA + /api backend'ga proxy
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
