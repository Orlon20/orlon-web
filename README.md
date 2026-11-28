# Orlon

Orlon is a calm, general-purpose AI workspace for writing, code, research,
images, learning, and finding opportunities.

This frontend is built on [Zola](https://github.com/ibelick/zola), the
open-source chat interface created by ibelick. Zola's interface, Prompt Kit and
shadcn/ui components are used under the Apache License 2.0. The original
licence and attribution are kept in [LICENSE](./LICENSE) and
[NOTICE](./NOTICE).

## Features

- Multi-model chat with a compact, focused composer
- Light, Dark, AMOLED, and System themes
- Collapsible desktop sidebar and a native mobile drawer
- Discover, Saved, Projects, and Create navigation
- Local project organization and chat history
- File and image attachments
- Web search when the selected model supports it
- Fully self-hostable and open source

## Local development

```bash
npm install
cp .env.example .env.local
# Set CSRF_SECRET, then add the provider or Supabase keys you need.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app runs without Supabase or AI provider keys for interface work. Chat,
authentication, projects, and file storage become active when those services
are configured.

## Checks

```bash
npm run type-check
npm run lint
npm run build
```

## Foundation status

This foundation keeps Zola's working chat and provider layer in place. The
Discover, Saved, Projects, and Create destinations are navigation placeholders;
their Orlon functionality will be added one at a time.

## Built with

- [Zola](https://github.com/ibelick/zola) — the original interface
- [prompt-kit](https://prompt-kit.com/) — AI components
- [shadcn/ui](https://ui.shadcn.com) — core components
- [motion-primitives](https://motion-primitives.com) — animated components
- [Vercel AI SDK](https://sdk.vercel.ai/) — model integration
- [Supabase](https://supabase.com) — optional auth and storage

## License

Apache License 2.0. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
