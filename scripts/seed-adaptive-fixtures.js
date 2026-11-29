// Dev tool: seeds a conversation of Adaptive UI fixtures, so the renderer can
// be checked without waiting on a model. Not shipped.
//
// Use it from the browser console on any Orlon page:
//   1. open Orlon (the app must have run once, so its database exists)
//   2. paste this whole file into the console and press Enter
//   3. open /c/adaptive-fixtures
//
// Each fixture is a real generated interface: one that works, one with sliders,
// one that draws, one that fails on purpose. If any of them renders badly, the
// renderer is at fault rather than the model.
(() => {
  const DB = "zola-db";
  const CHAT_ID = "adaptive-fixtures";
  const now = new Date().toISOString();

  const block = (spec) =>
    [
      "Here is what that looks like.",
      "",
      "```adaptive-ui",
      JSON.stringify(spec),
      "```",
    ].join("\n");

  const fixtures = [
    {
      title: "Bill splitter",
      hint: "Change the total, the tip and the group size",
      html:
        '<div class="card"><h2>Bill splitter</h2>' +
        '<p class="muted">Split evenly, tip included.</p>' +
        '<label for="t">Total</label><input id="t" type="number" value="80" min="0">' +
        '<label for="p">Tip %</label><input id="p" type="number" value="15" min="0" max="50">' +
        '<label for="n">People</label><input id="n" type="number" value="4" min="1" max="20">' +
        '<p class="value">Each pays <output id="o"></output></p>' +
        '<button class="primary" id="ask">Make it cheaper</button></div>',
      css: "",
      js:
        'var t=document.getElementById("t"),p=document.getElementById("p"),' +
        'n=document.getElementById("n"),o=document.getElementById("o");' +
        "function run(){var total=Number(t.value||0)*(1+Number(p.value||0)/100);" +
        'o.textContent="$"+(total/Math.max(1,Number(n.value||1))).toFixed(2)}' +
        "[t,p,n].forEach(function(e){e.addEventListener('input',run)});run();" +
        'document.getElementById("ask").onclick=function(){' +
        'window.Orlon.sendPrompt("Make it cheaper")};',
    },
    {
      title: "Mortgage explorer",
      hint: "Drag the rate and term to see the payment change",
      html:
        '<div class="card"><h2>Mortgage</h2>' +
        '<label for="a">Amount</label><input id="a" type="range" min="50000" max="800000" step="10000" value="300000">' +
        '<label for="r">Rate %</label><input id="r" type="range" min="1" max="10" step="0.1" value="4.5">' +
        '<label for="y">Years</label><input id="y" type="range" min="5" max="40" step="1" value="25">' +
        '<p class="value">Monthly <output id="o"></output></p>' +
        '<table><thead><tr><th>Year</th><th>Balance</th></tr></thead><tbody id="tb"></tbody></table></div>',
      css: "",
      js:
        'var a=document.getElementById("a"),r=document.getElementById("r"),' +
        'y=document.getElementById("y"),o=document.getElementById("o"),' +
        'tb=document.getElementById("tb");' +
        "function run(){var P=+a.value,i=+r.value/100/12,n=+y.value*12;" +
        'var m=P*i*Math.pow(1+i,n)/(Math.pow(1+i,n)-1);o.textContent="$"+m.toFixed(0);' +
        'var bal=P,rows="";for(var k=1;k<=Math.min(3,+y.value);k++){' +
        "for(var j=0;j<12;j++){bal-=(m-bal*i)}" +
        'rows+="<tr><td>"+k+"</td><td>$"+Math.round(bal).toLocaleString()+"</td></tr>"}' +
        "tb.innerHTML=rows}" +
        "[a,r,y].forEach(function(e){e.addEventListener('input',run)});run();",
    },
    {
      title: "Sine wave",
      hint: "Adjust the frequency and amplitude",
      html:
        '<div class="card"><h2>Sine wave</h2>' +
        '<svg id="chart" viewBox="0 0 320 120" style="width:100%;height:120px"></svg>' +
        '<label for="f">Frequency</label><input id="f" type="range" min="1" max="10" step="0.1" value="2">' +
        '<label for="amp">Amplitude</label><input id="amp" type="range" min="5" max="50" step="1" value="40">' +
        '<p class="muted">Updates as you move the sliders.</p></div>',
      css:
        "#chart{background:var(--card);border:1px solid var(--border);border-radius:8px}",
      js:
        'var f=document.getElementById("f"),amp=document.getElementById("amp"),' +
        'c=document.getElementById("chart");' +
        "function run(){var pts=[];for(var x=0;x<=320;x++){" +
        "var y=60+Math.sin(x/320*Math.PI*2*+f.value)*+amp.value;" +
        'pts.push(x.toFixed(1)+","+y.toFixed(1))}' +
        "c.innerHTML='<polyline fill=\"none\" stroke=\"var(--chart-1)\" " +
        'stroke-width="2" points="\'+pts.join(" ")+\'"/>\'}' +
        "[f,amp].forEach(function(e){e.addEventListener('input',run)});run();",
    },
    {
      title: "Broken on purpose",
      hint: "A script that throws must not break the conversation",
      html:
        '<div class="card"><h2>Broken</h2><p>This block throws immediately.</p></div>',
      css: "",
      js: 'throw new Error("intentional failure")',
    },
  ];

  const messages = [
    { id: "fx-u0", role: "user", content: "Show me some interactive answers", createdAt: now },
  ];
  fixtures.forEach((spec, i) => {
    messages.push({
      id: "fx-a" + i,
      role: "assistant",
      content: block(spec),
      createdAt: new Date(Date.now() + (i + 1) * 1000).toISOString(),
    });
    messages.push({
      id: "fx-u" + (i + 1),
      role: "user",
      content: "next",
      createdAt: new Date(Date.now() + (i + 1) * 1000 + 500).toISOString(),
    });
  });

  // The database is created by the app on first run. Never create it here: a
  // seeder that opens a missing database creates it at version 1 with no
  // stores, and the app's own upgrade path then refuses to open it. If it is
  // missing, the page has not finished starting up.
  const open = () =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open(DB);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

  open()
    .then((db) => {
      if (
        !db.objectStoreNames.contains("chats") ||
        !db.objectStoreNames.contains("messages")
      ) {
        db.close();
        throw new Error(
          "Orlon's database is not ready. Reload the page, wait for it to load, then run this again."
        );
      }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["chats", "messages"], "readwrite");
        tx.objectStore("chats").put(
          {
            id: CHAT_ID,
            title: "Adaptive UI fixtures",
            createdAt: now,
            updatedAt: now,
            userId: "local",
          },
          CHAT_ID
        );
        tx.objectStore("messages").put({ id: CHAT_ID, messages }, CHAT_ID);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    })
    .then(() => {
      console.log(
        "%cSeeded " + fixtures.length + " fixtures. Open /c/adaptive-fixtures",
        "color:#7fd39a;font-weight:bold"
      );
    })
    .catch((error) => console.error("Seed failed:", error));
})();
