/* ============================================================
   YOUR ART  (put image files in the images/ folder, then type the path here)
   Leave a setting as "" to keep the drawn riso illustration.
   PNG, JPG or WebP all work. Wide images (about 2000 x 1200 px) suit the page banners.
   ============================================================ */
window.ART = {
  everyPage: "",          // shows faintly behind every page, e.g. "images/background.png"
  everyPageStrength: 0.2, // 0 = invisible, 1 = full strength
  home: "",               // replaces the desk drawing on Home, e.g. "images/home.jpg"
  about: "",              // banner at the top of About
  projects: "",           // banner at the top of Projects
  resume: "",             // banner at the top of Resume
  contact: "",            // banner at the top of Contact
  portrait: "images/me.webp" // your photo or self-portrait on About ("" brings back the drawing)
};

/* ============================================================
   YOUR PROJECTS: one object per project.
   ink is blue, pink or yellow;
   art picks the drawn pattern (rings, stripes, dots, waves, blocks, sun).
   img: "images/library.png" uses your own picture instead of the drawn pattern.
   code / demo: paste a link to show that button, or leave "".
   more: a page with the full write-up, e.g. "library.html", shows a "Read more" link.
   ============================================================ */
window.PROJECTS = [
  {title:"Online library system", year:2026, stack:"Java, JavaFX, TCP/IP, Multithreading, Role-based access", ink:"blue", art:"blocks", img:"images/library-card.webp",
   text:"A client-server library app: a multithreaded socket server, a JavaFX client and a plain-text protocol I designed. Members borrow and return; librarians add and remove items, see every loan and assign roles. Checkouts are synchronized so two people can't take the last copy.",
   code:"https://github.com/bopingli/online-library", demo:"", more:"library.html"},
  {title:"FPGA timer", year:2025, stack:"Verilog, RTL design, Xilinx Vivado", ink:"pink", art:"rings", img:"images/basys3-card.webp",
   text:"A multi-mode timer on a Basys3 board. I turned a high-level state machine into a custom datapath and controller, wired up 10 switches, push buttons and four 7-segment displays, and timed it to 10 ms.",
   code:"", demo:"", more:"fpga-timer.html"},
  {title:"Embedded Connect Four", year:2025, stack:"C, Assembly, MSPM0", ink:"yellow", art:"dots", img:"images/connect-four-card.webp",
   text:"Two-player Connect Four on a TI MSPM0, the final lab of ECE 319K, built with Eric Shi. A slide pot aims, buttons drop pieces, sprites draw on an LCD and sounds play through a DAC, all driven by timer interrupts.",
   code:"", demo:"", more:"connect-four.html"},
  {title:"POI-KB knowledge base", year:2026, stack:"RDF, OWL, SPARQL, Knowledge graphs", ink:"blue", art:"waves", img:"",
   text:"Research at UT Austin's Dell Medical School: a knowledge graph for AI and NLP-based education on perioperative injury. I keep the RDF pipelines stable and write OWL/SPARQL benchmarks that check its results.",
   code:"", demo:"", more:"poi-kb.html"},
  {title:"Predicting chess blunders", year:2026, stack:"Python, LightGBM, PyTorch, scikit-learn, Stockfish", ink:"pink", art:"sun", img:"images/chess-card.webp",
   text:"Data Science Lab team project: can a player's clock predict a blunder in online blitz chess? We labelled 694,000 Lichess moves with Stockfish and trained logistic regression, LightGBM and a GRU. Blunders are predictable before the move, but from the position, not the clock.",
   code:"", demo:"", more:"chess.html"},
  {title:"Wi-Fi habit tracker", year:2025, stack:"C++, Particle Argon, Shift registers, Webhooks, Google Apps Script", ink:"yellow", art:"stripes", img:"",
   text:"A desk habit tracker on a Particle Argon. Three buttons, one per habit, light seven RGB LEDs for the week, and each habit owns a colour so a day's mix shows what got done. Data goes over Wi-Fi through a Particle webhook into a Google Sheet.",
   code:"", demo:"", more:"habit-tracker.html"}
];

{
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const INK = {blue:"var(--blue)", pink:"var(--pink)", yellow:"var(--yellow)"};
  const SECOND = {blue:"var(--pink)", pink:"var(--blue)", yellow:"var(--pink)"};

  /* one-ink riso artwork, seeded so each project always gets the same picture */
  function art(p, i){
    if (p.img) return `<img class="art" src="${esc(p.img)}" alt="" style="object-fit:cover;object-position:0 0">`;
    let s = 1234 + i * 7919;
    const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    const ink = INK[p.ink] || INK.blue, two = SECOND[p.ink] || SECOND.blue;
    const bg = `color-mix(in srgb,${ink} 16%,var(--paper))`;
    let g = "";
    if (p.art === "rings"){
      const cx = 140 + r()*120, cy = 120 + r()*60;
      for (let k = 12; k > 0; k--) g += `<circle cx="${cx}" cy="${cy}" r="${k*19}" style="fill:none;stroke:${ink};stroke-width:7"/>`;
      g += `<circle cx="${cx+18}" cy="${cy-12}" r="46" style="fill:${two};opacity:.75"/>`;
    } else if (p.art === "stripes"){
      g += `<clipPath id="c${i}"><circle cx="210" cy="150" r="118"/></clipPath><g clip-path="url(#c${i})">`;
      for (let x = -300; x < 500; x += 18 + r()*16) g += `<rect x="${x}" y="-60" width="${6+r()*12}" height="460" transform="rotate(32 200 150)" style="fill:${ink}"/>`;
      g += `</g><rect x="40" y="200" width="110" height="60" rx="4" style="fill:${two};opacity:.8"/>`;
    } else if (p.art === "dots"){
      const fx = 120 + r()*160, fy = 90 + r()*120;
      for (let y = 12; y < 300; y += 20) for (let x = 12; x < 400; x += 20){
        const d = Math.hypot(x-fx, y-fy), rad = Math.max(.8, 9 - d/26);
        g += `<circle cx="${x}" cy="${y}" r="${rad.toFixed(1)}" style="fill:${ink}"/>`;
      }
      g += `<circle cx="${fx+70}" cy="${fy+40}" r="22" style="fill:${two};opacity:.8"/>`;
    } else if (p.art === "waves"){
      for (let k = 0; k < 11; k++){
        const y0 = 40 + k*24, a = 8 + r()*14, f = .015 + r()*.01;
        let d = `M0 ${y0}`;
        for (let x = 0; x <= 400; x += 10) d += ` L${x} ${(y0 + Math.sin(x*f + k) * a).toFixed(1)}`;
        g += `<path d="${d}" style="fill:none;stroke:${ink};stroke-width:6;stroke-linecap:round"/>`;
      }
      g += `<circle cx="310" cy="70" r="34" style="fill:${two};opacity:.8"/>`;
    } else if (p.art === "blocks"){
      for (let k = 0; k < 14; k++){
        const w = 40 + r()*120, h = 30 + r()*90;
        g += `<rect x="${(r()*(400-w)).toFixed(0)}" y="${(r()*(300-h)).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" style="fill:${ink};opacity:${(.35+r()*.55).toFixed(2)}"/>`;
      }
      g += `<rect x="150" y="110" width="90" height="90" style="fill:${two};opacity:.7"/>`;
    } else {
      for (let k = 0; k < 18; k++){
        const a = Math.PI + k * Math.PI / 17;
        g += `<line x1="200" y1="250" x2="${200 + Math.cos(a)*190}" y2="${250 + Math.sin(a)*190}" style="stroke:${ink};stroke-width:5"/>`;
      }
      g += `<circle cx="200" cy="250" r="92" style="fill:${ink}"/><rect x="0" y="250" width="400" height="50" style="fill:${two};opacity:.8"/>`;
    }
    return `<svg class="art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" style="fill:${bg}"/>${g}</svg>`;
  }

  window.projectCard = (p, i) => `<article class="card${p.more ? " linked" : ""}">${art(p, i)}<div class="body">
    <h3>${p.more ? `<a class="stretch" href="${esc(p.more)}">${esc(p.title)}</a>` : esc(p.title)} <span class="yr">${esc(p.year)}</span></h3>
    <p>${esc(p.text)}</p>
    <ul class="chips">${esc(p.stack).split(", ").map(t => `<li>${t}</li>`).join("")}</ul>
    ${p.code || p.demo || p.more ? `<div class="links">${p.more ? `<a href="${esc(p.more)}">Read more</a>` : ""}${p.code ? `<a href="${esc(p.code)}">Code</a>` : ""}${p.demo ? `<a href="${esc(p.demo)}">Live demo</a>` : ""}</div>` : ""}
  </div></article>`;

  /* article pages: <div class="art-frame" data-project="Title"> gets that project's picture */
  document.querySelectorAll(".art-frame").forEach(el => {
    const i = PROJECTS.findIndex(p => p.title === el.dataset.project);
    if (i >= 0) el.innerHTML = art(PROJECTS[i], i);
  });

  /* logo button: cycles the colour schemes defined in site.css and remembers the choice across pages */
  const SCHEMES = [["classic", "Blue and yellow"], ["marine", "Teal and sunflower"], ["forest", "Green and orange"], ["scarlet", "Red and aqua"]];
  const inkBtn = document.getElementById("ink-btn");
  if (inkBtn){
    const now = () => Math.max(0, SCHEMES.findIndex(s => s[0] === (document.documentElement.dataset.ink || "classic")));
    const label = () => { inkBtn.title = `Colours: ${SCHEMES[now()][1]} (click to change)`; };
    label();
    inkBtn.addEventListener("click", () => {
      const next = SCHEMES[(now() + 1) % SCHEMES.length][0];
      if (next === "classic") delete document.documentElement.dataset.ink; else document.documentElement.dataset.ink = next;
      try { localStorage.setItem("ink", next === "classic" ? "" : next); } catch (e) {}
      inkBtn.classList.remove("spin"); void inkBtn.offsetWidth; inkBtn.classList.add("spin");
      label();
    });
  }

  /* applies the ART settings above to whichever page is open */
  const A = window.ART, page = document.body.dataset.page, url = f => `url("${encodeURI(f)}")`;
  if (A.everyPage){
    document.body.style.setProperty("--art-page", url(A.everyPage));
    document.body.style.setProperty("--art-page-o", A.everyPageStrength);
    document.body.classList.add("has-page-art");
  }
  const slot = document.querySelector(".art-slot");
  if (slot && A[page]){ slot.style.backgroundImage = url(A[page]); slot.classList.add("has-art"); }
  const pf = document.querySelector(".portrait");
  if (pf && A.portrait){
    const im = new Image(); im.src = A.portrait; im.alt = "Photo of Boping Li";
    pf.replaceChildren(im); pf.removeAttribute("aria-hidden");
  }
}
