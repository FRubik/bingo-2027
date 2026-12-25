"""Usa a CLI de ponta a ponta numa cópia temporária dos dados, sem cartelas nem eventos."""

import contextlib
import io
import json
import shutil
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock
from zoneinfo import ZoneInfo

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "ferramentas"))

from bingo import cli  # noqa: E402

CODIGO = "BINGO27.3-13-25-31-37-50-63-66-8.08"
LINK = "https://exemplo.com/resultado"


class TestCli(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.dados = Path(pasta.name)
        for nome in ("config.json", "itens.csv"):
            shutil.copy(RAIZ / "site/dados" / nome, self.dados)
        for nome in ("cartelas.json", "eventos.json"):
            (self.dados / nome).write_text("[]\n")
        agora = datetime(2027, 6, 1, 12, tzinfo=ZoneInfo("America/Sao_Paulo"))
        relogio = mock.patch.object(cli.Dados, "agora", lambda _: agora)
        relogio.start()
        self.addCleanup(relogio.stop)

    def rodar(self, *args):
        saida = io.StringIO()
        with contextlib.redirect_stdout(saida):
            codigo = cli.main(["--dados", str(self.dados), *args])
        return codigo, saida.getvalue()

    def ler(self, nome):
        return json.loads((self.dados / nome).read_text(encoding="utf-8"))

    def adicionar(self, apelido="João Veloz", codigo=CODIGO, em="28/12/2026 20:15"):
        return self.rodar("adicionar", "--mensagem", f"{apelido} | {codigo}", "--enviada-em", em)

    def marcar(self, item, status="aconteceu", em="14/03/2027 13:20", link=LINK, *outros):
        base = ["marcar", "--item", str(item), "--status", status, "--ocorreu-em", em, "--link", link]
        return self.rodar(*base, *outros)

    def test_adicionar(self):
        codigo, saida = self.adicionar(codigo=f"{CODIGO.lower()} boa sorte!")
        self.assertEqual(codigo, 0, saida)
        cartela = self.ler("cartelas.json")[0]
        self.assertEqual(cartela["id"], "joao-veloz")
        self.assertEqual(cartela["itens"], [3, 13, 25, 31, 37, 50, 63, 66, 8])
        self.assertEqual(cartela["enviada_em"], "2026-12-28T20:15:00-03:00")
        self.assertEqual(self.rodar("validar")[0], 0)

    def test_adicionar_sem_a_hora_usa_a_do_cadastro(self):
        codigo, saida = self.rodar("adicionar", "--mensagem", f"Ana | {CODIGO}")
        self.assertEqual(codigo, 0, saida)
        self.assertIn("valeu a do cadastro", saida)
        self.assertEqual(self.ler("cartelas.json")[0]["enviada_em"], "2027-06-01T12:00:00-03:00")
        self.assertEqual(self.rodar("validar")[0], 0)

    def test_adicionar_com_o_ano_errado_mostra_a_data(self):
        codigo, saida = self.adicionar(em="20/12/2926 18:38")
        self.assertEqual(codigo, 1)
        self.assertIn("20/12/2926 18:38", saida)

    def test_adicionar_mostra_todos_os_problemas(self):
        self.adicionar()
        codigo, saida = self.adicionar(apelido="joao veloz", codigo="BINGO27.1", em="ontem")
        self.assertEqual(codigo, 1)
        for trecho in ("Já existe", "Código inválido", "Data inválida"):
            self.assertIn(trecho, saida)
        self.assertEqual(len(self.ler("cartelas.json")), 1)

    def test_adicionar_sem_apelido_na_mensagem(self):
        base = ["adicionar", "--mensagem", CODIGO, "--enviada-em", "28/12/2026 20:15"]
        codigo, saida = self.rodar(*base)
        self.assertEqual(codigo, 1)
        self.assertIn("sem o apelido", saida)
        self.assertEqual(self.rodar(*base, "--apelido", "Outro Nome")[0], 0)
        self.assertEqual(self.ler("cartelas.json")[0]["apelido"], "Outro Nome")

    def test_adicionar_com_item_que_ja_aconteceu(self):
        self.marcar(37)
        codigo, saida = self.adicionar(em="2027-03-15T10:00")
        self.assertEqual(codigo, 1)
        self.assertIn("O item 37", saida)

    def test_marcar_relacionados_e_corrigir(self):
        self.adicionar()
        codigo, saida = self.marcar(43)
        self.assertEqual(codigo, 0, saida)
        self.assertEqual(
            [(e["item"], e["origem"]) for e in self.ler("eventos.json")], [(43, None), (40, 1), (38, 1)]
        )
        self.assertIn("já aconteceu (evento 1)", self.marcar(43)[1])
        codigo, saida = self.rodar(
            "marcar", "--item", "43", "--status", "aberto", "--corrige", "1", "--nota", "engano"
        )
        self.assertEqual(codigo, 0, saida)
        d = cli.Dados(self.dados)
        self.assertEqual(cli.motor.ocorrencias(d.eventos, d.config), {})
        self.assertEqual(self.rodar("validar")[0], 0)

    def test_marcar_mostra_quem_pontuou(self):
        self.adicionar()
        self.assertIn("João Veloz: 0 → 1 pontos", self.marcar(37)[1])
        self.assertIn("1 pts", self.rodar("ranking")[1])

    def test_marcar_recusa(self):
        self.assertIn("Falta o link", self.marcar(1, link="")[1])
        self.assertIn("Fora do período", self.marcar(1, em="15/01/2027 12:00")[1])
        self.assertIn("no futuro", self.marcar(1, em="01/07/2027 12:00")[1])
        self.assertIn("não existe", self.marcar(73)[1])
        self.assertEqual(self.ler("eventos.json"), [])

    def test_validar_acha_dado_estragado(self):
        self.adicionar()
        cartelas = self.ler("cartelas.json")
        cartelas[0]["itens"][0] = 13
        (self.dados / "cartelas.json").write_text(json.dumps(cartelas), encoding="utf-8")
        codigo, saida = self.rodar("validar")
        self.assertEqual(codigo, 1)
        self.assertIn("repetidos", saida)


if __name__ == "__main__":
    unittest.main()
