export function AppInfoContent() {
  return (
    <div className="space-y-4">
      <p className="text-foreground leading-relaxed">
        <span className="font-medium">Orlon</span> is your AI workspace for
        writing, code, research, images, and ideas.
        <br />
        One calm place for every conversation.
        <br />
      </p>
      <p className="text-foreground leading-relaxed">
        Orlon is built on Zola, the open-source chat interface created by
        ibelick and licensed under Apache 2.0. The original source is available
        on{" "}
        <a
          href="https://github.com/ibelick/zola"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          GitHub
        </a>
        .
      </p>
    </div>
  )
}
