# Bingo do Automobilismo 2027

Bingo do servidor **[Conversa de Box](https://discord.gg/rz4khgAtyw)**, de automobilismo e sim racing. Cada pessoa monta uma cartela com 9 coisas que podem acontecer em 2027. Quando uma acontece, todas as cartelas que têm esse item pontuam.

**Site: https://frubik.github.io/bingo-2027/**

![Tela de montar cartela](assets/prints/montar.png)

## Para jogar

1. Monte a cartela no site e escreva seu apelido do Discord.
2. Copie o código e poste no `#bingo-2027`.
3. Se quiser, baixe a imagem para guardar. Não precisa postar.

As inscrições vão até 31/08/2027. O jogo conta o que acontecer a partir de 16/01/2027, e cada cartela só pontua com o que acontecer depois do envio dela.

A partir de 15/01/2027, o canal fecha nos fins de semana de corrida, de sexta, 00:00, a segunda, 12:00 (horário de Brasília), para ninguém escolher itens com a corrida já em andamento. Se estiver fechado, espere reabrir e abra o site de novo antes de postar: algum item pode ter acontecido no fim de semana, e aí o código não vale mais.

## Para a staff

Tudo é feito na aba [Actions](https://github.com/FRubik/bingo-2027/actions), pelo celular ou computador. É preciso ter conta no GitHub com permissão de escrita neste repositório. No celular, use o navegador.

Faça **um pedido de cada vez** e espere terminar: com três ou mais ao mesmo tempo, o GitHub pode cancelar um deles.

### Fechar e abrir o canal

Nos fins de semana de corrida, o `#bingo-2027` fecha na sexta, 00:00, e reabre na segunda, 12:00. Marque os resultados **antes** de reabrir: é assim que o site avisa quem estava com um item que já aconteceu.

1. Em **Actions**, abra **Canal do bingo** e toque em **Run workflow**.
2. Escolha `fechar` ou `abrir`. O `status` só mostra como o canal está.
3. Se ficar vermelho, o canal pode não ter mudado: abra a execução e veja o motivo.

De sexta a domingo, `abrir` só funciona com a opção de forçar marcada. Depois do fim das inscrições, não abre mais.

Se a ação não funcionar, mude à mão: nas permissões do canal, negue **Enviar mensagens** ao cargo dos membros para fechar, e permita para abrir.

<details>
<summary>Configuração, feita uma vez</summary>

Em **Settings › Secrets and variables › Actions**, crie estes secrets:

| Secret | Conteúdo |
|---|---|
| `DISCORD_TOKEN_CANAL` | Token de um bot só para isto |
| `DISCORD_CANAL_BINGO` | ID do canal |
| `DISCORD_CARGO_MEMBROS` | ID do cargo que todos os membros têm |
| `DISCORD_WEBHOOK_STAFF` | Opcional: webhook do canal que recebe os avisos |

O bot só precisa de **Ver canal** e **Gerenciar permissões**, dadas dentro do canal. O cargo da staff precisa de **Enviar mensagens** permitido no canal, para continuar escrevendo quando ele fecha.

</details>

### Adicionar uma cartela

1. Copie a mensagem do Discord, que vem assim: `Fulano | BINGO27.3-13-…08`. Confira se o apelido é o de quem postou.
2. Em **Actions**, abra **Adicionar cartela** e toque em **Run workflow**.
3. Cole a mensagem inteira. O apelido é separado sozinho; o campo dele só serve para corrigir.
   - **Mensagem recente:** deixe a hora vazia. Vale a hora do cadastro.
   - **Se já houve corrida depois da mensagem:** preencha a hora em que ela foi postada, como `28/12/2026 20:15`. Sem isso, a pessoa perde o que aconteceu entre a mensagem e o cadastro.
4. Se ficar verde, a cartela aparece no site em cerca de um minuto. Se ficar vermelho, abra a execução: o resumo diz o que está errado.

### Marcar um item

1. Veja o número do item em [`itens.csv`](site/dados/itens.csv).
2. Em **Actions**, abra **Marcar item** e toque em **Run workflow**.
3. Preencha o número, o status, quando aconteceu (horário de Brasília) e o link do resultado.

| Status | Quando usar |
|---|---|
| `aconteceu` | Aconteceu. O link é obrigatório |
| `suspenso` | Está a um passo de acontecer. Ninguém mais pode escolher |
| `impossivel` | Não pode mais acontecer |
| `aberto` | Voltou ao normal |

Itens ligados são marcados juntos: se Moreira vence, o pódio e o top 5 também contam. O resumo mostra quais cartelas mudaram de pontos.

### Corrigir um erro

Nada é apagado. Rode **Marcar item** de novo com o status certo, o número do evento errado em **corrige** e uma explicação na nota. O número do evento aparece no resumo da execução e em [`eventos.json`](site/dados/eventos.json). A correção também desfaz os itens que foram marcados junto.

## Para quem programa

O site é HTML, CSS e JavaScript puros, sem dependências. As regras existem em JavaScript ([`motor.js`](site/js/motor.js)) e em Python ([`motor.py`](ferramentas/bingo/motor.py)), e os dois passam pelos mesmos [casos](testes/casos.json). Os números das regras ficam no [`config.json`](site/dados/config.json).

```bash
# ver o site
python3 -m http.server 8000 -d site

# linha de comando (precisa do uv)
uv run --project ferramentas bingo --help
uv run --project ferramentas bingo adicionar --mensagem "Fulano | BINGO27..." --enviada-em "28/12/2026 20:15"
uv run --project ferramentas bingo ranking
```

### Testes

```bash
uv run --project ferramentas python -m unittest discover -s testes
node --test testes/motor.test.mjs   # ou: deno test --allow-read testes/motor.test.mjs
```

## Licença

Código sob a licença [MIT](LICENSE). O nome e o logo do Conversa de Box não fazem parte da licença.
