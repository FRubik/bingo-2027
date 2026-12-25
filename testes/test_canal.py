"""Fecha e abre o canal com um Discord de mentira. Nenhum teste acessa a internet."""

import contextlib
import io
import json
import os
import sys
import unittest
import urllib.error
from datetime import datetime
from pathlib import Path
from unittest import mock
from zoneinfo import ZoneInfo

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "ferramentas"))

from bingo import canal, cli  # noqa: E402

TOKEN = "token-secreto.de-teste"
CANAL, CARGO, SERVIDOR = "111222333444555666", "222333444555666777", "333444555666777888"
WEBHOOK = "https://exemplo.com/webhook-secreto"
AMBIENTE = {"DISCORD_TOKEN_CANAL": TOKEN, "DISCORD_CANAL_BINGO": CANAL, "DISCORD_CARGO_MEMBROS": CARGO}

VER = 1 << 10
OUTRO_ALTO = 1 << 46
ENVIAR = 1 << 11
TOPICOS = (1 << 35) + (1 << 36) + (1 << 38)
ABERTO = (ENVIAR, TOPICOS)
FECHADO = (0, ENVIAR + TOPICOS)

SEGUNDA = datetime(2027, 1, 18, 12)
SABADO = datetime(2027, 1, 16, 12)


class DiscordFalso:
    """Guarda as regras do canal. `falhas` são erros devolvidos antes de responder certo."""

    def __init__(self, regra=None, falhas=(), ignora_put=False, falha_no_aviso=False):
        self.regras = {SERVIDOR: (0, VER)}
        if regra:
            self.regras[CARGO] = regra
        self.falhas = list(falhas)
        self.ignora_put = ignora_put
        self.falha_no_aviso = falha_no_aviso
        self.pedidos = []
        self.avisos = []

    def __call__(self, pedido, timeout):
        assert timeout == 15
        if pedido.full_url == WEBHOOK:
            assert not pedido.has_header("Authorization")
            if self.falha_no_aviso:
                raise urllib.error.HTTPError(WEBHOOK, 404, "", {}, io.BytesIO())
            self.avisos.append(json.loads(pedido.data))
            return io.BytesIO()
        self.pedidos.append(pedido)
        if self.falhas:
            falha = self.falhas.pop(0)
            if isinstance(falha, Exception):
                raise falha
            corpo = json.dumps({"retry_after": 1.5, "message": TOKEN}).encode()
            raise urllib.error.HTTPError(pedido.full_url, falha, TOKEN, {}, io.BytesIO(corpo))
        assert pedido.get_header("Authorization") == f"Bot {TOKEN}"
        base = f"https://discord.com/api/v10/channels/{CANAL}"
        if pedido.method == "PUT":
            assert pedido.full_url == f"{base}/permissions/{CARGO}"
            corpo = json.loads(pedido.data)
            assert corpo["type"] == 0 and isinstance(corpo["allow"], str) and isinstance(corpo["deny"], str)
            if not self.ignora_put:
                self.regras[CARGO] = (int(corpo["allow"]), int(corpo["deny"]))
            return io.BytesIO()
        assert pedido.full_url == base
        regras = [{"id": i, "type": 0, "allow": str(a), "deny": str(n)} for i, (a, n) in self.regras.items()]
        return io.BytesIO(json.dumps({"guild_id": SERVIDOR, "permission_overwrites": regras}).encode())

    @property
    def puts(self):
        return [p for p in self.pedidos if p.method == "PUT"]


class TestCanal(unittest.TestCase):
    def rodar(self, discord, *args, agora=SEGUNDA, ambiente=AMBIENTE):
        agora = agora.replace(tzinfo=ZoneInfo("America/Sao_Paulo"))
        saida = io.StringIO()
        with (
            mock.patch.object(cli.Dados, "agora", lambda _: agora),
            mock.patch.object(canal.urllib.request, "urlopen", discord),
            mock.patch.object(canal.time, "sleep") as self.dormir,
            mock.patch.dict(os.environ, ambiente, clear=True),
            contextlib.redirect_stdout(saida),
            contextlib.redirect_stderr(saida),
        ):
            codigo = cli.main(["canal", *args])
        for segredo in (TOKEN, CANAL, CARGO, SERVIDOR, WEBHOOK):
            self.assertNotIn(segredo, saida.getvalue())
        return codigo, saida.getvalue()

    def test_fechar_e_abrir_de_qualquer_estado(self):
        for acao, final in (("fechar", FECHADO), ("abrir", ABERTO)):
            for inicial in (None, ABERTO, FECHADO, (ENVIAR + TOPICOS, 0)):
                with self.subTest(acao=acao, inicial=inicial):
                    discord = DiscordFalso(inicial)
                    codigo, saida = self.rodar(discord, acao)
                    self.assertEqual(codigo, 0, saida)
                    self.assertEqual(discord.regras[CARGO], final)
                    self.assertEqual(discord.regras[SERVIDOR], (0, VER))
                    self.assertEqual(len(discord.puts), int(inicial != final))

    def test_outros_bits_nao_mudam(self):
        for acao, (permitir, negar) in (("fechar", FECHADO), ("abrir", ABERTO)):
            with self.subTest(acao=acao):
                discord = DiscordFalso((OUTRO_ALTO, VER))
                self.assertEqual(self.rodar(discord, acao)[0], 0)
                self.assertEqual(discord.regras[CARGO], (permitir + OUTRO_ALTO, negar + VER))

    def test_repetir_nao_muda_nem_avisa(self):
        discord = DiscordFalso(FECHADO)
        codigo, saida = self.rodar(discord, "fechar", ambiente=AMBIENTE | {"DISCORD_WEBHOOK_STAFF": WEBHOOK})
        self.assertEqual(codigo, 0)
        self.assertIn("já estava fechado", saida)
        self.assertEqual((discord.puts, discord.avisos), ([], []))

    def test_simular(self):
        discord = DiscordFalso(ABERTO)
        codigo, saida = self.rodar(discord, "fechar", "--simular")
        self.assertEqual(codigo, 0)
        self.assertIn("ficaria fechado", saida)
        self.assertEqual(discord.puts, [])

    def test_status(self):
        for regra, texto in ((None, "sem regra própria"), (ABERTO, "aberto"), (FECHADO, "fechado")):
            with self.subTest(texto):
                discord = DiscordFalso(regra)
                codigo, saida = self.rodar(discord, "status", agora=SABADO)
                self.assertEqual(codigo, 0)
                self.assertIn(f"#bingo-2027: {texto}.", saida)
                self.assertNotIn("continuam escrevendo", saida)
                self.assertEqual(discord.puts, [])

    def test_status_conta_quem_fura_o_bloqueio(self):
        discord = DiscordFalso(FECHADO)
        discord.regras["444555666777888999"] = (ENVIAR, 0)
        saida = self.rodar(discord, "status")[1]
        self.assertIn("continuam escrevendo: 1 regra", saida)
        self.assertNotIn("444555666777888999", saida)

    def test_travas_de_abrir(self):
        casos = [
            (SABADO, [], 1),
            (SABADO, ["--forcar"], 0),
            (datetime(2027, 1, 15, 0, 0), [], 1),
            (datetime(2027, 1, 17, 23, 59), [], 1),
            (datetime(2027, 1, 18, 0, 0), [], 0),
            (datetime(2027, 1, 9, 12), [], 0),
            (datetime(2027, 8, 31, 23, 59, 59), [], 0),
            (datetime(2027, 9, 1), [], 1),
            (datetime(2027, 9, 1), ["--forcar"], 1),
        ]
        for agora, opcoes, esperado in casos:
            with self.subTest(agora=agora, opcoes=opcoes):
                discord = DiscordFalso(FECHADO)
                self.assertEqual(self.rodar(discord, "abrir", *opcoes, agora=agora)[0], esperado)
                self.assertEqual(len(discord.puts), 1 - esperado)

    def test_fechar_funciona_sempre(self):
        for agora in (SABADO, SEGUNDA, datetime(2027, 9, 1)):
            self.assertEqual(self.rodar(DiscordFalso(ABERTO), "fechar", agora=agora)[0], 0)

    def test_falhas_passageiras(self):
        for falhas in ([429, 429], [500, 503], [TimeoutError()], [urllib.error.URLError("sem rede")]):
            with self.subTest(falhas=falhas):
                discord = DiscordFalso(ABERTO, falhas)
                self.assertEqual(self.rodar(discord, "fechar")[0], 0)
                self.assertEqual(discord.regras[CARGO], FECHADO)
        self.rodar(DiscordFalso(ABERTO, [429]), "fechar")
        self.dormir.assert_called_once_with(1.5)

    def test_falhas_definitivas(self):
        casos = [
            ([500] * 3, "3 tentativas", 3),
            ([TimeoutError()] * 3, "3 tentativas", 3),
            ([429] * 5, "esperar demais", 5),
            ([401], "token", 1),
            ([403], "permissão", 1),
            ([404], "não encontrado", 1),
            ([400], "erro 400", 1),
        ]
        for falhas, texto, pedidos in casos:
            with self.subTest(falhas=falhas):
                discord = DiscordFalso(ABERTO, falhas)
                codigo, saida = self.rodar(discord, "fechar")
                self.assertEqual(codigo, 1)
                self.assertIn(texto, saida)
                self.assertEqual(len(discord.pedidos), pedidos)

    def test_confere_depois_de_gravar(self):
        codigo, saida = self.rodar(DiscordFalso(ABERTO, ignora_put=True), "fechar")
        self.assertEqual(codigo, 1)
        self.assertIn("não ficou como esperado", saida)

    def test_motivo_vai_para_a_auditoria(self):
        discord = DiscordFalso(ABERTO)
        self.rodar(discord, "fechar")
        self.assertEqual(
            discord.puts[0].get_header("X-audit-log-reason"), "Bingo%3A%20fecha%20para%20cartelas%20novas"
        )

    def test_aviso_para_a_staff(self):
        ambiente = AMBIENTE | {"DISCORD_WEBHOOK_STAFF": WEBHOOK}
        for acao, inicial, texto in (("fechar", ABERTO, "🔒"), ("abrir", FECHADO, "🔓")):
            discord = DiscordFalso(inicial)
            self.assertEqual(self.rodar(discord, acao, ambiente=ambiente)[0], 0)
            self.assertIn(texto, discord.avisos[0]["content"])
            self.assertEqual(discord.avisos[0]["allowed_mentions"], {"parse": []})
        discord = DiscordFalso(ABERTO, falha_no_aviso=True)
        codigo, saida = self.rodar(discord, "fechar", ambiente=ambiente)
        self.assertEqual(codigo, 0)
        self.assertIn("aviso para a staff não foi enviado", saida)

    def test_configuracao_errada(self):
        codigo, saida = self.rodar(DiscordFalso(), "status", ambiente={})
        self.assertEqual(codigo, 1)
        for nome in AMBIENTE:
            self.assertIn(nome, saida)
        for troca in ({"DISCORD_TOKEN_CANAL": f"{TOKEN}\nx"}, {"DISCORD_CANAL_BINGO": "bingo"}):
            discord = DiscordFalso()
            self.assertEqual(self.rodar(discord, "status", ambiente=AMBIENTE | troca)[0], 1)
            self.assertEqual(discord.pedidos, [])

    def test_nao_mexe_no_everyone(self):
        discord = DiscordFalso()
        ambiente = AMBIENTE | {"DISCORD_CARGO_MEMBROS": SERVIDOR}
        self.assertEqual(self.rodar(discord, "fechar", ambiente=ambiente)[0], 1)
        self.assertEqual(discord.puts, [])


if __name__ == "__main__":
    unittest.main()
