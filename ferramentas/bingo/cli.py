"""Linha de comando da staff: validar, adicionar, marcar, ranking e canal."""

import argparse
import json
import os
import re
import sys
import unicodedata
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from bingo import canal, motor
from bingo.erros import Recusado

PADRAO = Path(__file__).resolve().parents[2] / "site" / "dados"
STATUS = ["aberto", "suspenso", "aconteceu", "impossivel"]


class Dados:
    def __init__(self, pasta):
        self.pasta = Path(pasta)
        self.config = self._ler("config.json")
        self.itens = motor.ler_itens((self.pasta / "itens.csv").read_text(encoding="utf-8"))
        self.cartelas = self._ler("cartelas.json")
        self.eventos = self._ler("eventos.json")
        self.por_id = {i["id"]: i for i in self.itens}
        self.fuso = ZoneInfo(self.config["fuso"])

    def _ler(self, nome):
        return json.loads((self.pasta / nome).read_text(encoding="utf-8"))

    def gravar(self, nome, conteudo):
        temporario = self.pasta / f"{nome}.tmp"
        temporario.write_text(json.dumps(conteudo, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporario.replace(self.pasta / nome)

    def agora(self):
        return datetime.now(self.fuso).replace(microsecond=0)

    def data(self, texto):
        """Aceita 2027-02-10T20:15 e 10/02/2027 20:15. Sem fuso, vale o do config."""
        texto = texto.strip()
        brasileira = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})[ T]+(\d{1,2}):(\d{2})", texto)
        try:
            if brasileira:
                dia, mes, ano, hora, minuto = map(int, brasileira.groups())
                data = datetime(ano, mes, dia, hora, minuto)
            else:
                if not re.search(r"\d[T ]\d", texto):
                    raise ValueError
                data = datetime.fromisoformat(texto)
        except ValueError:
            raise Recusado(f"Data inválida: “{texto}”. Use 10/02/2027 20:15 ou 2027-02-10T20:15.") from None
        return data if data.tzinfo else data.replace(tzinfo=self.fuso)

    def mostrar(self, texto):
        return datetime.fromisoformat(texto).astimezone(self.fuso).strftime("%d/%m/%Y %H:%M")

    def nome(self, item):
        return f"{item} ({self.por_id[item]['categoria']}: {self.por_id[item]['texto']})"


def criar_id(apelido):
    sem_acento = unicodedata.normalize("NFD", apelido).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", sem_acento).strip("-")


def _data_ruim(texto):
    try:
        return datetime.fromisoformat(texto).tzinfo is None
    except (TypeError, ValueError):
        return True


def problemas(d):
    """Confere os arquivos inteiros. Devolve a lista de erros."""
    erros = []
    if [i["id"] for i in d.itens] != list(range(1, len(d.itens) + 1)):
        erros.append("itens.csv: os ids precisam ser 1, 2, 3… sem falhas.")
    for i in d.itens:
        if i["nivel"] not in d.config["pontos"] or not i["texto"]:
            erros.append(f"itens.csv: item {i['id']} com nível ou texto inválido.")
    for item, outros in d.config["itens_relacionados"].items():
        if any(int(x) not in d.por_id for x in [item, *outros]):
            erros.append(f"config.json: itens_relacionados de {item} cita item que não existe.")

    ids = set()
    for c in d.cartelas:
        quem = f"Cartela de {c.get('apelido')}"
        if c["id"] in ids:
            erros.append(f"{quem}: id “{c['id']}” repetido.")
        ids.add(c["id"])
        if c["id"] != criar_id(c["apelido"]) or not c["id"]:
            erros.append(f"{quem}: id “{c['id']}” não corresponde ao apelido.")
        erros += [f"{quem}: {e['mensagem']}" for e in motor.validar_montagem(c["itens"], d.itens, d.config)]
        if _data_ruim(c["enviada_em"]) or _data_ruim(c["aprovada_em"]):
            erros.append(f"{quem}: data inválida ou sem fuso.")
        elif d.data(c["enviada_em"]) > d.data(d.config["inscricoes_ate"]):
            erros.append(f"{quem}: enviada depois do fim das inscrições.")

    vistos = {}
    for e in d.eventos:
        qual = f"Evento {e['id']}"
        if e["id"] != len(vistos) + 1:
            erros.append(f"{qual}: os ids dos eventos precisam ser 1, 2, 3… em ordem.")
        if e["item"] not in d.por_id:
            erros.append(f"{qual}: o item {e['item']} não existe.")
        if e["status"] not in STATUS:
            erros.append(f"{qual}: status “{e['status']}” inválido.")
        if e["status"] == "aconteceu" and not _link_ok(e.get("link")):
            erros.append(f"{qual}: falta o link do resultado.")
        if _data_ruim(e["ocorreu_em"]) or _data_ruim(e["registrado_em"]):
            erros.append(f"{qual}: data inválida ou sem fuso.")
        for campo in ("corrige", "origem"):
            if e.get(campo) is not None and e[campo] not in vistos:
                erros.append(f"{qual}: “{campo}” aponta para um evento que não existe antes dele.")
        vistos[e["id"]] = e
    return erros


def _link_ok(link):
    return bool(re.fullmatch(r"https?://\S+", link or ""))


def adicionar(d, mensagem, enviada_em="", apelido=""):
    """A mensagem é “Apelido | BINGO27...”. O `apelido` só serve para trocar o que veio nela."""
    apelido = " ".join(apelido.split()) or motor.ler_apelido(mensagem, d.config)
    erros = []
    id_ = criar_id(apelido)
    if not apelido:
        erros.append("A mensagem veio sem o apelido. Preencha o campo do apelido.")
    elif not id_:
        erros.append("O apelido precisa ter pelo menos uma letra ou número comum.")
    elif any(c["id"] == id_ for c in d.cartelas):
        erros.append(f"Já existe uma cartela de “{id_}”. É uma por pessoa, e depois de aprovada não troca.")
    enviada = None
    try:
        enviada = d.data(enviada_em) if enviada_em.strip() else d.agora()
        if enviada > d.agora():
            erros.append(f"A hora do envio está no futuro: {enviada:%d/%m/%Y %H:%M}. Confira o ano.")
    except Recusado as e:
        erros += e.motivos
    ids = motor.ler_codigo(mensagem, d.config)
    if ids is None:
        erros.append("Código inválido ou incompleto. Copie de novo da mensagem.")
    elif enviada:
        envio = motor.validar_envio(ids, enviada.isoformat(), d.itens, d.eventos, d.config)
        erros += [e["mensagem"] for e in envio]
    else:
        erros += [e["mensagem"] for e in motor.validar_montagem(ids, d.itens, d.config)]
    if erros:
        raise Recusado(*erros)
    cartela = {
        "id": id_,
        "apelido": apelido,
        "itens": ids,
        "enviada_em": enviada.isoformat(),
        "aprovada_em": d.agora().isoformat(),
    }
    d.cartelas.append(cartela)
    d.gravar("cartelas.json", d.cartelas)
    return cartela


def _pontos(d):
    lista = motor.ranking(d.cartelas, d.itens, d.eventos, d.config)
    return {r["cartela"]["id"]: r["pontos"] for r in lista}


def marcar(d, item, status, ocorreu_em="", link="", nota="", corrige=None):
    """Registra o evento e os relacionados. Devolve (eventos novos, pontos antes, pontos depois)."""
    erros = []
    if item not in d.por_id:
        raise Recusado(f"O item {item} não existe. Vai de 1 a {len(d.itens)}.")
    link, nota = link.strip(), nota.strip()
    validos = {e["id"]: e for e in motor.eventos_nao_anulados(d.eventos)}
    alvo = None
    if corrige is not None:
        alvo = validos.get(corrige)
        if alvo is None:
            erros.append(f"O evento {corrige} não existe ou já foi corrigido.")
        elif alvo["item"] != item:
            erros.append(f"O evento {corrige} é do item {alvo['item']}, não do {item}.")
        if not nota:
            erros.append("Explique a correção na nota.")
    elif motor.status_do_item(item, d.eventos, d.config) == "aconteceu":
        atual = motor.ocorrencias(d.eventos, d.config)[item]["id"]
        erros.append(f"O item {item} já aconteceu (evento {atual}). Para mudar, corrija o evento {atual}.")

    if ocorreu_em.strip():
        try:
            quando = d.data(ocorreu_em)
            if quando > d.agora():
                erros.append("A data do acontecimento está no futuro.")
            if not d.data(d.config["inicio"]) <= quando <= d.data(d.config["fim"]):
                inicio, fim = d.mostrar(d.config["inicio"]), d.mostrar(d.config["fim"])
                erros.append(f"Fora do período do jogo, que vai de {inicio} a {fim}.")
        except Recusado as e:
            erros += e.motivos
    elif alvo:
        quando = d.data(alvo["ocorreu_em"])
    else:
        erros.append("Diga quando aconteceu.")
    if status == "aconteceu" and not link and alvo:
        link = alvo.get("link") or ""
    if (status == "aconteceu" or link) and not _link_ok(link):
        erros.append("Falta o link do resultado, começando com https://.")
    if erros:
        raise Recusado(*erros)

    antes = _pontos(d)

    def registrar(qual, observacao, corrigido=None, origem=None):
        evento = {
            "id": len(d.eventos) + 1,
            "item": qual,
            "status": status,
            "ocorreu_em": quando.isoformat(),
            "registrado_em": d.agora().isoformat(),
            "link": link,
            "nota": observacao,
            "corrige": corrigido,
            "origem": origem,
        }
        d.eventos.append(evento)
        return evento

    novos = [registrar(item, nota, corrigido=corrige)]
    if status == "aconteceu":
        for outro in motor.itens_relacionados(item, d.eventos, d.config):
            novos.append(registrar(outro, f"Junto com o item {item}", origem=novos[0]["id"]))
    d.gravar("eventos.json", d.eventos)
    return novos, antes, _pontos(d)


def cmd_validar(d, args):
    erros = problemas(d)
    if erros:
        raise Recusado(*erros)
    print(f"Tudo certo: {len(d.itens)} itens, {len(d.cartelas)} cartelas e {len(d.eventos)} eventos.")


def cmd_adicionar(d, args):
    c = adicionar(d, args.mensagem, args.enviada_em, args.apelido)
    print(f"Cartela de {c['apelido']} adicionada, enviada em {d.mostrar(c['enviada_em'])}:")
    for item in c["itens"]:
        print(f"- {d.nome(item)}")
    if not args.enviada_em.strip():
        print("\nSem a hora do envio, valeu a do cadastro.")


def cmd_marcar(d, args):
    novos, antes, depois = marcar(
        d, args.item, args.status, args.ocorreu_em, args.link, args.nota, args.corrige
    )
    for e in novos:
        print(f"- Evento {e['id']}: item {d.nome(e['item'])} → {e['status']}, {d.mostrar(e['ocorreu_em'])}")
    marcados = {e["item"] for e in novos}
    com_item = [c for c in d.cartelas if marcados & set(c["itens"]) or antes[c["id"]] != depois[c["id"]]]
    print(f"\nCartelas afetadas: {len(com_item)}")
    for c in com_item:
        print(f"- {c['apelido']}: {antes[c['id']]} → {depois[c['id']]} pontos")


def cmd_ranking(d, args):
    for r in motor.ranking(d.cartelas, d.itens, d.eventos, d.config):
        resumo = f"{r['pontos']:>3} pts  {r['marcados']} itens  {len(r['linhas'])} linhas"
        bingo = "  BINGO! Primeira cartela cheia" if r["primeira_cheia"] else ""
        print(f"{r['posicao']:>3}º  {resumo}  {r['cartela']['apelido']}{bingo}")
    if not d.cartelas:
        print("Ainda não tem cartela aprovada.")


def cmd_canal(d, args):
    print("\n\n".join(canal.executar(d, args.acao, args.simular, args.forcar)))


def _numero(texto):
    return int(texto) if texto.strip() else None


def main(argv=None):
    p = argparse.ArgumentParser(prog="bingo", description="Ferramentas da staff do Bingo do Automobilismo")
    p.add_argument("--dados", default=os.environ.get("BINGO_DADOS", PADRAO), help="pasta com os dados")
    sub = p.add_subparsers(required=True, metavar="comando")

    s = sub.add_parser("validar", help="confere todos os dados")
    s.set_defaults(funcao=cmd_validar)

    s = sub.add_parser("adicionar", help="adiciona uma cartela")
    s.add_argument("--mensagem", required=True, help="a mensagem do Discord: Apelido | BINGO27...")
    s.add_argument("--apelido", default="", help="só se a mensagem vier sem o apelido ou com ele errado")
    s.add_argument("--enviada-em", default="", help="hora da mensagem: 10/02/2027 20:15. Vazio: agora")
    s.set_defaults(funcao=cmd_adicionar)

    s = sub.add_parser("marcar", help="registra o que aconteceu com um item")
    s.add_argument("--item", type=int, required=True)
    s.add_argument("--status", choices=STATUS, required=True)
    s.add_argument("--ocorreu-em", default="", help="quando aconteceu: 14/03/2027 13:20")
    s.add_argument("--link", default="", help="obrigatório quando o status é aconteceu")
    s.add_argument("--nota", default="")
    s.add_argument("--corrige", type=_numero, help="número do evento a corrigir")
    s.set_defaults(funcao=cmd_marcar)

    s = sub.add_parser("ranking", help="mostra o ranking")
    s.set_defaults(funcao=cmd_ranking)

    s = sub.add_parser("canal", help="fecha ou abre o canal das cartelas no Discord")
    s.add_argument("acao", choices=["status", "fechar", "abrir"])
    s.add_argument("--simular", action="store_true", help="mostra o que mudaria, sem mudar")
    s.add_argument("--forcar", action="store_true", help="abre mesmo no fim de semana")
    s.set_defaults(funcao=cmd_canal)

    args = p.parse_args(argv)
    try:
        args.funcao(Dados(args.dados), args)
    except Recusado as e:
        print("Não deu certo:")
        for motivo in e.motivos:
            print(f"- {motivo}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
