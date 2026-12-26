/**
 * Textos e clima do contador da viagem (TripCountdown).
 *
 * Tudo aqui é calculado a partir da viagem e do dia, sem sorteio: o grupo
 * inteiro abre o app e lê a mesma frase, que muda no dia seguinte. Quem está em
 * outro fuso troca de frase na própria meia-noite, junto com o número de dias.
 *
 * Ao escrever frases novas:
 * - não dependa da estação do ano nem do clima (Gramado em janeiro não tem frio);
 * - não use "você"/"vocês": o mesmo texto aparece para uma pessoa ou para dez;
 * - `{destino}` só depois de dois-pontos ou travado por vírgula, porque o texto é
 *   livre e artigo/preposição mudam ("no Rio", "em Lisboa", "nos EUA").
 */

// A ordem importa: o primeiro tema que casar vence. "Porto de Galinhas" (praia)
// precisa ser testado antes de "Porto" (cidade histórica).
const THEMES = [
  {
    id: 'parques',
    emoji: '🎢',
    scene: 'parque',
    keywords: ['orlando', 'disney', 'disneyland', 'disneyworld', 'universal studios', 'beto carrero', 'hopi hari', 'beach park', 'parque tematico', 'parques tematicos'],
    before: [
      'Já dá para discutir quem vai na primeira fila da montanha-russa.',
      'Missão de hoje: escolher o primeiro brinquedo da lista.',
      'Tênis confortável é o item mais importante desta mala.',
      'Tem adulto contando os dias mais do que criança. Tudo certo.',
      'Vai ter foto na entrada do parque, sim. E vai ter repetida.'
    ],
    during: [
      'Hoje a única pressa permitida é a da fila.',
      'Quem gritar mais alto na descida escolhe o lanche.',
      'Pés cansados, coração leve. É assim que se mede um bom dia de parque.',
      'Hoje todo mundo tem a mesma idade: oito anos.'
    ]
  },
  {
    id: 'neve',
    emoji: '❄️',
    scene: 'montanha',
    keywords: ['neve', 'esqui', 'ski', 'valle nevado', 'aspen', 'laponia', 'rovaniemi', 'zermatt'],
    before: [
      'Luva, gorro e meia grossa: a mala mais fofa do ano.',
      'Alguém já está treinando o boneco de neve em pensamento.',
      'Combinado: a primeira guerra de neve é sem aviso.',
      'O chocolate quente de lá já está na programação.'
    ],
    during: [
      'Dia de deixar pegada onde ninguém pisou.',
      'Cair faz parte. Rir depois também.',
      'Hoje a melhor parada é a do chocolate quente.'
    ]
  },
  {
    id: 'praia',
    emoji: '🌊',
    scene: 'mar',
    keywords: ['praia', 'praias', 'ilha', 'ilhas', 'litoral', 'caribe', 'porto de galinhas', 'porto seguro', 'rio de janeiro', 'cartagena', 'cancun', 'punta cana', 'san andres', 'aruba', 'curacao', 'bahamas', 'maldivas', 'havai', 'hawaii', 'bali', 'phuket', 'fernando de noronha', 'noronha', 'maragogi', 'maceio', 'salvador', 'natal', 'fortaleza', 'recife', 'joao pessoa', 'aracaju', 'jericoacoara', 'jeri', 'pipa', 'trancoso', 'itacare', 'morro de sao paulo', 'arraial do cabo', 'arraial d ajuda', 'cabo frio', 'buzios', 'angra dos reis', 'paraty', 'ilhabela', 'ubatuba', 'guaruja', 'santos', 'bertioga', 'caraguatatuba', 'florianopolis', 'floripa', 'balneario camboriu', 'bombinhas', 'miami', 'algarve', 'ibiza', 'mykonos', 'santorini'],
    // Também são festa ou nome de pessoa: valem no destino, não no nome da viagem
    destinationOnly: ['natal', 'salvador', 'santos', 'pipa'],
    before: [
      'O mar já está lá, fazendo a parte dele.',
      'Chinelo na mala primeiro. O resto a gente resolve.',
      'Falta pouco para o despertador virar barulho de onda.',
      'Protetor solar, óculos e nenhuma reunião: a lista está ótima.',
      'Alguém já está sentindo cheiro de maresia no meio do expediente.'
    ],
    during: [
      'Pé na areia, relógio no bolso.',
      'Hoje o compromisso mais sério é com o mar.',
      'Mais um mergulho nunca atrasou ninguém.',
      'O pôr do sol de hoje merece plateia.'
    ]
  },
  {
    id: 'serra',
    emoji: '⛰️',
    scene: 'montanha',
    keywords: ['serra', 'montanha', 'montanhas', 'gramado', 'canela', 'campos do jordao', 'monte verde', 'petropolis', 'teresopolis', 'visconde de maua', 'bariloche', 'patagonia', 'ushuaia', 'el calafate', 'mendoza', 'cusco', 'machu picchu', 'suica', 'alpes', 'interlaken'],
    destinationOnly: ['canela', 'serra'],
    before: [
      'Lá em cima o ar é outro. A cabeça também vai ficar.',
      'Já dá para imaginar a primeira curva com vista.',
      'Reserve espaço na mala: sempre volta alguma delícia.',
      'O mirante está guardando lugar para a foto do grupo.'
    ],
    during: [
      'Hoje a melhor conversa é a que acontece no mirante.',
      'Suba devagar. A vista não vai embora.',
      'Dia bom para mesa comprida e assunto sem fim.'
    ]
  },
  {
    id: 'natureza',
    emoji: '🌿',
    scene: 'floresta',
    keywords: ['amazonia', 'manaus', 'alter do chao', 'pantanal', 'bonito', 'chapada', 'chapada diamantina', 'chapada dos veadeiros', 'jalapao', 'foz do iguacu', 'cataratas', 'cachoeira', 'cachoeiras', 'trilha', 'trilhas', 'camping', 'acampamento', 'fazenda', 'rio quente', 'caldas novas', 'costa rica', 'safari', 'africa do sul', 'kruger'],
    destinationOnly: ['bonito'],
    before: [
      'Em breve, sinal fraco no celular e forte no resto.',
      'A natureza já está pronta. Falta só a mochila.',
      'Repelente, garrafa de água e vontade de andar: lista fechada.',
      'O próximo banho gelado vai ser por escolha.'
    ],
    during: [
      'Hoje vale andar em silêncio por cinco minutos. Só para ouvir.',
      'Tênis sujo é sinal de dia bem aproveitado.',
      'A melhor foto de hoje vai ser a que ninguém posou.'
    ]
  },
  {
    id: 'deserto',
    emoji: '🏜️',
    scene: 'deserto',
    keywords: ['deserto', 'atacama', 'uyuni', 'lencois maranhenses', 'dubai', 'abu dhabi', 'egito', 'cairo', 'marrocos', 'marrakech', 'marraquexe', 'jordania', 'petra', 'grand canyon'],
    before: [
      'Vem aí um horizonte sem fim e nenhum prédio na frente.',
      'Um céu enorme já está reservado para o grupo.',
      'Água, chapéu e bateria cheia: o trio desta mala.'
    ],
    during: [
      'Hoje o horizonte faz metade do passeio.',
      'Guarde um tempo para o céu desta noite.',
      'Areia no sapato é lembrança que vem de graça.'
    ]
  },
  {
    id: 'metropole',
    emoji: '🌆',
    scene: 'cidade',
    keywords: ['nova york', 'nova iorque', 'new york', 'nyc', 'manhattan', 'las vegas', 'los angeles', 'san francisco', 'chicago', 'toronto', 'sao paulo', 'buenos aires', 'santiago', 'montevideu', 'bogota', 'cidade do mexico', 'toquio', 'tokyo', 'japao', 'seul', 'singapura', 'hong kong', 'bangkok', 'brasilia', 'curitiba', 'belo horizonte', 'porto alegre'],
    before: [
      'A cidade não dorme, e a ansiedade por aqui também não.',
      'Já tem lista de lugares para comer? Agora já pode ter duas.',
      'Muita esquina nova esperando para virar história.',
      'Sapato bom e roteiro flexível: a cidade cuida do resto.'
    ],
    during: [
      'Hoje vale entrar na rua errada só para ver no que dá.',
      'Mais uma esquina, mais uma foto, mais um café.',
      'As luzes da cidade hoje estão acesas para este grupo.'
    ]
  },
  {
    id: 'historica',
    emoji: '🏛️',
    scene: 'cidade',
    keywords: ['europa', 'portugal', 'lisboa', 'porto', 'sintra', 'coimbra', 'espanha', 'madri', 'madrid', 'barcelona', 'sevilha', 'franca', 'paris', 'italia', 'roma', 'florenca', 'veneza', 'milao', 'toscana', 'inglaterra', 'londres', 'irlanda', 'dublin', 'escocia', 'edimburgo', 'alemanha', 'berlim', 'munique', 'holanda', 'amsterda', 'belgica', 'bruxelas', 'austria', 'viena', 'praga', 'budapeste', 'grecia', 'atenas', 'turquia', 'istambul', 'capadocia', 'ouro preto', 'tiradentes', 'israel', 'jerusalem'],
    destinationOnly: ['porto', 'franca', 'tiradentes'],
    before: [
      'Séculos de história esperando por mais um capítulo: o de quem vai.',
      'Já dá para treinar o "bom dia" com sotaque.',
      'Tem uma mesinha na calçada esperando por este grupo.',
      'Ruas de pedra pedem sapato confortável. Anota na lista.',
      'O passaporte já está em lugar fácil de achar?'
    ],
    during: [
      'Hoje, perder-se por uma ruazinha conta como passeio.',
      'Peça o que a mesa ao lado pediu. Costuma dar certo.',
      'Cada parede por aqui tem mais história que o grupo inteiro.',
      'Dia de olhar para cima: as fachadas merecem.'
    ]
  }
];

const DEFAULT_THEME = {
  id: 'viagem',
  emoji: '🧭',
  scene: 'montanha',
  before: [],
  during: []
};

const BEFORE = [
  'Próxima parada: {destino}.',
  'Cada dia riscado no calendário deixa a mala mais perto da porta.',
  'A viagem já começou: planejar junto também é viajar.',
  'Hoje é um ótimo dia para sugerir um passeio no roteiro.',
  'Já tem música para a playlist desta viagem?',
  'No calendário, só mais um dia. Por dentro, já é {destino}.',
  'Tem história boa a caminho. Ela só ainda não aconteceu.'
];

const LAST_WEEK = [
  'Reta final. Hora de tirar a mala do armário.',
  'Documentos separados? Então metade da mala já está pronta.',
  'A cabeça já foi. Falta só o corpo embarcar.',
  'Semana de resolver tudo e pensar só em uma coisa: {destino}.',
  'Confira os horários no roteiro e deixe a ansiedade à vontade.'
];

const DURING = [
  'Hoje vai virar aquela história que começa com "lembra quando...".',
  'Guarde uma foto de hoje que não tenha paisagem, só gente.',
  'Sem pressa: o melhor de hoje talvez nem esteja no roteiro.',
  'Alguém aí vai rir muito hoje. Que seja o grupo todo.',
  'Prove algo novo hoje. Nem que seja só para contar depois.'
];

const AFTER = [
  'As malas voltaram. As histórias ficaram.',
  'Acabou no calendário, não na conversa do grupo.',
  'Daqui a um ano alguém ainda vai falar desta viagem.'
];

// Datas redondas ganham frase própria, igual para qualquer destino
const MILESTONES = {
  365: { emoji: '🗓️', text: 'Um ano! O melhor plano longo que existe.' },
  200: { emoji: '✨', text: 'Duzentos dias. Dá para sonhar com calma e caprichar no roteiro.' },
  100: { emoji: '💯', text: 'Cem dias! A partir de agora a contagem é oficial.' },
  50: { emoji: '🥳', text: 'Cinquenta dias! Já pode contar para todo mundo de novo.' },
  30: { emoji: '📅', text: 'Um mês! Daqui para a frente passa voando.' },
  15: { emoji: '🧳', text: 'Quinze dias. A lista da mala já pode começar.' },
  10: { emoji: '🔟', text: 'Dez dias! Agora dá para contar nos dedos.' },
  7: { emoji: '🎉', text: 'Uma semana! Hoje, na semana que vem, já é viagem.' },
  3: { emoji: '🤩', text: 'Três dias. Mala aberta no quarto e sorriso no rosto.' },
  2: { emoji: '🎒', text: 'Depois de amanhã! Carregadores, documentos e coração: confere tudo.' },
  1: { emoji: '🌙', text: 'É amanhã! Boa sorte para quem for tentar dormir hoje.' }
};

const normalize = (text) => String(text || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

// Palavra inteira: "ski" não pode casar com "Helsinki", nem "roma" com "Romaria"
const hasKeyword = (text, keyword) => ` ${text} `.includes(` ${keyword} `);

/** Tema da viagem pelo destino e, se ele não disser nada, pelo nome. */
export const getTripTheme = ({ destination, tripName } = {}) => {
  const byDestination = normalize(destination);
  const byName = normalize(tripName);

  return THEMES.find(theme => theme.keywords.some(k => hasKeyword(byDestination, k)))
    || THEMES.find(theme => theme.keywords.some(k =>
      hasKeyword(byName, k) && !theme.destinationOnly?.includes(k)))
    || DEFAULT_THEME;
};

// "Orlando, Flórida - EUA" vira "Orlando"
const shortDestination = (destination) =>
  String(destination || '').split(/[,(/]| - /)[0].trim().slice(0, 40);

// Duas viagens para o mesmo destino não começam na mesma frase
const seedFrom = (text) =>
  [...String(text || '')].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);

const pick = (pool, day, { destination, seed }) => {
  const place = shortDestination(destination);
  const usable = place ? pool : pool.filter(text => !text.includes('{destino}'));
  return usable[(day + seedFrom(seed)) % usable.length].replace('{destino}', place);
};

// Alterna frases do tema e gerais, para o tema aparecer já nos primeiros dias
const interleave = (themed, general) => {
  const mixed = [];
  for (let i = 0; i < Math.max(themed.length, general.length); i++) {
    if (themed[i]) mixed.push(themed[i]);
    if (general[i]) mixed.push(general[i]);
  }
  return mixed;
};

/** Frase do dia. `trip` = { destination, tripName, seed } */
export const getTripMessage = (countdown, trip) => {
  const theme = getTripTheme(trip);
  const { phase, days, dayOfTrip, totalDays } = countdown;

  if (phase === 'before') {
    if (MILESTONES[days]) return MILESTONES[days];
    const pool = days < 7 ? LAST_WEEK : interleave(theme.before, BEFORE);
    return { emoji: days < 7 ? '🧳' : theme.emoji, text: pick(pool, days, trip) };
  }

  if (phase === 'during') {
    if (dayOfTrip === 1) return { emoji: '🎉', text: 'Chegou o grande dia. Boa viagem!' };
    if (dayOfTrip === totalDays) {
      return { emoji: '🧡', text: 'Último dia: hora de repetir o que mais valeu a pena.' };
    }
    return { emoji: theme.emoji, text: pick(interleave(theme.during, DURING), dayOfTrip, trip) };
  }

  return { emoji: '🧡', text: pick(AFTER, 0, trip) };
};
