import { NOMES_NIVEL } from "./motor.js";

// Cria um elemento. Textos entram sempre como texto, nunca como HTML.
export function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(props)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (chave.startsWith("on")) no.addEventListener(chave.slice(2), valor);
    else if (chave === "class") no.className = valor;
    else no.setAttribute(chave, valor === true ? "" : valor);
  }
  no.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}

const SIMBOLO = { facil: "●", medio: "◆", dificil: "▲" };
export const selo = (nivel) => el("span", { class: `nivel ${nivel}` }, `${SIMBOLO[nivel]} ${NOMES_NIVEL[nivel]}`);

export const dataCurta = (data, fuso) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: fuso }).format(new Date(data));

export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
export const semAcento = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

let relogio;
export function avisar(texto) {
  const caixa = document.getElementById("aviso");
  caixa.textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => (caixa.textContent = ""), 5000);
}

export const linkSeguro = (url, texto) =>
  /^https?:\/\//i.test(url ?? "") ? el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, texto) : null;
