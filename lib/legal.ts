/** Public legal copy, kept in the site so /terms and /privacy are real pages. */
export type LegalSection = {
  id: string
  title: string
  paragraphs: string[]
  links?: { label: string; href: string }[]
}

export const LEGAL_UPDATED = "November 18, 2026"
export const LEGAL_VERSION = "2026-11-18.1"
export const SUPPORT_EMAIL = "support@orlon.org"

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "information-you-provide",
    title: "Information you provide",
    paragraphs: [
      "Account information includes your username, email address, display name, sign-in method, and a password hash if you use a password. We do not store your password in readable form. If you use Google, GitHub, or Microsoft sign-in, we receive the account information needed to connect that sign-in to Orlon.",
      "Your requests can include messages, images, file contents, instructions, and other context you choose to use. Custom Orlon definitions, public profile details, gallery posts, hearts, reports, and support messages are also information you provide.",
    ],
  },
  {
    id: "on-your-device-and-in-account-sync",
    title: "On your device and in account sync",
    paragraphs: [
      "Orlon keeps chats, drafts, preferences, saved memories, and generated images on your device as needed for the features you use. Android permissions control access to your microphone, camera, files, location, and other supported device context. You can change permissions in Android Settings.",
      "When you sign in, saved chats and your account profile can be stored on Orlon’s servers so they can be restored or used on another device. This includes conversation content and associated chat metadata. Guest chats do not use account sync. Your account profile is separate from the public creator profile you choose to publish.",
      "Exported files, images you save or share outside Orlon, and backups you keep may remain outside Orlon after you delete the original.",
    ],
  },
  {
    id: "ai-and-voice-processing",
    title: "AI and voice processing",
    paragraphs: [
      "Orlon processes the relevant messages, attachments, instructions, and context through its servers and AI service partners to answer your request. Orlon Auto selects a model for the task. Image features process your prompt and any reference image needed for generation or editing.",
      "Voice features may process audio or text on your device or through cloud speech services, depending on the feature. Cloud processing sends the relevant audio or text to the speech service. Screen or camera content is sent only when you use a feature that includes it in a request.",
      "Orlon does not train AI models on your conversations. Processing partners have their own retention and training practices, which vary by service and model. These practices also apply to requests made in Private chat.",
    ],
  },
  {
    id: "service-partners",
    title: "Service partners",
    paragraphs: [
      "Orlon uses infrastructure and AI services to deliver its features. Cloudflare supports hosting, accounts, sync, usage records, public images, and some AI or speech processing. OpenRouter and GPU Router connect supported requests to model hosts. Depending on your selected feature and model, other processing partners may include Google, Groq, Cerebras, Mistral, SambaNova, NVIDIA, Hugging Face, GitHub, Black Forest Labs, Refuseless, and hosts available through OpenRouter. Request content is shared with the services needed to handle that request.",
      "When a question needs current or specific information, Orlon sends a search based on your message to web search and public data services and reads the public pages they return. Pictures and map locations shown in answers are looked up the same way. These requests come from Orlon’s servers, not your device, and never include your name, account or chat history; the sites involved don’t see your IP address. Private chat never searches the web.",
      "Uncensored models are only for adults. When you confirm you’re 18 or older, the confirmation is kept in your browser and sent with your messages to those models; Orlon always blocks a small set of the most harmful requests on them.",
      "Paid plans are handled through Ko-fi. When you join an Orlon membership on Ko-fi, Ko-fi processes your payment under its own policy and sends Orlon the payment details needed to give you the plan: your Ko-fi name, the email you used, the membership tier, the amount and currency, and a transaction ID. Orlon matches that email to your Orlon account and never receives your card or bank details.",
      "If you choose an external sign-in service, that service processes your sign-in under its own policy. Android’s sharing controls can send content to another app only when you choose to share it.",
      "We may disclose information when required by law or when reasonably necessary to respond to abuse, protect people, or secure the service. Orlon does not sell personal information or use it for targeted advertising.",
    ],
  },
  {
    id: "cookies-and-storage",
    title: "Cookies and browser storage",
    paragraphs: [
      "The website sets one essential cookie that tells your browser apart from others, so your chats stay yours, and a sign-in cookie when you sign in. Both are sent only over encrypted connections and can’t be read by scripts. Your settings, such as the theme and the model you picked, are kept in your browser’s local storage. Orlon uses no advertising or tracking cookies.",
      "To stop automated sign-ups, creating an account may include a quick check from Cloudflare Turnstile that you’re a person. It runs only on the sign-up form, usually without you noticing, and doesn’t track you across sites. A network can create a few accounts a day, and temporary email addresses aren’t accepted.",
      "If the website runs into an error, it sends Orlon a short report (the error text, where it happened, the page and the site version) so it can be fixed. Reports never include what you typed. Cloudflare, which carries Orlon’s traffic, may also receive network error reports from your browser (such as a connection that failed) to keep the network reliable; these contain no content.",
    ],
  },
  {
    id: "usage-records-and-diagnostics",
    title: "Usage records and diagnostics",
    paragraphs: [
      "Orlon records account and installation identifiers, model and feature usage, token or image counts, allowance and reset history, request time and status, errors, and approximate country information. Network infrastructure also processes IP addresses to deliver requests and protect the service. These records help enforce limits, prevent abuse, manage accounts, and improve reliability.",
      "Orlon also keeps basic product analytics linked to your account or installation: the days you used Orlon, when you first chatted, which features you have tried (such as chat, voice, images, sharing, the gallery and sync), in-app actions like opening the plans or usage screens or tapping a locked model, when you reach a usage limit, and the thumbs-up or thumbs-down ratings you give along with the model that wrote the answer. For visits to Orlon's website we count the referring site and how you signed up, including the domain of your email address but not the full address. We use these records to understand how Orlon is used, find problems and improve the service. They are not sold or used for advertising.",
      "When Share crash diagnostics is enabled, the app can upload technical reports including app and Android versions, device model, installation identifier, error details, and recent feature events. Crash diagnostics are enabled by default; you can turn them off in Settings. Manual reports include the information you choose to submit. A conversation excerpt is optional and requires your explicit choice. Known credential patterns are redacted, but you should review a manual report before sending it.",
      "When you report a response or community image, the report can include the content and context you submit so the Orlon team can review it. Authorized administrators can access the information needed to manage accounts, investigate reports, and operate the service.",
    ],
  },
  {
    id: "private-chats",
    title: "Private chats",
    paragraphs: [
      "Private chats are excluded from normal saved chat history, account chat sync, and saved-memory learning. They still use AI services to produce answers and can create usage or security records. An image generated during a private chat, a file you save, or content you explicitly share or report may be retained separately. Private chat is not a promise that an external AI provider keeps no records.",
    ],
  },
  {
    id: "community-images-and-custom-orlons",
    title: "Community Images and custom Orlons",
    paragraphs: [
      "Publishing is optional. A published image, its title, your creator username and public profile, and public heart totals can be viewed by others. The public profile name, bio, and photo are the details you explicitly save for that purpose. Your account email and password are not part of your public creator profile. A verified checkmark is an administrative status, not identity verification by a government authority.",
      "Custom Orlons you save are stored with your account. Publishing an Orlon makes its name, description, instructions, conversation starters and creator username visible to other users. Chats with a custom Orlon follow the normal chat privacy rules; its creator does not receive those chats. You can unpublish or delete your Orlons. Copies and instructions already saved in existing chats may remain with those chats.",
      "You can remove your posts and edit your public profile. Removing a post stops Orlon from offering it in the gallery, but cannot remove copies or screenshots that other people already saved.",
    ],
  },
  {
    id: "retention-and-deletion",
    title: "Retention and deletion",
    paragraphs: [
      "We retain account information and synced chats while they are needed for your account and the service, unless you delete them. You can delete saved chats, clear saved memories, remove public posts, or delete your account using the app. Account deletion removes the account, its synced chat data, custom Orlon definitions, and public gallery content through Orlon’s deletion process.",
      "Usage, security, moderation, diagnostics, and administrative records may be retained for the time needed to operate the service, resolve a request or dispute, prevent abuse, or meet legal obligations. Deletion records can remain to keep removed chats from reappearing during sync. Contact us for help with information not covered by an in-app deletion control.",
      "External providers, exported files, and backups can have separate retention rules. Orlon cannot erase a copy held by another person or an unrelated service.",
    ],
  },
  {
    id: "your-choices-and-privacy-requests",
    title: "Your choices and privacy requests",
    paragraphs: [
      "You can manage device permissions, crash diagnostics, saved memories, account details and deletions in the app or Android Settings. For access, correction, deletion, portability, or another privacy request, contact the email listed below. We may ask for information needed to confirm that the request concerns your account.",
      "Depending on applicable law, you may also have rights to restrict or object to certain processing, withdraw consent, or appeal a decision about a request. To appeal, contact the same address and say that you are appealing a privacy-request decision. We respond within the periods required by applicable law. You may also contact your state attorney general or other relevant privacy authority. We do not penalize you for exercising applicable privacy rights.",
    ],
  },
  {
    id: "security-and-international-processing",
    title: "Security and international processing",
    paragraphs: [
      "Orlon uses encrypted network connections, password hashing, authenticated account access, and restricted administrative access. No online service or device can guarantee perfect security. Protect your password and device, and avoid sharing information you do not want processed by an AI service.",
      "Orlon is operated from the United States. Cloud infrastructure and AI providers may process information in the United States or other countries where they operate, which may have different privacy laws.",
    ],
  },
  {
    id: "age-requirements",
    title: "Age requirements",
    paragraphs: [
      "You must be at least 13 to use Orlon, or the higher minimum age required where you live. If you are under 18, you need permission from a parent or legal guardian who has reviewed the Terms of Service and Privacy Policy. Orlon is not intended for children under 13. If you believe a child under 13 has provided personal information, contact us so we can review and remove it as appropriate.",
    ],
  },
  {
    id: "updates-and-contact",
    title: "Updates and contact",
    paragraphs: [
      "We update the date and version when this policy changes. The current policy is available in Settings and on Orlon’s policy page. Material changes will be identified in the updated policy; we obtain additional consent where the law requires it.",
      "Operator: Orlon. Location: Rhode Island, United States. Privacy and support contact: support@orlon.org.",
    ],
  },
  {
    id: "provider-information",
    title: "Provider information",
    paragraphs: [],
    links: [
      {
        label: "OpenRouter Privacy Policy",
        href: "https://openrouter.ai/privacy",
      },
      {
        label: "OpenRouter model-provider data practices",
        href: "https://openrouter.ai/providers",
      },
      {
        label: "GPU Router",
        href: "https://gpurouter.io",
      },
      {
        label: "Cloudflare Privacy Policy",
        href: "https://www.cloudflare.com/privacypolicy/",
      },
    ],
  },
]

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "using-orlon",
    title: "Using Orlon",
    paragraphs: [
      "You must be at least 13 to use Orlon, or the higher minimum age required where you live. If you are under 18, you need permission from a parent or legal guardian who has reviewed the Terms of Service and Privacy Policy. Orlon is not intended for children under 13. If you believe a child under 13 has provided personal information, contact us so we can review and remove it as appropriate.",
      "Use accurate account information, keep your sign-in details secure, and do not let someone use your account to evade restrictions. You may stop using Orlon at any time and can delete your account in Settings.",
    ],
  },
  {
    id: "ai-answers-and-generated-images",
    title: "AI answers and generated images",
    paragraphs: [
      "AI can produce inaccurate, incomplete, biased, or unsuitable results. Review outputs before relying on them, especially for decisions about health, safety, money, or legal matters. Orlon is not an emergency service or a substitute for a qualified professional.",
      "Models, voice features, image generation, and internet-dependent features can change or become temporarily unavailable. Orlon Auto selects a model for the task and does not promise a particular provider or result.",
    ],
  },
  {
    id: "your-content-and-permissions",
    title: "Your content and permissions",
    paragraphs: [
      "You keep the rights you already have in the content you provide. To carry out your requests, sync your account, and operate the features you choose, you allow Orlon and the necessary service providers to process that content for those purposes. These terms do not transfer ownership of your content to Orlon.",
      "You may use generated outputs subject to applicable law, the rights of others, and relevant model-provider terms. Outputs may resemble other outputs, and Orlon does not promise that an output is unique or qualifies for copyright protection.",
    ],
  },
  {
    id: "sharing-with-the-community",
    title: "Sharing with the community",
    paragraphs: [
      "Only publish content you have the right to share. By publishing an image or public creator profile, you allow Orlon to host and display it, create previews, and make it available to people using the gallery. This permission is limited to operating and presenting the community features you choose to use.",
      "You can remove a post or update your public profile. This ends future display by Orlon once removal is processed, but does not remove copies others already saved. A verified checkmark is granted or removed by Orlon’s administrators and does not guarantee the accuracy, safety, or ownership of a creator’s content.",
    ],
  },
  {
    id: "respectful-and-lawful-use",
    title: "Respectful and lawful use",
    paragraphs: [
      "Do not use Orlon to exploit or sexualize children, distribute non-consensual intimate images, threaten or harass people, impersonate someone deceptively, violate privacy or intellectual-property rights, spread malware, commit fraud, or otherwise break the law. Do not bypass account restrictions, usage limits, or security controls.",
      "Uncensored models are only for people 18 or older, and you confirm you are when you choose one. They answer with fewer restrictions, but these terms still apply in full: everything above remains prohibited, and Orlon always refuses some requests on them, such as sexual content involving minors and help with weapons capable of mass casualties. You are responsible for how you use what they produce.",
      "You are responsible for having permission to submit information about another person. Report harmful or unlawful community content using the app’s reporting controls or the contact address below.",
    ],
  },
  {
    id: "plans-limits-and-purchases",
    title: "Plans, limits, and purchases",
    paragraphs: [
      "Available models and allowances depend on the plan shown in your account. Limits and model availability may change as the service evolves. A banked reset restores the eligible usage period described in the app; it does not promise unlimited usage and has no cash value.",
      "If Orlon offers a paid purchase, its price, billing period, renewal details, cancellation method, and applicable refund information must be shown before you buy. Any purchase is subject to those displayed terms and your non-waivable consumer rights. If you need help with a purchase or refund, contact us at the address below.",
    ],
  },
  {
    id: "moderation-and-account-access",
    title: "Moderation and account access",
    paragraphs: [
      "Orlon may remove public content or restrict an account when reasonably needed to address a violation of these terms, protect people, comply with law, or secure the service. Where appropriate, we explain the restriction in the app. You can contact us to ask for review or appeal. Urgent safety or legal situations may require immediate action.",
      "You can delete your account using the app. The Privacy Policy explains what deletion covers and which records may need to remain for a limited purpose.",
    ],
  },
  {
    id: "privacy-and-connected-services",
    title: "Privacy and connected services",
    paragraphs: [
      "The Privacy Policy explains how Orlon handles information, your choices, and the services supporting its features. Connected AI, hosting, and sign-in services have their own policies and terms; relevant privacy links are included in the Privacy Policy.",
    ],
  },
  {
    id: "changes-and-service-availability",
    title: "Changes and service availability",
    paragraphs: [
      "We may improve, change, or discontinue features and update these terms. The published date identifies the current version. Material changes will be identified in the updated terms, and additional notice or agreement will be requested where required by law. Changes do not retroactively remove rights you already have.",
      "We aim to provide a reliable service, but uninterrupted availability or error-free outputs cannot be guaranteed. Nothing in these terms excludes responsibilities or remedies that applicable law does not allow Orlon to exclude.",
    ],
  },
  {
    id: "questions-and-disputes",
    title: "Questions and disputes",
    paragraphs: [
      "Please contact us first so we can try to resolve a concern. You retain your right to bring a claim in a court with jurisdiction and to use applicable consumer-protection processes. Rhode Island law applies where legally permitted, without taking away mandatory consumer protections that apply where you live.",
      "Operator: Orlon. Location: Rhode Island, United States. Support and legal contact: support@orlon.org.",
    ],
  },
]
