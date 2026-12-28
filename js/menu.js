const CART = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.3"></circle><circle cx="17" cy="20" r="1.3"></circle><path d="M3 4h2.2l2.1 10.2h10.4L20 7.2H7.1"></path></svg>`;

const PORTALS = [
  {
    href: "index.html",
    mark: "Inicio",
    title: "Portal",
    detail: "La pantalla de inicio de la Familia Rodríguez Chávez.",
    action: "Volver al inicio →"
  },
  {
    href: "gastos.html",
    mark: "$",
    title: "Control de Gastos",
    detail: "Ingresos a mano, facturas con la cámara y el mes en vivo en los dos teléfonos.",
    action: "Entrar a la libreta →"
  },
  {
    href: "lista.html",
    mark: CART,
    title: "Crear lista del supermercado",
    detail: "Anoten lo que hay que comprar y marquen lo que ya está en el carrito. Se ve en vivo.",
    action: "Abrir la lista →"
  },
  {
    href: "comparacion.html",
    mark: "SM",
    title: "Comparacion SM",
    detail: "Precios de supermercados del Distrito Nacional. Se actualiza cada semana.",
    action: "Ver la comparación →"
  },
  {
    href: "biblia.html",
    mark: "Biblia",
    title: "Consultar Versiones Biblicas",
    detail: "Consulta un libro, un versículo o un capítulo en las versiones de Bible Gateway.",
    action: "Consultar la Biblia →"
  },
  {
    href: "metas.html",
    mark: "Metas",
    title: "Planificación de metas anual",
    detail: "Metas y tareas de Sonia y de Luis, con fecha, responsable y estatus.",
    action: "Abrir las metas →"
  },
  {
    href: "vuelos.html",
    mark: "Vuelos",
    title: "Plan de Vuelos",
    detail: "Busca origen, destino, fecha y pasajeros, y elige un vuelo Nimbo.",
    action: "Buscar vuelos →"
  }
];

function pageName() {
  const file = location.pathname.split("/").pop() || "index.html";
  return file === "" ? "index.html" : file;
}

function mountMenu() {
  if (document.getElementById("drawer")) return;
  const here = pageName();
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  scrim.id = "scrim";
  const drawer = document.createElement("aside");
  drawer.className = "drawer";
  drawer.id = "drawer";
  drawer.setAttribute("aria-label", "Portales");
  drawer.setAttribute("aria-hidden", "true");
  drawer.innerHTML = `
    <div class="drawer-head">
      <p>Portales</p>
      <button type="button" id="closeMenu" aria-label="Cerrar">×</button>
    </div>
    ${PORTALS.map((portal) => `
      <a class="portal${portal.href === here ? " is-here" : ""}" href="${portal.href}">
        <span class="portal-mark${portal.mark === "Inicio" || portal.mark === "Biblia" || portal.mark === "Metas" || portal.mark === "Vuelos" ? " is-word" : ""}" aria-hidden="true">${portal.mark}</span>
        <span>
          <strong>${portal.title}</strong>
          <small>${portal.detail}</small>
          <em>${portal.action}</em>
        </span>
      </a>
    `).join("")}
  `;
  document.body.append(scrim, drawer);
}

function setMenu(open) {
  const button = document.getElementById("menuBtn");
  const drawer = document.getElementById("drawer");
  document.body.classList.toggle("menu-open", open);
  if (button) button.setAttribute("aria-expanded", open ? "true" : "false");
  if (drawer) drawer.setAttribute("aria-hidden", open ? "false" : "true");
  if (open) document.getElementById("closeMenu")?.focus();
}

function buttonMarkup() {
  const labeled = Boolean(document.querySelector(".menu-label")) || location.pathname.endsWith("/") || pageName() === "index.html";
  return `
    <span aria-hidden="true"><i></i><i></i><i></i></span>
    ${labeled ? `<span class="menu-label">Portales</span>` : ""}
  `;
}

function placeButton() {
  let button = document.getElementById("menuBtn");
  if (!button) {
    button = document.createElement("button");
    button.className = "menu-btn";
    button.id = "menuBtn";
    button.type = "button";
    button.setAttribute("aria-label", "Abrir menú");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "drawer");
    button.innerHTML = buttonMarkup();
  }
  const slot = document.querySelector("[data-menu-slot]");
  if (slot && button.parentElement !== slot) slot.prepend(button);
  else if (!button.parentElement) document.body.prepend(button);
}

mountMenu();
placeButton();

const app = document.getElementById("app");
if (app) new MutationObserver(placeButton).observe(app, { childList: true });

document.addEventListener("click", (event) => {
  if (event.target.closest("#menuBtn")) setMenu(true);
  if (event.target.closest("#scrim") || event.target.closest("#closeMenu")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setMenu(false);
});
