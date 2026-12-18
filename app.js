// ==========================
// UTILITÁRIOS
// ==========================
const formatCurrency = (v) => {
  if (isNaN(v) || v == null) v = 0;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};

const parseNumber = (v) => {
  const n = parseFloat(String(v).replace(",", "."));
  return isNaN(n) ? 0 : n;
};

const formatPercent = (v) => {
  if (isNaN(v) || v == null) v = 0;
  return v.toFixed(1).replace(".", ",") + "%";
};

const uid = () => Math.random().toString(36).slice(2, 10);

const STORAGE_KEY = "tf_rateio_v2";
const THEME_KEY = "tf_theme_v2";

// ==========================
// ESTADO
// ==========================
const state = {
  data: "",
  mes: "12",
  ano: "2026",
  auxDinheiro: 0,
  auxCombustivel: 0,
  descricao: "",
  modoGlobal: "proporcional", // proporcional | personalizado
  rotas: {
    curvelo: {
      alunosIntegrais: 0,
      alunosDesconto: 0,
      percDesconto: 0,
      passagens: 0,
      auxTipo: "nenhum",
      auxValor: 0,
      veiculos: [],
    },
    sete: {
      alunosIntegrais: 0,
      alunosDesconto: 0,
      percDesconto: 0,
      passagens: 0,
      auxTipo: "nenhum",
      auxValor: 0,
      veiculos: [],
    },
  },
  calculo: {},
};

let modalRota = null;
let chartLine, chartPie, chartBar;

// ==========================
// CÁLCULO PRINCIPAL
// ==========================
function calcular() {
  const c = state.rotas.curvelo;
  const s = state.rotas.sete;

  const brutoCurvelo = c.veiculos.reduce((sum, v) => sum + v.diaria * v.dias, 0);
  const brutoSete = s.veiculos.reduce((sum, v) => sum + v.diaria * v.dias, 0);
  const totalBruto = brutoCurvelo + brutoSete;

  const percCurvelo = totalBruto > 0 ? (brutoCurvelo / totalBruto) * 100 : 0;
  const percSete = totalBruto > 0 ? (brutoSete / totalBruto) * 100 : 0;

  const auxTotal = state.auxDinheiro + state.auxCombustivel;

  // Função auxiliar: valor de auxílio de uma rota conforme sua regra
  const getAuxilioRota = (rota, bruto) => {
    if (rota.auxTipo === "fixo") return rota.auxValor || 0;
    if (rota.auxTipo === "percentual") return bruto * ((rota.auxValor || 0) / 100);
    return 0;
  };

  let auxCurvelo = 0;
  let auxSete = 0;

  if (state.modoGlobal === "proporcional") {
    // Ambos recebem proporcional ao bruto (regra mais justa e solicitada)
    auxCurvelo = totalBruto > 0 ? (auxTotal * brutoCurvelo) / totalBruto : 0;
    auxSete = totalBruto > 0 ? (auxTotal * brutoSete) / totalBruto : 0;
  } else {
    // Modo personalizado: respeita regras individuais + restante proporcional
    const rotasComRegra = [];
    if (c.auxTipo && c.auxTipo !== "nenhum") {
      rotasComRegra.push({ key: "curvelo", bruto: brutoCurvelo, rota: c });
    }
    if (s.auxTipo && s.auxTipo !== "nenhum") {
      rotasComRegra.push({ key: "sete", bruto: brutoSete, rota: s });
    }

    const configurado = rotasComRegra.reduce(
      (sum, { bruto, rota }) => sum + getAuxilioRota(rota, bruto),
      0
    );
    const restante = Math.max(0, auxTotal - configurado);

    const brutoSemRegra = [
      { key: "curvelo", bruto: brutoCurvelo, rota: c },
      { key: "sete", bruto: brutoSete, rota: s },
    ]
      .filter(({ rota }) => !rota.auxTipo || rota.auxTipo === "nenhum")
      .reduce((sum, { bruto }) => sum + bruto, 0);

    if (c.auxTipo && c.auxTipo !== "nenhum") {
      auxCurvelo = getAuxilioRota(c, brutoCurvelo);
    } else {
      auxCurvelo = brutoSemRegra > 0 ? (restante * brutoCurvelo) / brutoSemRegra : 0;
    }

    if (s.auxTipo && s.auxTipo !== "nenhum") {
      auxSete = getAuxilioRota(s, brutoSete);
    } else {
      auxSete = brutoSemRegra > 0 ? (restante * brutoSete) / brutoSemRegra : 0;
    }
  }

  const liquidoCurvelo = Math.max(0, brutoCurvelo - auxCurvelo - (c.passagens || 0));
  const liquidoSete = Math.max(0, brutoSete - auxSete - (s.passagens || 0));

  const alunosEqCurvelo =
    c.alunosIntegrais + c.alunosDesconto * (1 - (c.percDesconto || 0) / 100);
  const alunosEqSete =
    s.alunosIntegrais + s.alunosDesconto * (1 - (s.percDesconto || 0) / 100);

  const valorAlunoCurvelo = alunosEqCurvelo > 0 ? liquidoCurvelo / alunosEqCurvelo : 0;
  const valorAlunoSete = alunosEqSete > 0 ? liquidoSete / alunosEqSete : 0;

  state.calculo = {
    brutoCurvelo,
    brutoSete,
    totalBruto,
    percCurvelo,
    percSete,
    auxTotal,
    auxCurvelo,
    auxSete,
    liquidoCurvelo,
    liquidoSete,
    alunosEqCurvelo,
    alunosEqSete,
    valorAlunoCurvelo,
    valorAlunoSete,
    totalRateado: liquidoCurvelo + liquidoSete,
    totalAlunosEq: alunosEqCurvelo + alunosEqSete,
    veiculosAtivos: c.veiculos.length + s.veiculos.length,
  };
}

// ==========================
// LEITURA DO FORMULÁRIO
// ==========================
function readForm() {
  state.data = document.getElementById("input-data")?.value || "";
  state.mes = document.getElementById("filter-mes")?.value || "12";
  state.ano = document.getElementById("filter-ano")?.value || "2026";
  state.auxDinheiro = parseNumber(document.getElementById("input-aux-dinheiro")?.value);
  state.auxCombustivel = parseNumber(document.getElementById("input-aux-combustivel")?.value);
  state.descricao = document.getElementById("input-descricao")?.value || "";

  const modeRadio = document.querySelector('input[name="aux-mode-global"]:checked');
  state.modoGlobal = modeRadio ? modeRadio.value : "proporcional";

  // Curvelo
  const c = state.rotas.curvelo;
  c.alunosIntegrais = parseNumber(document.getElementById("cur-alunos-int")?.value);
  c.alunosDesconto = parseNumber(document.getElementById("cur-alunos-desc")?.value);
  c.percDesconto = parseNumber(document.getElementById("cur-perc-desc")?.value);
  c.passagens = parseNumber(document.getElementById("cur-passagens")?.value);
  c.auxTipo = document.getElementById("cur-aux-tipo")?.value || "nenhum";
  c.auxValor = parseNumber(document.getElementById("cur-aux-valor")?.value);

  // Sete
  const s = state.rotas.sete;
  s.alunosIntegrais = parseNumber(document.getElementById("sete-alunos-int")?.value);
  s.alunosDesconto = parseNumber(document.getElementById("sete-alunos-desc")?.value);
  s.percDesconto = parseNumber(document.getElementById("sete-perc-desc")?.value);
  s.passagens = parseNumber(document.getElementById("sete-passagens")?.value);
  s.auxTipo = document.getElementById("sete-aux-tipo")?.value || "nenhum";
  s.auxValor = parseNumber(document.getElementById("sete-aux-valor")?.value);
}

// ==========================
// RENDER
// ==========================
function renderAll() {
  calcular();
  renderVeiculos();
  renderKPIs();
  renderResumo();
  renderCharts();
  renderHistorico();
  updatePeriodBadge();
  updateAuxVisibility();
}

function renderVeiculos() {
  const curBody = document.getElementById("cur-veiculos-body");
  const seteBody = document.getElementById("sete-veiculos-body");
  if (!curBody || !seteBody) return;

  curBody.innerHTML = "";
  seteBody.innerHTML = "";

  state.rotas.curvelo.veiculos.forEach((v) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${v.nome}</td>
      <td>${formatCurrency(v.diaria)}</td>
      <td>${v.dias}</td>
      <td>${formatCurrency(v.diaria * v.dias)}</td>
      <td><button class="btn-danger" data-id="${v.id}" data-rota="curvelo">✕</button></td>
    `;
    curBody.appendChild(tr);
  });

  state.rotas.sete.veiculos.forEach((v) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${v.nome}</td>
      <td>${formatCurrency(v.diaria)}</td>
      <td>${v.dias}</td>
      <td>${formatCurrency(v.diaria * v.dias)}</td>
      <td><button class="btn-danger" data-id="${v.id}" data-rota="sete">✕</button></td>
    `;
    seteBody.appendChild(tr);
  });

  // eventos de remoção
  document.querySelectorAll(".btn-danger[data-rota]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rota = btn.dataset.rota;
      const id = btn.dataset.id;
      state.rotas[rota].veiculos = state.rotas[rota].veiculos.filter((v) => v.id !== id);
      renderAll();
    });
  });

  document.getElementById("cur-bruto").textContent = formatCurrency(state.calculo.brutoCurvelo || 0);
  document.getElementById("sete-bruto").textContent = formatCurrency(state.calculo.brutoSete || 0);
}

function renderKPIs() {
  const c = state.calculo;
  document.getElementById("kpi-total-rateado").textContent = formatCurrency(c.totalRateado || 0);
  document.getElementById("kpi-alunos").textContent = (c.totalAlunosEq || 0).toFixed(2).replace(".", ",");
  document.getElementById("kpi-veiculos").textContent = c.veiculosAtivos || 0;
  document.getElementById("kpi-auxilio").textContent = formatCurrency(c.auxTotal || 0);
}

function renderResumo() {
  const c = state.calculo;
  document.getElementById("sum-bruto-cur").textContent = formatCurrency(c.brutoCurvelo || 0);
  document.getElementById("sum-bruto-sete").textContent = formatCurrency(c.brutoSete || 0);
  document.getElementById("sum-perc-cur").textContent = formatPercent(c.percCurvelo || 0);
  document.getElementById("sum-perc-sete").textContent = formatPercent(c.percSete || 0);
  document.getElementById("sum-aux-cur").textContent = formatCurrency(c.auxCurvelo || 0);
  document.getElementById("sum-aux-sete").textContent = formatCurrency(c.auxSete || 0);
  document.getElementById("sum-val-cur").textContent = formatCurrency(c.valorAlunoCurvelo || 0);
  document.getElementById("sum-val-sete").textContent = formatCurrency(c.valorAlunoSete || 0);
}

function updatePeriodBadge() {
  const meses = ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const m = meses[parseInt(state.mes)] || "—";
  document.getElementById("period-badge").textContent = `${m}/${state.ano}`;
}

function updateAuxVisibility() {
  const personalizado = state.modoGlobal === "personalizado";
  document.getElementById("cur-aux-box").style.opacity = personalizado ? "1" : "0.5";
  document.getElementById("sete-aux-box").style.opacity = personalizado ? "1" : "0.5";
  document.getElementById("cur-aux-tipo").disabled = !personalizado;
  document.getElementById("sete-aux-tipo").disabled = !personalizado;
  document.getElementById("cur-aux-valor").disabled = !personalizado;
  document.getElementById("sete-aux-valor").disabled = !personalizado;
}

// ==========================
// GRÁFICOS (futuristas)
// ==========================
function getChartColors() {
  const isDark = document.body.dataset.theme !== "light";
  return {
    text: isDark ? "#94a3b8" : "#64748b",
    grid: isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.06)",
    curvelo: "#22d3ee",
    sete: "#a78bfa",
    liquido: "#34d399",
    aux: "#fbbf24",
  };
}

function renderCharts() {
  const c = state.calculo;
  const colors = getChartColors();
  const isDark = document.body.dataset.theme !== "light";

  // Gradientes
  const makeGradient = (ctx, color) => {
    const g = ctx.createLinearGradient(0, 0, 0, 240);
    g.addColorStop(0, color + "cc");
    g.addColorStop(1, color + "11");
    return g;
  };

  // LINE - evolução (histórico)
  const hist = loadHistory();
  const labels = hist.slice(-8).map((h) => `${h.mes}/${h.ano}`);
  const dataRateado = hist.slice(-8).map((h) => h.totalRateado || 0);

  const ctxLine = document.getElementById("chart-line")?.getContext("2d");
  if (ctxLine) {
    if (chartLine) chartLine.destroy();
    chartLine = new Chart(ctxLine, {
      type: "line",
      data: {
        labels: labels.length ? labels : ["Sem dados"],
        datasets: [{
          label: "Total Rateado",
          data: dataRateado.length ? dataRateado : [0],
          borderColor: colors.curvelo,
          backgroundColor: makeGradient(ctxLine, colors.curvelo),
          fill: true,
          tension: 0.4,
          pointBackgroundColor: colors.curvelo,
          pointBorderColor: "#fff",
          pointRadius: 5,
          pointHoverRadius: 7,
          borderWidth: 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark ? "#0f172a" : "#fff",
            titleColor: isDark ? "#f1f5f9" : "#0f172a",
            bodyColor: isDark ? "#94a3b8" : "#64748b",
            borderColor: colors.curvelo,
            borderWidth: 1,
            padding: 12,
            callbacks: {
              label: (ctx) => formatCurrency(ctx.raw),
            },
          },
        },
        scales: {
          x: {
            ticks: { color: colors.text, font: { size: 11 } },
            grid: { color: colors.grid },
          },
          y: {
            ticks: {
              color: colors.text,
              font: { size: 11 },
              callback: (v) => "R$ " + v.toLocaleString("pt-BR"),
            },
            grid: { color: colors.grid },
          },
        },
      },
    });
  }

  // PIE
  const ctxPie = document.getElementById("chart-pie")?.getContext("2d");
  if (ctxPie) {
    if (chartPie) chartPie.destroy();
    chartPie = new Chart(ctxPie, {
      type: "doughnut",
      data: {
        labels: ["Curvelo", "Sete Lagoas"],
        datasets: [{
          data: [c.brutoCurvelo || 0, c.brutoSete || 0],
          backgroundColor: [colors.curvelo + "dd", colors.sete + "dd"],
          borderColor: [colors.curvelo, colors.sete],
          borderWidth: 2,
          hoverOffset: 12,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: colors.text, padding: 16, usePointStyle: true },
          },
          tooltip: {
            backgroundColor: isDark ? "#0f172a" : "#fff",
            titleColor: isDark ? "#f1f5f9" : "#0f172a",
            bodyColor: isDark ? "#94a3b8" : "#64748b",
            callbacks: {
              label: (ctx) => {
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct = total ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                return `${ctx.label}: ${formatCurrency(ctx.raw)} (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }

  // BAR - Bruto x Auxílio x Líquido
  const ctxBar = document.getElementById("chart-bar")?.getContext("2d");
  if (ctxBar) {
    if (chartBar) chartBar.destroy();
    chartBar = new Chart(ctxBar, {
      type: "bar",
      data: {
        labels: ["Curvelo", "Sete Lagoas"],
        datasets: [
          {
            label: "Bruto",
            data: [c.brutoCurvelo || 0, c.brutoSete || 0],
            backgroundColor: colors.curvelo + "aa",
            borderRadius: 8,
            borderSkipped: false,
          },
          {
            label: "Auxílio",
            data: [c.auxCurvelo || 0, c.auxSete || 0],
            backgroundColor: colors.aux + "aa",
            borderRadius: 8,
            borderSkipped: false,
          },
          {
            label: "Líquido",
            data: [c.liquidoCurvelo || 0, c.liquidoSete || 0],
            backgroundColor: colors.liquido + "aa",
            borderRadius: 8,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: colors.text, padding: 14, usePointStyle: true },
          },
          tooltip: {
            backgroundColor: isDark ? "#0f172a" : "#fff",
            titleColor: isDark ? "#f1f5f9" : "#0f172a",
            bodyColor: isDark ? "#94a3b8" : "#64748b",
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.raw)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: colors.text },
            grid: { display: false },
          },
          y: {
            ticks: {
              color: colors.text,
              callback: (v) => "R$ " + v.toLocaleString("pt-BR"),
            },
            grid: { color: colors.grid },
          },
        },
      },
    });
  }
}

// ==========================
// HISTÓRICO / STORAGE
// ==========================
function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveToHistory() {
  readForm();
  calcular();
  const hist = loadHistory();
  const entry = {
    id: uid(),
    data: state.data,
    mes: state.mes,
    ano: state.ano,
    descricao: state.descricao,
    auxDinheiro: state.auxDinheiro,
    auxCombustivel: state.auxCombustivel,
    modoGlobal: state.modoGlobal,
    rotas: JSON.parse(JSON.stringify(state.rotas)),
    calculo: { ...state.calculo },
    savedAt: new Date().toISOString(),
  };
  hist.unshift(entry);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(hist.slice(0, 50)));
  showToast("Rateio salvo com sucesso!");
  renderHistorico();
  renderCharts();
}

function renderHistorico() {
  const body = document.getElementById("historico-body");
  if (!body) return;
  const hist = loadHistory();
  if (!hist.length) {
    body.innerHTML = `<tr><td colspan="6" class="empty-state">Nenhum rateio salvo ainda.</td></tr>`;
    return;
  }
  const meses = ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  body.innerHTML = hist
    .map(
      (h) => `
    <tr>
      <td>${meses[parseInt(h.mes)] || h.mes}/${h.ano}</td>
      <td>${h.descricao || "—"}</td>
      <td>${formatCurrency(h.calculo?.totalBruto || 0)}</td>
      <td>${formatCurrency(h.calculo?.auxTotal || 0)}</td>
      <td>${formatCurrency(h.calculo?.totalRateado || 0)}</td>
      <td>
        <button class="btn-sm" onclick="loadEntry('${h.id}')">Carregar</button>
        <button class="btn-danger" onclick="deleteEntry('${h.id}')">✕</button>
      </td>
    </tr>
  `
    )
    .join("");
}

window.loadEntry = function (id) {
  const hist = loadHistory();
  const entry = hist.find((h) => h.id === id);
  if (!entry) return;

  state.data = entry.data || "";
  state.mes = entry.mes || "12";
  state.ano = entry.ano || "2026";
  state.auxDinheiro = entry.auxDinheiro || 0;
  state.auxCombustivel = entry.auxCombustivel || 0;
  state.descricao = entry.descricao || "";
  state.modoGlobal = entry.modoGlobal || "proporcional";
  state.rotas = JSON.parse(JSON.stringify(entry.rotas));

  // Preenche formulário
  document.getElementById("input-data").value = state.data;
  document.getElementById("filter-mes").value = state.mes;
  document.getElementById("filter-ano").value = state.ano;
  document.getElementById("input-aux-dinheiro").value = state.auxDinheiro;
  document.getElementById("input-aux-combustivel").value = state.auxCombustivel;
  document.getElementById("input-descricao").value = state.descricao;

  document.querySelector(`input[name="aux-mode-global"][value="${state.modoGlobal}"]`).checked = true;

  const c = state.rotas.curvelo;
  document.getElementById("cur-alunos-int").value = c.alunosIntegrais;
  document.getElementById("cur-alunos-desc").value = c.alunosDesconto;
  document.getElementById("cur-perc-desc").value = c.percDesconto;
  document.getElementById("cur-passagens").value = c.passagens;
  document.getElementById("cur-aux-tipo").value = c.auxTipo;
  document.getElementById("cur-aux-valor").value = c.auxValor;

  const s = state.rotas.sete;
  document.getElementById("sete-alunos-int").value = s.alunosIntegrais;
  document.getElementById("sete-alunos-desc").value = s.alunosDesconto;
  document.getElementById("sete-perc-desc").value = s.percDesconto;
  document.getElementById("sete-passagens").value = s.passagens;
  document.getElementById("sete-aux-tipo").value = s.auxTipo;
  document.getElementById("sete-aux-valor").value = s.auxValor;

  showSection("rateio");
  renderAll();
  showToast("Rateio carregado!");
};

window.deleteEntry = function (id) {
  let hist = load
