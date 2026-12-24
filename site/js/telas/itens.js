import { eventoVigente } from "../motor.js";
import { dataCurta, el, linkSeguro, plural, selo } from "../util.js";

const NOMES = { aberto: "aberto", suspenso: "suspenso", aconteceu: "aconteceu", impossivel: "impossível" };
const NIVEIS = ["facil", "medio", "dificil"];

export function itens({ config, itens: lista, cartelas, eventos }) {
  const linhas = lista.map((item) => {
    const evento = eventoVigente(item.id, eventos, config);
    return { item, evento, status: evento?.status ?? "aberto", cartelas: cartelas.filter((c) => c.itens.includes(item.id)).length };
  });
  const situacao = ({ status, evento }) => status !== "aberto" && el("small", { class: `status-${status}` },
    status === "aconteceu" ? `✓ ${dataCurta(evento.ocorreu_em, config.fuso)} ` : NOMES[status],
    status === "aconteceu" && linkSeguro(evento.link, "ver"));

  const aconteceram = linhas.filter((l) => l.status === "aconteceu")
    .sort((a, b) => Date.parse(b.evento.ocorreu_em) - Date.parse(a.evento.ocorreu_em));
  const ultimos = aconteceram.length > 0 && [
    el("h2", {}, "Últimos acontecimentos"),
    el("ul", { class: "ultimos" }, aconteceram.slice(0, 5).map((l) =>
      el("li", {}, `${l.item.categoria}: ${l.item.texto} `, situacao(l)))),
  ];

  const celula = (categoria, nivel) => el("td", {}, el("ul", {}, linhas
    .filter((l) => l.item.categoria === categoria && l.item.nivel === nivel)
    .map((l) => el("li", { class: l.status },
      el("span", { class: "txt" }, l.item.texto),
      el("small", { class: "fraco" }, `nº ${l.item.id}`, l.cartelas > 0 && ` · ${plural(l.cartelas, "cartela", "cartelas")}`),
      situacao(l)))));
  const categorias = [...new Set(lista.map((i) => i.categoria))];
  return [
    el("h1", {}, "Itens"),
    el("p", {}, aconteceram.length ? `${aconteceram.length} de ${lista.length} já aconteceram.` : `São ${lista.length} itens, e nenhum aconteceu ainda.`,
      " Para escolher os seus, vá em ", el("a", { href: "#/montar" }, "Montar"), "."),
    ...(ultimos || []),
    el("table", { class: "tab-itens" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col", class: "col-categoria" }, "Categoria"),
        NIVEIS.map((n) => el("th", { scope: "col" }, selo(n), el("small", {}, plural(config.pontos[n], "ponto", "pontos")))))),
      categorias.map((c) => el("tbody", {},
        el("tr", { class: "faixa" }, el("th", { colspan: 3, scope: "rowgroup" }, c)),
        el("tr", {}, el("th", { scope: "row", class: "col-categoria" }, c), NIVEIS.map((n) => celula(c, n)))))),
  ];
}
