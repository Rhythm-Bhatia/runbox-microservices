FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
# Custom NGINX configuration will be provided by docker-compose
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
