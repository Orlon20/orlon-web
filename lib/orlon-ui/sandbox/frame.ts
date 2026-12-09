/**
 * Adaptive UI: the sandboxed frame.
 *
 * A model can answer a question better with a working interface than with
 * prose — a calculator, a chart it can adjust, a diagram it can step through.
 * Adaptive UI lets a reply carry one, generated for that question rather than
 * picked from a fixed set of widgets.
 *
 * Generated HTML, CSS and JavaScript are untrusted. They run in a sealed
 * iframe with no access to this document: `sandbox="allow-scripts"` without
 * `allow-same-origin` gives the frame an opaque origin, so it cannot read
 * cookies, localStorage, the parent DOM, or any Orlon state. On top of that
 * the frame carries a Content-Security-Policy that allows no network at all by
 * default, and every message it sends back is validated before the app acts on
 * it.
 *
 * Nothing here depends on a third-party sandbox library: an iframe, a CSP and
 * a message channel are the whole mechanism.
 */

/** The only message types the frame may send, and what each may carry. */
export const FRAME_MESSAGES = {
  /** The document has measured itself and wants this height, in CSS pixels. */
  resize: "adaptive-ui:resize",
  /** The person pressed something that should start a new turn. */
  prompt: "adaptive-ui:prompt",
  /** The document is ready for its first paint. */
  ready: "adaptive-ui:ready",
} as const

export type FrameMessage =
  | { type: typeof FRAME_MESSAGES.resize; height: number }
  | { type: typeof FRAME_MESSAGES.prompt; text: string }
  | { type: typeof FRAME_MESSAGES.ready }

/** Bounds, so a malformed or hostile document cannot exhaust the page. */
export const FRAME_LIMITS = {
  /** A visualization taller than this is scrolled inside its own box instead. */
  maxHeight: 1600,
  minHeight: 120,
  /** The longest follow-up a generated interface may send back. */
  maxPromptChars: 2000,
  /** Total bytes of generated html + css + js accepted for one block. */
  maxDocumentChars: 180_000,
} as const

/**
 * Network policy for the frame.
 *
 * `none` is the default and the only mode the app uses today: the document may
 * not make a request of any kind. `assets` would allow images and fonts from a
 * fixed allowlist, and is deliberately not reachable from configuration until
 * a visualization needs it and the allowlist has been reviewed.
 */
const NETWORK_NONE = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "font-src data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ")

/**
 * The frame's own document.
 *
 * It is assembled here rather than by string-concatenating generated markup, so
 * the CSP is always first in the head and generated content can never place a
 * tag before it. The theme variables are handed in as a style block, which is
 * how a generated interface inherits Orlon's colours without being able to
 * change them.
 */
export function buildFrameDocument({
  html,
  css,
  js,
  themeVars,
  fill = false,
}: {
  html: string
  css?: string
  js?: string
  /** The theme's custom properties, already serialised. */
  themeVars: string
  /**
   * A whole page in the Canvas pane rather than a widget in a reply: its
   * content goes straight into <body> so its own body styles lay it out (a
   * centred button stays centred), and the frame fills its container and
   * scrolls like a browser window instead of measuring itself.
   */
  fill?: boolean
}): string {
  // Generated markup may try to close its own head or body early. The document
  // is rebuilt around its body content, so those tags cannot break the shell.
  const body = extractBody(html)
  const safeCss = escapeRawText(css ?? "", "style")
  const safeJs = escapeRawText(js ?? "", "script")

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${NETWORK_NONE}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{${themeVars}}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:transparent;color:var(--foreground);
  /* The same typeface and size as the answer around it, so an interface reads
     as part of the reply rather than a panel pasted into it. */
  font-family:var(--font-sans,system-ui,-apple-system,sans-serif);
  font-size:var(--ui-font-size,16px);line-height:1.6;
  -webkit-font-smoothing:antialiased;overflow-wrap:anywhere;
  font-feature-settings:"cv11","ss01";font-variant-ligatures:contextual}
#root{width:100%}
a{color:inherit}

/* The host sizes this frame from the height it measures, so the document must
   never scroll on its own: a second scrollbar inside the conversation is noise,
   and on a dark theme the browser's default scrollbar is a bright stripe.
   The one exception is a document taller than the maximum, where clipping would
   hide content; there the frame scrolls internally with a themed bar. */
html,body{overflow:hidden}
html[data-clamped="true"],html[data-clamped="true"] body{overflow-y:auto}
html[data-clamped="true"]{scrollbar-width:thin;
  scrollbar-color:var(--border) transparent}
html[data-clamped="true"]::-webkit-scrollbar{width:8px}
html[data-clamped="true"]::-webkit-scrollbar-track{background:transparent}
html[data-clamped="true"]::-webkit-scrollbar-thumb{
  background:var(--border);border-radius:4px}
html[data-clamped="true"]::-webkit-scrollbar-thumb:hover{background:var(--muted-foreground)}
${fill ? "html,body{height:100%;overflow:auto}" : ""}
/* The frame's own design system.
   A generated interface inherits Orlon's colours but no component styling of
   its own, so unstyled markup renders as browser defaults: system-blue buttons,
   a different font, 2px inset borders. These rules give every interface the same
   starting point as the app around it, so what a model writes looks native
   without having to describe every control in its own css.
   They come before the generated css, so a model can still override anything. */
:where(h1,h2,h3,h4,h5,h6){
  margin:0 0 .5em;font-weight:600;letter-spacing:-.01em;line-height:1.3;
  color:var(--foreground);
}
:where(h1){font-size:1.25em}
:where(h2){font-size:1.1em}
:where(h3){font-size:1em}
:where(p){margin:0 0 .75em}
:where(p:last-child){margin-bottom:0}
:where(small,.text-sm){font-size:.8125rem;line-height:1.5}
:where(.muted,small){color:var(--muted-foreground)}
:where(ul,ol){margin:0 0 .75em;padding-left:1.25em}
:where(li){margin:.15em 0}
:where(strong,b){font-weight:600}
:where(code,kbd){font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
  font-size:.875em;background:var(--muted);border-radius:4px;padding:.1em .35em}
:where(hr){border:0;border-top:1px solid var(--border);margin:1rem 0}

/* Motion.
   An interface should ease like the app it sits in: short, decelerating, never
   bouncy. The tokens above carry the app's own scale. Every transition here is
   a colour, a border, a transform or an opacity, so nothing animates layout. */
:where(#root){animation:ui-enter var(--duration-page,160ms) var(--ease-standard, ease-out) both}
@keyframes ui-enter{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
:where(.card,[data-card]){transition:border-color var(--duration-hover,120ms) var(--ease-standard,ease)}
:where(input,textarea,select,button,[role=button]){
  transition-property:background-color,border-color,color,transform,box-shadow;
  transition-duration:var(--duration-hover,120ms);
  transition-timing-function:var(--ease-standard,ease);
}

/* Controls. Every one of these is a real element a model is likely to write,
   so each gets the app's shape rather than the browser's. */
:where(button,[role=button]){
  display:inline-flex;align-items:center;justify-content:center;gap:.4em;
  min-height:34px;padding:0 .9em;
  font:inherit;font-size:.8125rem;font-weight:500;color:var(--foreground);
  background:var(--muted);border:1px solid var(--border);border-radius:calc(var(--radius,0.625rem));
  cursor:pointer;
  transition:background-color 140ms ease,border-color 140ms ease,transform 90ms ease;
}
:where(button,[role=button]):hover{background:var(--accent);border-color:var(--border)}
:where(button,[role=button]):active{transform:scale(.985)}
:where(button,[role=button]):focus-visible{outline:2px solid var(--ring,var(--foreground));outline-offset:2px}
:where(button,[role=button]):disabled{opacity:.5;cursor:not-allowed;transform:none}
:where(button.primary,button[data-variant=primary]){
  background:var(--primary);color:var(--primary-foreground);border-color:transparent;
}
:where(button.primary,button[data-variant=primary]):hover{background:var(--primary);opacity:.9}
:where(button.ghost,button[data-variant=ghost]){background:transparent;border-color:transparent}
:where(button.ghost,button[data-variant=ghost]):hover{background:var(--accent)}

:where(input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select){
  display:block;width:100%;min-height:34px;padding:.4em .65em;
  font:inherit;font-size:.875rem;color:var(--foreground);
  background:var(--card);border:1px solid var(--border);
  border-radius:calc(var(--radius,0.625rem));
  transition:border-color 140ms ease;
}
:where(input,textarea,select):focus{outline:none;border-color:var(--ring,var(--foreground))}
:where(input,textarea,select)::placeholder{color:var(--muted-foreground)}
:where(input[type=range]){
  -webkit-appearance:none;appearance:none;width:100%;height:20px;padding:0;
  background:transparent;cursor:pointer;touch-action:pan-y;accent-color:var(--foreground);
}
:where(input[type=range])::-webkit-slider-runnable-track{
  height:4px;border-radius:999px;
  background:color-mix(in oklch,var(--foreground) 14%,transparent);
}
:where(input[type=range])::-moz-range-track{
  height:4px;border-radius:999px;
  background:color-mix(in oklch,var(--foreground) 14%,transparent);
}
:where(input[type=range])::-webkit-slider-thumb{
  -webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:999px;
  background:var(--background);border:2px solid var(--foreground);
  box-shadow:0 1px 3px rgb(0 0 0 / .28);transition:transform 140ms ease;
}
:where(input[type=range])::-moz-range-thumb{
  width:12px;height:12px;border-radius:999px;
  background:var(--background);border:2px solid var(--foreground);
  box-shadow:0 1px 3px rgb(0 0 0 / .28);
}
:where(input[type=range]):hover::-webkit-slider-thumb,
:where(input[type=range]):active::-webkit-slider-thumb{transform:scale(1.15)}
:where(input[type=checkbox],input[type=radio]){width:16px;height:16px;accent-color:var(--foreground);vertical-align:-2px;cursor:pointer}
:where(label){display:block;font-size:.8125rem;font-weight:500;color:var(--muted-foreground);margin-bottom:.25em}
:where(fieldset){border:0;padding:0;margin:0}
:where(select){cursor:pointer}

:where(table){width:100%;border-collapse:collapse;font-size:.8125rem;text-align:left}
:where(th){font-size:.75rem;font-weight:500;color:var(--muted-foreground);
  text-align:left;padding:.5em;border-bottom:1px solid var(--border);white-space:nowrap}
:where(td){padding:.5em;border-bottom:1px solid color-mix(in srgb,var(--border) 60%,transparent)}
:where(tr:last-child td){border-bottom:0}

:where(.card,[data-card]){
  background:var(--card);border:1px solid var(--border);
  border-radius:calc(var(--radius,0.625rem) + .25rem);padding:.875rem;
}
:where(output){font-variant-numeric:tabular-nums}
:where(.value,.metric){font-variant-numeric:tabular-nums;font-weight:600}
:where(img,svg,canvas){max-width:100%;height:auto;display:block}
:where(svg){overflow:visible}

${safeCss}

@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{
    animation-duration:1ms !important;animation-iteration-count:1 !important;
    transition-duration:1ms !important;scroll-behavior:auto !important;
  }
}
</style>
</head>
<body>
${fill ? body : `<div id="root">${body}</div>`}
<script>
(function(){
  "use strict";
  var TYPE_RESIZE=${JSON.stringify(FRAME_MESSAGES.resize)};
  var TYPE_READY=${JSON.stringify(FRAME_MESSAGES.ready)};
  var TYPE_PROMPT=${JSON.stringify(FRAME_MESSAGES.prompt)};
  var MAX_H=${FRAME_LIMITS.maxHeight};
  var MIN_H=${FRAME_LIMITS.minHeight};
  var MAX_PROMPT=${FRAME_LIMITS.maxPromptChars};

  function send(message){
    try{ parent.postMessage(message, "*"); }catch(e){}
  }

  // Live theme sync: when the user switches themes in the app, update :root
  // custom properties in place without reloading or losing widget state.
  window.addEventListener("message", function(event){
    if(event.source !== parent) return;
    var d = event.data;
    if(!d || d.type !== "adaptive-ui:theme" || typeof d.themeVars !== "string") return;
    var rootStyle = document.documentElement.style;
    var pairs = d.themeVars.split(";");
    for(var i = 0; i < pairs.length; i++){
      var idx = pairs[i].indexOf(":");
      if(idx <= 0) continue;
      var k = pairs[i].slice(0, idx).trim();
      var v = pairs[i].slice(idx + 1).trim();
      if((k.indexOf("--") === 0 || k === "color-scheme") && v) rootStyle.setProperty(k, v);
    }
  });

  // Browser dialogs do not exist here: a sandboxed frame without the
  // allow-modals flag silently drops alert, confirm and prompt, so an interface
  // that relied on one would appear to do nothing. They are replaced with
  // something visible instead of failing silently, which is also a hint to the
  // model that the control belongs in the markup.
  window.alert = function(text){
    console.warn("alert() is unavailable in an interactive answer. Build the message into the interface. " + (text || ""));
  };
  window.confirm = function(text){
    console.warn("confirm() is unavailable in an interactive answer. Build the choice into the interface. " + (text || ""));
    return false;
  };
  window.prompt = function(text){
    console.warn("prompt() is unavailable in an interactive answer. Use a labelled input instead. " + (text || ""));
    return null;
  };

  // The only thing generated code is given: a way to offer the person a next
  // question. It cannot reach the app any other way, and a button press is the
  // only thing that should call it.
  window.Orlon = {
    sendPrompt: function(text){
      if(typeof text !== "string") return;
      var value = text.trim().slice(0, MAX_PROMPT);
      if(!value) return;
      send({type: TYPE_PROMPT, text: value});
    }
  };

  // Height is measured from the content, never reported by generated code, so a
  // document cannot claim a height it does not have and shift the page.
  var last=0, readySent=false;
  function measure(){
    var root=document.getElementById("root");
    if(!root) return;
    var natural=Math.ceil(root.getBoundingClientRect().height);
    var h=natural;
    if(h<MIN_H) h=MIN_H;
    if(h>MAX_H) h=MAX_H;
    // Taller than the cap: the frame scrolls its own content rather than
    // hiding the end of it.
    var clamped=natural>MAX_H;
    if(document.documentElement.getAttribute("data-clamped")!==String(clamped)){
      document.documentElement.setAttribute("data-clamped",String(clamped));
    }
    if(Math.abs(h-last)>1){ last=h; send({type:TYPE_RESIZE,height:h}); }
    // Ready travels with the first measured height, so the host reveals the
    // frame already at its real size instead of at the minimum and then
    // resizing under the person's eyes.
    if(!readySent){ readySent=true; send({type:TYPE_READY}); }
  }

  // The first measurement must wait for layout, or it reports the unstyled
  // height and the frame visibly resizes once styles and fonts land. A frame
  // callback is enough for the stylesheet; fonts get their own signal; the
  // timers are a backstop for a document with no fonts at all, and for a tab
  // whose animation frames are throttled.
  // A filling frame has no wrapper to measure; nothing to observe.
  var rootEl=document.getElementById("root");
  if(rootEl&&typeof ResizeObserver!=="undefined"){
    new ResizeObserver(measure).observe(rootEl);
  }
  if(typeof requestAnimationFrame==="function"){
    requestAnimationFrame(function(){ requestAnimationFrame(measure); });
  }
  window.addEventListener("load",measure);
  if(document.fonts&&document.fonts.ready){
    document.fonts.ready.then(measure).catch(function(){});
  }
  setTimeout(measure,50);
  setTimeout(measure,400);

  try{
${safeJs}
  }catch(e){
    // A generated script that throws must not leave a blank frame: the error
    // is shown in place, inside the sandbox, and the conversation carries on.
    var box=document.getElementById("root");
    if(box){
      var note=document.createElement("p");
      note.setAttribute("role","alert");
      note.style.cssText="margin:0;padding:10px;border:1px solid var(--border);border-radius:8px;color:var(--muted-foreground);font-size:12px";
      note.textContent="This interactive answer couldn't run.";
      box.appendChild(note);
    }
  }

  send({type:TYPE_READY});
  measure();
})();
</script>
</body>
</html>`
}

/**
 * Escapes sequences that would terminate the raw-text element the generated
 * CSS/JS is interpolated into: `</style>` in a stylesheet or `</script>` in a
 * script shears the document and leaves the rest of the bootstrap as text.
 * The backslash form is identical inside CSS strings and JS strings
 * (`<\/script>` parses as `</script>`), so generated code keeps working.
 */
function escapeRawText(value: string, tag: "style" | "script"): string {
  return value
    .replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`)
    .replace(/<!--/g, "<\\!--")
}

/** The body of generated markup, without any head or body tags of its own. */
function extractBody(html: string): string {
  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)
  if (bodyMatch) return bodyMatch[1]
  // A document with its own <head> but no <body>: keep only what follows it.
  const headMatch = /<\/head>/i.exec(html)
  if (headMatch) return html.slice(headMatch.index + headMatch[0].length)
  return html
}

/**
 * Validates one message from the frame.
 *
 * The frame is untrusted, so nothing it sends is used before it matches this.
 * Anything unrecognised, oversized or malformed is dropped rather than
 * surfaced — a broken visualization must never be able to throw inside the
 * conversation.
 */
export function readFrameMessage(
  data: unknown,
  origin: string
): FrameMessage | null {
  // A sandboxed frame has an opaque origin, which arrives as "null".
  if (origin !== "null" && origin !== "") return null
  if (!data || typeof data !== "object") return null
  const message = data as Record<string, unknown>

  if (message.type === FRAME_MESSAGES.ready) {
    return { type: FRAME_MESSAGES.ready }
  }

  if (message.type === FRAME_MESSAGES.resize) {
    const height = Number(message.height)
    if (!Number.isFinite(height)) return null
    return {
      type: FRAME_MESSAGES.resize,
      height: Math.min(
        FRAME_LIMITS.maxHeight,
        Math.max(FRAME_LIMITS.minHeight, Math.round(height))
      ),
    }
  }

  if (message.type === FRAME_MESSAGES.prompt) {
    const text = typeof message.text === "string" ? message.text.trim() : ""
    if (!text) return null
    return {
      type: FRAME_MESSAGES.prompt,
      text: text.slice(0, FRAME_LIMITS.maxPromptChars),
    }
  }

  return null
}

/**
 * The theme's custom properties, read from the live document.
 *
 * The values are read from an element inside the conversation, because that is
 * where the frame sits: the tokens inherit down from the theme class, and a
 * token that is only defined on `<body>` is empty on `<html>`.
 *
 * Two things need care. `--font-sans` is defined as `var(--font-geist-sans)`,
 * which only resolves where next/font put its class, so it reads as empty here;
 * the computed `font-family` of the surrounding answer is used instead, which is
 * the typeface the person is actually reading. And the answer's own type scale
 * is passed through, so an interface is not set two points smaller than the
 * prose above it.
 */
export function readThemeVars(element: HTMLElement | null): string {
  const source =
    element ??
    (typeof document !== "undefined" ? document.body ?? document.documentElement : null)
  if (!source || typeof getComputedStyle !== "function") return ""
  const styles = getComputedStyle(source)

  // Only the tokens a visualization needs. Handing over every custom property
  // would leak values that have nothing to do with drawing.
  const names = [
    "--background",
    "--foreground",
    "--card",
    "--card-foreground",
    "--popover",
    "--popover-foreground",
    "--secondary",
    "--secondary-foreground",
    "--muted",
    "--muted-foreground",
    "--text-subtle",
    "--muted-icon",
    "--composer",
    "--border",
    "--border-floating",
    "--input",
    "--accent",
    "--accent-foreground",
    "--selected",
    "--primary",
    "--primary-foreground",
    "--success",
    "--warning",
    "--destructive",
    "--chart-1",
    "--chart-2",
    "--chart-3",
    "--chart-4",
    "--chart-5",
    "--radius",
    "--ring",
  ]

  const pairs: string[] = []
  for (const name of names) {
    const value = styles.getPropertyValue(name).trim()
    if (value) pairs.push(`${name}:${value}`)
  }

  // The real typeface, and the size the answer is set at.
  const prose = typeof document !== "undefined"
    ? document.querySelector(".orlon-reply-type")
    : null
  const proseStyles = prose ? getComputedStyle(prose) : styles
  const fontFamily = proseStyles.fontFamily.trim()
  if (fontFamily) pairs.push(`--font-sans:${fontFamily}`)
  pairs.push(
    "--font-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace"
  )
  // The app's own motion scale, so an interface eases like the rest of Orlon
  // instead of using a guessed duration.
  for (const [name, value] of [
    ["--ease-standard", "cubic-bezier(0.22, 1, 0.36, 1)"],
    ["--ease-exit", "cubic-bezier(0.4, 0, 1, 1)"],
    ["--duration-touch", "80ms"],
    ["--duration-press", "90ms"],
    ["--duration-hover", "120ms"],
    ["--duration-select", "150ms"],
    ["--duration-page", "160ms"],
    ["--duration-dropdown", "180ms"],
    ["--duration-dialog", "200ms"],
  ]) {
    pairs.push(`${name}:${value}`)
  }
  const fontSize = Number.parseFloat(proseStyles.fontSize)
  if (Number.isFinite(fontSize) && fontSize >= 12 && fontSize <= 22) {
    pairs.push(`--ui-font-size:${fontSize}px`)
  }

  const colorScheme = styles.colorScheme?.trim()
  if (colorScheme && colorScheme !== "normal") {
    pairs.push(`color-scheme:${colorScheme}`)
  }

  return pairs.join(";")
}
