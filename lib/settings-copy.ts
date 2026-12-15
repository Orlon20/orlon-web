import type { ChatLanguage } from "./chat-language"

type Pair = readonly [label: string, description: string]
type Section = "personalization" | "appearance" | "memory" | "models" | "account" | "usage" | "data" | "about"
type Copy = {
  sections: Record<Section, Pair>
  groups: Record<"Preferences" | "Account" | "Help", string>
  navigation: string; close: string; back: string; summary: string
  signInToSync: string; plan: (name: string) => string
  shortcuts: string; support: string; legal: string
  themeGroups: readonly [string, string, string]; accent: Pair; resetAccent: string
  oru: string; showOru: Pair; customizeOru: Pair
  accessibility: string; motionFooter: string; sizes: readonly [string, string, string]
  textSize: Pair; motion: Pair; animation: Pair; grid: Pair
}

export const settingsCopy = {
  en: {
    sections: {
      personalization: ["Personalization", "Tell Orlon about you and how you like answers."], appearance: ["Appearance", "Theme, accent, grid backdrop, Oru companion and accessibility."],
      memory: ["Memory", "Manage what Orlon remembers across chats."], models: ["Models", "Manage and reorder your favorite models."],
      account: ["Account", "Profile, plan summary, security and this device’s session."], usage: ["Usage", "Chat and image allowances, reset times, and banked resets."],
      data: ["Data controls", "Export your chats or delete them."], about: ["Help and legal", "Shortcuts, support, terms and privacy."],
    },
    groups: { Preferences: "Preferences", Account: "Account", Help: "Help" }, navigation: "Settings sections", close: "Close settings", back: "Back to Orlon", summary: "Preferences, appearance, account, subscription and usage.",
    signInToSync: "Sign in to sync", plan: (name) => `${name} plan`,
    shortcuts: "Keyboard shortcuts", support: "Contact support", legal: "Legal",
    themeGroups: ["System and light", "Dark", "Animated"], accent: ["Accent", "Colors selected items and focus rings."], resetAccent: "Reset accent",
    oru: "Oru companion", showOru: ["Show Oru companion", "Show Oru on the start screen and composer edge."], customizeOru: ["Customize Oru", "Placement, liveliness, size, accessories, and color."],
    accessibility: "Accessibility", motionFooter: "Reduce motion also follows your device’s own setting.", sizes: ["Default", "Large", "Larger"],
    textSize: ["Text size", "Scales text and controls across Orlon."], motion: ["Reduce motion", "Turn off animations and moving backgrounds."], animation: ["Animated backgrounds", "Animate Aurora, Nebula, and Tide when reduced motion is off."], grid: ["Home grid backdrop", "Show a subtle grid behind the start screen."],
  },
  es: {
    sections: {
      personalization: ["Personalización", "Cuéntale a Orlon sobre ti y cómo prefieres las respuestas."], appearance: ["Apariencia", "Tema, color de acento, cuadrícula, compañero Oru y accesibilidad."],
      memory: ["Memoria", "Gestiona lo que Orlon recuerda entre chats."], models: ["Modelos", "Gestiona y reordena tus modelos favoritos."],
      account: ["Cuenta", "Perfil, plan, seguridad y sesión de este dispositivo."], usage: ["Uso", "Cuotas de chat e imágenes, horarios de renovación y renovaciones acumuladas."],
      data: ["Control de datos", "Exporta o elimina tus chats."], about: ["Ayuda y avisos legales", "Atajos, asistencia, términos y privacidad."],
    },
    groups: { Preferences: "Preferencias", Account: "Cuenta", Help: "Ayuda" }, navigation: "Secciones de configuración", close: "Cerrar configuración", back: "Volver a Orlon", summary: "Preferencias, apariencia, cuenta, suscripción y uso.",
    signInToSync: "Inicia sesión para sincronizar", plan: (name) => `Plan ${name}`,
    shortcuts: "Atajos de teclado", support: "Contactar con asistencia", legal: "Avisos legales",
    themeGroups: ["Sistema y claro", "Oscuro", "Animado"], accent: ["Color de acento", "Colorea los elementos seleccionados y los indicadores de foco."], resetAccent: "Restablecer el color de acento",
    oru: "Compañero Oru", showOru: ["Mostrar a Oru", "Muestra a Oru en la pantalla de inicio y junto al cuadro de mensaje."], customizeOru: ["Personalizar a Oru", "Posición, movimiento, tamaño, accesorios y color."],
    accessibility: "Accesibilidad", motionFooter: "La reducción de movimiento también respeta la configuración del dispositivo.", sizes: ["Predeterminado", "Grande", "Más grande"],
    textSize: ["Tamaño del texto", "Ajusta el tamaño del texto y los controles de Orlon."], motion: ["Reducir movimiento", "Desactiva las animaciones y los fondos en movimiento."], animation: ["Fondos animados", "Anima Aurora, Nebulosa y Marea si no se ha reducido el movimiento."], grid: ["Cuadrícula de inicio", "Muestra una cuadrícula sutil en la pantalla de inicio."],
  },
  fr: {
    sections: {
      personalization: ["Personnalisation", "Parlez de vous à Orlon et indiquez vos préférences de réponse."], appearance: ["Apparence", "Thème, couleur d’accent, grille, compagnon Oru et accessibilité."],
      memory: ["Mémoire", "Gérez ce qu’Orlon retient d’une discussion à l’autre."], models: ["Modèles", "Gérez et réorganisez vos modèles favoris."],
      account: ["Compte", "Profil, abonnement, sécurité et session sur cet appareil."], usage: ["Utilisation", "Quotas de discussions et d’images, échéances et réinitialisations cumulées."],
      data: ["Gestion des données", "Exportez ou supprimez vos discussions."], about: ["Aide et mentions légales", "Raccourcis, assistance, conditions et confidentialité."],
    },
    groups: { Preferences: "Préférences", Account: "Compte", Help: "Aide" }, navigation: "Sections des paramètres", close: "Fermer les paramètres", back: "Retour à Orlon", summary: "Préférences, apparence, compte, abonnement et utilisation.",
    signInToSync: "Connectez-vous pour synchroniser", plan: (name) => `Abonnement ${name}`,
    shortcuts: "Raccourcis clavier", support: "Contacter l’assistance", legal: "Mentions légales",
    themeGroups: ["Système et clair", "Sombre", "Animé"], accent: ["Couleur d’accent", "Colore les éléments sélectionnés et les indicateurs de focus."], resetAccent: "Réinitialiser la couleur d’accent",
    oru: "Compagnon Oru", showOru: ["Afficher Oru", "Affiche Oru sur l’écran d’accueil et près du champ de saisie."], customizeOru: ["Personnaliser Oru", "Position, mouvement, taille, accessoires et couleur."],
    accessibility: "Accessibilité", motionFooter: "La réduction des animations respecte aussi le réglage de votre appareil.", sizes: ["Par défaut", "Grand", "Très grand"],
    textSize: ["Taille du texte", "Ajuste la taille du texte et des commandes dans Orlon."], motion: ["Réduire les animations", "Désactive les animations et les arrière-plans en mouvement."], animation: ["Arrière-plans animés", "Anime Aurore, Nébuleuse et Marée si la réduction des animations est désactivée."], grid: ["Grille d’accueil", "Affiche une grille discrète sur l’écran d’accueil."],
  },
  de: {
    sections: {
      personalization: ["Personalisierung", "Erzähl Orlon von dir und wie du Antworten am liebsten magst."], appearance: ["Darstellung", "Design, Akzentfarbe, Raster, Oru-Begleiter und Barrierefreiheit."],
      memory: ["Gedächtnis", "Verwalte, was sich Orlon über mehrere Chats hinweg merkt."], models: ["Modelle", "Verwalte deine Lieblingsmodelle und ändere ihre Reihenfolge."],
      account: ["Konto", "Profil, Tarifübersicht, Sicherheit und Sitzung auf diesem Gerät."], usage: ["Nutzung", "Chat- und Bildkontingente, Rücksetzzeiten und angesparte Rücksetzungen."],
      data: ["Datenverwaltung", "Exportiere oder lösche deine Chats."], about: ["Hilfe und Rechtliches", "Tastenkürzel, Support, Bedingungen und Datenschutz."],
    },
    groups: { Preferences: "Einstellungen", Account: "Konto", Help: "Hilfe" }, navigation: "Einstellungsbereiche", close: "Einstellungen schließen", back: "Zurück zu Orlon", summary: "Einstellungen, Darstellung, Konto, Abo und Nutzung.",
    signInToSync: "Zum Synchronisieren anmelden", plan: (name) => `Tarif ${name}`,
    shortcuts: "Tastenkürzel", support: "Support kontaktieren", legal: "Rechtliches",
    themeGroups: ["System und hell", "Dunkel", "Animiert"], accent: ["Akzentfarbe", "Färbt ausgewählte Elemente und Fokusringe."], resetAccent: "Akzentfarbe zurücksetzen",
    oru: "Oru-Begleiter", showOru: ["Oru anzeigen", "Zeigt Oru auf dem Startbildschirm und am Eingabefeld."], customizeOru: ["Oru anpassen", "Position, Bewegung, Größe, Zubehör und Farbe."],
    accessibility: "Barrierefreiheit", motionFooter: "Die Einstellung für weniger Bewegung berücksichtigt auch deine Geräteeinstellung.", sizes: ["Standard", "Groß", "Größer"],
    textSize: ["Textgröße", "Passt Text und Bedienelemente in Orlon an."], motion: ["Bewegung reduzieren", "Deaktiviert Animationen und bewegte Hintergründe."], animation: ["Animierte Hintergründe", "Animiert Polarlicht, Nebel und Gezeiten, wenn Bewegung nicht reduziert wird."], grid: ["Raster auf dem Startbildschirm", "Zeigt ein dezentes Raster auf dem Startbildschirm."],
  },
  pt: {
    sections: {
      personalization: ["Personalização", "Conte ao Orlon sobre você e como prefere receber respostas."], appearance: ["Aparência", "Tema, cor de destaque, grade, companheiro Oru e acessibilidade."],
      memory: ["Memória", "Gerencie o que o Orlon lembra entre conversas."], models: ["Modelos", "Gerencie e reorganize seus modelos favoritos."],
      account: ["Conta", "Perfil, plano, segurança e sessão neste dispositivo."], usage: ["Uso", "Cotas de conversas e imagens, horários de renovação e renovações acumuladas."],
      data: ["Controles de dados", "Exporte ou exclua suas conversas."], about: ["Ajuda e informações legais", "Atalhos, suporte, termos e privacidade."],
    },
    groups: { Preferences: "Preferências", Account: "Conta", Help: "Ajuda" }, navigation: "Seções de configurações", close: "Fechar configurações", back: "Voltar ao Orlon", summary: "Preferências, aparência, conta, assinatura e uso.",
    signInToSync: "Entre para sincronizar", plan: (name) => `Plano ${name}`,
    shortcuts: "Atalhos de teclado", support: "Falar com o suporte", legal: "Informações legais",
    themeGroups: ["Sistema e claro", "Escuro", "Animado"], accent: ["Cor de destaque", "Colore itens selecionados e indicadores de foco."], resetAccent: "Redefinir cor de destaque",
    oru: "Companheiro Oru", showOru: ["Mostrar Oru", "Mostra Oru na tela inicial e junto ao campo de mensagem."], customizeOru: ["Personalizar Oru", "Posição, movimento, tamanho, acessórios e cor."],
    accessibility: "Acessibilidade", motionFooter: "A redução de movimento também respeita as configurações do dispositivo.", sizes: ["Padrão", "Grande", "Maior"],
    textSize: ["Tamanho do texto", "Ajusta o tamanho do texto e dos controles no Orlon."], motion: ["Reduzir movimento", "Desativa animações e fundos em movimento."], animation: ["Fundos animados", "Anima Aurora, Nebulosa e Maré quando a redução de movimento está desativada."], grid: ["Grade da tela inicial", "Mostra uma grade discreta na tela inicial."],
  },
} satisfies Record<ChatLanguage, Copy>
