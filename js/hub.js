const LEDGER_KEY = "fr-ledger-v1";

const VERSES = [
  { ref: "Proverbios 21:5", text: "Los planes bien pensados y el arduo trabajo llevan a la prosperidad, pero los atajos tomados a la carrera conducen a la pobreza." },
  { ref: "Proverbios 21:20", text: "Los sabios tienen riquezas y lujos, pero los necios gastan todo lo que consiguen." },
  { ref: "Proverbios 13:11", text: "La riqueza lograda de la noche a la mañana pronto desaparece; pero la que es fruto del arduo trabajo aumenta con el tiempo." },
  { ref: "Lucas 14:28", text: "Sin embargo, no comiences sin calcular el costo. Pues, ¿quién comenzaría a construir un edificio sin primero calcular el costo para ver si hay suficiente dinero para terminarlo?" },
  { ref: "Proverbios 15:16", text: "Más vale tener poco, con el temor del Señor, que tener grandes tesoros y vivir llenos de angustia." },
  { ref: "Proverbios 10:4", text: "Los perezosos pronto se empobrecen; los que se esfuerzan en su trabajo se hacen ricos." },
  { ref: "Proverbios 10:22", text: "La bendición del Señor enriquece a una persona y él no añade ninguna tristeza." },
  { ref: "Hebreos 13:5", text: "No amen el dinero; estén contentos con lo que tienen, pues Dios ha dicho: «Nunca te fallaré. Jamás te abandonaré»." },
  { ref: "Proverbios 3:9", text: "Honra al Señor con tus riquezas y con lo mejor de todo lo que produces." },
  { ref: "Proverbios 22:7", text: "Así como el rico gobierna al pobre, el que pide prestado es sirviente del que presta." },
  { ref: "Proverbios 27:23", text: "Mantente al tanto del estado de tus rebaños y entrégate de lleno al cuidado de tus ganados," },
  { ref: "Mateo 6:21", text: "Donde esté tu tesoro, allí estarán también los deseos de tu corazón." },
  { ref: "1 Timoteo 6:6", text: "Ahora bien, la verdadera sumisión a Dios es una gran riqueza en sí misma cuando uno está contento con lo que tiene." },
  { ref: "1 Timoteo 6:8", text: "Así que, si tenemos suficiente alimento y ropa, estemos contentos." },
  { ref: "Proverbios 6:6-8", text: "Tú, holgazán, aprende una lección de las hormigas. ¡Aprende de lo que hacen y hazte sabio! A pesar de que no tienen príncipe ni gobernador ni líder que las haga trabajar, se esfuerzan todo el verano, juntando alimento para el invierno." },
  { ref: "Proverbios 15:6", text: "En la casa del justo hay tesoros, pero las ganancias del perverso le acarrean dificultades." },
  { ref: "Proverbios 21:17", text: "Los que aman el placer se vuelven pobres; los que aman el vino y el lujo nunca llegarán a ser ricos." },
  { ref: "Proverbios 13:22", text: "La gente buena deja una herencia a sus nietos, pero la riqueza de los pecadores pasa a manos de los justos." },
  { ref: "Mateo 6:24", text: "Nadie puede servir a dos amos. Pues odiará a uno y amará al otro; será leal a uno y despreciará al otro. No se puede servir a Dios y estar esclavizado al dinero." },
  { ref: "Proverbios 22:1", text: "Elige una buena reputación sobre las muchas riquezas; ser tenido en gran estima es mejor que la plata o el oro." },
  { ref: "Proverbios 10:5", text: "El joven sabio cosecha en el verano, pero el que se duerme durante la siega es una vergüenza." },
  { ref: "1 Timoteo 6:10", text: "Pues el amor al dinero es la raíz de toda clase de mal; y algunas personas, en su intenso deseo por el dinero, se han desviado de la fe verdadera y se han causado muchas heridas dolorosas." },
  { ref: "Proverbios 21:26", text: "Hay quienes se la pasan codiciando todo el tiempo, ¡pero a los justos les encanta dar!" },
  { ref: "Mateo 6:33", text: "Busquen el reino de Dios por encima de todo lo demás y lleven una vida justa, y él les dará todo lo que necesiten." },
  { ref: "Proverbios 11:24", text: "Da con generosidad y serás más rico; sé tacaño y lo perderás todo." },
  { ref: "Proverbios 28:20", text: "La persona digna de confianza obtendrá gran recompensa, pero el que quiera enriquecerse de la noche a la mañana se meterá en problemas." },
  { ref: "Eclesiastés 5:10", text: "Los que aman el dinero nunca tendrán suficiente. ¡Qué absurdo es pensar que las riquezas traen verdadera felicidad!" },
  { ref: "Lucas 16:10", text: "Si son fieles en las cosas pequeñas, serán fieles en las grandes; pero si son deshonestos en las cosas pequeñas, no actuarán con honradez en las responsabilidades más grandes." },
  { ref: "Proverbios 24:27", text: "Antes de construir tu casa, haz tus planes y prepara los campos." },
  { ref: "Deuteronomio 8:18", text: "Acuérdate del Señor tu Dios. Él es quien te da las fuerzas para obtener riquezas, a fin de cumplir el pacto que les confirmó a tus antepasados mediante un juramento." },
  { ref: "Proverbios 13:4", text: "Los perezosos ambicionan mucho y obtienen poco, pero los que trabajan con esmero prosperarán." }
];

function dayNumber(date) {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((today - start) / 86400000);
}

function paintVerse() {
  const verse = VERSES[dayNumber(new Date()) % VERSES.length];
  const text = document.getElementById("verseText");
  const ref = document.getElementById("verseRef");
  if (!text || !ref) return;
  text.textContent = verse.text;
  ref.textContent = `${verse.ref} · NTV`;
  if (typeof fitCover === "function") fitCover();
}

function scheduleVerseRefresh() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
  setTimeout(() => {
    paintVerse();
    scheduleVerseRefresh();
  }, Math.max(1000, next.getTime() - now.getTime()));
}

paintVerse();
scheduleVerseRefresh();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) paintVerse();
});

function money(amount, currency) {
  const formatted = new Intl.NumberFormat("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);
  return `${currency === "USD" ? "US$" : "RD$"} ${formatted}`;
}

function paintPulse() {
  const node = document.getElementById("pulse");
  let ledger = null;
  try { ledger = JSON.parse(localStorage.getItem(LEDGER_KEY) || "null"); } catch { ledger = null; }
  if (!ledger?.meta) {
    node.innerHTML = "<p>Abran el menú y entren a Control de Gastos.</p>";
    return;
  }
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const expenses = (ledger.expenses || []).filter((item) => !item.deleted && String(item.date || "").startsWith(month));
  const incomes = (ledger.incomes || []).filter((item) => !item.deleted && String(item.date || "").startsWith(month));
  const spent = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const earned = incomes.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const monthName = new Intl.DateTimeFormat("es-DO", { month: "long" }).format(new Date());
  const currency = ledger.meta.currency;
  node.innerHTML = `
    <div class="month-card">
      <p>${monthName}</p>
      <div><span>Disponible</span><strong>${money(earned - spent, currency)}</strong></div>
      <div><span>Gastado</span><strong>${money(spent, currency)}</strong></div>
    </div>
  `;
}

function fitCover() {
  const stage = document.querySelector(".stage");
  const hero = document.querySelector(".hero");
  if (!stage || !hero) return;
  hero.style.transform = "none";
  const style = getComputedStyle(stage);
  const available = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const needed = hero.getBoundingClientRect().height;
  if (needed > available + 1 && available > 0) {
    hero.style.transform = `scale(${Math.max(0.7, available / needed)})`;
  }
}

paintPulse();
fitCover();
window.addEventListener("storage", () => { paintPulse(); fitCover(); });
window.addEventListener("focus", () => { paintPulse(); fitCover(); });
window.addEventListener("fr-ledger", () => { paintPulse(); fitCover(); });
window.addEventListener("resize", fitCover);
if (document.fonts?.ready) document.fonts.ready.then(fitCover);

if (location.hostname.endsWith("github.io") && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
