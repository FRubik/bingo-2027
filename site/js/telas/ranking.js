import { ranking as calcular } from "../motor.js";
import { dataCurta, el, plural } from "../util.js";

export function ranking({ config, itens, cartelas, eventos }) {
  const falta = Math.ceil((Date.parse(config.inicio) - Date.now()) / 864e5);
  const titulo = el("h1", {}, "Ranking");
  const abertura = falta > 0 && el("p", { class: "falta" },
    `${falta === 1 ? "Falta" : "Faltam"} ${plural(falta, "dia", "dias")} para o jogo começar, em ${dataCurta(config.inicio, config.fuso)}.`);
  if (!cartelas.length) {
    return [titulo, abertura, el("p", {}, "Ainda não tem cartela aprovada."), el("a", { href: "#/montar" }, "Montar cartela")].filter(Boolean);
  }
  const th = (t, c) => el("th", { class: c, scope: "col" }, t);
  const linhas = calcular(cartelas, itens, eventos, config).map((r) => el("tr", {},
    falta <= 0 && el("td", {}, `${r.posicao}º`),
    el("td", {}, el("a", { href: `#/cartela/${encodeURIComponent(r.cartela.id)}` }, r.cartela.apelido),
      r.primeiraCheia && el("span", { class: "bingo", title: "Primeira cartela completa" }, "BINGO!")),
    falta <= 0 && [el("td", { class: "num pts" }, String(r.pontos)), el("td", { class: "num" }, String(r.marcados)),
      el("td", { class: "num" }, String(r.linhas.length))],
    el("td", { class: falta <= 0 ? "num extra" : "num" }, dataCurta(r.cartela.enviada_em, config.fuso))));
  return [titulo, abertura,
    falta > 0 && el("p", {}, `${plural(cartelas.length, "cartela inscrita", "cartelas inscritas")} até agora.`),
    el("div", { class: "rolagem" }, el("table", { class: "tab-ranking" },
      el("thead", {}, el("tr", {}, falta <= 0 && th("Pos."), th("Apelido"),
        falta <= 0 && [th("Pontos", "num"), th("Itens", "num"), th("Linhas", "num")], th("Entrada", falta <= 0 ? "num extra" : "num"))),
      el("tbody", {}, linhas))),
  ].filter(Boolean);
}
