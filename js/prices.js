export const SURVEY = {
  date: "24 de diciembre de 2026",
  place: "Santo Domingo, Distrito Nacional",
  note: "Se actualiza cada semana. Precios de las tiendas en línea de cada cadena, en pesos dominicanos. Pueden cambiar en la sucursal."
};

export const STORES = [
  { id: "sirena", name: "La Sirena", source: "sirena.do, consultado el 24 de diciembre de 2026" },
  { id: "nacional", name: "Nacional", source: "supermercadosnacional.com, consultado el 24 de diciembre de 2026" },
  { id: "jumbo", name: "Jumbo", source: "jumbo.com.do, consultado el 24 de diciembre de 2026" },
  { id: "ole", name: "Olé", source: "ecommerce.hiperole.com.do, consultado el 24 de diciembre de 2026" },
  { id: "plazalama", name: "Plaza Lama", source: "plazalama.com.do, consultado el 24 de diciembre de 2026" },
  { id: "bravo", name: "Bravo", source: "Tabla pública de SupermercadosRD, precios del 23 y 24 de diciembre de 2026" }
];

export const BASKET = [
  {
    id: "leche",
    name: "Leche entera Parmalat",
    unit: "1 litro",
    prices: { sirena: 86, nacional: 76.95, jumbo: 76.95, ole: 77, plazalama: 74, bravo: 77 },
    notes: {
      nacional: "Oferta; precio habitual RD$85.95",
      jumbo: "Oferta; precio habitual RD$85.95",
      ole: "Oferta; precio habitual RD$85",
      plazalama: "Oferta La Nacional; antes RD$89",
      bravo: "Oferta publicada; precio habitual RD$86"
    }
  },
  {
    id: "arroz",
    name: "Arroz La Garza",
    unit: "10 libras",
    prices: { sirena: 475, nacional: 473.95, jumbo: 473.95, ole: 474, plazalama: 473, bravo: 474 }
  },
  {
    id: "aceite",
    name: "Aceite de soya Crisol",
    unit: "64 onzas / 1.89 litros",
    prices: { sirena: 279, nacional: 306.95, jumbo: 306.95, ole: 285, plazalama: 299, bravo: 289 },
    notes: {
      nacional: "Oferta; precio habitual RD$344.95",
      jumbo: "Oferta; precio habitual RD$344.95",
      ole: "Oferta; precio habitual RD$309",
      plazalama: "Precio publicado en el supermercado en línea; habitual RD$345"
    }
  },
  {
    id: "cafe",
    name: "Café molido Santo Domingo",
    unit: "1 libra",
    prices: { sirena: 399, nacional: 418.95, jumbo: 418.95, ole: 399, plazalama: 420, bravo: 399 }
  },
  {
    id: "habichuelas",
    name: "Habichuelas rojas La Famosa",
    unit: "15 onzas / 425 gramos",
    prices: { sirena: 78, nacional: 87.95, jumbo: 87.95, ole: 86, plazalama: 89, bravo: 88 }
  },
  {
    id: "pasta",
    name: "Espagueti Princesa",
    unit: "400 gramos",
    prices: { sirena: 35, nacional: 34.95, jumbo: 34.95, ole: 35, plazalama: 39, bravo: 37 },
    notes: { ole: "Oferta; precio habitual RD$38" }
  },
  {
    id: "salami",
    name: "Salami súper especial Induveca",
    unit: "mediano, unas 2.22 libras",
    prices: { sirena: 347, nacional: 348.95, jumbo: 348.95, ole: 347, plazalama: 345, bravo: 325 },
    notes: { plazalama: "Presentación publicada de 2.25 libras" }
  }
];

export const EXTRAS = [
  {
    id: "huevos",
    name: "Huevos blancos",
    unit: "30 unidades",
    prices: { sirena: 203, nacional: 203.95, jumbo: 203.95, ole: 203, plazalama: 280, bravo: 203 },
    notes: {
      sirena: "Wala",
      nacional: "Líder",
      jumbo: "Líder",
      ole: "Olé Premium",
      plazalama: "Gil y Asociados"
    }
  },
  {
    id: "molida",
    name: "Carne de res molida",
    unit: "1 libra",
    prices: { sirena: 184, nacional: 194, jumbo: 194, ole: 229, plazalama: 209, bravo: 184 },
    notes: {
      sirena: "80/20",
      nacional: "De primera",
      jumbo: "De primera",
      ole: "Mr. Foods 75/25",
      plazalama: "De primera",
      bravo: "Selecta"
    }
  },
  {
    id: "pechuga",
    name: "Pechuga de pollo",
    unit: "1 libra, deshuesada",
    prices: { sirena: 179, nacional: 174.95, jumbo: 174.95, ole: 179, plazalama: 179, bravo: 159 },
    notes: {
      sirena: "Filete fresco",
      nacional: "Deshuesada fresca",
      jumbo: "Deshuesada fresca",
      ole: "Filete Cibao",
      plazalama: "Filete Don Pollo",
      bravo: "Deshuesada"
    }
  },
  {
    id: "mantequilla",
    name: "Mantequilla Sosúa",
    unit: "1 libra / 454 gramos",
    prices: { sirena: 330, nacional: 329.95, jumbo: 329.95, ole: 329, plazalama: 329 },
    notes: { plazalama: "Tarro con sal, 454 g" }
  },
  {
    id: "manzana",
    name: "Manzana roja",
    unit: "1 libra",
    prices: { sirena: 75, nacional: 79.95, jumbo: 79.95, ole: 84, plazalama: 89, bravo: 89 },
    notes: { nacional: "Red Delicious", jumbo: "Red Delicious", plazalama: "Red Delicious", bravo: "Red Delicious" }
  },
  {
    id: "guineo",
    name: "Bananas",
    unit: "1 libra, guineo maduro",
    prices: { sirena: 21, nacional: 21, jumbo: 21, ole: 21, plazalama: 22, bravo: 21 }
  },
  {
    id: "tomate",
    name: "Tomates",
    unit: "1 libra, de ensalada",
    prices: { sirena: 46, nacional: 46, jumbo: 46, ole: 45, plazalama: 47, bravo: 46 },
    notes: { plazalama: "Ensalada premium" }
  }
];

export const FRESH = [
  {
    id: "platano",
    name: "Plátano verde",
    unit: "1 unidad",
    prices: { sirena: 26, nacional: 26, jumbo: 26, ole: 26 }
  },
  {
    id: "pollo",
    name: "Pollo entero fresco",
    unit: "1 libra",
    prices: { sirena: 84, nacional: 84, jumbo: 84, ole: 84, plazalama: 84 },
    notes: { plazalama: "Pollo fresco Cibao" }
  }
];

export const SWAPS = [
  {
    name: "Leche entera de la marca de la casa",
    unit: "1 litro",
    insteadOf: "Leche Parmalat",
    prices: { sirena: 59, nacional: 59, jumbo: 59, ole: 59 },
    labels: { sirena: "Wala", nacional: "Líder", jumbo: "Líder", ole: "Olé" }
  },
  {
    name: "Arroz selecto de la marca de la casa",
    unit: "10 libras",
    insteadOf: "Arroz La Garza",
    prices: { sirena: 339, nacional: 339.95, jumbo: 339.95, ole: 339 },
    labels: { sirena: "Wala", nacional: "Líder", jumbo: "Líder", ole: "Olé" }
  },
  {
    name: "Huevos blancos",
    unit: "30 unidades",
    insteadOf: "",
    prices: { sirena: 203, nacional: 203.95, jumbo: 203.95, ole: 203 },
    labels: { sirena: "Wala", nacional: "Líder", jumbo: "Líder", ole: "Olé Premium" }
  }
];

function money(value) {
  return Math.round(value * 100) / 100;
}

export function cheapest(product) {
  const entries = STORES
    .map((store) => ({ store, price: product.prices[store.id] }))
    .filter((item) => Number.isFinite(item.price));
  const best = Math.min(...entries.map((item) => item.price));
  return {
    price: best,
    stores: entries.filter((item) => item.price === best).map((item) => item.store)
  };
}

export function basketTotals(products = BASKET) {
  return STORES.map((store) => {
    const missing = products.filter((product) => !Number.isFinite(product.prices[store.id]));
    const total = products.reduce((sum, product) => sum + (product.prices[store.id] || 0), 0);
    return { store, total: money(total), complete: missing.length === 0, missing: missing.length };
  }).filter((row) => row.complete).sort((a, b) => a.total - b.total);
}

export function mixedBasket(products = BASKET) {
  const lines = products.map((product) => {
    const best = cheapest(product);
    return { product, price: best.price, stores: best.stores };
  });
  const total = money(lines.reduce((sum, line) => sum + line.price, 0));
  return { lines, total };
}

export function buildComparison() {
  const ranking = basketTotals();
  const mixed = mixedBasket();
  const best = ranking[0];
  const worstTotal = ranking[ranking.length - 1].total;
  const worstStores = ranking.filter((row) => row.total === worstTotal);
  const worst = {
    store: { name: worstStores.map((row) => row.store.name).join(" y ") },
    total: worstTotal
  };
  const liveRanking = ranking.filter((row) => row.store.id !== "bravo");
  const liveBest = liveRanking[0] || best;
  const wins = STORES.map((store) => ({
    store,
    count: BASKET.filter((product) => cheapest(product).stores.some((item) => item.id === store.id)).length
  })).sort((a, b) => b.count - a.count);
  const nacional = ranking.find((row) => row.store.id === "nacional");
  const jumbo = ranking.find((row) => row.store.id === "jumbo");
  const milk = cheapest(BASKET[0]);
  const oil = cheapest(BASKET[2]);
  const houseMilk = Math.min(...Object.values(SWAPS[0].prices));
  const houseRice = Math.min(...Object.values(SWAPS[1].prices));

  const advice = [
    `En una sola tienda, la canasta de 7 productos de marca sale más baja en ${best.store.name}: RD$${best.total.toFixed(2)}.`,
    `Entre las tiendas con precio leído en su propia página, ${liveBest.store.name} queda primera con RD$${liveBest.total.toFixed(2)}.`,
    nacional && jumbo && nacional.total === jumbo.total
      ? `Nacional y Jumbo empatan en RD$${nacional.total.toFixed(2)}. Conviene la sucursal más cercana del Distrito Nacional.`
      : `Nacional queda en RD$${nacional?.total.toFixed(2) || "—"} y Jumbo en RD$${jumbo?.total.toFixed(2) || "—"}.`,
    `Si se compra cada producto donde está más barato, la misma canasta baja a RD$${mixed.total.toFixed(2)}. El ahorro frente a ${worst.store.name} es RD$${(worst.total - mixed.total).toFixed(2)}.`,
    `La leche Parmalat está más baja en ${milk.stores.map((store) => store.name).join(" y ")}. El aceite Crisol está más bajo en ${oil.stores.map((store) => store.name).join(" y ")}.`,
    `La marca de la casa baja la leche de 1 litro hasta RD$${houseMilk.toFixed(2)} y el arroz selecto de 10 libras hasta RD$${houseRice.toFixed(2)}.`,
    "Esta comparación se actualiza cada semana. Confirma el precio en la sucursal antes de comprar."
  ];

  return { ranking, liveRanking, mixed, best, worst, liveBest, wins, advice };
}

export function applySnapshot(snapshot) {
  if (!snapshot?.basket?.length) return false;
  Object.assign(SURVEY, snapshot.survey || {});
  if (Array.isArray(snapshot.stores)) {
    snapshot.stores.forEach((store, index) => {
      if (STORES[index]) Object.assign(STORES[index], store);
    });
  }
  const merge = (target, source) => {
    source.forEach((item) => {
      const row = target.find((entry) => entry.id && entry.id === item.id)
        || target.find((entry) => entry.name === item.name);
      if (!row) return;
      row.prices = { ...item.prices };
      row.notes = { ...(item.notes || {}) };
    });
  };
  merge(BASKET, snapshot.basket);
  if (snapshot.extras) merge(EXTRAS, snapshot.extras);
  if (snapshot.fresh) merge(FRESH, snapshot.fresh);
  if (snapshot.swaps) merge(SWAPS, snapshot.swaps);
  return true;
}

export function selfCheckPrices() {
  const report = buildComparison();
  const issues = [];
  if (report.ranking.length !== 6) issues.push("ranking");
  if (!report.best?.store?.name) issues.push("best");
  if (!report.advice.length) issues.push("advice");
  return issues;
}
