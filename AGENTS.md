# Bolada 3D

Jogo de navegador 3D de soltar e fundir (bolas esportivas num tanque de vidro). Sem build: `index.html` e módulos ES em `js/`. O que o jogo faz está no `README.md`.

## Rodar e conferir

- Servir a pasta com `python3 -m http.server 8765 --bind 127.0.0.1` e abrir `http://localhost:8765`.
- Rodar `node --check` em cada arquivo de `js/` depois de qualquer mudança.
- Em `localhost`, `window.__bolada` expõe `S`, `world`, `drop`, `shake`, `newGame` e `frame(now, dt)`. Para o desafio do dia: `setMode('daily' | 'free')`, `setToday('AAAA-MM-DD')` para fingir outra data, `daily` e `setDaily(estado)` para ler e trocar o resultado guardado.
- Com o painel do navegador escondido, a animação e as transições de CSS não avançam. Avance o jogo chamando `__bolada.frame(0, 1/60)` em laço e confie em medidas por JavaScript, não em capturas.
- `js/physics.js`, `js/bake.js` e `js/daily.js` são puros e rodam no Node.

## Restrições

- O jogo também é entregue como artefato privado do claude.ai, com o título "Bolada 3D". Ache o artefato pelo título; o identificador dele não fica no repositório.
- Regras do artefato: scripts só inline ou de cdnjs, jsDelivr e unpkg; sem fetch remoto; `localStorage` sempre com try/catch; estado entre versões por `window.claude.hot`.
- O Three.js 0.170 vem do import map da jsDelivr. Não embutir a biblioteca no projeto.
- Não remover as proteções de carregamento: `window.boladaLoad` no `index.html`, a espera de 1,2 s por `claude.hot` e a vigia de 6 s dos workers em `js/textures.js`.
- No desafio do dia a sequência tem de ser igual para todo mundo: o sorteio da bola (`pickBall` em `js/main.js`) não pode olhar para o tanque e gasta sempre um número de cada gerador por bola. O estado salvo guarda quantas bolas já foram sorteadas (`picks`) para retomar do mesmo ponto.
- O placar precisa caber de 320 px de largura até a tela de computador. O `resize()` de `js/main.js` enquadra a câmera medindo o placar.
- O repositório é público. Os commits usam o e-mail noreply do GitHub, nunca um e-mail pessoal.
- `.claude/launch.json` e `.impeccable/hook.cache.json` guardam caminhos da máquina e ficam fora do git.

## Mapa de docs

Nenhum doc além do mapa-base.
