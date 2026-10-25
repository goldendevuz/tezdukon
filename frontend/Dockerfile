FROM node:22-alpine AS build
# /app emas: mini app papkasi ham "app/" — Vite chiqish yo‘llari to‘qnashadi va landing index.html yo‘qoladi
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/dist /usr/share/nginx/html
