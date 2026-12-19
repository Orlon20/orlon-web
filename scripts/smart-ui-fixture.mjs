// A chat that shows every Smart UI piece with realistic content, for visual
// review in the browser. Prints a script to paste into the page's console (or
// to run through browser tooling): it writes one local chat to IndexedDB and
// prints its address. Nothing is sent to a model.
//
//   node scripts/smart-ui-fixture.mjs > /tmp/fixture.js
const ui = (spec) => "```orlon-ui\n" + JSON.stringify({ v: 1, ...spec }) + "\n```"

const pieces = [
  ["Comparison", ui({ type: "compare", title: "iPhone 17 vs Pixel 10", options: [
    { name: "iPhone 17", summary: "Best for long software support and resale", pros: ["7 years of updates", "Strong video"], cons: ["Slower charging"] },
    { name: "Pixel 10", summary: "Best camera for the price", pros: ["Excellent stills", "Cheaper"], cons: ["Weaker resale"] },
  ], rows: [
    { label: "Price", unit: "$", better: "low", values: [799, 699] },
    { label: "Battery", unit: "mAh", better: "high", values: [3900, 4700] },
    { label: "Weight", unit: "g", better: "low", values: [177, 204] },
  ], pick: "Pixel 10" })],
  ["Chart", ui({ type: "chart", title: "Monthly savings", kind: "line", provenance: "example", labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], series: [{ name: "Saved", values: [120, 180, 150, 240, 260, 310] }, { name: "Goal", values: [200, 200, 200, 200, 200, 200] }], unit: "$" })],
  ["Bar chart", ui({ type: "chart", title: "Study hours by subject", kind: "bar", provenance: "user", labels: ["Math", "Biology", "History", "English"], series: [{ name: "Hours", values: [6, 4.5, 3, 2] }], unit: "h" })],
  ["Calculator", ui({ type: "calculator", title: "Monthly budget", note: "Change any value", inputs: [
    { id: "rent", label: "Rent", value: 950, min: 0, max: 4000, step: 25, prefix: "$" },
    { id: "food", label: "Food", value: 320, min: 0, max: 1500, step: 10, prefix: "$" },
    { id: "plan", label: "Phone plan", options: [{ label: "Basic", value: 25 }, { label: "Unlimited", value: 60 }], value: 25 },
  ], outputs: [{ label: "Total per month", formula: "rent+food+plan", prefix: "$", decimals: 0 }, { label: "Per year", formula: "(rent+food+plan)*12", prefix: "$", decimals: 0 }] })],
  ["Stats", ui({ type: "stats", title: "Photosynthesis at a glance", items: [
    { label: "Light reactions", value: "Thylakoid", detail: "Make ATP and NADPH" },
    { label: "Calvin cycle", value: "Stroma", detail: "Fixes CO₂ into sugar" },
    { label: "O₂ released", value: "6 per glucose", detail: "From splitting water" },
  ] })],
  ["Steps", ui({ type: "steps", title: "Study plan for Friday's test", items: [
    { title: "Review the light reactions", detail: "20 minutes with your notes" },
    { title: "Draw the Calvin cycle from memory", detail: "Check it against the textbook" },
    { title: "Do 10 practice questions", detail: "Mark the ones you miss" },
  ] })],
  ["Flow", ui({ type: "flow", title: "How a vaccine trains immunity", steps: [
    { title: "Antigen enters", detail: "A harmless piece of the pathogen" },
    [{ title: "B cells", detail: "Make antibodies" }, { title: "T cells", detail: "Kill infected cells" }],
    { title: "Memory cells", detail: "Respond fast next time" },
  ] })],
  ["Timeline", ui({ type: "timeline", title: "Road to World War I", events: [
    { when: "1882", title: "Triple Alliance", detail: "Germany, Austria-Hungary, Italy" },
    { when: "1907", title: "Triple Entente", detail: "Britain, France, Russia" },
    { when: "28 Jun 1914", title: "Archduke assassinated", detail: "Sarajevo" },
    { when: "28 Jul 1914", title: "War declared", detail: "Austria-Hungary on Serbia" },
  ] })],
  ["Quiz", ui({ type: "quiz", title: "Quick check", question: "Where does the Calvin cycle happen?", options: ["Thylakoid membrane", "Stroma", "Mitochondria", "Nucleus"], answer: 1, explain: "The Calvin cycle runs in the stroma, using ATP and NADPH from the light reactions." })],
  ["Choices", ui({ type: "choices", title: "", question: "What will you mostly use the laptop for?", options: ["Schoolwork and browsing", "Gaming", "Video editing", "Programming"], multi: false })],
  ["Callout", ui({ type: "callout", title: "Exam tip", tone: "tip", body: "Examiners reward the equation written with balanced numbers.", detail: "6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂" })],
  ["Accordion", ui({ type: "accordion", title: "Common questions", items: [
    { title: "Why are leaves green?", detail: "Chlorophyll reflects green light and absorbs red and blue." },
    { title: "Do plants respire at night?", detail: "Yes, all the time; photosynthesis only runs in light." },
  ] })],
  ["Palette", ui({ type: "palette", title: "Calm study theme", colors: [
    { name: "Ink", hex: "#1F2937", role: "Text" }, { name: "Sage", hex: "#7C9A7E", role: "Accent" }, { name: "Paper", hex: "#F6F3EC", role: "Background" }, { name: "Clay", hex: "#C2734E", role: "Highlight" },
  ] })],
  ["Draft", ui({ type: "draft", title: "Email to your teacher", kind: "email", subject: "Extension request for the history essay", body: "Hi Ms Patel,\n\nCould I have until Monday for the WW1 essay? I've finished the research and the outline, but I was ill on Wednesday and Thursday.\n\nThank you,\nSam" })],
  ["Picks", ui({ type: "picks", title: "Note-taking apps", items: [
    { name: "Notion", subtitle: "Notes and planning", description: "Free for students; good for organising classes.", price: "Free", url: "https://www.notion.so" },
    { name: "Obsidian", subtitle: "Local notes", description: "Fast, works offline, links ideas together.", price: "Free", url: "https://obsidian.md" },
  ] })],
  ["Quote", ui({ type: "quote", title: "", kind: "stock", symbol: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", currency: "USD", price: 231.4, change: 2.15, changePct: 0.94, changeLabel: "Today", asOf: "Dec 1, 4:00 PM ET", logo: null, stats: [["Open", "229.80"], ["High", "232.10"], ["Low", "229.10"], ["Volume", "41.2M"]], spark: [226, 227.5, 228.2, 227.9, 229.4, 230.8, 231.4], sparkLabel: "5 days" })],
  // Pieces the WEB worker writes, which the app could not show before.
  ["Product cards (items)", ui({ type: "items", kind: "product", items: [
    { name: "Apple MacBook Air 13 M4", label: "Best overall", subtitle: "16 GB / 256 GB", facts: ["18-hour battery", "1.24 kg"], price: "$999" },
    { name: "ASUS Zenbook 14 OLED", label: "Best value", subtitle: "Ryzen 7, 16 GB / 512 GB", facts: ["OLED display", "1.2 kg"], price: "$799" },
    { name: "Lenovo IdeaPad Slim 5", label: "Best budget", subtitle: "16 GB / 512 GB", facts: ["Good keyboard"], price: "$599" },
  ] })],
  ["Photos (images)", ui({ type: "images", query: "red panda", title: "Red pandas", count: 3 })],
  ["Recipe", ui({ type: "recipe", title: "Weeknight pasta", servings: 2, ingredients: [
    { amount: 200, unit: "g", item: "spaghetti" }, { amount: 2, unit: "", item: "garlic cloves, sliced" }, { amount: 3, unit: "tbsp", item: "olive oil" }, { amount: 0.5, unit: "tsp", item: "chilli flakes" }, { amount: 30, unit: "g", item: "parmesan" },
  ], steps: ["Boil the pasta in salted water.", "Warm the oil with garlic and chilli until golden.", "Toss the pasta with the oil and a splash of pasta water.", "Finish with parmesan."] })],
  ["Timer", ui({ type: "timer", mode: "countdown", seconds: 1500, title: "Focus session" })],
  ["Savings", ui({ type: "savings", currency: "USD", period: "month", rows: [
    { current: "Spotify Premium", currentPrice: 11.99, alternative: "Spotify Student", alternativePrice: 5.99 },
    { current: "Netflix Standard", currentPrice: 17.99, alternative: "Netflix with ads", alternativePrice: 7.99 },
  ], note: "Prices as of the sources above" })],
  ["Ranking", ui({ type: "rank", question: "Best language to learn first", goals: [
    { name: "Web apps", rows: [{ name: "JavaScript", score: 94, note: "Runs everywhere" }, { name: "Python", score: 78, note: "Great back end" }, { name: "Go", score: 61, note: "" }] },
    { name: "Data science", rows: [{ name: "Python", score: 97, note: "Default choice" }, { name: "R", score: 74, note: "Statistics" }] },
  ], scoreLabel: "Fit" })],
  ["Map", ui({ type: "map", near: "Los Angeles", points: [{ label: "Griffith Observatory" }, { label: "Santa Monica Pier" }, { label: "The Getty" }] })],
  ["Dashboard", ui({ type: "dashboard", metrics: [{ name: "Screen time", unit: "h", prefix: "", periods: [
    { name: "7D", labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], values: [3.2, 2.8, 4.1, 3.5, 2.9, 5.2, 4.4] },
    { name: "4W", labels: ["W1", "W2", "W3", "W4"], values: [24, 26.5, 22, 26.1] },
  ] }] })],
  ["Follow-ups", ui({ type: "followups", options: ["Make a revision sheet", "Quiz me on the Calvin cycle", "Explain it like I'm 12"] })],
]

const content = pieces.map(([name, block]) => `### ${name}\n\nA sentence before the piece, as an answer would have.\n\n${block}`).join("\n\n")
const chatId = "5a7a11e0-0000-4000-8000-00000000f1c5"
const now = new Date().toISOString()
const script = `(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open("zola-db"); r.onsuccess = () => res(r.result); r.onerror = rej });
  const put = (store, value) => new Promise((res, rej) => { const tx = db.transaction(store, "readwrite"); tx.objectStore(store).put(value, value.id); tx.oncomplete = res; tx.onerror = rej });
  await put("chats", ${JSON.stringify({ id: chatId, title: "Smart UI review", created_at: now, updated_at: now, model: "martllm:z-ai/glm-5.3-flash", user_id: "guest", public: true, project_id: null, pinned: false, pinned_at: null })});
  await put("messages", { id: ${JSON.stringify(chatId)}, messages: [
    { id: "fx-user", role: "user", content: "Show me every Smart UI piece", createdAt: new Date(Date.now() - 1000) },
    { id: "fx-assistant", role: "assistant", content: ${JSON.stringify(content)}, createdAt: new Date() },
  ] });
  return "/c/${chatId}";
})()`
console.log(script)
