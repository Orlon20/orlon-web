export const CHAT_LANGUAGES = {
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
} as const

export type ChatLanguage = keyof typeof CHAT_LANGUAGES

export function chatLanguage(value: string): ChatLanguage {
  return Object.hasOwn(CHAT_LANGUAGES, value) ? (value as ChatLanguage) : "en"
}

const english = {
  welcome: "What’s on your mind?", ask: "Ask anything", composer: "Message Orlon",
  send: "Send message", stop: "Stop generating", newChat: "New chat", projects: "Projects",
  search: "Search chats", chats: "Chats", emptyChats: "No conversations yet",
  signIn: "Sign in to sync chats", find: "Find in chat", findPlaceholder: "Search prompts and replies",
  outline: "Your prompts", emptyFind: "No matches in this chat", you: "You",
  matches: "Matching messages", close: "Close", clearFind: "Clear search",
  emptyOutline: "Your messages will appear here", attachment: "Attachment", chatOptions: "Chat options",
  shortcuts: "↑ ↓ Navigate · Enter to jump · Esc to close",
  language: "Chat interface language", languageHelp: "Changes core chat controls on this device, not the language of replies.",
}

export const chatCopy: Record<ChatLanguage, typeof english> = {
  en: english,
  es: {
    welcome: "¿En qué estás pensando?", ask: "Pregunta lo que quieras", composer: "Escribe a Orlon",
    send: "Enviar mensaje", stop: "Detener respuesta", newChat: "Nuevo chat", projects: "Proyectos",
    search: "Buscar chats", chats: "Chats", emptyChats: "Aún no hay conversaciones",
    signIn: "Inicia sesión para sincronizar chats", find: "Buscar en el chat", findPlaceholder: "Busca preguntas y respuestas",
    outline: "Tus mensajes", emptyFind: "No hay coincidencias en este chat", you: "Tú",
    matches: "Mensajes encontrados", close: "Cerrar", clearFind: "Borrar búsqueda",
    emptyOutline: "Tus mensajes aparecerán aquí", attachment: "Archivo adjunto", chatOptions: "Opciones del chat",
    shortcuts: "↑ ↓ Navegar · Intro para ir · Esc para cerrar",
    language: "Idioma de la interfaz del chat", languageHelp: "Cambia los controles principales del chat en este dispositivo, no el idioma de las respuestas.",
  },
  fr: {
    welcome: "À quoi pensez-vous ?", ask: "Posez votre question", composer: "Écrire à Orlon",
    send: "Envoyer le message", stop: "Arrêter la réponse", newChat: "Nouvelle discussion", projects: "Projets",
    search: "Rechercher des discussions", chats: "Discussions", emptyChats: "Aucune discussion pour le moment",
    signIn: "Connectez-vous pour synchroniser vos discussions", find: "Rechercher dans la discussion", findPlaceholder: "Rechercher des questions et des réponses",
    outline: "Vos messages", emptyFind: "Aucun résultat dans cette discussion", you: "Vous",
    matches: "Messages trouvés", close: "Fermer", clearFind: "Effacer la recherche",
    emptyOutline: "Vos messages apparaîtront ici", attachment: "Pièce jointe", chatOptions: "Options de la discussion",
    shortcuts: "↑ ↓ Naviguer · Entrée pour accéder · Échap pour fermer",
    language: "Langue de l’interface de discussion", languageHelp: "Modifie les commandes principales sur cet appareil, pas la langue des réponses.",
  },
  de: {
    welcome: "Was beschäftigt dich?", ask: "Frag, was du möchtest", composer: "Schreib an Orlon",
    send: "Nachricht senden", stop: "Antwort stoppen", newChat: "Neuer Chat", projects: "Projekte",
    search: "Chats durchsuchen", chats: "Chats", emptyChats: "Noch keine Unterhaltungen",
    signIn: "Anmelden, um Chats zu synchronisieren", find: "Im Chat suchen", findPlaceholder: "Fragen und Antworten durchsuchen",
    outline: "Deine Nachrichten", emptyFind: "Keine Treffer in diesem Chat", you: "Du",
    matches: "Gefundene Nachrichten", close: "Schließen", clearFind: "Suche leeren",
    emptyOutline: "Deine Nachrichten werden hier angezeigt", attachment: "Anhang", chatOptions: "Chatoptionen",
    shortcuts: "↑ ↓ Navigieren · Eingabe zum Springen · Esc zum Schließen",
    language: "Sprache der Chat-Oberfläche", languageHelp: "Ändert die wichtigsten Chat-Bedienelemente auf diesem Gerät, nicht die Sprache der Antworten.",
  },
  pt: {
    welcome: "Em que você está pensando?", ask: "Pergunte o que quiser", composer: "Escreva para Orlon",
    send: "Enviar mensagem", stop: "Parar resposta", newChat: "Nova conversa", projects: "Projetos",
    search: "Buscar conversas", chats: "Conversas", emptyChats: "Nenhuma conversa ainda",
    signIn: "Entre para sincronizar suas conversas", find: "Buscar nesta conversa", findPlaceholder: "Busque perguntas e respostas",
    outline: "Suas mensagens", emptyFind: "Nenhum resultado nesta conversa", you: "Você",
    matches: "Mensagens encontradas", close: "Fechar", clearFind: "Limpar busca",
    emptyOutline: "Suas mensagens aparecerão aqui", attachment: "Anexo", chatOptions: "Opções da conversa",
    shortcuts: "↑ ↓ Navegar · Enter para ir · Esc para fechar",
    language: "Idioma da interface do chat", languageHelp: "Altera os principais controles do chat neste dispositivo, não o idioma das respostas.",
  },
}
