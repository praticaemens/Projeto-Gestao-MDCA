/* Compressao de imagem no navegador, sem dependencia nova.

   Por que comprimir antes de enviar: a foto sai da camera do celular com 3-8
   MB, e o servidor recusa acima de 512 KB. Reduzir aqui evita subir megabytes
   para levar 422 do outro lado, e mantem o banco pequeno — os bytes ficam no
   Postgres (ver `pessoas/backend/migrations/versions/0015_foto.py`).

   512 px e o suficiente para avatar e capa nas telas atuais; JPEG 0.7 costuma
   dar 30-60 KB. Se um dia a tela mostrar foto grande, e aqui que se mexe. */

export const LADO_MAXIMO = 512;
export const QUALIDADE = 0.7;

export async function comprimirImagem(arquivo, { lado = LADO_MAXIMO, qualidade = QUALIDADE } = {}) {
  const bitmap = await createImageBitmap(arquivo);
  try {
    // Nunca AUMENTA: `Math.min(1, ...)`. Esticar uma foto pequena so gastaria
    // bytes sem ganhar nitidez.
    const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * escala));
    canvas.height = Math.max(1, Math.round(bitmap.height * escala));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolver) => canvas.toBlob(resolver, "image/jpeg", qualidade));
    if (!blob) throw new Error("canvas nao devolveu imagem");
    // Sempre JPEG: o servidor aceita png e webp, mas converter unifica o
    // tamanho e remove metadado do arquivo original (EXIF leva GPS, e foto de
    // crianca com coordenada do lugar onde foi tirada e o que nao queremos).
    return new File([blob], "foto.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close?.();
  }
}
