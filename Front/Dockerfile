# ---------------------------------------------------------------------------
# Imagen del Frontend (React + Vite servido por nginx)
#
# El resultado son archivos estaticos: la imagen final no lleva Node ni el
# codigo fuente, solo nginx y el contenido compilado.
# ---------------------------------------------------------------------------

# ===========================================================================
# Etapa 1: compilacion
# ===========================================================================
FROM node:22-alpine AS constructor

WORKDIR /app

COPY package*.json ./

# Se instalan tambien las dependencias de desarrollo: Vite y TypeScript hacen
# falta para construir. Nada de esto llega a la imagen final.
RUN npm ci --ignore-scripts=false

COPY tsconfig*.json vite.config.ts index.html ./
COPY src ./src

RUN npm run construir


# ===========================================================================
# Etapa 2: servidor estatico
# ===========================================================================
FROM nginx:1.27-alpine AS produccion

# Configuracion propia: enrutado de aplicacion de pagina unica y proxy hacia la
# API. Reemplaza la configuracion por defecto de nginx.
COPY nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=constructor /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=20s --timeout=4s --start-period=8s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1/ || exit 1

# nginx en primer plano: en segundo plano el contenedor terminaria de inmediato.
CMD ["nginx", "-g", "daemon off;"]
