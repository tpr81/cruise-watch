# cruise-watch

Vigia uma **wishlist** na API local do [the-pirate-cruise](https://github.com/tpr81/the-pirate-cruise) e manda **alerta no Telegram** quando aparece um resultado com score alto. Só consome metadados — não baixa nem hospeda nada.

Roda na mesma máquina (ou na mesma rede) do cruise.

## Como funciona

1. Você define os termos pra vigiar em `wishlist.json` (cada um com `q`, `category` opcional e `label`).
2. O watcher consulta `${CRUISE_API}/api/search?q=...` a cada intervalo.
3. Resultados novos com `score >= minScore` viram alerta no Telegram (com o link magnet).
4. O que já foi alertado fica em `state.json` pra não spammar.

## Pré-requisitos

- Node 18+ (usa `fetch` nativo — **zero dependências**)
- Uma instância do the-pirate-cruise rodando (`npm start` nele)
- Um bot do Telegram (cria no [@BotFather](https://t.me/BotFather)) e o seu chat ID

## Instalar

```bash
git clone https://github.com/tpr81/cruise-watch.git
cd cruise-watch
cp .env.example .env                     # edite com seus valores
cp wishlist.example.json wishlist.json   # edite com seus termos
```

> **Nunca commite o `.env` real, a `wishlist.json` ou o `state.json`** — já estão no `.gitignore`. Se o token do bot vazar pro GitHub, revogue na hora (`/revoke` no @BotFather).

## Rodar

Modo contínuo (fica rodando e checa a cada `intervalMinutes`):

```bash
npm start
```

Uma vez só (bom pro cron do sistema):

```bash
npm run once
# exemplo de cron a cada 30 min:
# */30 * * * * cd /caminho/do/cruise-watch && node watch.js --once >> watch.log 2>&1
```

## Configuração (.env)

| Variável | Default | Pra que serve |
|---|---|---|
| `CRUISE_API` | `http://127.0.0.1:3000` | URL da API do cruise. **Não abra essa porta no roteador** |
| `TELEGRAM_BOT_TOKEN` | — | Token do bot (vem do @BotFather) |
| `TELEGRAM_CHAT_ID` | — | Seu chat ID (descobre com @userinfobot) |
| `WISHLIST_PATH` | `./wishlist.json` | Caminho da wishlist |
| `STATE_PATH` | `./state.json` | Onde guarda o que já foi alertado |

## wishlist.json

```json
{
  "minScore": 70,
  "intervalMinutes": 30,
  "items": [
    { "q": "linux mint 22", "category": 6, "label": "distro nova" },
    { "q": "elden ring", "category": 4, "label": "elden ring" }
  ]
}
```

Categorias do cruise: 1 áudio, 2 vídeo, 3 apps, 4 jogos, 6 outros (0 ou omitido = todas).

## Segurança

- O watcher só manda dados **pra fora** pro Telegram; a API do cruise deve ficar só na rede local.
- Se o cruise estiver num IP tipo `192.168.x.x`, mantenha assim — não faça port forward dessa porta.
- Se o token vazar, revogue no @BotFather e gera outro.

## Avisos

- Indexadores de torrents listam material protegido por direitos autorais. Baixe só conteúdo que você tem direito de obter (distribuições Linux, domínio público, Creative Commons, etc.).
- Score alto reduz o risco, mas não o elimina. Nunca execute arquivos `.exe`, `.scr`, `.bat` vindos de torrents sem verificar.

## Licença

MIT — veja [LICENSE](LICENSE).
