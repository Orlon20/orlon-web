/**
 * Models write `<br>` inside table cells to put two lines in one cell, the
 * way GitHub renders them. Orlon never renders raw HTML, so those showed as
 * literal "<br>" text. This turns exactly that tag into a Markdown line break
 * and leaves every other piece of HTML as the escaped text it already was.
 *
 * No imports, so it can be tested on its own.
 */
type Node = { type: string; value?: string; children?: Node[] }

const BR = /^<br\s*\/?>$/i

function walk(node: Node) {
  if (!node.children) return
  node.children = node.children.map((child) =>
    child.type === "html" && BR.test((child.value ?? "").trim())
      ? { type: "break" }
      : child
  )
  for (const child of node.children) walk(child)
}

export function remarkBr() {
  return (tree: Node) => walk(tree)
}
