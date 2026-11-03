// O login mora no backend de pessoas; o portal financeiro fala com o próprio backend.
export const API_PESSOAS = import.meta.env.VITE_API_PESSOAS_URL ?? "http://localhost:8000/api/v1";
export const API_FINANCEIRO = import.meta.env.VITE_API_FINANCEIRO_URL ?? "http://localhost:8001/api/v1";
