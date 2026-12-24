// Roda testes/casos.json no motor em JavaScript (Node ou Deno).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as motor from "../site/js/motor.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");
const casos = JSON.parse(ler("casos.json"));
const { config } = casos;
const itens = motor.lerItens(ler("../site/dados/itens.csv"));
const codigos = (erros) => erros.map((e) => e.codigo);

const verificar = {
  montagem: (c) => assert.deepEqual(codigos(motor.validarMontagem(c.itens, itens, config)), c.erros),
  codigo: (c) => {
    assert.deepEqual(motor.lerCodigo(c.texto, config), c.itens);
    if (c.itens) assert.ok(c.texto.toUpperCase().includes(motor.gerarCodigo(c.itens, config)));
  },
  mensagem: (c) => {
    assert.deepEqual(motor.lerCodigo(c.texto, config), c.itens);
    if (c.do_site) assert.equal(motor.montarMensagem(c.apelido, c.itens, config), c.texto);
  },
  envio: (c) => assert.deepEqual(codigos(motor.validarEnvio(c.itens, c.enviada_em, itens, c.eventos, config)), c.erros),
  pontos: (c) => {
    const r = motor.pontuar(c.cartela, itens, c.eventos, config);
    assert.deepEqual([r.pontos, r.marcados, r.linhas.length], [c.pontos, c.marcados, c.linhas]);
  },
  ranking: (c) => {
    const lista = motor.ranking(c.cartelas, itens, c.eventos, config);
    assert.deepEqual(lista.map((r) => [r.cartela.id, r.posicao]), c.ordem);
    if (c.pontos) assert.deepEqual(Object.fromEntries(lista.map((r) => [r.cartela.id, r.pontos])), c.pontos);
  },
  relacionados: (c) => assert.deepEqual(motor.itensRelacionados(c.item, c.eventos, config), c.marcar),
  status: (c) => {
    for (const [item, status] of Object.entries(c.status)) {
      assert.equal(motor.statusDoItem(Number(item), c.eventos, config), status);
    }
  },
};

for (const [grupo, conferir] of Object.entries(verificar)) {
  for (const caso of casos[grupo]) test(`${grupo}: ${caso.nome}`, () => conferir(caso));
}

test("completar sempre gera cartela válida e mantém os escolhidos", () => {
  for (let i = 0; i < 300; i++) {
    const ids = motor.completar([1, 2], itens, [], config);
    assert.deepEqual(ids.slice(0, 2), [1, 2]);
    assert.deepEqual(motor.validarMontagem(ids, itens, config), []);
  }
});

test("pontos máximos com 9 difíceis", () => {
  assert.equal(motor.pontosMaximos([7, 8, 16, 17, 25, 26, 34, 35, 43], itens, config), 89);
});

test("recorde é o de 9 difíceis", () => assert.equal(motor.recorde(config), 89));

test("mensagens de bloqueio explicam a regra", () => {
  const mensagem = (id, ids) => motor.motivoBloqueio(itens[id - 1], ids, itens, [], config)?.mensagem;
  assert.equal(mensagem(7, [1, 2, 4]), "Você não pode colocar mais de 3 itens de F1.");
  assert.equal(mensagem(28, [1, 10, 19]), "Você não pode colocar mais de 3 itens fáceis.");
  assert.equal(mensagem(40, [4, 13, 22, 31]), "Você não pode colocar mais de 4 itens médios.");
  assert.equal(mensagem(7, [1, 10]), undefined);
});

test("completar equilibra 3 fáceis, 3 médios e 3 difíceis", () => {
  const niveis = (ids) => ["facil", "medio", "dificil"].map((n) => ids.filter((id) => itens[id - 1].nivel === n).length);
  for (let i = 0; i < 200; i++) {
    for (const inicio of [[], [1, 2], [7, 16, 25]]) {
      assert.deepEqual(niveis(motor.completar(inicio, itens, [], config)), [3, 3, 3]);
    }
    // Com 5 difíceis já escolhidos não dá 3/3/3, mas a cartela sai válida.
    const ids = motor.completar([7, 16, 25, 34, 43], itens, [], config);
    assert.deepEqual(motor.validarMontagem(ids, itens, config), []);
    assert.equal(niveis(ids)[2], 5);
  }
});
