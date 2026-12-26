# Repository root Docker context.
FROM node:24.24.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --global npm@10.9.9 && npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine AS runtime
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/eramesh-web/browser/ /usr/share/nginx/html/
EXPOSE 80
