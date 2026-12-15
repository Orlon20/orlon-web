import type { ChatLanguage } from "./chat-language"
import type { AccentId, ThemeId } from "./theme"

type AppearanceCopy = {
  themes: Record<ThemeId, readonly [name: string, hint: string]>
  accents: Record<AccentId, string>
}

// English uses the catalog labels. Localized labels never change stored IDs.
export const settingsAppearanceCopy = {
  es: {
    themes: {
      system: ["Sistema", "Sigue la configuración del dispositivo"],
      light: ["Porcelana", "Blanco limpio y gris suave"],
      paper: ["Papel", "Cálido y fácil de leer"],
      dark: ["Grafito", "Neutro y sereno"],
      amoled: ["AMOLED", "Negro puro"],
      midnight: ["Medianoche", "Azul marino intenso"],
      nord: ["Nord", "Gris azulado ártico"],
      forest: ["Bosque", "Verde discreto"],
      mocha: ["Moca", "Cálido y apagado"],
      aurora: ["Aurora", "Luces lentas en un cielo frío"],
      nebula: ["Nebulosa", "Violeta en movimiento muy lento"],
      tide: ["Marea", "Agua profunda en movimiento suave"],
      christmas: ["Navidad", "Pino, carmesí y nieve"],
    },
    accents: { neutral: "Neutro", blue: "Azul", purple: "Morado", green: "Verde", cyan: "Cian", amber: "Ámbar", rose: "Rosa" },
  },
  fr: {
    themes: {
      system: ["Système", "Suit le réglage de votre appareil"],
      light: ["Porcelaine", "Blanc lumineux et gris doux"],
      paper: ["Papier", "Chaleureux et facile à lire"],
      dark: ["Graphite", "Neutre et apaisant"],
      amoled: ["AMOLED", "Noir absolu"],
      midnight: ["Minuit", "Bleu marine profond"],
      nord: ["Nord", "Gris bleuté arctique"],
      forest: ["Forêt", "Vert discret"],
      mocha: ["Moka", "Chaud et feutré"],
      aurora: ["Aurore", "Lueurs lentes dans un ciel froid"],
      nebula: ["Nébuleuse", "Violet en mouvement très lent"],
      tide: ["Marée", "Eau profonde en léger mouvement"],
      christmas: ["Noël", "Pin, rouge carmin et neige"],
    },
    accents: { neutral: "Neutre", blue: "Bleu", purple: "Violet", green: "Vert", cyan: "Cyan", amber: "Ambre", rose: "Rose" },
  },
  de: {
    themes: {
      system: ["System", "Übernimmt deine Geräteeinstellung"],
      light: ["Porzellan", "Klares Weiß und sanftes Grau"],
      paper: ["Papier", "Warm und gut lesbar"],
      dark: ["Graphit", "Neutral und ruhig"],
      amoled: ["AMOLED", "Tiefschwarz"],
      midnight: ["Mitternacht", "Tiefes Marineblau"],
      nord: ["Nord", "Arktisches Blaugrau"],
      forest: ["Wald", "Dezentes Grün"],
      mocha: ["Mokka", "Warm und gedeckt"],
      aurora: ["Polarlicht", "Sanfte Lichter am kalten Himmel"],
      nebula: ["Nebel", "Violett in sehr langsamer Bewegung"],
      tide: ["Gezeiten", "Tiefes Wasser in sanfter Bewegung"],
      christmas: ["Weihnachten", "Tannengrün, Karminrot und Schnee"],
    },
    accents: { neutral: "Neutral", blue: "Blau", purple: "Violett", green: "Grün", cyan: "Cyan", amber: "Bernstein", rose: "Rosé" },
  },
  pt: {
    themes: {
      system: ["Sistema", "Segue a configuração do dispositivo"],
      light: ["Porcelana", "Branco claro e cinza suave"],
      paper: ["Papel", "Quente e fácil de ler"],
      dark: ["Grafite", "Neutro e tranquilo"],
      amoled: ["AMOLED", "Preto puro"],
      midnight: ["Meia-noite", "Azul-marinho profundo"],
      nord: ["Nord", "Cinza-azulado ártico"],
      forest: ["Floresta", "Verde discreto"],
      mocha: ["Mocha", "Quente e suave"],
      aurora: ["Aurora", "Luzes lentas em um céu frio"],
      nebula: ["Nebulosa", "Violeta em movimento bem lento"],
      tide: ["Maré", "Água profunda em movimento suave"],
      christmas: ["Natal", "Pinheiro, carmim e neve"],
    },
    accents: { neutral: "Neutro", blue: "Azul", purple: "Roxo", green: "Verde", cyan: "Ciano", amber: "Âmbar", rose: "Rosa" },
  },
} satisfies Record<Exclude<ChatLanguage, "en">, AppearanceCopy>
