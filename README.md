# Bolada 3D

Jogo de navegador em 3D de soltar e fundir. Você solta bolas esportivas dentro de um tanque de vidro, numa quadra de ginásio, e duas bolas iguais que se encostam viram a próxima da ordem: da bola de gude ao globo de espelhos.

## Como jogar

- Mova o mouse (ou use as setas, ou A e D) para mirar e clique (ou aperte espaço) para soltar a bola.
- Duas bolas iguais se fundem na próxima. São 11 bolas: gude, pingue-pongue, golfe, sinuca, tênis, beisebol, vôlei, futebol, basquete, boliche e globo de espelhos.
- Fusões em sequência na mesma jogada formam combo e multiplicam os pontos.
- A partida passa por quartos (1º, 2º, 3º, 4º e prorrogação). A cada quarto entram bolas maiores, o tempo da linha de perigo diminui e os pontos valem mais.
- Três missões por vez dão pontos e recarregam os poderes.
- Poderes: **Sacudir** (tecla S) balança o tanque e **Trocar** (tecla T) troca a bola atual pela próxima. Os dois recarregam jogando.
- Do 2º quarto em diante pode cair uma **bola murcha**: cinza, amassada, não se funde com nada. Ela aparece antes na "Próxima" e some, com alguns pontos, quando uma fusão acontece encostada nela. O Sacudir não a remove. Ficam no máximo três no tanque: quando cai a quarta, a mais antiga some sozinha.
- O jogo acaba quando as bolas ficam acima da linha de perigo por tempo demais. A tela de fim mostra o que faltou por menos: pontos para o recorde, bolas para o próximo quarto ou fusões para a próxima bola.
- M liga e desliga o som, R recomeça.

## Desafio do dia

A etiqueta "Desafio do dia", ao lado do nome do jogo, abre uma partida em que a ordem das bolas, as bolas murchas, o saque de abertura e o sorteio das missões saem da data do dia. Todo mundo que joga no mesmo dia recebe a mesma sequência (a física não é idêntica de um aparelho para outro, então as partidas ainda podem se desenrolar de jeitos diferentes).

- A primeira partida terminada do dia é o resultado oficial. Jogar de novo vale como treino e não muda o resultado.
- **Copiar resultado** gera um texto curto, sem link, para colar numa conversa.
- Cada dia seguido com desafio terminado aumenta a sequência. Pular um dia só zera o contador; a melhor sequência continua guardada.
- O mesmo botão da etiqueta (ou "Jogo livre", na tela de fim) volta ao jogo normal.

## Como rodar

Não há etapa de build. Sirva a pasta por HTTP e abra no navegador:

```bash
python3 -m http.server 8765
```

Depois abra `http://localhost:8765`. O navegador precisa de WebGL 2 e de internet, porque o Three.js vem da CDN jsDelivr e as fontes vêm do Google Fonts.

## Como é feito

- **Renderização:** Three.js 0.170 por import map, com iluminação de estúdio, sombras, bloom e vinheta.
- **Física:** motor 2D próprio de círculos, com passo fixo, em `js/physics.js`.
- **Texturas:** todas procedurais, calculadas em workers ao carregar (`js/bake.js`, `js/bake-worker.js`, `js/textures.js`).
- **Som:** sintetizado com Web Audio em `js/audio.js`, sem arquivos de áudio.
- **Desafio do dia:** sorteio com semente, datas, sequência de dias e a linha "quase lá" em `js/daily.js`.
- **Cenário:** `js/stage.js`. **Jogo, placar e entrada:** `js/main.js` e `index.html`.

O recorde, o resultado do desafio do dia e a sequência de dias ficam guardados no próprio navegador.
