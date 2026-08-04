import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * Configuracion de Vite.
 *
 * En desarrollo se usa un proxy para que el navegador vea la API en el mismo
 * origen (`/api`). Asi no hay peticiones cruzadas ni sorpresas de CORS, y el
 * codigo del cliente usa rutas relativas identicas a las de produccion, donde
 * nginx cumple el mismo papel.
 */
export default defineConfig({
  plugins: [react()],

  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },

  server: {
    port: 5173,
    // Necesario dentro de un contenedor: sin esto solo escucharia en 127.0.0.1
    // y el puerto publicado quedaria inaccesible.
    host: true,
    proxy: {
      '/api': {
        // El destino se toma del entorno para funcionar igual en local
        // (localhost) que en Docker (nombre del servicio).
        target: process.env.VITE_URL_API ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: 'dist',
    sourcemap: false,
    // Separar las librerias grandes del codigo propio mejora el cacheo: un
    // cambio en la aplicacion no invalida el paquete de dependencias.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          graficas: ['recharts'],
        },
      },
    },
  },
});
