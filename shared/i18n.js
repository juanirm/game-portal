// Site-wide language support. English is the default; the choice is remembered
// in localStorage and can be forced with ?lang=xx in any link.
(function () {
  "use strict";
  const LANGS = { en: "English", es: "Español", de: "Deutsch", fr: "Français" };

  const S = {
    en: {
      portalTitle: "Game Portal",
      tagline: "Simple games for the table. Put the board on a screen, grab pen and paper, and play.",
      search: "Search games, e.g. math, words, speed…",
      searchLabel: "Search games",
      filterLabel: "Filter by tag",
      all: "All",
      count: (n, t) => `${n} of ${t} game${t === 1 ? "" : "s"}`,
      empty: "No games match. Try another word or tag.",
      howToPlay: "How to play",
      howToPlayGame: (g) => `How to play ${g}`,
      play: "Play",
      players: "players",
      min: "min",
      footer: "Want to add a game? See the",
      loading: "Loading…",
      loadError: "Could not load the game list.",
      rulesError: "Could not load the instructions.",
      close: "Close",
      language: "Language",
      tags: { party: "party", math: "math", words: "words", speed: "speed", "pen & paper": "pen & paper", music: "music", "no timer": "no timer", kids: "kids", cards: "cards", adventure: "adventure" },

      allGames: "← All games",
      start: "Start", startBtn: "▶ Start", pause: "⏸ Pause", resume: "Resume", resumeBtn: "▶ Resume", restart: "↺ Restart timer",
      newBoard: "🎲 New board", fullscreen: "⛶ Fullscreen",
      settings: "Settings", boardSize: "Board size", timer: "Timer", turnDice: "Turn dice randomly",
      shareHint: "Share this board: everyone who opens the link sees the same dice, wherever they are.",
      copyLink: "🔗 Copy board link", linkCopied: "Link copied. Send it to the other players.", copyPrompt: "Copy this link:",
      playOnline: "Play online", score: "Score", check: "Check",
      boardHidden: "Board hidden", paused: "Paused", pressStart: "Press Start to reveal the board and run the timer.",
      timesUp: "⏰ Time's up! Pens down.",
      notOnBoard: "Not on the board: the dice must touch, in order, each used once.",
      alreadyFound: "Already found.", showOnBoard: "Show on board", gameBoard: "Game board",

      lgTitle: "Letter Grid", lgDice: "Letters",
      lgLabel: "Type a word", lgPlaceholder: "Type a word and press Enter",
      lgHint: "The board checks that the word can be traced. It does not know every word, so the table judges whether it's real.",
      lgShort: (n) => `Words need at least ${n} letters on this board.`,

      ngTitle: "Number Grid",
      ngLabel: "Type an equation", ngPlaceholder: "e.g. 3+4=7 or 12/4=3",
      ngHint: "Type the digits in the order you trace them, with + - * / and = between. Use x or * to multiply and / to divide.",
      ngShort: "Use at least 3 dice.",
      ngDivZero: "You can't divide by zero.",
      ngBadChar: (c) => `"${c}" isn't allowed. Use digits, + − × ÷, brackets and =.`,
      ngEnds: "The equation ends too early.",
      ngBracket: "A bracket isn't closed.",
      ngNumber: "Put a number between every two signs.",
      ngPlace: "Something is out of place in the equation.",
      ngEquals: "An equation needs an = sign.",
      ngNotEqual: "The two sides aren't equal.",
      bpTitle: "Beat Pads",
      bpPads: ["Kick", "Snare", "Clap", "Hi-hat", "Open hat", "Low tom", "High tom", "Rim", "Cowbell", "Bass", "Chord", "Lead", "Laser", "Horn", "Riser", "Scratch"],
      bpPadsLabel: "Sound pads", bpLoop: "Loop", bpPlay: "▶ Play", bpStop: "⏹ Stop", bpRec: "⏺ Record", bpRecOn: "⏺ Recording",
      bpUndo: "↶ Undo", bpClear: "Clear", bpSound: "Sound", bpTempo: "Tempo", bpVolume: "Volume", bpFilter: "Filter",
      bpEcho: "Echo", bpClick: "Metronome", bpCopy: "🔗 Copy loop link",
      bpShareHint: "The link carries your channels and tempo, so anyone who opens it hears the same beat. Your recorded sounds stay in this browser.",
      bpTapHint: "Tap a pad, a piano key or one of your sounds, or press its key. Hold a live effect while you play. Space plays and stops the loop.",
      bpLoopHint: "Press Record, then play in time: hits snap to the beat and go into the selected channel. Each channel repeats over its own length.",
      bpEmpty: "The loop is empty. Record something first.", bpCleared: "Loop cleared.",
      bpSteps: (n) => `${n} hit${n === 1 ? "" : "s"} in the loop`,
      bpChannels: "Channels", bpAddChannel: "+ Add channel", bpChannel: (n) => `Channel ${n}`, bpMute: "Mute", bpRemove: "Remove channel",
      bpLength: "Length", bpBars: (n) => `${n} bar${n === 1 ? "" : "s"}`,
      bpPiano: "Piano", bpNotes: ["C", "D", "E", "F", "G", "A", "B", "C"],
      bpSharps: ["C♯", "D♯", "F♯", "G♯", "A♯"],
      bpPitch: "Pitch", bpLevel: "Level", bpPan: "Pan", bpReverse: "Reverse", bpFxReset: "Reset", bpFxDone: "Done",
      bpLiveFx: "Live effects", bpFxSweep: "Filter sweep", bpFxStutter: "Stutter", bpFxTape: "Tape stop", bpFxCrush: "Bitcrush", bpFxThrow: "Reverb throw",
      bpEditMode: "✎ Edit sounds", bpEditDone: "✓ Done editing",
      bpEditHint: "Edit mode: tap a pad or key to change its pitch, level and pan, or play it backwards. A long press or right-click does it any time.",
      bpMaster: "Master", bpEchoAll: "Echo on everything",
      bpCustom: "Your sounds", bpCustomName: (n) => `Sound ${n}`, bpEmpty1: "Empty",
      bpRecSound: "Record a sound (up to 5 seconds)", bpRecStop: "Stop recording", bpDelete: "Delete sound",
      bpRecording: (n) => `Recording sound ${n}… press ⏹ to stop.`, bpSaved: (n) => `Sound ${n} saved in this browser.`,
      bpTooQuiet: "Nothing was heard. Try again closer to the microphone.",
      bpMicError: "The microphone isn't available. Allow microphone access in your browser and try again.",
      bpEmptySlot: "This pad is empty: tap 🎙 to record a sound.",
      bpCustomHint: "Your sounds: tap 🎙 on one of the green pads and record up to 5 seconds. They are kept in this browser.",
    },
    es: {
      portalTitle: "Portal de juegos",
      tagline: "Juegos sencillos para la mesa. Pon el tablero en una pantalla, toma lápiz y papel, y a jugar.",
      search: "Busca juegos, p. ej. mates, palabras, rapidez…",
      searchLabel: "Buscar juegos",
      filterLabel: "Filtrar por etiqueta",
      all: "Todos",
      count: (n, t) => `${n} de ${t} juego${t === 1 ? "" : "s"}`,
      empty: "Ningún juego coincide. Prueba otra palabra o etiqueta.",
      howToPlay: "Cómo se juega",
      howToPlayGame: (g) => `Cómo se juega a ${g}`,
      play: "Jugar",
      players: "jugadores",
      min: "min",
      footer: "¿Quieres añadir un juego? Mira el",
      loading: "Cargando…",
      loadError: "No se pudo cargar la lista de juegos.",
      rulesError: "No se pudieron cargar las instrucciones.",
      close: "Cerrar",
      language: "Idioma",
      tags: { party: "fiesta", math: "matemáticas", words: "palabras", speed: "rapidez", "pen & paper": "lápiz y papel", music: "música", "no timer": "sin reloj", kids: "niños", cards: "cartas", adventure: "aventura" },

      allGames: "← Todos los juegos",
      start: "Empezar", startBtn: "▶ Empezar", pause: "⏸ Pausa", resume: "Seguir", resumeBtn: "▶ Seguir", restart: "↺ Reiniciar reloj",
      newBoard: "🎲 Nuevo tablero", fullscreen: "⛶ Pantalla completa",
      settings: "Ajustes", boardSize: "Tamaño", timer: "Tiempo", turnDice: "Girar los dados al azar",
      shareHint: "Comparte este tablero: quien abra el enlace verá los mismos dados, esté donde esté.",
      copyLink: "🔗 Copiar enlace", linkCopied: "Enlace copiado. Envíalo al resto de jugadores.", copyPrompt: "Copia este enlace:",
      playOnline: "Jugar en línea", score: "Puntos", check: "Comprobar",
      boardHidden: "Tablero oculto", paused: "En pausa", pressStart: "Pulsa Empezar para mostrar el tablero y poner en marcha el reloj.",
      timesUp: "⏰ ¡Se acabó el tiempo! Lápices abajo.",
      notOnBoard: "No está en el tablero: los dados deben tocarse, en orden, y usarse una sola vez.",
      alreadyFound: "Ya la tienes.", showOnBoard: "Mostrar en el tablero", gameBoard: "Tablero",

      lgTitle: "Cuadrícula de letras", lgDice: "Letras",
      lgLabel: "Escribe una palabra", lgPlaceholder: "Escribe una palabra y pulsa Intro",
      lgHint: "El tablero comprueba que la palabra se puede trazar. No conoce todas las palabras: la mesa decide si existe.",
      lgShort: (n) => `En este tablero las palabras necesitan al menos ${n} letras.`,

      ngTitle: "Cuadrícula de números",
      ngLabel: "Escribe una ecuación", ngPlaceholder: "p. ej. 3+4=7 o 12/4=3",
      ngHint: "Escribe los dígitos en el orden en que los trazas, con + - * / e = entre ellos. Usa x o * para multiplicar y / para dividir.",
      ngShort: "Usa al menos 3 dados.",
      ngDivZero: "No se puede dividir entre cero.",
      ngBadChar: (c) => `"${c}" no está permitido. Usa dígitos, + − × ÷, paréntesis e =.`,
      ngEnds: "La ecuación termina antes de tiempo.",
      ngBracket: "Falta cerrar un paréntesis.",
      ngNumber: "Pon un número entre cada dos signos.",
      ngPlace: "Algo está fuera de lugar en la ecuación.",
      ngEquals: "Una ecuación necesita un signo =.",
      ngNotEqual: "Los dos lados no son iguales.",
      bpTitle: "Pads de ritmo",
      bpPads: ["Bombo", "Caja", "Palmas", "Charles", "Charles abierto", "Tom grave", "Tom agudo", "Aro", "Cencerro", "Bajo", "Acorde", "Melodía", "Láser", "Bocina", "Subida", "Scratch"],
      bpPadsLabel: "Pads de sonido", bpLoop: "Bucle", bpPlay: "▶ Reproducir", bpStop: "⏹ Parar", bpRec: "⏺ Grabar", bpRecOn: "⏺ Grabando",
      bpUndo: "↶ Deshacer", bpClear: "Borrar", bpSound: "Sonido", bpTempo: "Tempo", bpVolume: "Volumen", bpFilter: "Filtro",
      bpEcho: "Eco", bpClick: "Metrónomo", bpCopy: "🔗 Copiar enlace del bucle",
      bpShareHint: "El enlace lleva tus canales y el tempo: quien lo abra oye el mismo ritmo. Tus sonidos grabados se quedan en este navegador.",
      bpTapHint: "Toca un pad, una tecla del piano o uno de tus sonidos, o pulsa su tecla. Mantén pulsado un efecto en vivo mientras tocas. Espacio reproduce y para el bucle.",
      bpLoopHint: "Pulsa Grabar y toca a tiempo: los golpes se ajustan al ritmo y van al canal seleccionado. Cada canal se repite según su duración.",
      bpEmpty: "El bucle está vacío. Graba algo primero.", bpCleared: "Bucle borrado.",
      bpSteps: (n) => `${n} golpe${n === 1 ? "" : "s"} en el bucle`,
      bpChannels: "Canales", bpAddChannel: "+ Añadir canal", bpChannel: (n) => `Canal ${n}`, bpMute: "Silenciar", bpRemove: "Quitar canal",
      bpLength: "Duración", bpBars: (n) => (n === 1 ? "1 compás" : `${n} compases`),
      bpPiano: "Piano", bpNotes: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si", "Do"],
      bpSharps: ["Do♯", "Re♯", "Fa♯", "Sol♯", "La♯"],
      bpPitch: "Tono", bpLevel: "Nivel", bpPan: "Panorama", bpReverse: "Al revés", bpFxReset: "Restablecer", bpFxDone: "Listo",
      bpLiveFx: "Efectos en vivo", bpFxSweep: "Barrido de filtro", bpFxStutter: "Stutter", bpFxTape: "Parada de cinta", bpFxCrush: "Bitcrush", bpFxThrow: "Golpe de reverb",
      bpEditMode: "✎ Editar sonidos", bpEditDone: "✓ Terminar",
      bpEditHint: "Modo edición: toca un pad o una tecla para cambiar su tono, nivel y panorama, o ponerlo al revés. Una pulsación larga o el clic derecho lo abren en cualquier momento.",
      bpMaster: "General", bpEchoAll: "Eco en todo",
      bpCustom: "Tus sonidos", bpCustomName: (n) => `Sonido ${n}`, bpEmpty1: "Vacío",
      bpRecSound: "Grabar un sonido (hasta 5 segundos)", bpRecStop: "Parar la grabación", bpDelete: "Borrar sonido",
      bpRecording: (n) => `Grabando el sonido ${n}… pulsa ⏹ para parar.`, bpSaved: (n) => `Sonido ${n} guardado en este navegador.`,
      bpTooQuiet: "No se oyó nada. Prueba otra vez más cerca del micrófono.",
      bpMicError: "El micrófono no está disponible. Permite el acceso al micrófono en el navegador y vuelve a probar.",
      bpEmptySlot: "Este pad está vacío: toca 🎙 para grabar un sonido.",
      bpCustomHint: "Tus sonidos: toca 🎙 en uno de los pads verdes y graba hasta 5 segundos. Se guardan en este navegador.",
    },
    de: {
      portalTitle: "Spieleportal",
      tagline: "Einfache Spiele für den Tisch. Brett auf einen Bildschirm, Stift und Papier zur Hand, und los.",
      search: "Spiele suchen, z. B. Mathe, Wörter, Tempo…",
      searchLabel: "Spiele suchen",
      filterLabel: "Nach Schlagwort filtern",
      all: "Alle",
      count: (n, t) => `${n} von ${t} Spiel${t === 1 ? "" : "en"}`,
      empty: "Kein Spiel gefunden. Versuche ein anderes Wort oder Schlagwort.",
      howToPlay: "Spielregeln",
      howToPlayGame: (g) => `Spielregeln: ${g}`,
      play: "Spielen",
      players: "Spieler",
      min: "Min.",
      footer: "Du willst ein Spiel hinzufügen? Siehe die",
      loading: "Lädt…",
      loadError: "Die Spieleliste konnte nicht geladen werden.",
      rulesError: "Die Spielregeln konnten nicht geladen werden.",
      close: "Schließen",
      language: "Sprache",
      tags: { party: "Party", math: "Mathe", words: "Wörter", speed: "Tempo", "pen & paper": "Stift & Papier", music: "Musik", "no timer": "ohne Uhr", kids: "Kinder", cards: "Karten", adventure: "Abenteuer" },

      allGames: "← Alle Spiele",
      start: "Start", startBtn: "▶ Start", pause: "⏸ Pause", resume: "Weiter", resumeBtn: "▶ Weiter", restart: "↺ Uhr neu starten",
      newBoard: "🎲 Neues Brett", fullscreen: "⛶ Vollbild",
      settings: "Einstellungen", boardSize: "Brettgröße", timer: "Zeit", turnDice: "Würfel zufällig drehen",
      shareHint: "Teile dieses Brett: Wer den Link öffnet, sieht dieselben Würfel, egal wo.",
      copyLink: "🔗 Link kopieren", linkCopied: "Link kopiert. Schick ihn den anderen Spielern.", copyPrompt: "Diesen Link kopieren:",
      playOnline: "Online spielen", score: "Punkte", check: "Prüfen",
      boardHidden: "Brett verdeckt", paused: "Pausiert", pressStart: "Drücke Start, um das Brett aufzudecken und die Uhr zu starten.",
      timesUp: "⏰ Die Zeit ist um! Stifte weg.",
      notOnBoard: "Nicht auf dem Brett: Die Würfel müssen sich der Reihe nach berühren, jeder nur einmal.",
      alreadyFound: "Schon gefunden.", showOnBoard: "Auf dem Brett zeigen", gameBoard: "Spielbrett",

      lgTitle: "Buchstabengitter", lgDice: "Buchstaben",
      lgLabel: "Wort eingeben", lgPlaceholder: "Wort eingeben und Enter drücken",
      lgHint: "Das Brett prüft, ob sich das Wort legen lässt. Es kennt nicht jedes Wort, also entscheidet die Runde, ob es existiert.",
      lgShort: (n) => `Auf diesem Brett brauchen Wörter mindestens ${n} Buchstaben.`,

      ngTitle: "Zahlengitter",
      ngLabel: "Gleichung eingeben", ngPlaceholder: "z. B. 3+4=7 oder 12/4=3",
      ngHint: "Gib die Ziffern in der Reihenfolge deines Weges ein, mit + - * / und = dazwischen. x oder * zum Multiplizieren, / zum Teilen.",
      ngShort: "Benutze mindestens 3 Würfel.",
      ngDivZero: "Durch null teilen geht nicht.",
      ngBadChar: (c) => `„${c}“ ist nicht erlaubt. Benutze Ziffern, + − × ÷, Klammern und =.`,
      ngEnds: "Die Gleichung endet zu früh.",
      ngBracket: "Eine Klammer ist nicht geschlossen.",
      ngNumber: "Zwischen zwei Zeichen muss eine Zahl stehen.",
      ngPlace: "In der Gleichung steht etwas an der falschen Stelle.",
      ngEquals: "Eine Gleichung braucht ein =.",
      ngNotEqual: "Die beiden Seiten sind nicht gleich.",
      bpTitle: "Beat-Pads",
      bpPads: ["Bassdrum", "Snare", "Klatschen", "Hi-Hat", "Offene Hi-Hat", "Tiefe Tom", "Hohe Tom", "Rimshot", "Kuhglocke", "Bass", "Akkord", "Lead", "Laser", "Hupe", "Riser", "Scratch"],
      bpPadsLabel: "Sound-Pads", bpLoop: "Loop", bpPlay: "▶ Abspielen", bpStop: "⏹ Stopp", bpRec: "⏺ Aufnehmen", bpRecOn: "⏺ Aufnahme",
      bpUndo: "↶ Rückgängig", bpClear: "Löschen", bpSound: "Klang", bpTempo: "Tempo", bpVolume: "Lautstärke", bpFilter: "Filter",
      bpEcho: "Echo", bpClick: "Metronom", bpCopy: "🔗 Loop-Link kopieren",
      bpShareHint: "Der Link enthält deine Kanäle und das Tempo: Wer ihn öffnet, hört denselben Beat. Deine aufgenommenen Sounds bleiben in diesem Browser.",
      bpTapHint: "Tippe auf ein Pad, eine Klaviertaste oder einen eigenen Sound, oder drücke seine Taste. Halte einen Live-Effekt, während du spielst. Leertaste spielt und stoppt den Loop.",
      bpLoopHint: "Drücke Aufnehmen und spiele im Takt: Schläge rasten auf dem Beat ein und landen im ausgewählten Kanal. Jeder Kanal wiederholt sich über seine eigene Länge.",
      bpEmpty: "Der Loop ist leer. Nimm zuerst etwas auf.", bpCleared: "Loop gelöscht.",
      bpSteps: (n) => `${n} Schl${n === 1 ? "ag" : "äge"} im Loop`,
      bpChannels: "Kanäle", bpAddChannel: "+ Kanal hinzufügen", bpChannel: (n) => `Kanal ${n}`, bpMute: "Stumm", bpRemove: "Kanal entfernen",
      bpLength: "Länge", bpBars: (n) => `${n} Takt${n === 1 ? "" : "e"}`,
      bpPiano: "Klavier", bpNotes: ["C", "D", "E", "F", "G", "A", "H", "C"],
      bpSharps: ["Cis", "Dis", "Fis", "Gis", "Ais"],
      bpPitch: "Tonhöhe", bpLevel: "Pegel", bpPan: "Panorama", bpReverse: "Rückwärts", bpFxReset: "Zurücksetzen", bpFxDone: "Fertig",
      bpLiveFx: "Live-Effekte", bpFxSweep: "Filter-Sweep", bpFxStutter: "Stutter", bpFxTape: "Tape-Stopp", bpFxCrush: "Bitcrush", bpFxThrow: "Hall-Wurf",
      bpEditMode: "✎ Sounds bearbeiten", bpEditDone: "✓ Fertig",
      bpEditHint: "Bearbeiten: Tippe auf ein Pad oder eine Taste, um Tonhöhe, Pegel und Panorama zu ändern oder es rückwärts abzuspielen. Langes Drücken oder Rechtsklick geht jederzeit.",
      bpMaster: "Gesamt", bpEchoAll: "Echo auf allem",
      bpCustom: "Deine Sounds", bpCustomName: (n) => `Sound ${n}`, bpEmpty1: "Leer",
      bpRecSound: "Sound aufnehmen (bis 5 Sekunden)", bpRecStop: "Aufnahme stoppen", bpDelete: "Sound löschen",
      bpRecording: (n) => `Sound ${n} wird aufgenommen… ⏹ zum Stoppen.`, bpSaved: (n) => `Sound ${n} in diesem Browser gespeichert.`,
      bpTooQuiet: "Es war nichts zu hören. Versuch es näher am Mikrofon.",
      bpMicError: "Das Mikrofon ist nicht verfügbar. Erlaube den Mikrofonzugriff im Browser und versuch es erneut.",
      bpEmptySlot: "Dieses Pad ist leer: tippe auf 🎙, um einen Sound aufzunehmen.",
      bpCustomHint: "Deine Sounds: tippe auf 🎙 auf einem der grünen Pads und nimm bis zu 5 Sekunden auf. Sie bleiben in diesem Browser.",
    },
    fr: {
      portalTitle: "Portail de jeux",
      tagline: "Des jeux simples pour la table. Affichez le plateau sur un écran, prenez papier et crayon, et jouez.",
      search: "Cherchez un jeu : maths, mots, rapidité…",
      searchLabel: "Chercher un jeu",
      filterLabel: "Filtrer par étiquette",
      all: "Tous",
      count: (n, t) => `${n} sur ${t} jeu${t === 1 ? "" : "x"}`,
      empty: "Aucun jeu ne correspond. Essayez un autre mot ou une autre étiquette.",
      howToPlay: "Règles du jeu",
      howToPlayGame: (g) => `Règles : ${g}`,
      play: "Jouer",
      players: "joueurs",
      min: "min",
      footer: "Envie d'ajouter un jeu ? Voir le",
      loading: "Chargement…",
      loadError: "Impossible de charger la liste des jeux.",
      rulesError: "Impossible de charger les règles.",
      close: "Fermer",
      language: "Langue",
      tags: { party: "soirée", math: "maths", words: "mots", speed: "rapidité", "pen & paper": "papier-crayon", music: "musique", "no timer": "sans chrono", kids: "enfants", cards: "cartes", adventure: "aventure" },

      allGames: "← Tous les jeux",
      start: "Démarrer", startBtn: "▶ Démarrer", pause: "⏸ Pause", resume: "Reprendre", resumeBtn: "▶ Reprendre", restart: "↺ Relancer le chrono",
      newBoard: "🎲 Nouveau plateau", fullscreen: "⛶ Plein écran",
      settings: "Réglages", boardSize: "Taille", timer: "Chrono", turnDice: "Tourner les dés au hasard",
      shareHint: "Partagez ce plateau : tous ceux qui ouvrent le lien voient les mêmes dés, où qu'ils soient.",
      copyLink: "🔗 Copier le lien", linkCopied: "Lien copié. Envoyez-le aux autres joueurs.", copyPrompt: "Copiez ce lien :",
      playOnline: "Jouer en ligne", score: "Score", check: "Vérifier",
      boardHidden: "Plateau caché", paused: "En pause", pressStart: "Appuyez sur Démarrer pour révéler le plateau et lancer le chrono.",
      timesUp: "⏰ Temps écoulé ! Posez les crayons.",
      notOnBoard: "Pas sur le plateau : les dés doivent se toucher, dans l'ordre, chacun une seule fois.",
      alreadyFound: "Déjà trouvé.", showOnBoard: "Montrer sur le plateau", gameBoard: "Plateau",

      lgTitle: "Grille de lettres", lgDice: "Lettres",
      lgLabel: "Tapez un mot", lgPlaceholder: "Tapez un mot et appuyez sur Entrée",
      lgHint: "Le plateau vérifie que le mot peut être tracé. Il ne connaît pas tous les mots : c'est la table qui décide s'il existe.",
      lgShort: (n) => `Sur ce plateau, les mots doivent avoir au moins ${n} lettres.`,

      ngTitle: "Grille de chiffres",
      ngLabel: "Tapez une égalité", ngPlaceholder: "ex. 3+4=7 ou 12/4=3",
      ngHint: "Tapez les chiffres dans l'ordre du tracé, avec + - * / et = entre eux. x ou * pour multiplier, / pour diviser.",
      ngShort: "Utilisez au moins 3 dés.",
      ngDivZero: "On ne peut pas diviser par zéro.",
      ngBadChar: (c) => `« ${c} » n'est pas autorisé. Utilisez des chiffres, + − × ÷, des parenthèses et =.`,
      ngEnds: "L'égalité se termine trop tôt.",
      ngBracket: "Une parenthèse n'est pas fermée.",
      ngNumber: "Mettez un nombre entre deux signes.",
      ngPlace: "Quelque chose n'est pas à sa place dans l'égalité.",
      ngEquals: "Une égalité a besoin d'un signe =.",
      ngNotEqual: "Les deux côtés ne sont pas égaux.",
      bpTitle: "Pads rythmiques",
      bpPads: ["Grosse caisse", "Caisse claire", "Clap", "Charleston", "Charleston ouvert", "Tom grave", "Tom aigu", "Cerclage", "Cloche", "Basse", "Accord", "Lead", "Laser", "Klaxon", "Montée", "Scratch"],
      bpPadsLabel: "Pads sonores", bpLoop: "Boucle", bpPlay: "▶ Lecture", bpStop: "⏹ Stop", bpRec: "⏺ Enregistrer", bpRecOn: "⏺ Enregistrement",
      bpUndo: "↶ Annuler", bpClear: "Effacer", bpSound: "Son", bpTempo: "Tempo", bpVolume: "Volume", bpFilter: "Filtre",
      bpEcho: "Écho", bpClick: "Métronome", bpCopy: "🔗 Copier le lien de la boucle",
      bpShareHint: "Le lien contient vos pistes et le tempo : qui l'ouvre entend le même rythme. Vos sons enregistrés restent dans ce navigateur.",
      bpTapHint: "Touchez un pad, une touche du piano ou un de vos sons, ou appuyez sur sa touche. Maintenez un effet en direct pendant que vous jouez. Espace lance et arrête la boucle.",
      bpLoopHint: "Appuyez sur Enregistrer puis jouez en rythme : les coups se calent sur le temps et vont dans la piste choisie. Chaque piste se répète sur sa propre durée.",
      bpEmpty: "La boucle est vide. Enregistrez d'abord quelque chose.", bpCleared: "Boucle effacée.",
      bpSteps: (n) => `${n} coup${n === 1 ? "" : "s"} dans la boucle`,
      bpChannels: "Pistes", bpAddChannel: "+ Ajouter une piste", bpChannel: (n) => `Piste ${n}`, bpMute: "Muet", bpRemove: "Supprimer la piste",
      bpLength: "Durée", bpBars: (n) => `${n} mesure${n === 1 ? "" : "s"}`,
      bpPiano: "Piano", bpNotes: ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si", "Do"],
      bpSharps: ["Do♯", "Ré♯", "Fa♯", "Sol♯", "La♯"],
      bpPitch: "Hauteur", bpLevel: "Niveau", bpPan: "Panoramique", bpReverse: "À l'envers", bpFxReset: "Réinitialiser", bpFxDone: "OK",
      bpLiveFx: "Effets en direct", bpFxSweep: "Balayage filtre", bpFxStutter: "Stutter", bpFxTape: "Arrêt bande", bpFxCrush: "Bitcrush", bpFxThrow: "Jet de réverb",
      bpEditMode: "✎ Modifier les sons", bpEditDone: "✓ Terminé",
      bpEditHint: "Mode édition : touchez un pad ou une touche pour changer sa hauteur, son niveau et son panoramique, ou le jouer à l'envers. Un appui long ou un clic droit l'ouvre à tout moment.",
      bpMaster: "Général", bpEchoAll: "Écho sur tout",
      bpCustom: "Vos sons", bpCustomName: (n) => `Son ${n}`, bpEmpty1: "Vide",
      bpRecSound: "Enregistrer un son (5 secondes max.)", bpRecStop: "Arrêter l'enregistrement", bpDelete: "Supprimer le son",
      bpRecording: (n) => `Enregistrement du son ${n}… appuyez sur ⏹ pour arrêter.`, bpSaved: (n) => `Son ${n} enregistré dans ce navigateur.`,
      bpTooQuiet: "Rien n'a été entendu. Réessayez plus près du micro.",
      bpMicError: "Le micro n'est pas disponible. Autorisez l'accès au micro dans le navigateur et réessayez.",
      bpEmptySlot: "Ce pad est vide : touchez 🎙 pour enregistrer un son.",
      bpCustomHint: "Vos sons : touchez 🎙 sur un des pads verts et enregistrez jusqu'à 5 secondes. Ils restent dans ce navigateur.",
    },
  };

  const params = new URLSearchParams(location.search);
  let lang = params.get("lang");
  if (!LANGS[lang]) { try { lang = localStorage.getItem("lang"); } catch (e) { lang = null; } }
  if (!LANGS[lang]) lang = "en";
  document.documentElement.lang = lang;

  function t(key, ...args) {
    const v = S[lang][key] !== undefined ? S[lang][key] : S.en[key];
    return typeof v === "function" ? v(...args) : v;
  }
  function tag(id) { return (S[lang].tags && S[lang].tags[id]) || id; }
  // Pick the current language out of {en: "...", es: "..."} (or return a plain string).
  function pick(v) { return v && typeof v === "object" ? (v[lang] || v.en) : v; }

  function setLang(l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem("lang", l); } catch (e) { /* private mode */ }
    const p = new URLSearchParams(location.search);
    p.delete("lang");
    const qs = p.toString();
    // Let dice that follow the language (v=) follow the new one too.
    const h = new URLSearchParams(location.hash.slice(1));
    h.delete("v");
    const hash = h.toString() ? "#" + h.toString() : "";
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + hash);
    location.reload();
  }

  // Flags drawn as SVG (flag emoji don't show on Windows).
  const FLAGS = {
    en: '<clipPath id="flag-uk-clip"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath>' +
        '<path d="M0,0v30h60v-30z" fill="#012169"/>' +
        '<path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/>' +
        '<path d="M0,0L60,30M60,0L0,30" clip-path="url(#flag-uk-clip)" stroke="#C8102E" stroke-width="4"/>' +
        '<path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/>' +
        '<path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/>',
    es: '<rect width="60" height="30" fill="#AA151B"/><rect y="7.5" width="60" height="15" fill="#F1BF00"/>',
    de: '<rect width="60" height="10" fill="#000"/><rect y="10" width="60" height="10" fill="#DD0000"/><rect y="20" width="60" height="10" fill="#FFCE00"/>',
    fr: '<rect width="20" height="30" fill="#002395"/><rect x="20" width="20" height="30" fill="#fff"/><rect x="40" width="20" height="30" fill="#ED2939"/>',
  };

  // A row of flag buttons that switch language (the page reloads in the new language).
  function selector() {
    const box = document.createElement("div");
    box.className = "lang-flags";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", t("language"));
    for (const [code, name] of Object.entries(LANGS)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "flag";
      b.title = name;
      b.setAttribute("aria-label", name);
      b.setAttribute("aria-pressed", String(code === lang));
      b.innerHTML = `<svg viewBox="0 0 60 30" preserveAspectRatio="none" aria-hidden="true">${FLAGS[code]}</svg>`;
      b.addEventListener("click", () => { if (code !== lang) setLang(code); });
      box.append(b);
    }
    return box;
  }

  // Load an HTML fragment for the current language: "rules.html" -> "rules.es.html", falling back to English.
  async function fetchLocalized(url) {
    if (lang !== "en") {
      const res = await fetch(url.replace(/\.html$/, `.${lang}.html`));
      if (res.ok) return res.text();
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    return res.text();
  }

  // Games with many strings can keep them in their own folder and merge them in:
  // I18N.add({ en: { xyTitle: "..." }, es: { ... } }). Keys still use a per-game prefix.
  function add(more) {
    for (const [l, strings] of Object.entries(more)) if (S[l]) Object.assign(S[l], strings);
  }

  window.I18N = { lang, langs: LANGS, t, tag, pick, setLang, selector, fetchLocalized, add };
})();
