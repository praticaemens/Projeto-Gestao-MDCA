// O login mora no backend de pessoas; o portal financeiro fala com o próprio backend.
//
// Os valores vêm de variáveis de build, definidas em `.env.production` (versionado,
// ver o cabeçalho de lá) e/ou no painel do Cloudflare Pages. Quando os dois definem
// a mesma variável, o painel vence — medido com vite 8.3 em 2026-11-10.
//
// Passam por `normalizarBaseDeApi` porque valor colado em painel chega torto com
// frequência: espaço em volta, campo em branco, barra no fim. O motivo de cada um
// está documentado naquele módulo.
import { normalizarBaseDeApi } from "./normalizar-base.js";

export const API_PESSOAS = normalizarBaseDeApi(
  import.meta.env.VITE_API_PESSOAS_URL,
  "http://localhost:8000/api/v1",
);
export const API_FINANCEIRO = normalizarBaseDeApi(
  import.meta.env.VITE_API_FINANCEIRO_URL,
  "http://localhost:8001/api/v1",
);
