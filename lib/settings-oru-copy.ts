import type { OruPose } from "../components/icons/oru-sprite"
import type { ChatLanguage } from "./chat-language"
import type { OruAccessory, OruMotion, OruPlacement, OruSize, OruTint } from "./orlon/oru-preferences-config"

export const ORU_PREVIEW_POSES = [
  "idle", "walk", "sit", "wave", "jump", "dance", "jam", "think", "build", "search", "research", "paint", "sleep",
] as const satisfies readonly OruPose[]

type Options<T extends string> = Record<T, readonly [label: string, description: string]>
type OruCopy = {
  hidden: string
  preview: string
  placement: string
  behavior: string
  motion: string
  reduced: string
  size: string
  sizeHelp: string
  style: string
  accessory: string
  color: string
  reset: string
  poses: Record<(typeof ORU_PREVIEW_POSES)[number], string>
  placements: Options<OruPlacement>
  motions: Options<OruMotion>
  sizes: Record<OruSize, string>
  accessories: Record<OruAccessory, string>
  colors: Record<OruTint, string>
}

export const settingsOruCopy = {
  en: {
    hidden: "Hidden", preview: "Preview Oru (click to react)", placement: "Placement", behavior: "Behavior & size", motion: "Liveliness", reduced: "Reduce motion is on, so Oru stays still.", size: "Size", sizeHelp: "Adjusts Oru on the start screen and by the message box.", style: "Style", accessory: "Accessory", color: "Color", reset: "Reset to defaults",
    poses: { idle: "Idle", walk: "Walk", sit: "Sit", wave: "Wave", jump: "Jump", dance: "Dance", jam: "Jam", think: "Think", build: "Build", search: "Search", research: "Research", paint: "Paint", sleep: "Sleep" },
    placements: { both: ["Both", "Starts above the greeting and moves onto the composer in chat."], composer: ["Composer", "Stays perched on the message box while you work."], greeting: ["Greeting", "Appears only on the empty start screen."] },
    motions: { playful: ["Playful", "Wanders the composer rim, reacts to taps, and switches poses freely."], calm: ["Calm", "Stays in place, blinking, breathing, and reacting to activity."], minimal: ["Still", "Changes poses without walking, hopping, or moving between poses."] },
    sizes: { compact: "Compact", default: "Standard", large: "Large" },
    accessories: { none: "Classic", cap: "Cap", headphones: "Headphones", glasses: "Glasses", crown: "Crown", hardhat: "Hard hat", santa: "Santa hat" },
    colors: { auto: "Match theme", sky: "Sky", emerald: "Mint", amber: "Amber", violet: "Violet", rose: "Coral" },
  },
  es: {
    hidden: "Oculto", preview: "Vista previa de Oru (pulsa para ver su reacción)", placement: "Posición", behavior: "Comportamiento y tamaño", motion: "Movimiento", reduced: "La reducción de movimiento está activada, así que Oru se queda quieto.", size: "Tamaño", sizeHelp: "Ajusta el tamaño de Oru en el inicio y junto al cuadro de mensaje.", style: "Estilo", accessory: "Accesorio", color: "Color", reset: "Restablecer valores predeterminados",
    poses: { idle: "Reposar", walk: "Caminar", sit: "Sentarse", wave: "Saludar", jump: "Saltar", dance: "Bailar", jam: "Tocar música", think: "Pensar", build: "Construir", search: "Buscar", research: "Investigar", paint: "Pintar", sleep: "Dormir" },
    placements: { both: ["Ambos", "Empieza sobre el saludo y pasa al cuadro de mensaje durante el chat."], composer: ["Cuadro de mensaje", "Se queda encima del cuadro de mensaje mientras trabajas."], greeting: ["Saludo", "Solo aparece en la pantalla de inicio vacía."] },
    motions: { playful: ["Juguetón", "Pasea por el borde del cuadro de mensaje, reacciona a los toques y cambia de postura."], calm: ["Tranquilo", "Se queda en su sitio, parpadea, respira y reacciona a la actividad."], minimal: ["Quieto", "Cambia de postura sin caminar, saltar ni animar la transición."] },
    sizes: { compact: "Compacto", default: "Estándar", large: "Grande" },
    accessories: { none: "Clásico", cap: "Gorra", headphones: "Auriculares", glasses: "Gafas", crown: "Corona", hardhat: "Casco de obra", santa: "Gorro navideño" },
    colors: { auto: "Según el tema", sky: "Celeste", emerald: "Menta", amber: "Ámbar", violet: "Violeta", rose: "Coral" },
  },
  fr: {
    hidden: "Masqué", preview: "Aperçu d’Oru (cliquez pour le faire réagir)", placement: "Emplacement", behavior: "Comportement et taille", motion: "Niveau d’animation", reduced: "La réduction des animations est activée : Oru reste immobile.", size: "Taille", sizeHelp: "Ajuste la taille d’Oru à l’accueil et près du champ de saisie.", style: "Style", accessory: "Accessoire", color: "Couleur", reset: "Rétablir les réglages par défaut",
    poses: { idle: "Se reposer", walk: "Marcher", sit: "S’asseoir", wave: "Saluer", jump: "Sauter", dance: "Danser", jam: "Jouer de la musique", think: "Réfléchir", build: "Construire", search: "Chercher", research: "Faire des recherches", paint: "Peindre", sleep: "Dormir" },
    placements: { both: ["Les deux", "Apparaît au-dessus du message d’accueil, puis rejoint le champ de saisie pendant la discussion."], composer: ["Saisie", "Reste perché sur le champ de saisie pendant que vous travaillez."], greeting: ["Accueil", "Apparaît uniquement sur l’écran d’accueil, avant le premier message."] },
    motions: { playful: ["Enjoué", "Se promène au bord du champ de saisie, réagit aux pressions et change de pose."], calm: ["Calme", "Reste en place, cligne des yeux, respire et réagit à l’activité."], minimal: ["Immobile", "Change de pose sans marcher, sauter ni animer la transition."] },
    sizes: { compact: "Compact", default: "Standard", large: "Grand" },
    accessories: { none: "Classique", cap: "Casquette", headphones: "Casque audio", glasses: "Lunettes", crown: "Couronne", hardhat: "Casque de chantier", santa: "Bonnet de Noël" },
    colors: { auto: "Selon le thème", sky: "Bleu ciel", emerald: "Menthe", amber: "Ambre", violet: "Violet", rose: "Corail" },
  },
  de: {
    hidden: "Ausgeblendet", preview: "Oru-Vorschau (klicken, um Oru reagieren zu lassen)", placement: "Position", behavior: "Verhalten und Größe", motion: "Bewegung", reduced: "Die Einstellung für weniger Bewegung ist aktiv. Oru bleibt still.", size: "Größe", sizeHelp: "Passt Orus Größe auf dem Startbildschirm und am Eingabefeld an.", style: "Stil", accessory: "Zubehör", color: "Farbe", reset: "Auf Standard zurücksetzen",
    poses: { idle: "Ruhen", walk: "Laufen", sit: "Sitzen", wave: "Winken", jump: "Springen", dance: "Tanzen", jam: "Musizieren", think: "Nachdenken", build: "Bauen", search: "Suchen", research: "Recherchieren", paint: "Malen", sleep: "Schlafen" },
    placements: { both: ["Beides", "Startet über der Begrüßung und wechselt im Chat zum Eingabefeld."], composer: ["Eingabefeld", "Bleibt beim Arbeiten auf dem Rand des Eingabefelds sitzen."], greeting: ["Begrüßung", "Erscheint nur auf dem leeren Startbildschirm."] },
    motions: { playful: ["Verspielt", "Läuft am Rand des Eingabefelds entlang, reagiert auf Berührungen und wechselt die Pose."], calm: ["Ruhig", "Bleibt an Ort und Stelle, blinzelt, atmet und reagiert auf Aktivitäten."], minimal: ["Still", "Wechselt die Pose ohne Laufen, Springen oder animierte Übergänge."] },
    sizes: { compact: "Kompakt", default: "Standard", large: "Groß" },
    accessories: { none: "Klassisch", cap: "Kappe", headphones: "Kopfhörer", glasses: "Brille", crown: "Krone", hardhat: "Schutzhelm", santa: "Weihnachtsmütze" },
    colors: { auto: "Wie das Design", sky: "Himmelblau", emerald: "Mint", amber: "Bernstein", violet: "Violett", rose: "Koralle" },
  },
  pt: {
    hidden: "Oculto", preview: "Prévia do Oru (clique para ver a reação)", placement: "Posição", behavior: "Comportamento e tamanho", motion: "Movimento", reduced: "A redução de movimento está ativada, então Oru fica parado.", size: "Tamanho", sizeHelp: "Ajusta o tamanho do Oru na tela inicial e junto ao campo de mensagem.", style: "Estilo", accessory: "Acessório", color: "Cor", reset: "Restaurar padrões",
    poses: { idle: "Descansar", walk: "Andar", sit: "Sentar", wave: "Acenar", jump: "Pular", dance: "Dançar", jam: "Tocar música", think: "Pensar", build: "Construir", search: "Buscar", research: "Pesquisar", paint: "Pintar", sleep: "Dormir" },
    placements: { both: ["Ambos", "Começa acima da saudação e vai para o campo de mensagem durante a conversa."], composer: ["Campo de mensagem", "Fica no campo de mensagem enquanto você trabalha."], greeting: ["Saudação", "Aparece só na tela inicial vazia."] },
    motions: { playful: ["Brincalhão", "Passeia pela borda do campo de mensagem, reage a toques e muda de pose."], calm: ["Calmo", "Fica no lugar, pisca, respira e reage à atividade."], minimal: ["Parado", "Muda de pose sem andar, pular ou animar a transição."] },
    sizes: { compact: "Compacto", default: "Padrão", large: "Grande" },
    accessories: { none: "Clássico", cap: "Boné", headphones: "Fones de ouvido", glasses: "Óculos", crown: "Coroa", hardhat: "Capacete de obra", santa: "Gorro de Natal" },
    colors: { auto: "Combinar com o tema", sky: "Azul-céu", emerald: "Menta", amber: "Âmbar", violet: "Violeta", rose: "Coral" },
  },
} satisfies Record<ChatLanguage, OruCopy>
