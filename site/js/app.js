import { carregar } from "./dados.js";
import * as cartelas from "./telas/cartelas.js";
import { itens } from "./telas/itens.js";
import { montar } from "./telas/montar.js";
import { ranking } from "./telas/ranking.js";
import { regras } from "./telas/regras.js";
import { el, linkSeguro } from "./util.js";

const TELAS = { montar, cartelas: cartelas.galeria, cartela: cartelas.individual, ranking, itens, regras };
const alvo = document.getElementById("tela");
let dados;

function navegar(primeira = false) {
  const [, nome = "", parametro = ""] = location.hash.split("/");
  const tela = Object.hasOwn(TELAS, nome) ? nome : "montar";
  const aba = tela === "cartela" ? "cartelas" : tela;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#/${aba}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  alvo.replaceChildren(...TELAS[tela](dados, parametro));
  if (!primeira) {
    scrollTo(0, 0);
    alvo.focus({ preventScroll: true });
  }
}

try {
  dados = await carregar();
  const { servidor } = dados.config;
  document.getElementById("rodape").replaceChildren(el("div", { class: "servidor" },
    el("img", { class: "logo", src: "img/logo.png", alt: "" }),
    el("div", {}, el("strong", {}, servidor.nome),
      el("p", {}, "Automobilismo e sim racing no Discord. É lá que o bingo acontece: entre e poste o código da sua cartela."),
      linkSeguro(servidor.convite, "Entrar no servidor")),
    el("img", { class: "qr", src: "img/convite-qr.png", alt: `QR code do convite ${servidor.convite}` })));
  navegar(true);
  addEventListener("hashchange", () => navegar());
} catch (e) {
  console.error(e);
  alvo.replaceChildren(
    el("h1", {}, "Não deu para carregar o bingo"),
    el("p", {}, "Confira a conexão e recarregue a página. Se continuar, avise a staff."),
  );
}
