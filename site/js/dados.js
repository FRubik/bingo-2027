import { lerItens } from "./motor.js";

async function buscar(arquivo) {
  const resposta = await fetch(`dados/${arquivo}`, { cache: "no-store" });
  if (!resposta.ok) throw new Error(`${arquivo}: erro ${resposta.status}`);
  return arquivo.endsWith(".csv") ? resposta.text() : resposta.json();
}

export async function carregar() {
  const [config, csv, cartelas, eventos] = await Promise.all(
    ["config.json", "itens.csv", "cartelas.json", "eventos.json"].map(buscar),
  );
  const itens = lerItens(csv);
  const porId = new Map(itens.map((i) => [i.id, i]));
  if (!itens.length || !Array.isArray(cartelas) || !Array.isArray(eventos)) throw new Error("dados em formato inesperado");
  // Uma cartela estragada não pode derrubar o site inteiro.
  const boas = cartelas.filter((c) => {
    const ok = c.itens?.length === config.limites.itens && c.itens.every((id) => porId.has(id));
    if (!ok) console.warn("Cartela ignorada por ter itens inválidos:", c);
    return ok;
  });
  return { config, itens, porId, cartelas: boas, eventos };
}
