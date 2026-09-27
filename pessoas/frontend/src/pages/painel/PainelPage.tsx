import { useSessao } from "@/auth/useSessao";

/**
 * Placeholder da primeira tela pós-login. Existe para o esqueleto ter uma
 * rota protegida de verdade — substitua pelo painel real.
 */
export default function PainelPage() {
  const { usuario, sair } = useSessao();

  return (
    <main className="p-6">
      <h1 className="font-titulo text-t1 text-neutro-900">Olá, {usuario?.nome}</h1>
      <p className="mt-2 text-corpo text-neutro-600">
        Esqueleto no ar. As telas entram a partir daqui — ver docs/GUIA_FRONTEND.md.
      </p>
      <button
        type="button"
        onClick={sair}
        className="mt-6 rounded-r2 border border-neutro-200 px-4 py-2 text-corpo"
      >
        Sair
      </button>
    </main>
  );
}
