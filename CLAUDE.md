# CLAUDE.md

Guia operacional para trabalhar neste repositório. Foca no que **não é óbvio** lendo o código.
Para visão geral de arquitetura e árvore de arquivos, veja `ARCHITECTURE.md` e `STRUCTURE.md`.

## O que é o app

PWA React de planejamento de viagem colaborativa. Várias pessoas compartilham a mesma viagem e
veem roteiro, despesas e história em tempo real (Firestore `onSnapshot`).

## Comandos

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm run preview
```

Não existe suíte de testes automatizados no projeto. Validação é feita com build + verificação
manual no navegador (veja "Como testar PDF" abaixo).

## Stack

React 18 + Vite 5 + Tailwind + framer-motion + Firebase (Auth + Firestore) + vite-plugin-pwa.
Deploy: Netlify. Regras de segurança em `firestore.rules`.

---

## Convenções críticas

### 1. Datas de evento são SEMPRE UTC

Eventos são gravados com `new Date(Date.UTC(ano, mes-1, dia, hora, min))` (ver `RoteiroPage.jsx`).
A intenção é que "2 de outubro 08:00" seja esse dia/hora para todo mundo, independente do fuso.

**Ao ler um evento, use sempre os getters UTC** — `getUTCDate()`, `getUTCHours()`, etc.

```js
// CERTO
const dia = eventDate.getUTCDate();

// ERRADO - no Brasil (UTC-3) mostra o dia anterior para eventos da madrugada
const dia = eventDate.getDate();
format(eventDate, 'd/MM');            // date-fns formata em fuso local
eventDate.toLocaleDateString('pt-BR'); // idem
```

**Use os helpers de `src/utils/dateUtils.js`** — não escreva formatação de data na mão:

`toUtcDayStart` · `toUtcDayEnd` · `utcDateFromKey` · `toUtcDateKey` ·
`formatUtcDate` · `formatUtcWeekday` · `formatUtcShortDate` · `formatUtcTime`

Isso já causou três bugs reais: eventos da madrugada sumindo da História, datas exibidas um dia
antes e — o mais duradouro — `format(data, 'EEEE')` mostrando o dia da semana errado no cabeçalho
de cada dia do Roteiro **em 365 dos 365 dias do ano**.

Exceção: `createdAt` / `endedAt` são instantes reais (serverTimestamp), não datas de calendário.
Para esses, formatar em fuso local é o correto.

### 2. Datas da viagem são strings `'yyyy-MM-dd'`

`trip.startDate` / `trip.endDate` vêm de `<input type="date">`, ou seja, string pura — não Timestamp.
Nunca faça `new Date('2026-10-02')` (isso é interpretado como UTC e vira dia anterior no Brasil
quando formatado localmente). Faça o split manual e monte com `Date.UTC`.

Dados antigos podem usar `start_date` / `end_date` (snake_case). Leia com fallback:
`trip.startDate || trip.start_date`.

### 3. Todo texto que vai para PDF passa por `toPdfSafeText`

O jsPDF usa fontes padrão com codificação WinAnsi. Se a string tiver **um único** caractere fora
dessa tabela (emoji, por exemplo), o jsPDF converte a string inteira para UTF-16 mas mantém a fonte
WinAnsi — o texto sai `a s s i m` com símbolos errados.

`toPdfSafeText` (em `src/utils/pdfExporter.js`) remove emoji/CJK e **preserva** acentuação latina,
aspas tipográficas, bullets e travessões. Os títulos de evento dos usuários costumam ter emoji
(✈️), então isso não é hipotético.

### 4. `pdfExporter` deve ser importado dinamicamente

O chunk do jsPDF + html2canvas tem ~595 kB (174 kB gzip). As páginas são lazy-loaded via
`React.lazy`, então um import estático faria a aba baixar a biblioteca só de abrir.

```js
// CERTO - só baixa quando o usuário clica em exportar
const { pdfExporter } = await import('../utils/pdfExporter');

// ERRADO - entra no chunk da página
import { pdfExporter } from '../utils/pdfExporter';
```

Conferir depois do build: o chunk da página deve conter `import("./pdfExporter-*.js")`, não
`from"./pdfExporter-*.js"`.

### 5. Documentos antigos do Firestore são incompletos

Existem viagens e despesas criadas antes das validações atuais. Sempre programe defensivamente:

- `expense.splitBetween` pode estar **ausente** → cair para `[expense.paidBy]`
- `expense.status` pode estar ausente → tratar como `'pago'` (regra usada no Financeiro)
- `expense.category` pode estar ausente → `'outros'`
- `event.type` pode estar ausente ou ser desconhecido → mostrar como "Evento" (derrubava o Roteiro)
- `expense.amount` pode virar `NaN` → normalizar com `Number()` + checagem

Ler `exp.splitBetween.length` direto já derrubou a aba História inteira (tela branca).

### 6. Regra de negócio: pago vs. pendente

Despesas com `status === 'pendente'` **não entram** nos totais. Despesas sem `status` contam como
pagas. Financeiro e História precisam usar a mesma regra, senão as abas mostram números diferentes.

### 7. Toda exportação leva data E hora no nome do arquivo

O navegador não sobrescreve download: exportar duas vezes no mesmo dia com o mesmo nome gera
`arquivo (1).pdf` e mantém o original intacto. O usuário abre o antigo e conclui, com razão, que
"os dados não atualizaram".

```js
// CERTO
`roteiro-${slug}-${format(new Date(), "yyyy-MM-dd_HH'h'mm")}`

// ERRADO - dois exports no mesmo dia disputam o mesmo nome
`roteiro-${slug}-${format(new Date(), 'yyyy-MM-dd')}`
```

Vale para os cinco pontos de exportação: roteiro (PDF), história (PDF/MD/TXT) e financeiro (PDF).

### 8. Ao mudar dados, verifique TODOS os consumidores

Um mesmo dado alimenta várias telas e arquivos. Ao mexer em evento, despesa ou viagem, percorra a
cadeia inteira antes de dar por pronto:

| Origem | Consumidores que precisam refletir a mudança |
|--------|----------------------------------------------|
| `events` | Roteiro (lista + contador), História (texto), PDF do roteiro, PDF/MD/TXT da história |
| `expenses` | Financeiro (totais e saldos), História (seção financeira), PDF do financeiro |
| `trip` (datas) | Contagem regressiva, filtro de período da História, cabeçalho dos PDFs |

Checagens que evitam o erro clássico de "exportou desatualizado":

- A exportação usa o **mesmo conjunto** que a tela mostra? (O PDF da História já listou eventos
  fora do período enquanto o texto usava os filtrados.)
- O `useMemo` tem no array de dependências tudo que ele lê?
- O nome do arquivo muda a cada exportação? (ver item 7)

### 9. Existe mais de uma viagem

Por padrão `currentTrip` é a **primeira viagem não arquivada** (`status !== 'archived'`), mas a
escolha do usuário tem prioridade e é guardada em `selectedTripIdRef` no `TripContext`.

Para trocar de viagem use **`selectTrip(tripId)`**, nunca `setCurrentTrip` direto — este último não
registra a escolha, então o próximo snapshot do Firestore volta para a primeira viagem ativa e o
app parece "não ter atualizado".

Para encerrar use **`endTrip(tripId)`**: ele arquiva e abre outra viagem ativa (ou nenhuma). `createTrip`
já abre a viagem criada. Viagem encerrada só volta sozinha ao iniciar o app se o usuário a abriu pelo
Histórico (`openedArchivedTripId` no localStorage). Já com o app em uso, uma viagem encerrada por outra
pessoa continua na tela: trocar sozinho faria um formulário aberto salvar na viagem errada.

Página sem viagem aberta mostra `src/components/SemViagemAtiva.jsx`; a criação fica em
`src/components/NovaViagemModal.jsx`. Não recrie o formulário nas páginas.

Ao mexer em qualquer aba, considere: viagem sem eventos, viagem sem despesas, viagem arquivada e
viagem com dados antigos.

### 10. `currentTrip` nulo não significa "não tem viagem"

`currentTrip === null` cobre três situações diferentes: ainda carregando, o listener do Firestore
caiu, e o usuário realmente não tem viagem. As páginas tratavam as três como a última e mostravam
"Nenhuma viagem encontrada" — no celular, voltar de um PDF congelava a webview, matava o stream e
o app anunciava que a viagem tinha sumido (só voltava fechando e reabrindo o app).

Quem separa os três estados é `src/components/TripGate.jsx`, entre o `Layout` e o `<Outlet />`.
As páginas só recebem o controle quando o caso é o genuíno. **Não mova a checagem de `loading` /
`error` para dentro das páginas** e não solte tela nova fora do `TripGate`.

O `TripProvider` fica **acima** do `<Routes>` em `App.jsx`. O `<Routes>` usa `key={pathname}`, então
tudo dentro dele remonta a cada troca de aba — com o provider lá dentro, a viagem zerava e os
listeners eram reassinados sem parar.

Reconexão: o `TripContext` escuta `visibilitychange` / `pageshow` / `online` e, ao voltar de mais de
2s em segundo plano, chama `reconnect()` (ciclo `disableNetwork` → `enableNetwork` + reassinatura de
todos os `onSnapshot`). Qualquer listener novo precisa de `reconnectToken` no array de dependências,
senão não volta depois que o celular congela a aba.

### 11. API externa nova exige mexer em dois arquivos além do código

Um `fetch` para um host novo funciona no `npm run dev` e falha calado em produção: o dev server não
manda os headers do `netlify.toml`, então o CSP só aparece depois do deploy. O erro é um
`Failed to fetch` genérico — parece a API fora do ar.

Ao adicionar (ou trocar) uma API externa, percorra os três:

| Arquivo | O que fazer |
|---------|-------------|
| o código | o `fetch` em si |
| `netlify.toml` | acrescentar o host em `connect-src` do `Content-Security-Policy` |
| `public/service-worker.js` | acrescentar o host na lista de exceções do handler de `fetch` |

Sem a exceção no service worker, a estratégia network-first guarda a resposta em cache e passa a
servi-la quando a rede falha — a tela mostra dado velho achando que é do momento. Vale para
qualquer coisa com validade curta, como cotação.

Como conferir de verdade: só em produção (ou num `npm run deploy:preview`, que usa os mesmos
headers). No console do navegador, na origem publicada:

```js
fetch('https://HOST/endpoint').then(r => r.status).catch(e => 'BLOQUEADO: ' + e.message)
```

Escolha de API: a `api.exchangerate.host` usada até 08/2026 virou paga e passou a responder
**200 com `success: false` e `missing_access_key`** — quem lia `data.rates?.BRL` só via `undefined`.
A atual é `open.er-api.com` (gratuita, sem chave, CORS liberado); ela também responde 200 em erro,
então quem decide se deu certo é o campo `result === 'success'`, nunca o status HTTP.

### 12. Só o convidado se coloca na viagem

Ninguém adiciona outra pessoa em `participants`: as regras do Firestore recusam. O convite grava o
e-mail em `pendingParticipants`, e o próprio convidado entra por `src/utils/convites.js`, com o e-mail
confirmado. Não procure conta pelo e-mail em `users`: listar a coleção é proibido, e foi por ali que
um perfil falso entrava na viagem.

O aceite usa transação de propósito. Com `updateDoc` a viagem aparece no cache antes de o servidor
gravar, os listeners de eventos e despesas são recusados e a viagem abre vazia.

Ordem de publicação: primeiro o app, depois que os celulares atualizarem as regras. Até a 1.9.0 o
app lista usuários e adiciona direto, o que as regras novas recusam.

### 13. Nunca dê `await` direto numa escrita do Firestore que a tela espera

`addDoc` / `updateDoc` / `deleteDoc` gravam no cache do aparelho na hora, mas a promise só resolve
quando o **servidor** confirma. Sem internet ela não resolve nem falha: o formulário ficava aberto e
cada toque em "Adicionar" virava mais uma despesa quando a conexão voltava.

No `TripContext`, passe a escrita por `commitWrite(write, mensagem)`: sem conexão ela libera a tela na
hora (com conexão ruim, em até 4s), liga o aviso `SyncNotice` e, se o servidor recusar mais tarde,
mostra a mensagem. Todo formulário também precisa de trava de envio (`if (saving) return`).

Ainda esperam o servidor: `createTrip`, `endTrip` e participantes. A lixeira espera de propósito.

### 14. Convite por link só dá direito de pedir

`src/utils/convitesLink.js`: o id de `invites/{id}` é o segredo do link. Quem abre `/convite/:id` pede
para entrar; quem criou o link aprova, e a mesma transação grava `status: 'approved'` e põe a pessoa em
`participants`. As regras acham o pedido por `trips.lastInviteId`, então não grave esse campo em outro
lugar. Ao mudar qualquer campo de `invites`, mude também a lista de campos aceitos no `firestore.rules`.

O prazo de 48h é conferido pela hora do servidor nas regras; o do código serve só para a tela.

Com regras sem `invites` no ar, a leitura é recusada e o botão some (`linkInvitesAvailable`). Se ele
não aparecer, confira primeiro se as regras foram publicadas.

---

## Modelo de dados (Firestore)

| Coleção    | Campos principais                                                                 |
|------------|-----------------------------------------------------------------------------------|
| `trips`    | `name`, `destination`, `startDate`, `endDate` (strings), `participants[]` (uids), `pendingParticipants[]` (emails), `createdBy`, `status`, `deletedAt` (só na lixeira) |
| `events`   | `tripId`, `type`, `title`, `description`, `date` (Timestamp UTC), `time`, `location`, `createdBy` |
| `expenses` | `tripId`, `description`, `amount`, `category`, `paidBy`, `splitBetween[]`, `status`, `date` |
| `invites`  | `tripId`, `tripName`, `inviterName`, `createdBy`, `createdAt`, `status` (`open`/`requested`/`approved`), `requestedBy`, `requesterName`, `requesterEmail`, `requesterVerified` |
| `users`    | `uid`, `displayName`, `email`                                                     |

Tipos de evento válidos: `voo`, `transfer`, `hospedagem`, `passeio`, `alimentacao`.
Categorias de despesa: `aereo`, `transfer`, `hospedagem`, `passeios`, `alimentacao`, `outros`.

Nota: o tipo de evento é `passeio` (singular) e a categoria de despesa é `passeios` (plural). Não
são o mesmo campo — não unifique sem migrar os dados.

---

## Estilo de UI

- Paleta em `tailwind.config.js`: `ocean` (tinta marinha, ações), `aqua` (terracota, destaque),
  `sand` (papel, fundos), `dark` (texto). Os nomes são legado; os valores são o tema "diário de viagem".
- Classes prontas em `src/index.css`: `.btn-primary`, `.btn-outline`, `.card`, `.input`, `.modal-overlay`,
  `.modal-container`, `.empty-state`, `.badge`.
- Modais seguem o padrão: `document.body.style.overflow = 'hidden'` ao abrir e `''` ao fechar
  (incluindo cancelar e clicar no overlay). Esquecer disso trava o scroll da página.
- Textos da interface em português (pt-BR).

## Como testar PDF

Não dá para conferir PDF só lendo código — a quebra de página e a codificação de fonte precisam
ser vistas. Fluxo usado:

1. Criar um HTML temporário na raiz (o Vite serve arquivos da raiz) que importe
   `/src/utils/pdfExporter.js` e exponha uma função no `window`.
2. Rodar os cenários pelo navegador (completo, vazio, campos faltando, muitos eventos, acentos e emoji).
3. Baixar o PDF e rasterizar para inspecionar de verdade:

```bash
gswin64c -dNOPAUSE -dBATCH -sDEVICE=png16m -r100 -sOutputFile=p%d.png arquivo.pdf
```

4. Apagar o HTML temporário ao terminar.

Cenários que já pegaram bugs: título com emoji, evento com `type` desconhecido (dado legado),
descrição muito longa (quebra de página), dia com cabeçalho no rodapé da página (órfão).

## Antes de entregar

- `npm run build` tem que passar limpo.
- Conferir o console do navegador sem erros.
- Se mexeu em export de PDF: gerar e olhar as páginas rasterizadas.
- Se mexeu em cálculo financeiro: conferir se Financeiro e História batem.
- Não commitar `.env` nem arquivos de teste temporários.
