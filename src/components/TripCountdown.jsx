import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plane, BookOpen } from 'lucide-react';
import useTripCountdown from '../hooks/useTripCountdown';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { getTripMessage, getTripTheme } from '../utils/tripCharm';
import { formatUtcDate, formatUtcTime, formatUtcWeekday, toDate, toUtcDateKey } from '../utils/dateUtils';
import TripScene from './TripScene';

const DAY_MS = 24 * 60 * 60 * 1000;

// O céu amanhece conforme a viagem chega: noite estrelada quando falta muito,
// sol nascendo na última semana. Tons escuros para o texto branco continuar legível.
const SKIES = {
  noite: 'linear-gradient(170deg, #0A1A25 0%, #112E41 55%, #1E4763 100%)',
  madrugada: 'linear-gradient(170deg, #0E2533 0%, #1E4763 55%, #7D3A1D 100%)',
  alvorada: 'linear-gradient(170deg, #163A52 0%, #5E2C16 60%, #9E4A24 100%)',
  dia: 'linear-gradient(170deg, #1E4763 0%, #9E4A24 60%, #B0532A 100%)'
};

const getSky = ({ phase, days }) => {
  if (phase !== 'before') return 'dia';
  if (days > 30) return 'noite';
  return days > 7 ? 'madrugada' : 'alvorada';
};

// Posições fixas, em % do cartão: [esquerda, topo, tamanho em px]
const STARS = [
  [6, 14, 2], [13, 38, 3], [21, 9, 2], [29, 27, 2], [24, 4, 3], [76, 4, 2],
  [71, 30, 2], [79, 8, 3], [86, 24, 2], [93, 13, 2], [9, 60, 2], [91, 52, 3]
];

const Stars = () => (
  <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
    {STARS.map(([left, top, size]) => (
      <span
        key={`${left}-${top}`}
        className="absolute rounded-full bg-white/60"
        style={{ left: `${left}%`, top: `${top}%`, width: size, height: size }}
      />
    ))}
  </div>
);

// Arco do voo, em coordenadas de 0 a 100 (curva quadrática de Bézier)
const ARC = { from: [6, 85], control: [50, -15], to: [94, 85] };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Avião no caminho entre o dia em que a viagem foi criada e o embarque. */
const FlightPath = ({ progress, emoji, still }) => {
  const { from, control, to } = ARC;
  const bend = mix(from, control, progress);
  const plane = mix(bend, mix(control, to, progress), progress);

  return (
    <div className="relative h-16 max-w-md mx-auto" aria-hidden="true">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
        <path
          d={`M${from} Q${control} ${to}`}
          stroke="white" strokeOpacity="0.4" strokeWidth="2" strokeDasharray="2 7"
          strokeLinecap="round" vectorEffect="non-scaling-stroke"
        />
        <path
          d={`M${from} Q${bend} ${plane}`}
          stroke="white" strokeOpacity="0.9" strokeWidth="2"
          strokeLinecap="round" vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute text-xl leading-none -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${to[0] + 3}%`, top: `${to[1]}%` }}
      >
        {emoji}
      </span>
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${plane[0]}%`, top: `${plane[1]}%` }}
      >
        <motion.div
          animate={still ? undefined : { y: [0, -3, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          {/* O ícone aponta para a diagonal: 45° deixa o avião na horizontal */}
          <Plane
            className="w-6 h-6 text-white fill-white"
            style={{ transform: `rotate(${45 + (progress - 0.5) * 50}deg)` }}
          />
        </motion.div>
      </div>
    </div>
  );
};

// Sem data de criação (viagem antiga), considera 90 dias de espera
const getProgress = ({ days, start }, createdAt) => {
  const created = toDate(createdAt);
  const total = created ? Math.round((start - created) / DAY_MS) : 90;
  return Math.min(0.9, Math.max(0.04, 1 - days / Math.max(total, days, 1)));
};

const formatMinutes = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}min`;
  return rest ? `${hours}h ${rest}min` : `${hours}h`;
};

const formatNextDay = ({ days, minutesToMidnight }) => {
  const wait = formatMinutes(minutesToMidnight);
  if (days === 1) return `Em ${wait}, chega o grande dia`;
  return days === 2 ? `Em ${wait}, falta só 1 dia` : `Em ${wait}, faltam ${days - 1} dias`;
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const formatEvent = (event) => {
  const title = event.title?.trim() || 'Programa sem título';
  // Evento salvo sem horário também fica gravado como meia-noite; só `time`
  // diz se alguém marcou 00:00 de propósito
  const time = formatUtcTime(event.date);
  return time === '00:00' && !event.time ? title : `${title}, ${time}`;
};

// Uma linha tirada do roteiro de verdade: a primeira parada na última semana,
// a programação do dia durante a viagem
const getAgendaLine = ({ phase, days, today }, events) => {
  const dated = events
    .filter(event => toDate(event.date))
    .sort((a, b) => toDate(a.date) - toDate(b.date));

  if (phase === 'before') {
    return days <= 7 && dated[0] ? `Primeira parada do roteiro: ${formatEvent(dated[0])}` : '';
  }
  if (phase === 'during') {
    const todayEvents = dated.filter(event => toUtcDateKey(event.date) === toUtcDateKey(today));
    if (!todayEvents.length) return 'Nada marcado para hoje: dia livre para inventar.';
    return `Hoje no roteiro: ${formatEvent(todayEvents[0])}${
      todayEvents.length > 1 ? ` e mais ${todayEvents.length - 1}` : ''}`;
  }
  return '';
};

const TripCountdown = ({ tripId, startDate, endDate, tripName, destination, createdAt, events = [] }) => {
  const countdown = useTripCountdown(startDate, endDate);
  const still = useReducedMotion();

  if (!countdown) return null;

  const { phase, days, dayOfTrip, totalDays, start } = countdown;
  const trip = { destination, tripName, seed: tripId };
  const theme = getTripTheme(trip);
  const message = getTripMessage(countdown, trip);
  const agenda = getAgendaLine(countdown, events);
  const sky = getSky(countdown);

  return (
    <section
      className="relative overflow-hidden rounded-2xl px-5 pt-6 pb-20 text-center text-white shadow-xl"
      style={{ backgroundImage: SKIES[sky] }}
      aria-label="Contagem da viagem"
    >
      {(sky === 'noite' || sky === 'madrugada') && <Stars />}
      <TripScene scene={theme.scene} />

      <div className="relative">
        {tripName && (
          <p className="text-sm font-medium text-white/85 break-words">{tripName}</p>
        )}

        <motion.div
          key={`${phase}-${days}-${dayOfTrip}`}
          initial={still ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          {phase === 'before' && (
            <h2 className="mt-3 font-display text-white">
              <span className="block text-lg">{days === 1 ? 'Falta' : 'Faltam'}</span>
              <span className="block text-7xl sm:text-8xl font-bold leading-none my-1">{days}</span>
              <span className="block text-2xl font-semibold">{days === 1 ? 'dia' : 'dias'}</span>
            </h2>
          )}
          {phase === 'during' && (
            <h2 className="mt-3 font-display text-white">
              <span className="block text-5xl sm:text-6xl font-bold leading-tight">Dia {dayOfTrip}</span>
              {totalDays > 1 && <span className="block text-lg">de {totalDays}</span>}
            </h2>
          )}
          {phase === 'after' && (
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold text-white">Que viagem!</h2>
          )}

          <p className="mt-4 mx-auto max-w-md text-lg leading-snug text-balance">
            <span aria-hidden="true">{message.emoji} </span>{message.text}
          </p>
        </motion.div>

        {phase === 'before' && (
          <>
            <div className="mt-4">
              <FlightPath progress={getProgress(countdown, createdAt)} emoji={theme.emoji} still={still} />
            </div>
            <p className="mt-3 text-sm font-medium">
              {formatUtcWeekday(start)}, {formatUtcDate(start)}
            </p>
            <p className="mt-1 text-sm text-white/85">{formatNextDay(countdown)}</p>
          </>
        )}

        {agenda && <p className="mt-3 mx-auto max-w-md text-sm text-white/90 break-words">{agenda}</p>}

        {phase === 'after' && (
          <>
            <p className="mt-2 text-sm text-white/90">
              {[
                plural(totalDays, 'dia', 'dias'),
                events.length > 0 && plural(events.length, 'programa no roteiro', 'programas no roteiro')
              ].filter(Boolean).join(' e ')}
            </p>
            <Link
              to="/historia"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-ocean"
            >
              <BookOpen className="w-5 h-5" />
              Reler a história
            </Link>
          </>
        )}
      </div>
    </section>
  );
};

export default TripCountdown;
