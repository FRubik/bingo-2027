import { baixarImagem } from "../imagem.js";
import { ranking, statusDoItem } from "../motor.js";
import { dataCurta, el, linkSeguro, plural, selo, semAcento } from "../util.js";

export function galeria({ config, itens, cartelas, eventos }) {
  if (!cartelas.length) {
    return [el("h1", {}, "Cartelas"), el("p", {}, "Ainda não tem cartela aprovada. A primeira pode ser a sua."),
      el("a", { href: "#/montar" }, "Montar cartela")];
  }
  const nada = el("p", { class: "fraco", hidden: true }, "Nenhuma cartela com esse apelido.");
  const cartoes = ranking(cartelas, itens, eventos, config).map((r) => ({
    nome: semAcento(r.cartela.apelido),
    no: el("a", { class: "mini", href: `#/cartela/${encodeURIComponent(r.cartela.id)}` },
      el("div", { class: "grade", "aria-hidden": "true" }, r.marcas.map((m) => el("i", { class: m ? "on" : null }))),
      el("strong", {}, r.cartela.apelido),
      r.primeiraCheia && el("span", { class: "bingo" }, "BINGO!"),
      el("span", { class: "fraco" }, plural(r.pontos, "ponto", "pontos"))),
  }));
  const busca = el("input", { type: "search", placeholder: "Buscar por apelido", "aria-label": "Buscar por apelido", oninput: () => {
    const termo = semAcento(busca.value.trim());
    for (const c of cartoes) c.no.hidden = !c.nome.includes(termo);
    nada.hidden = cartoes.some((c) => !c.no.hidden);
  } });
  return [el("h1", {}, "Cartelas"), busca, el("div", { class: "galeria" }, cartoes.map((c) => c.no)), nada];
}

export function individual(dados, parametro) {
  const { config, itens, porId, cartelas, eventos } = dados;
  let id = parametro;
  try { id = decodeURIComponent(parametro); } catch { /* endereço torto: cai no "não encontrada" */ }
  const r = ranking(cartelas, itens, eventos, config).find((x) => x.cartela.id === id);
  const voltar = el("p", {}, el("a", { href: "#/cartelas" }, "Todas as cartelas"));
  if (!r) return [el("h1", {}, "Cartela não encontrada"), voltar];
  const emLinha = new Set(r.linhas.flat());
  const casas = r.cartela.itens.map((itemId, p) => {
    const item = porId.get(itemId);
    const marca = r.marcas[p];
    const impossivel = !marca && statusDoItem(itemId, eventos, config) === "impossivel";
    const classes = ["casa", marca && "marcada", emLinha.has(p) && "em-linha", impossivel && "impossivel"].filter(Boolean).join(" ");
    return el("div", { class: classes },
      el("span", { class: "txt" }, item.texto),
      el("small", {}, `${item.categoria} · `, selo(item.nivel),
        marca && el("div", {}, `✓ ${dataCurta(marca.ocorreu_em, config.fuso)} `, linkSeguro(marca.link, "ver")),
        impossivel && el("div", {}, "não pode mais acontecer")));
  });
  return [voltar,
    el("h1", {}, r.cartela.apelido),
    r.primeiraCheia && el("p", { class: "bingo" }, "BINGO! Primeira cartela completa"),
    el("p", {}, `${plural(r.pontos, "ponto", "pontos")}, ${r.posicao}º lugar. Enviada em ${dataCurta(r.cartela.enviada_em, config.fuso)}.`),
    el("div", { class: "cartela" }, el("div", { class: "grade" }, casas),
      el("div", { class: "acoes", style: "margin-top:12px" },
        el("button", { type: "button", class: "botao forte", onclick: () => baixarImagem(r.cartela.itens, r.cartela.apelido, dados) }, "Baixar imagem")),
      el("h2", {}, "De onde vêm os pontos"),
      el("table", {}, el("tbody", {}, [
        [plural(r.marcados, "item marcado", "itens marcados"), r.pontosItens],
        [plural(r.linhas.length, "linha completa", "linhas completas"), r.pontosLinhas],
        [`Cartela cheia: ${r.cheia ? "sim" : "não"}`, r.pontosCheia],
        r.primeiraCheia && ["Primeira a completar", r.pontosPrimeira],
      ].filter(Boolean).map(([t, n]) => el("tr", {}, el("td", {}, t), el("td", { class: "num" }, String(n))))))),
  ].filter(Boolean);
}
