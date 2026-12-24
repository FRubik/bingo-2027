import { eventoVigente } from "../motor.js";
import { dataCurta, el, linkSeguro, plural, selo } from "../util.js";

const NOMES = { aberto: "aberto", suspenso: "suspenso", aconteceu: "aconteceu", impossivel: "impossível" };

export function itens({ config, itens: lista, cartelas, eventos }) {
  const linhas = lista.map((item) => {
    const evento = eventoVigente(item.id, eventos, config);
    const status = evento?.status ?? "aberto";
    return { item, evento, status, quando: status === "aconteceu" ? Date.parse(evento.ocorreu_em) : 0,
      cartelas: cartelas.filter((c) => c.itens.includes(item.id)).length };
  }).sort((a, b) => b.quando - a.quando || a.item.id - b.item.id);
  const aconteceram = linhas.filter((l) => l.status === "aconteceu").length;
  return [
    el("h1", {}, "Itens"),
    el("p", {}, aconteceram ? `${aconteceram} de ${lista.length} já aconteceram.` : "Nada aconteceu ainda."),
    el("ul", { class: "lista" }, linhas.map((l) => el("li", { class: "item", style: "cursor:default" },
      el("span", { class: "txt" }, l.item.texto), selo(l.item.nivel),
      el("small", {}, `${l.item.categoria} · em ${plural(l.cartelas, "cartela", "cartelas")}`),
      el("span", { class: "motivo" }, el("span", { class: `status-${l.status}` }, NOMES[l.status]),
        l.status === "aconteceu" && ` em ${dataCurta(l.evento.ocorreu_em, config.fuso)} `,
        l.status === "aconteceu" && linkSeguro(l.evento.link, "ver"))))),
  ];
}
