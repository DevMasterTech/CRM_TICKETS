# ---------------------------------------------------------------------------
# Imagen del Backend (NestJS + Prisma)
#
# Construccion en varias etapas: la imagen final no contiene el codigo fuente,
# ni las dependencias de desarrollo, ni el compilador de TypeScript. Solo lo
# necesario para ejecutar.
# ---------------------------------------------------------------------------

# ===========================================================================
# Etapa 1: dependencias de produccion
# ===========================================================================
FROM node:22-alpine AS dependencias

WORKDIR /app

# Alpine no trae las herramientas de compilacion, y bcrypt es un modulo nativo
# que las necesita para construir su binario.
RUN apk add --no-cache python3 make g++

# Se copian solo los manifiestos: mientras no cambien, Docker reutiliza la capa
# de dependencias y no repite la instalacion en cada build.
COPY package*.json ./
COPY prisma ./prisma

# `npm ci` respeta el lockfile exactamente. Los scripts de instalacion se
# habilitan porque bcrypt y Prisma los necesitan.
RUN npm ci --omit=dev --ignore-scripts=false && npm cache clean --force


# ===========================================================================
# Etapa 2: compilacion
# ===========================================================================
FROM node:22-alpine AS constructor

WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package*.json ./
COPY prisma ./prisma

# Aqui si se instalan las dependencias de desarrollo: hacen falta para compilar.
RUN npm ci --ignore-scripts=false

COPY tsconfig*.json nest-cli.json ./
COPY src ./src

# El cliente de Prisma se genera a partir del esquema y debe existir antes de
# compilar: el codigo importa sus tipos.
RUN npx prisma generate
RUN npm run construir

# Los scripts de mantenimiento (semilla y limpieza) se compilan aparte: viven en
# `prisma/` y el build de la API los excluye. Se necesitan en la imagen final
# porque ts-node es dependencia de desarrollo y no llega a produccion; sin
# ellos, un despliegue nuevo arrancaria sin ninguna cuenta con la que entrar.
RUN npm run construir:scripts


# ===========================================================================
# Etapa 3: imagen final
# ===========================================================================
FROM node:22-alpine AS produccion

WORKDIR /app

# `dumb-init` actua como PID 1 y propaga las senales: sin el, Node no recibe
# SIGTERM y el contenedor tarda diez segundos en morir a la fuerza, sin cerrar
# ordenadamente la conexion a la base.
RUN apk add --no-cache dumb-init

ENV NODE_ENV=produccion

# Se ejecuta como usuario sin privilegios. La imagen de Node ya trae el usuario
# `node`, asi que no hace falta crearlo.
COPY --chown=node:node --from=dependencias /app/node_modules ./node_modules
COPY --chown=node:node --from=constructor /app/dist ./dist
# Semilla y limpieza ya compiladas a JavaScript, ejecutables sin ts-node.
COPY --chown=node:node --from=constructor /app/dist-scripts ./dist-scripts
COPY --chown=node:node --from=constructor /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=node:node package*.json ./
COPY --chown=node:node prisma ./prisma

USER node

EXPOSE 3000

# Comprobacion de salud: el orquestador espera a que la API responda antes de
# enviarle trafico.
HEALTHCHECK --interval=20s --timeout=4s --start-period=25s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/api/v1/salud', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main.js"]
