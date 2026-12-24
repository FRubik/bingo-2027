"""Roda testes/casos.json no motor em Python."""

import json
import sys
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "ferramentas"))

from bingo import motor  # noqa: E402

CASOS = json.loads((RAIZ / "testes/casos.json").read_text(encoding="utf-8"))
CONFIG = CASOS["config"]
ITENS = motor.ler_itens((RAIZ / "site/dados/itens.csv").read_text(encoding="utf-8"))


def codigos(erros):
    return [e["codigo"] for e in erros]


class TestMotor(unittest.TestCase):
    def cada(self, grupo):
        for caso in CASOS[grupo]:
            with self.subTest(caso["nome"]):
                yield caso

    def test_itens(self):
        self.assertEqual([i["id"] for i in ITENS], list(range(1, 73)))

    def test_montagem(self):
        for c in self.cada("montagem"):
            self.assertEqual(codigos(motor.validar_montagem(c["itens"], ITENS, CONFIG)), c["erros"])

    def test_codigo(self):
        for c in self.cada("codigo"):
            self.assertEqual(motor.ler_codigo(c["texto"], CONFIG), c["itens"])
            if c["itens"]:
                self.assertIn(motor.gerar_codigo(c["itens"], CONFIG), c["texto"].upper())

    def test_mensagem(self):
        for c in self.cada("mensagem"):
            self.assertEqual(motor.ler_apelido(c["texto"], CONFIG), c["apelido"])
            self.assertEqual(motor.ler_codigo(c["texto"], CONFIG), c["itens"])

    def test_envio(self):
        for c in self.cada("envio"):
            erros = motor.validar_envio(c["itens"], c["enviada_em"], ITENS, c["eventos"], CONFIG)
            self.assertEqual(codigos(erros), c["erros"])

    def test_pontos(self):
        for c in self.cada("pontos"):
            r = motor.pontuar(c["cartela"], ITENS, c["eventos"], CONFIG)
            self.assertEqual(
                (r["pontos"], r["marcados"], len(r["linhas"])), (c["pontos"], c["marcados"], c["linhas"])
            )

    def test_ranking(self):
        for c in self.cada("ranking"):
            lista = motor.ranking(c["cartelas"], ITENS, c["eventos"], CONFIG)
            self.assertEqual([[r["cartela"]["id"], r["posicao"]] for r in lista], c["ordem"])
            if "pontos" in c:
                self.assertEqual({r["cartela"]["id"]: r["pontos"] for r in lista}, c["pontos"])

    def test_relacionados(self):
        for c in self.cada("relacionados"):
            self.assertEqual(motor.itens_relacionados(c["item"], c["eventos"], CONFIG), c["marcar"])

    def test_status(self):
        for c in self.cada("status"):
            for item, status in c["status"].items():
                self.assertEqual(motor.status_do_item(int(item), c["eventos"], CONFIG), status)


if __name__ == "__main__":
    unittest.main()
