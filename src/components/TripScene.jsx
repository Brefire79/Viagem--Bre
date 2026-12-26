import React, { useId } from 'react';

// Silhuetas de 400x64 que se repetem na horizontal, em vez de esticar: assim o
// desenho tem a mesma proporção no celular e no computador. A altura em x=0 e
// x=400 precisa ser igual, senão aparece um degrau na emenda.
const SCENES = {
  mar: {
    back: 'M0 38 Q25 28 50 38 T100 38 T150 38 T200 38 T250 38 T300 38 T350 38 T400 38 V64 H0Z',
    front: 'M0 50 Q50 40 100 50 T200 50 T300 50 T400 50 V64 H0Z'
  },
  montanha: {
    back: 'M0 44 L60 16 L105 40 L165 8 L235 42 L290 20 L345 40 L400 44 V64 H0Z',
    front: 'M0 54 L45 40 L95 54 L150 36 L215 56 L275 42 L330 54 L370 46 L400 54 V64 H0Z'
  },
  floresta: {
    back: 'M0 48 L14 48 L26 18 L38 48 L58 48 L72 10 L86 48 L118 48 L130 24 L142 48 L176 48 L192 12 L208 48 L240 48 L252 22 L264 48 L292 48 L308 8 L324 48 L350 48 L362 26 L374 48 L400 48 V64 H0Z',
    front: 'M0 56 Q50 46 100 55 T200 55 T300 55 T400 56 V64 H0Z'
  },
  deserto: {
    back: 'M0 46 Q60 14 130 40 Q190 58 250 34 Q320 10 400 46 V64 H0Z',
    front: 'M0 56 Q90 36 190 54 Q300 66 400 56 V64 H0Z'
  },
  cidade: {
    back: 'M0 50 H18 V30 H42 V42 H58 V18 H66 L72 8 L78 18 H86 V44 H112 V26 H138 V50 H160 V34 L176 22 L192 34 V46 H214 V14 H240 V40 H262 V28 H290 V50 H308 V36 Q322 18 336 36 V46 H356 V24 H380 V50 H400 V64 H0Z',
    front: 'M0 56 H30 V48 H60 V56 H100 V46 H130 V56 H200 V50 H236 V56 H290 V48 H326 V56 H400 V64 H0Z'
  },
  parque: {
    back: 'M0 52 H36 V30 L44 14 L52 30 V38 H62 V22 L72 4 L82 22 V38 H92 V30 L100 14 L108 30 V52 H150 Q180 52 200 28 Q216 8 234 28 Q250 50 268 34 Q284 20 300 36 Q316 52 340 52 H400 V64 H0Z',
    front: 'M0 57 Q50 50 100 57 T200 57 T300 57 T400 57 V64 H0Z'
  }
};

/** Paisagem decorativa no rodapé do contador. */
const TripScene = ({ scene }) => {
  const id = `cena-${useId().replace(/:/g, '')}`;
  const { back, front } = SCENES[scene] || SCENES.montanha;

  return (
    <svg className="absolute inset-x-0 bottom-0 w-full h-16 pointer-events-none" aria-hidden="true">
      <defs>
        <pattern id={id} width="400" height="64" patternUnits="userSpaceOnUse">
          <path d={back} fill="#0A1A25" fillOpacity="0.3" />
          <path d={front} fill="#0A1A25" fillOpacity="0.45" />
        </pattern>
      </defs>
      <rect width="100%" height="64" fill={`url(#${id})`} />
    </svg>
  );
};

export default TripScene;
