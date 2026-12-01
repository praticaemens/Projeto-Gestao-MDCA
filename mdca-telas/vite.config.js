import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        /* Só o que está no carregamento inicial de qualquer jeito entra aqui.
           Separar `react` e os ícones é ganho de cache: mexer no nosso código
           não invalida esses dois no navegador de quem já abriu o site.

           NÃO ponha `recharts` aqui. Já esteve: um `manualChunks` para ele
           cria um pedaço nomeado que entra no grafo inicial e ANULA o
           `lazy()` do PainelFinanceiro — medido, 960 KB no primeiro
           carregamento em vez de 494 KB. O carregamento sob demanda cria o
           pedaço sozinho, e melhor. */
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/node_modules\/(react-dom|react|scheduler)\//.test(id)) return 'react'
          if (id.includes('node_modules/lucide-react')) return 'icones'
        },
      },
    },
  },
})
