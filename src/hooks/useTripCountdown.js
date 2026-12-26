import { useState, useEffect } from 'react';
import { toUtcDayStart } from '../utils/dateUtils';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Situação da viagem no dia de hoje.
 *
 * Os dias são de calendário ("faltam 3 dias" vale o dia inteiro), por isso o
 * hoje local e as datas da viagem são comparados como dias em UTC. O tempo até a
 * meia-noite vem separado: somá-lo aos dias contaria um dia a mais.
 *
 * @returns {null | {
 *   phase: 'before'|'during'|'after', days: number, dayOfTrip: number,
 *   totalDays: number|null, minutesToMidnight: number, today: Date, start: Date
 * }} null quando a data de início não existe ou é inválida
 */
export const getTripCountdown = (startDate, endDate, now = new Date()) => {
  const start = toUtcDayStart(startDate);
  if (!start) return null;

  const end = toUtcDayStart(endDate);
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  const days = Math.round((start - today) / DAY_MS);
  const hasValidEnd = end && end >= start;

  let phase = 'during';
  if (days > 0) phase = 'before';
  else if (hasValidEnd && today > end) phase = 'after';

  return {
    phase,
    days: Math.max(0, days),
    dayOfTrip: days > 0 ? 0 : 1 - days,
    totalDays: hasValidEnd ? Math.round((end - start) / DAY_MS) + 1 : null,
    minutesToMidnight: Math.max(1, Math.ceil((midnight - now) / 60000)),
    today,
    start
  };
};

const useTripCountdown = (startDate, endDate) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    // O celular congela o timer em segundo plano: ao voltar, o dia pode ser outro
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return getTripCountdown(startDate, endDate, now);
};

export default useTripCountdown;
