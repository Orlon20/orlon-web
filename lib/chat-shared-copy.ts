import type { ChatLanguage } from "./chat-language"

const keys = [
  "copy", "copied", "edit", "cancelEdit", "read", "stopReading", "regenerate", "actions", "stopped", "retry",
  "openSidebar", "closeSidebar", "navigation", "more", "guest", "guestMenu", "signedOut", "signIn", "download", "pinned",
] as const

type Labels = readonly string[] & { length: typeof keys["length"] }
const translations = {
  en: ["Copy text", "Copied", "Edit message", "Cancel edit", "Read aloud", "Stop reading", "Regenerate", "Response actions", "You stopped this response.", "Try again", "Open sidebar", "Close sidebar", "Quick navigation", "More", "Guest", "Guest account menu", "Not signed in", "Sign in", "Download apps", "Pinned"],
  es: ["Copiar texto", "Copiado", "Editar mensaje", "Cancelar edición", "Leer en voz alta", "Detener lectura", "Volver a generar", "Acciones de respuesta", "Detuviste esta respuesta.", "Volver a intentar", "Abrir barra lateral", "Cerrar barra lateral", "Navegación rápida", "Más", "Invitado", "Menú de invitado", "Sin sesión iniciada", "Iniciar sesión", "Descargar aplicaciones", "Fijados"],
  fr: ["Copier le texte", "Copié", "Modifier le message", "Annuler la modification", "Lire à voix haute", "Arrêter la lecture", "Régénérer", "Actions de réponse", "Vous avez arrêté cette réponse.", "Réessayer", "Ouvrir la barre latérale", "Fermer la barre latérale", "Navigation rapide", "Plus", "Invité", "Menu invité", "Non connecté", "Se connecter", "Télécharger les applications", "Épinglés"],
  de: ["Text kopieren", "Kopiert", "Nachricht bearbeiten", "Bearbeitung abbrechen", "Vorlesen", "Vorlesen beenden", "Neu generieren", "Antwortaktionen", "Du hast diese Antwort gestoppt.", "Erneut versuchen", "Seitenleiste öffnen", "Seitenleiste schließen", "Schnellnavigation", "Mehr", "Gast", "Gastmenü", "Nicht angemeldet", "Anmelden", "Apps herunterladen", "Angeheftet"],
  pt: ["Copiar texto", "Copiado", "Editar mensagem", "Cancelar edição", "Ler em voz alta", "Parar leitura", "Gerar novamente", "Ações da resposta", "Você interrompeu esta resposta.", "Tentar novamente", "Abrir barra lateral", "Fechar barra lateral", "Navegação rápida", "Mais", "Visitante", "Menu de visitante", "Sessão não iniciada", "Entrar", "Baixar aplicativos", "Fixadas"],
} as const satisfies Record<ChatLanguage, Labels>

type SharedCopy = Record<(typeof keys)[number], string>
const buildCopy = (labels: readonly string[]) => Object.fromEntries(keys.map((key, index) => [key, labels[index]])) as SharedCopy

export const chatSharedCopy = {
  en: buildCopy(translations.en), es: buildCopy(translations.es), fr: buildCopy(translations.fr),
  de: buildCopy(translations.de), pt: buildCopy(translations.pt),
} satisfies Record<ChatLanguage, SharedCopy>
