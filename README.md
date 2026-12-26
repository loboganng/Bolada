# Bolada 3D

Jogo de navegador em 3D de soltar e fundir. Você solta bolas esportivas dentro de um tanque de vidro, numa quadra de ginásio, e duas bolas iguais que se encostam viram a próxima da ordem: da bola de gude ao globo de espelhos.

## Como jogar

- Mova o mouse (ou use as setas, ou A e D) para mirar e clique (ou aperte espaço) para soltar a bola.
- Duas bolas iguais se fundem na próxima. São 11 bolas: gude, pingue-pongue, golfe, sinuca, tênis, beisebol, vôlei, futebol, basquete, boliche e globo de espelhos.
- Fusões em sequência na mesma jogada formam combo e multiplicam os pontos.
- A partida passa por quartos (1º, 2º, 3º, 4º e prorrogação). A cada quarto entram bolas maiores, o tempo da linha de perigo diminui e os pontos valem mais.
- Três missões por vez dão pontos e recarregam os poderes.
- Poderes: **Sacudir** (tecla S) balança o tanque e **Trocar** (tecla T) troca a bola atual pela próxima. Os dois recarregam jogando.
- O jogo acaba quando as bolas ficam acima da linha de perigo por tempo demais.
- M liga e desliga o som, R recomeça.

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
- **Cenário:** `js/stage.js`. **Jogo, placar e entrada:** `js/main.js` e `index.html`.

O recorde fica guardado no próprio navegador.
