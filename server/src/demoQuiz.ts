import {
  DEFAULT_QUIZ_SETTINGS,
  type Question,
  type QuizData,
  type Round,
} from '../../shared/types.js';

function createMainRounds(): Round[] {
  const ronde1Questions: Question[] = [
    {
      id: 'demo-r1-q1',
      type: 'multiple_choice',
      roundTitle: 'Ronde 1: Kerstklassiekers & Tradities',
      category: 'Tradities',
      prompt:
        'Welk land schenkt sinds 1947 elk jaar als dankbetuiging de enorme kerstboom voor Trafalgar Square in Londen?',
      options: [
        { id: 'a', text: 'Zweden' },
        { id: 'b', text: 'Noorwegen' },
        { id: 'c', text: 'Finland' },
        { id: 'd', text: 'Canada' },
      ],
      correctOptionIds: ['b'],
      timeLimitSec: 25,
      basePoints: 1000,
      explanation:
        'Oslo stuurt sinds 1947 elk jaar een Noorse spar als dank voor de Britse steun tijdens de Tweede Wereldoorlog.',
    },
    {
      id: 'demo-r1-q2',
      type: 'true_false',
      roundTitle: 'Ronde 1: Kerstklassiekers & Tradities',
      category: 'Muziekgeschiedenis',
      prompt:
        'Waar of niet waar: Het wereldberoemde lied "Jingle Bells" werd oorspronkelijk geschreven voor Thanksgiving en niet voor Kerstmis.',
      options: [
        { id: 'true', text: 'Waar' },
        { id: 'false', text: 'Niet waar' },
      ],
      correctOptionIds: ['true'],
      timeLimitSec: 20,
      basePoints: 1000,
      explanation:
        'Waar! James Lord Pierpont schreef het in 1857 onder de titel "The One Horse Open Sleigh" voor Thanksgiving in Boston.',
    },
    {
      id: 'demo-r1-q3',
      type: 'multi_select',
      roundTitle: 'Ronde 1: Kerstklassiekers & Tradities',
      category: 'Kerstman & Rendieren',
      prompt:
        'Welke DRIE namen zijn officiële rendieren van de Kerstman uit het beroemde gedicht "Twas the Night Before Christmas"?',
      options: [
        { id: 'a', text: 'Dasher' },
        { id: 'b', text: 'Olaf' },
        { id: 'c', text: 'Comet' },
        { id: 'd', text: 'Blitzen' },
      ],
      correctOptionIds: ['a', 'c', 'd'],
      timeLimitSec: 30,
      basePoints: 1000,
      explanation:
        'Dasher, Comet en Blitzen trekken de arreslee (samen met Dancer, Prancer, Vixen, Cupid en Donner). Olaf is natuurlijk de sneeuwpop uit Frozen!',
    },
    {
      id: 'demo-r1-q4',
      type: 'slider',
      roundTitle: 'Ronde 1: Kerstklassiekers & Tradities',
      category: 'Kersthistorie',
      prompt:
        'In welk jaar werd de allereerste commerciële kerstkaart ter wereld gedrukt (in opdracht van Sir Henry Cole in Londen)?',
      sliderConfig: {
        min: 1800,
        max: 1940,
        step: 1,
        correctValue: 1843,
        tolerance: 15,
        unit: '',
      },
      timeLimitSec: 25,
      basePoints: 1000,
      explanation:
        'De eerste kerstkaart werd in 1843 gedrukt — precies hetzelfde jaar waarin ook Charles Dickens "A Christmas Carol" uitbracht!',
    },
  ];

  const ronde2Questions: Question[] = [
    {
      id: 'demo-r2-q1',
      type: 'word_cloud',
      roundTitle: 'Ronde 2: Gezelligheid & Geografie',
      category: 'IJsbreker',
      prompt:
        'IJsbreker! Welk één woord, gerecht of drankje maakt jouw Kerstavond meteen helemaal compleet?',
      timeLimitSec: 25,
      basePoints: 250,
      explanation:
        'Iedereen die meedoet aan de woordwolk verdient 250 gezelligheidspunten!',
    },
    {
      id: 'demo-r2-q2',
      type: 'open_text',
      roundTitle: 'Ronde 2: Gezelligheid & Geografie',
      category: 'Literatuur',
      prompt:
        'Hoe heet de bekende gierige hoofdpersoon uit het kerstverhaal "A Christmas Carol" van Charles Dickens?',
      acceptedAnswers: ['Ebenezer Scrooge', 'Scrooge'],
      timeLimitSec: 25,
      basePoints: 1000,
      explanation:
        'Ebenezer Scrooge krijgt op kerstavond bezoek van drie geesten en ontdekt de ware betekenis van Kerstmis.',
    },
    {
      id: 'demo-r2-q3',
      type: 'pin_image',
      roundTitle: 'Ronde 2: Gezelligheid & Geografie',
      category: 'Kerstgeografie',
      prompt:
        'Zet je pin op de kaart: waar ligt Rovaniemi, de officiële woonplaats van de Kerstman in Fins Lapland?',
      media: {
        imageUrl: '/assets/kerst-wereldkaart.svg',
      },
      pinConfig: {
        targetX: 0.68,
        targetY: 0.24,
        radius: 0.09,
      },
      timeLimitSec: 30,
      basePoints: 1000,
      explanation:
        'Rovaniemi ligt pal op de Poolcirkel in het noorden van Finland!',
    },
    {
      id: 'demo-r2-q4',
      type: 'ranking',
      roundTitle: 'Ronde 2: Gezelligheid & Geografie',
      category: 'Kerstfilms',
      prompt:
        'Zet deze vier klassieke kerstfilms in de juiste volgorde van OUDST (bovenaan) naar NIEUWST (onderaan)!',
      rankingItems: [
        { id: 'rank-1', text: "It's a Wonderful Life" },
        { id: 'rank-2', text: 'Home Alone' },
        { id: 'rank-3', text: 'Love Actually' },
        { id: 'rank-4', text: 'Klaus' },
      ],
      correctOptionIds: ['rank-1', 'rank-2', 'rank-3', 'rank-4'],
      timeLimitSec: 35,
      basePoints: 1000,
      explanation:
        "It's a Wonderful Life (1946) → Home Alone (1990) → Love Actually (2003) → Klaus (2019).",
    },
    {
      id: 'demo-r2-q5',
      type: 'player_vote',
      roundTitle: 'Ronde 2: Gezelligheid & Geografie',
      category: 'Familie-Stemming',
      prompt:
        'Eerlijk stemmen: wie aan deze kersttafel zou als ALLEREERSTE een bankoverval plegen (puur hypothetisch natuurlijk)?',
      playerVoteConfig: {
        scoringMode: 'consensus',
        allowSelfVote: false,
      },
      timeLimitSec: 30,
      basePoints: 1000,
      explanation:
        'Heb jij op de familie-verdachte gestemd? Dan pak je de consensus-punten!',
    },
  ];

  const ronde3Questions: Question[] = [
    {
      id: 'demo-r3-q1',
      type: 'multiple_choice',
      roundTitle: 'Ronde 3: De Kerstfinale',
      category: 'Scherpe Ogen',
      prompt:
        'Kijk goed naar deze knusse kerstwoonkamer terwijl het beeld scherp wordt: hoeveel kerstsokken hangen er precies aan de schoorsteenmantel?',
      options: [
        { id: 'a', text: '2 kerstsokken' },
        { id: 'b', text: '3 kerstsokken' },
        { id: 'c', text: '4 kerstsokken' },
        { id: 'd', text: '5 kerstsokken' },
      ],
      correctOptionIds: ['c'],
      media: {
        imageUrl: '/assets/kerst-woonkamer.svg',
        blurReveal: true,
      },
      timeLimitSec: 25,
      basePoints: 1200,
      explanation:
        'Er hangen precies 4 gekleurde kerstsokken netjes op een rij aan de schoorsteenmantel!',
    },
    {
      id: 'demo-r3-q2',
      type: 'multi_select',
      roundTitle: 'Ronde 3: De Kerstfinale',
      category: 'Kerstbakkerij',
      prompt:
        'Welke DRIE ingrediënten horen traditioneel in een echte luxe Hollandse kerststol?',
      options: [
        { id: 'a', text: 'Amandelspijs' },
        { id: 'b', text: 'Rozijnen & krenten' },
        { id: 'c', text: 'Poedersuiker' },
        { id: 'd', text: 'Knoflookpoeder' },
      ],
      correctOptionIds: ['a', 'b', 'c'],
      timeLimitSec: 25,
      basePoints: 1200,
      explanation:
        'Amandelspijs, rozijnen & krenten en een dikke laag poedersuiker maken een kerststol onweerstaanbaar — knoflook laten we lekker voor het hoofdgerecht.',
    },
    {
      id: 'demo-r3-q3',
      type: 'open_text',
      roundTitle: 'Ronde 3: De Kerstfinale',
      category: 'Wintersmaken',
      prompt:
        'Welk warm geurend specerij (afkomstig van de gedroogde binnenbast van een tropische boom) is onmisbaar in zowel glühwein als speculaas en appelbeignets?',
      acceptedAnswers: ['kaneel', 'cinnamon'],
      timeLimitSec: 25,
      basePoints: 1200,
      explanation:
        'Kaneel geeft meteen dat echte winter- en kerstgevoel in huis!',
    },
    {
      id: 'demo-r3-q4',
      type: 'player_ranking',
      roundTitle: 'Ronde 3: De Kerstfinale',
      category: 'Familie-Ranglijst',
      prompt:
        'Wie zijn volgens jou de Top 3 slimste mensen aan tafel? Tik jouw #1, #2 en #3 aan!',
      playerVoteConfig: {
        scoringMode: 'consensus',
        allowSelfVote: false,
      },
      timeLimitSec: 35,
      basePoints: 1200,
      explanation:
        'Elke #1-stem telde 3 punten, #2 telde 2 punten en #3 telde 1 punt — zo bepaalt de hele familie de eindranglijst!',
    },
  ];

  return [
    {
      id: 'ronde-1',
      title: 'Kerstklassiekers & Tradities',
      subtitle: 'Van bekende tradities tot verrassende kerstweetjes',
      questions: ronde1Questions,
    },
    {
      id: 'ronde-2',
      title: 'Gezelligheid & Geografie',
      subtitle: 'Woorden, schatten, pinnen en rangschikken',
      questions: ronde2Questions,
    },
    {
      id: 'ronde-3',
      title: 'De Kerstfinale',
      subtitle: 'Scherpe ogen en de ultieme eindspurt',
      questions: ronde3Questions,
    },
  ];
}

function createRerollPool(): Record<string, Question[]> {
  return {
    '🎬 Kerstfilms & Muziek': [
      {
        id: 'rr-film-1',
        type: 'multiple_choice',
        category: '🎬 Kerstfilms & Muziek',
        prompt:
          'Welke stad probeert Kevin McCallister in "Home Alone 2: Lost in New York" per ongeluk zonder zijn ouders te verkennen?',
        options: [
          { id: 'a', text: 'Chicago' },
          { id: 'b', text: 'New York City' },
          { id: 'c', text: 'Boston' },
          { id: 'd', text: 'Miami' },
        ],
        correctOptionIds: ['b'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'In deel 1 blijft hij thuis in Chicago, in deel 2 stapt hij op het verkeerde vliegtuig naar New York!',
      },
      {
        id: 'rr-film-2',
        type: 'true_false',
        category: '🎬 Kerstfilms & Muziek',
        prompt:
          'Waar of niet waar: Wham! bereikte met "Last Christmas" in 1984 meteen de nummer 1-positie in het Verenigd Koninkrijk.',
        options: [
          { id: 'true', text: 'Waar' },
          { id: 'false', text: 'Niet waar' },
        ],
        correctOptionIds: ['false'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Niet waar! In 1984 werd het van plek 1 afgehouden door Band Aid ("Do They Know It\'s Christmas?"). Pas 36 jaar later haalde het alsnog #1 in de UK!',
      },
      {
        id: 'rr-film-3',
        type: 'open_text',
        category: '🎬 Kerstfilms & Muziek',
        prompt:
          'Hoe heet het groene kersthatende wezen uit het verhaal van Dr. Seuss dat probeert Kerstmis te stelen uit Whoville?',
        acceptedAnswers: ['De Grinch', 'Grinch', 'The Grinch'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'The Grinch! Gelukkig groeit zijn hart aan het einde drie maten.',
      },
      {
        id: 'rr-film-4',
        type: 'multiple_choice',
        category: '🎬 Kerstfilms & Muziek',
        prompt:
          'Welk nummer is het beroemde duet tussen Mariah Carey en... nee wacht: wie zingt het iconische "All I Want for Christmas Is You" (1994)?',
        options: [
          { id: 'a', text: 'Céline Dion' },
          { id: 'b', text: 'Whitney Houston' },
          { id: 'c', text: 'Mariah Carey' },
          { id: 'd', text: 'Kylie Minogue' },
        ],
        correctOptionIds: ['c'],
        timeLimitSec: 18,
        basePoints: 1000,
        explanation:
          'Mariah Carey schreef en zong dit megasucces uit 1994 samen met Walter Afanasieff.',
      },
      {
        id: 'rr-film-5',
        type: 'slider',
        category: '🎬 Kerstfilms & Muziek',
        prompt:
          'In welk jaar verscheen de allerlaatste officiële film van "Home Alone" met Macaulay Culkin als Kevin (Home Alone 2)?',
        sliderConfig: {
          min: 1985,
          max: 2005,
          step: 1,
          correctValue: 1992,
          tolerance: 2,
          unit: '',
        },
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Home Alone kwam uit in 1990 en Home Alone 2: Lost in New York volgde in 1992.',
      },
      {
        id: 'rr-film-6',
        type: 'multi_select',
        category: '🎬 Kerstfilms & Muziek',
        prompt:
          'Welke TWEE kerstfilms spelen zich voor een groot deel af op of rond een magische trein of in de speelgoedwerkplaats op de Noordpool?',
        options: [
          { id: 'a', text: 'The Polar Express' },
          { id: 'b', text: 'Elf' },
          { id: 'c', text: 'Jaws' },
          { id: 'd', text: 'Die Hard' },
        ],
        correctOptionIds: ['a', 'b'],
        timeLimitSec: 25,
        basePoints: 1000,
        explanation:
          'The Polar Express (trein naar de Noordpool) en Elf (Buddy groeit op in de werkplaats op de Noordpool)!',
      },
    ],
    '🍽️ Kerstdiner & Drank': [
      {
        id: 'rr-food-1',
        type: 'multiple_choice',
        category: '🍽️ Kerstdiner & Drank',
        prompt:
          'Welke klassieke Franse kerstcake heeft traditioneel de vorm van een opgerolde houtstronk?',
        options: [
          { id: 'a', text: 'Panettone' },
          { id: 'b', text: 'Bûche de Noël' },
          { id: 'c', text: 'Pavlova' },
          { id: 'd', text: 'Tiramisu' },
        ],
        correctOptionIds: ['b'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'De Bûche de Noël verwijst naar het oude gebruik om met Kerst een groot houtblok te verbranden.',
      },
      {
        id: 'rr-food-2',
        type: 'true_false',
        category: '🍽️ Kerstdiner & Drank',
        prompt:
          'Waar of niet waar: Traditionele glühwein wordt meestal gemaakt van witte of rode wijn die verhit wordt tot ruim boven het kookpunt (100°C).',
        options: [
          { id: 'true', text: 'Waar' },
          { id: 'false', text: 'Niet waar' },
        ],
        correctOptionIds: ['false'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Niet waar! Glühwein mag juist niet koken (blijf onder ~78°C), anders verdampt de alcohol en verandert de smaak.',
      },
      {
        id: 'rr-food-3',
        type: 'open_text',
        category: '🍽️ Kerstdiner & Drank',
        prompt:
          'Hoe heet het typisch Nederlandse tafelapparaat met kleine pannetjes waar hele families tijdens de kerstdagen urenlang vlees en groente op bakken?',
        acceptedAnswers: ['gourmetstel', 'gourmet', 'gourmetten', 'raclette'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Gourmetten is al decennia lang met stip dé populairste Nederlandse kersttraditie aan tafel!',
      },
      {
        id: 'rr-food-4',
        type: 'multiple_choice',
        category: '🍽️ Kerstdiner & Drank',
        prompt:
          'Uit welk land komt het hoge, luchtige kerstbrood "Panettone" oorspronkelijk?',
        options: [
          { id: 'a', text: 'Spanje' },
          { id: 'b', text: 'Italië' },
          { id: 'c', text: 'Oostenrijk' },
          { id: 'd', text: 'Portugal' },
        ],
        correctOptionIds: ['b'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Panettone komt oorspronkelijk uit Milaan (Italië) en wordt gevuld met rozijnen en gekonfijt fruit.',
      },
      {
        id: 'rr-food-5',
        type: 'multi_select',
        category: '🍽️ Kerstdiner & Drank',
        prompt:
          'Welke DRIE dingen worden klassiek gebruikt om een stoofpeertje mooi dieprood en kruidig te maken?',
        options: [
          { id: 'a', text: 'Rode wijn of bessensap' },
          { id: 'b', text: 'Kaneelstokje' },
          { id: 'c', text: 'Kruidnagel' },
          { id: 'd', text: 'Mayonaise' },
        ],
        correctOptionIds: ['a', 'b', 'c'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Rode wijn of bessensap, kaneel en kruidnagel (eventueel met steranijs) zorgen voor echte Gieser Wildeman-magie.',
      },
      {
        id: 'rr-food-6',
        type: 'slider',
        category: '🍽️ Kerstdiner & Drank',
        prompt:
          'Hoeveel minuten moet een gemiddelde gevulde kalkoen van ongeveer 5 kilo ongeveer braden in de oven?',
        sliderConfig: {
          min: 60,
          max: 300,
          step: 15,
          correctValue: 180,
          tolerance: 30,
          unit: 'min',
        },
        timeLimitSec: 25,
        basePoints: 1000,
        explanation:
          'Reken grofweg 3 uur (180 minuten) op een matige oventemperatuur voor een sappige kerstkalkoen van 5 kg.',
      },
    ],
    '🌍 Kerst Over De Wereld': [
      {
        id: 'rr-world-1',
        type: 'multiple_choice',
        category: '🌍 Kerst Over De Wereld',
        prompt:
          'In welk Aziatisch land is het sinds de jaren 70 een enorme traditie om op Kerstavond gefrituurde kip van KFC te eten?',
        options: [
          { id: 'a', text: 'Thailand' },
          { id: 'b', text: 'Japan' },
          { id: 'c', text: 'Zuid-Korea' },
          { id: 'd', text: 'Vietnam' },
        ],
        correctOptionIds: ['b'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'In Japan reserveren miljoenen gezinnen weken van tevoren hun "Kurisumasu ni wa Kentakkii!"-menu.',
      },
      {
        id: 'rr-world-2',
        type: 'true_false',
        category: '🌍 Kerst Over De Wereld',
        prompt:
          'Waar of niet waar: In Australië vieren veel mensen Kerstmis midden in de zomer met een barbecue op het strand.',
        options: [
          { id: 'true', text: 'Waar' },
          { id: 'false', text: 'Niet waar' },
        ],
        correctOptionIds: ['true'],
        timeLimitSec: 18,
        basePoints: 1000,
        explanation:
          'Waar! Op het zuidelijk halfrond is december hartje zomer, vaak boven de 30 graden.',
      },
      {
        id: 'rr-world-3',
        type: 'multiple_choice',
        category: '🌍 Kerst Over De Wereld',
        prompt:
          'Welke figuur verstopt in Duitsland soms een glazen augurk ("Weihnachtsgurke") in de kerstboom voor geluk of een extra cadeautje?',
        options: [
          { id: 'a', text: 'Degene die de boom optuigt' },
          { id: 'b', text: 'De burgemeester' },
          { id: 'c', text: 'De bakker' },
          { id: 'd', text: 'De kerstpostbode' },
        ],
        correctOptionIds: ['a'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Wie als kind als eerste de verstopte glazen kerstaugurk tussen de groene takken spot, krijgt een extra cadeautje!',
      },
      {
        id: 'rr-world-4',
        type: 'open_text',
        category: '🌍 Kerst Over De Wereld',
        prompt:
          'Hoe zeg je "Vrolijk Kerstfeest" in het Spaans? (Twee woorden)',
        acceptedAnswers: ['Feliz Navidad', 'Feliz navidad'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Feliz Navidad! Natuurlijk ook wereldberoemd door het aanstekelijke lied van José Feliciano.',
      },
      {
        id: 'rr-world-5',
        type: 'multiple_choice',
        category: '🌍 Kerst Over De Wereld',
        prompt:
          'Welk Europees land zet traditiegetrouw op 13 december "Sint Lucia" in het zonnetje met witte gewaden en een kroon van kaarsjes?',
        options: [
          { id: 'a', text: 'Zweden' },
          { id: 'b', text: 'Zwitserland' },
          { id: 'c', text: 'België' },
          { id: 'd', text: 'Ierland' },
        ],
        correctOptionIds: ['a'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'In Zweden luidt Luciadag op 13 december officieel het licht in tijdens de donkerste dagen voor Kerst.',
      },
      {
        id: 'rr-world-6',
        type: 'ranking',
        category: '🌍 Kerst Over De Wereld',
        prompt:
          'In welke volgorde vieren deze steden als EERSTE (bovenaan) tot LAATSTE (onderaan) Kerstochtend door de tijdzones?',
        rankingItems: [
          { id: 'tz-1', text: 'Sydney (Australië)' },
          { id: 'tz-2', text: 'Tokio (Japan)' },
          { id: 'tz-3', text: 'Amsterdam (Nederland)' },
          { id: 'tz-4', text: 'New York (VS)' },
        ],
        correctOptionIds: ['tz-1', 'tz-2', 'tz-3', 'tz-4'],
        timeLimitSec: 30,
        basePoints: 1000,
        explanation:
          'Sydney (UTC+11) → Tokio (UTC+9) → Amsterdam (UTC+1) → New York (UTC-5).',
      },
    ],
    '❄️ Winter & Familie-Trivia': [
      {
        id: 'rr-winter-1',
        type: 'multiple_choice',
        category: '❄️ Winter & Familie-Trivia',
        prompt:
          'Hoeveel punten heeft een natuurlijk gevormde sneeuwkristal (sneeuwvlok) bijna altijd door de kristalstructuur van water?',
        options: [
          { id: 'a', text: '4 punten' },
          { id: 'b', text: '5 punten' },
          { id: 'c', text: '6 punten' },
          { id: 'd', text: '8 punten' },
        ],
        correctOptionIds: ['c'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Door de hexagonale kristalstructuur van ijs hebben echte sneeuwkristallen vrijwel altijd 6 symmetrische armen!',
      },
      {
        id: 'rr-winter-2',
        type: 'true_false',
        category: '❄️ Winter & Familie-Trivia',
        prompt:
          'Waar of niet waar: Zowel mannelijke als vrouwelijke rendieren hebben in de winter een gewei, maar mannetjes verliezen hun gewei vóór Kerstmis terwijl vrouwtjes het behouden!',
        options: [
          { id: 'true', text: 'Waar' },
          { id: 'false', text: 'Niet waar' },
        ],
        correctOptionIds: ['true'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Waar! Biologisch gezien zijn alle rendieren die in december op kerstkaarten mét gewei staan dus waarschijnlijk vrouwtjes!',
      },
      {
        id: 'rr-winter-3',
        type: 'slider',
        category: '❄️ Winter & Familie-Trivia',
        prompt:
          'In welk jaar was de allerlaatste officiële Elfstedentocht in Friesland (gewonnen door Henk Angenent)?',
        sliderConfig: {
          min: 1960,
          max: 2020,
          step: 1,
          correctValue: 1997,
          tolerance: 3,
          unit: '',
        },
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Op 4 januari 1997 vond de 15e en voorlopig laatste Elfstedentocht plaats.',
      },
      {
        id: 'rr-winter-4',
        type: 'open_text',
        category: '❄️ Winter & Familie-Trivia',
        prompt:
          'Welk roodborst-rendier met een lichtgevende neus werd in 1939 bedacht voor een Amerikaanse warenhuisketen?',
        acceptedAnswers: ['Rudolph', 'Rudolf'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Rudolph the Red-Nosed Reindeer werd bedacht door Robert L. May als kleurboek voor warenhuis Montgomery Ward!',
      },
      {
        id: 'rr-winter-5',
        type: 'multiple_choice',
        category: '❄️ Winter & Familie-Trivia',
        prompt:
          'Op welke datum valt volgens de Nederlandse traditie altijd "Driekoningen", de dag waarop de kerstboom meestal de deur uit gaat?',
        options: [
          { id: 'a', text: '1 januari' },
          { id: 'b', text: '3 januari' },
          { id: 'c', text: '6 januari' },
          { id: 'd', text: '12 januari' },
        ],
        correctOptionIds: ['c'],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation:
          'Driekoningen valt altijd op 6 januari — twaalf dagen na Kerstmis.',
      },
      {
        id: 'rr-winter-6',
        type: 'multi_select',
        category: '❄️ Winter & Familie-Trivia',
        prompt:
          'Welke DRIE dingen mag een echte Nederlander rond de feestdagen niet missen als klassieke winterlekkernij of traditie?',
        options: [
          { id: 'a', text: 'Oliebollen' },
          { id: 'b', text: 'Kerstkransjes' },
          { id: 'c', text: 'Warme chocolademelk met slagroom' },
          { id: 'd', text: 'Zonnebrandfactor 50' },
        ],
        correctOptionIds: ['a', 'b', 'c'],
        timeLimitSec: 22,
        basePoints: 1000,
        explanation:
          'Oliebollen, kerstkransjes en warme choco horen bij de Nederlandse winter — zonnebrand bewaren we voor de zomer!',
      },
    ],
  };
}

export function createDemoQuiz(): QuizData {
  const now = new Date().toISOString();
  return {
    id: 'demo-kerstquiz',
    title: '🎄 De Grote Familie Kerstquiz',
    description:
      'Een vrolijke, afwisselende familie-kerstquiz met alle 8 speltypes, interactieve kaart- & plaatjesvragen, en 24 reservevragen in de Reroll-pool!',
    createdAt: now,
    updatedAt: now,
    settings: {
      ...DEFAULT_QUIZ_SETTINGS,
      defaultRerolls: 3,
      leaderboardInterval: 3,
      speedBonusEnabled: true,
      wordCloudBonusPoints: 250,
    },
    rounds: createMainRounds(),
    rerollPool: createRerollPool(),
  };
}
