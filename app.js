const STORAGE_KEYS = {
  conversationId: "flux_demo_conversation_id",
  messages: "flux_demo_messages",
  token: "flux_demo_access_token",
  lastUiMetadata: "flux_demo_last_ui_metadata",
  demoMode: "flux_demo_mode",
  apiBaseUrl: "flux_demo_api_base_url",
};

const state = {
  conversationId: localStorage.getItem(STORAGE_KEYS.conversationId) || null,
  messages: loadJson(STORAGE_KEYS.messages, []),
  accessToken: localStorage.getItem(STORAGE_KEYS.token) || "",
  lastUiMetadata: loadJson(STORAGE_KEYS.lastUiMetadata, null),
  isLoading: false,
  lastFailedMessage: "",
  authMode: "login",
};

const elements = {
  demoMode: document.querySelector("#demoMode"),
  apiBaseUrl: document.querySelector("#apiBaseUrl"),
  chatMessages: document.querySelector("#chatMessages"),
  chatForm: document.querySelector("#chatForm"),
  messageInput: document.querySelector("#messageInput"),
  sendButton: document.querySelector("#sendButton"),
  errorText: document.querySelector("#errorText"),
  conversationLabel: document.querySelector("#conversationLabel"),
  flowName: document.querySelector("#flowName"),
  progressBadge: document.querySelector("#progressBadge"),
  progressFill: document.querySelector("#progressFill"),
  sidebarSteps: document.querySelector("#sidebarSteps"),
  fieldsState: document.querySelector("#fieldsState"),
  authStatus: document.querySelector("#authStatus"),
  openAuthButton: document.querySelector("#openAuthButton"),
  newConversationButton: document.querySelector("#newConversationButton"),
  offerPanel: document.querySelector("#offerPanel"),
  otpPanel: document.querySelector("#otpPanel"),
  authModal: document.querySelector("#authModal"),
  closeAuthButton: document.querySelector("#closeAuthButton"),
  loginTab: document.querySelector("#loginTab"),
  registerTab: document.querySelector("#registerTab"),
  authForm: document.querySelector("#authForm"),
  registerFields: document.querySelector("#registerFields"),
  authSubmitButton: document.querySelector("#authSubmitButton"),
  authEmail: document.querySelector("#authEmail"),
  authPassword: document.querySelector("#authPassword"),
  authRut: document.querySelector("#authRut"),
  authName: document.querySelector("#authName"),
  authBirthdate: document.querySelector("#authBirthdate"),
  authMessage: document.querySelector("#authMessage"),
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveState() {
  if (state.conversationId) {
    localStorage.setItem(STORAGE_KEYS.conversationId, state.conversationId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.conversationId);
  }

  if (state.accessToken) {
    localStorage.setItem(STORAGE_KEYS.token, state.accessToken);
  } else {
    localStorage.removeItem(STORAGE_KEYS.token);
  }

  localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(state.messages));
  localStorage.setItem(STORAGE_KEYS.lastUiMetadata, JSON.stringify(state.lastUiMetadata));
  localStorage.setItem(STORAGE_KEYS.demoMode, String(elements.demoMode.checked));
  localStorage.setItem(STORAGE_KEYS.apiBaseUrl, elements.apiBaseUrl.value.trim());
}

function init() {
  const storedDemoMode = localStorage.getItem(STORAGE_KEYS.demoMode);
  const storedApiUrl = localStorage.getItem(STORAGE_KEYS.apiBaseUrl);

  if (storedDemoMode !== null) {
    elements.demoMode.checked = storedDemoMode === "true";
  }

  if (storedApiUrl) {
    elements.apiBaseUrl.value = storedApiUrl;
  }

  if (state.messages.length === 0) {
    addMessage("assistant", "Hola, soy Flux. Cuentame que producto financiero quieres revisar y voy armando el avance contigo.");
  }

  bindEvents();
  render();
  maybeLoadHistory();
}

function bindEvents() {
  elements.chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = elements.messageInput.value.trim();
    if (!text || state.isLoading) return;
    elements.messageInput.value = "";
    await sendUserMessage(text);
  });

  elements.demoMode.addEventListener("change", () => {
    saveState();
    setError(elements.demoMode.checked ? "" : "Modo API real activo. Asegurate de que el backend permita CORS.");
  });

  elements.apiBaseUrl.addEventListener("change", saveState);
  elements.openAuthButton.addEventListener("click", () => openAuthModal());
  elements.closeAuthButton.addEventListener("click", closeAuthModal);
  elements.authModal.addEventListener("click", (event) => {
    if (event.target === elements.authModal) closeAuthModal();
  });

  elements.loginTab.addEventListener("click", () => setAuthMode("login"));
  elements.registerTab.addEventListener("click", () => setAuthMode("register"));
  elements.authForm.addEventListener("submit", handleAuthSubmit);
  elements.newConversationButton.addEventListener("click", startNewConversation);
}

async function maybeLoadHistory() {
  if (elements.demoMode.checked || !state.conversationId) return;

  try {
    const history = await getConversationHistory(state.conversationId);
    if (Array.isArray(history?.mensajes)) {
      state.messages = history.mensajes.map((message) => ({
        role: message.role || message.autor || "assistant",
        text: message.text || message.contenido || message.mensaje || "",
      }));
      saveState();
      render();
    }
  } catch {
    setError("No se pudo recuperar el historial. Puedes seguir conversando con el contexto local.");
  }
}

async function sendUserMessage(text) {
  addMessage("user", text);
  setLoading(true);
  setError("");
  render();

  try {
    const response = elements.demoMode.checked ? await mockChatResponse(text) : await sendChatMessage(text);
    handleChatResponse(response);
    state.lastFailedMessage = "";
  } catch (error) {
    state.lastFailedMessage = text;
    addMessage("assistant", `No pude completar el envio. ${error.message || "Revisa la conexion e intenta otra vez."}`, {
      retry: true,
    });
    setError("Hubo un problema con el endpoint de chat.");
  } finally {
    setLoading(false);
    saveState();
    render();
  }
}

async function sendChatMessage(text) {
  const baseUrl = normalizeBaseUrl(elements.apiBaseUrl.value);
  const response = await fetch(`${baseUrl}/api/v1/chat/mensaje`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      mensaje: text,
      conversation_id: state.conversationId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Backend respondio ${response.status}`);
  }

  return response.json();
}

async function getConversationHistory(conversationId) {
  const baseUrl = normalizeBaseUrl(elements.apiBaseUrl.value);
  const response = await fetch(`${baseUrl}/api/v1/chat/historial/${encodeURIComponent(conversationId)}`, {
    method: "GET",
    headers: buildHeaders(false),
  });

  if (!response.ok) {
    throw new Error(`Historial respondio ${response.status}`);
  }

  return response.json();
}

function buildHeaders(hasBody = true) {
  const headers = {};
  if (hasBody) headers["Content-Type"] = "application/json";
  if (state.accessToken) headers.Authorization = `Bearer ${state.accessToken}`;
  return headers;
}

function normalizeBaseUrl(value) {
  return (value || "http://localhost:8000").replace(/\/+$/, "");
}

function handleChatResponse(response) {
  if (!response || typeof response !== "object") {
    throw new Error("Respuesta invalida del backend.");
  }

  if (response.conversation_id && response.conversation_id !== state.conversationId) {
    state.conversationId = response.conversation_id;
  }

  if (response.respuesta_texto) {
    addMessage("assistant", response.respuesta_texto);
  }

  if (response.ui_metadata) {
    state.lastUiMetadata = response.ui_metadata;
  }

  if (response.tarjeta_transparencia) {
    renderOffer(response.tarjeta_transparencia);
  } else if (!response.ui_metadata?.requiere_auth) {
    elements.offerPanel.classList.add("hidden");
    elements.offerPanel.innerHTML = "";
  }

  if (response.ui_metadata?.requiere_auth && response.ui_metadata?.action === "OPEN_LOGIN_MODAL") {
    openAuthModal("Flux necesita validar tu identidad para continuar.");
  }

  if (response.ui_metadata?.action === "SHOW_OTP_INPUT") {
    renderOtpPanel();
  } else {
    elements.otpPanel.classList.add("hidden");
    elements.otpPanel.innerHTML = "";
  }
}

function addMessage(role, text, options = {}) {
  state.messages.push({
    id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : String(Date.now() + Math.random()),
    role,
    text,
    retry: Boolean(options.retry),
    timestamp: new Date().toISOString(),
  });
  saveState();
}

function setLoading(isLoading) {
  state.isLoading = isLoading;
  elements.sendButton.disabled = isLoading;
}

function setError(message) {
  elements.errorText.textContent = message || "";
}

function render() {
  renderMessages();
  renderMetadata(state.lastUiMetadata);
  elements.conversationLabel.textContent = state.conversationId ? shortConversationId(state.conversationId) : "Sin conversacion";
  elements.authStatus.textContent = state.accessToken ? "Autenticado" : "Prospecto";
  elements.openAuthButton.textContent = state.accessToken ? "Cambiar login" : "Login";
}

function renderMessages() {
  elements.chatMessages.innerHTML = "";

  state.messages.forEach((message) => {
    const row = document.createElement("article");
    row.className = `message-row ${message.role === "user" ? "user" : "assistant"}`;

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";

    const meta = document.createElement("span");
    meta.className = "message-meta";
    meta.textContent = message.role === "user" ? "Tu" : "Flux";

    const paragraph = document.createElement("p");
    paragraph.textContent = message.text;

    bubble.append(meta, paragraph);

    if (message.retry) {
      const retryButton = document.createElement("button");
      retryButton.className = "offer-action";
      retryButton.type = "button";
      retryButton.textContent = "Reintentar ultimo mensaje";
      retryButton.addEventListener("click", () => {
        if (state.lastFailedMessage) sendUserMessage(state.lastFailedMessage);
      });
      bubble.append(retryButton);
    }

    row.append(bubble);
    elements.chatMessages.append(row);
  });

  if (state.isLoading) {
    const row = document.createElement("article");
    row.className = "message-row assistant";
    row.innerHTML = `
      <div class="message-bubble">
        <span class="message-meta">Flux</span>
        <div class="thinking" aria-label="Flux esta pensando"><span></span><span></span><span></span></div>
      </div>
    `;
    elements.chatMessages.append(row);
  }

  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

function renderMetadata(metadata) {
  const progress = clamp(Number(metadata?.progreso_porcentaje || 0), 0, 100);
  elements.flowName.textContent = metadata?.flujo ? humanize(metadata.flujo) : "Esperando intencion";
  elements.progressBadge.textContent = `${progress}%`;
  elements.progressFill.style.width = `${progress}%`;

  renderSteps(metadata?.sidebar_steps || []);
  renderFields(metadata?.campos_estado || null);
}

function renderSteps(steps) {
  elements.sidebarSteps.innerHTML = "";

  if (!steps.length) {
    elements.sidebarSteps.innerHTML = `<li class="empty-state">Los hitos apareceran cuando Flux detecte un flujo.</li>`;
    return;
  }

  steps.forEach((step) => {
    const item = document.createElement("li");
    const isActive = step.status === "EN_PROCESO";
    const isCompleted = step.status === "COMPLETADO";
    item.className = `step-item ${isActive ? "active" : ""}`;
    item.innerHTML = `
      <span class="status-dot ${isCompleted ? "completed" : ""} ${isActive ? "active" : ""}" aria-hidden="true"></span>
      <strong>${escapeHtml(step.label || humanize(step.id || "Paso"))}</strong>
      <span class="status-pill ${isCompleted ? "completed" : ""} ${isActive ? "active" : ""}">${escapeHtml(step.status || "PENDIENTE")}</span>
    `;
    elements.sidebarSteps.append(item);
  });
}

function renderFields(fields) {
  elements.fieldsState.innerHTML = "";

  if (!fields || Object.keys(fields).length === 0) {
    elements.fieldsState.innerHTML = `<p class="empty-state">Flux ira marcando los datos que ya entendio.</p>`;
    return;
  }

  Object.entries(fields).forEach(([key, value]) => {
    const isCompleted = value === "COMPLETADO";
    const item = document.createElement("div");
    item.className = "field-item";
    item.innerHTML = `
      <span class="status-dot ${isCompleted ? "completed" : ""}" aria-hidden="true"></span>
      <strong>${escapeHtml(fieldLabel(key))}</strong>
      <span class="status-pill ${isCompleted ? "completed" : ""}">${escapeHtml(value)}</span>
    `;
    elements.fieldsState.append(item);
  });
}

function renderOffer(card) {
  const summary = card.resumen || {};
  const metrics = [
    ["Monto solicitado", formatMoney(summary.monto_solicitado)],
    ["Cuota mensual", formatMoney(summary.cuota_mensual)],
    ["Tasa mensual", formatPercent(summary.tasa_mensual_porcentaje)],
    ["CAE", formatPercent(summary.cae_porcentaje)],
    ["Costo total", formatMoney(summary.costo_total)],
    ["Riesgo", summary.categoria_riesgo || "No informado"],
  ];

  elements.offerPanel.classList.remove("hidden");
  elements.offerPanel.innerHTML = `
    <p class="eyebrow">${escapeHtml(card.tipo || "Oferta")}</p>
    <h2>${escapeHtml(card.estado || "Propuesta disponible")}</h2>
    <p>${escapeHtml(card.mensaje_usuario || "Revisa los detalles antes de continuar.")}</p>
    <div class="offer-grid">
      ${metrics
        .map(
          ([label, value]) => `
          <div class="metric">
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(value)}</strong>
          </div>
        `,
        )
        .join("")}
    </div>
    ${card.sugerencia ? `<p>${escapeHtml(card.sugerencia)}</p>` : ""}
    ${
      card.requiere_confirmacion
        ? `<div class="offer-actions">
            <button class="offer-action accept" type="button" data-offer-action="accept">Acepto la oferta</button>
            <button class="offer-action reject" type="button" data-offer-action="reject">Rechazo la oferta</button>
          </div>`
        : ""
    }
  `;

  elements.offerPanel.querySelector("[data-offer-action='accept']")?.addEventListener("click", () => {
    sendUserMessage("Acepto la oferta");
  });

  elements.offerPanel.querySelector("[data-offer-action='reject']")?.addEventListener("click", () => {
    sendUserMessage("Rechazo la oferta");
  });
}

function renderOtpPanel() {
  elements.otpPanel.classList.remove("hidden");
  elements.otpPanel.innerHTML = `
    <p class="eyebrow">Firma y cierre</p>
    <h2>Ingresa el codigo OTP</h2>
    <p>Usaremos este codigo para continuar con la firma digital.</p>
    <form id="otpForm" class="otp-form">
      <input id="otpInput" class="otp-input" inputmode="numeric" maxlength="8" placeholder="123456" aria-label="Codigo OTP" />
      <button class="primary-button" type="submit">Validar codigo</button>
    </form>
  `;

  elements.otpPanel.querySelector("#otpForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const otp = elements.otpPanel.querySelector("#otpInput").value.trim();
    if (otp) sendUserMessage(`Mi codigo OTP es ${otp}`);
  });
}

function openAuthModal(message = "") {
  elements.authModal.classList.remove("hidden");
  elements.authMessage.textContent = message;
  setAuthMode(state.authMode);
  setTimeout(() => elements.authEmail.focus(), 0);
}

function closeAuthModal() {
  elements.authModal.classList.add("hidden");
  elements.authMessage.textContent = "";
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isRegister = mode === "register";
  elements.registerFields.classList.toggle("hidden", !isRegister);
  elements.loginTab.classList.toggle("active", !isRegister);
  elements.registerTab.classList.toggle("active", isRegister);
  elements.authSubmitButton.textContent = isRegister ? "Crear cuenta" : "Ingresar";
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  elements.authSubmitButton.disabled = true;
  elements.authMessage.textContent = "Validando credenciales...";

  try {
    const result = elements.demoMode.checked ? await mockAuth() : await realAuth();
    state.accessToken = result.access_token;
    saveState();
    closeAuthModal();
    addMessage("assistant", "Identidad confirmada. Puedes continuar con la misma conversacion.");
    render();
  } catch (error) {
    elements.authMessage.textContent = error.message || "No se pudo autenticar.";
  } finally {
    elements.authSubmitButton.disabled = false;
  }
}

async function realAuth() {
  const baseUrl = normalizeBaseUrl(elements.apiBaseUrl.value);
  const isRegister = state.authMode === "register";
  const endpoint = isRegister ? "/api/v1/auth/register" : "/api/v1/auth/login";
  const payload = isRegister
    ? {
        email: elements.authEmail.value.trim(),
        password: elements.authPassword.value,
        rut: elements.authRut.value.trim(),
        nombre: elements.authName.value.trim(),
        fecha_nacimiento: elements.authBirthdate.value,
      }
    : {
        email: elements.authEmail.value.trim(),
        password: elements.authPassword.value,
      };

  const response = await fetch(`${baseUrl}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Auth respondio ${response.status}`);
  }

  const data = await response.json();
  if (!data.access_token) {
    throw new Error("La respuesta no incluyo access_token.");
  }
  return data;
}

async function mockAuth() {
  await delay(520);
  return {
    access_token: `demo-token-${Date.now()}`,
  };
}

function startNewConversation() {
  state.conversationId = null;
  state.messages = [];
  state.lastUiMetadata = null;
  state.lastFailedMessage = "";
  elements.offerPanel.classList.add("hidden");
  elements.otpPanel.classList.add("hidden");
  addMessage("assistant", "Nueva conversacion lista. Dime si quieres revisar credito, cuenta corriente o deposito a plazo.");
  saveState();
  render();
}

async function mockChatResponse(text) {
  await delay(720);
  const normalized = text.toLowerCase();
  const conversationId = state.conversationId || "550e8400-e29b-41d4-a716-446655440000";

  if (normalized.includes("rechazo")) {
    return {
      respuesta_texto: "Entendido. Dejo la oferta rechazada y puedo ayudarte a simular otro escenario.",
      conversation_id: conversationId,
      intencion: "OFERTA_RECHAZADA",
      ui_metadata: metadataCredito("oferta", 80),
    };
  }

  if (normalized.includes("acepto")) {
    if (!state.accessToken) {
      return {
        respuesta_texto: "Para continuar con esta solicitud, necesito confirmar tu identidad.",
        conversation_id: conversationId,
        intencion: "OFERTA_ACEPTADA",
        ui_metadata: {
          ...metadataCredito("acreditacion", 82),
          requiere_auth: true,
          action: "OPEN_LOGIN_MODAL",
        },
      };
    }

    return {
      respuesta_texto: "Para tu seguridad, envie un codigo a tu telefono. Ingresalo para firmar tu contrato.",
      conversation_id: conversationId,
      intencion: "OFERTA_ACEPTADA",
      ui_metadata: {
        ...metadataCredito("formalizacion", 94),
        sub_step: "otp_verification",
        action: "SHOW_OTP_INPUT",
      },
    };
  }

  if (normalized.includes("otp") || /\b\d{6}\b/.test(normalized)) {
    return {
      respuesta_texto: "Codigo validado. Tu contrato quedo firmado y la solicitud esta cerrada.",
      conversation_id: conversationId,
      intencion: "OFERTA_ACEPTADA",
      ui_metadata: metadataCredito("formalizacion", 100, true),
    };
  }

  if (normalized.includes("dap") || normalized.includes("deposito") || normalized.includes("depósito")) {
    return {
      respuesta_texto: "Puedo simular un deposito a plazo. Indica monto y plazo para preparar una oferta directa.",
      conversation_id: conversationId,
      intencion: "SIMULACION_DAP",
      ui_metadata: {
        flujo: "DAP",
        hito_actual: "parametros",
        progreso_porcentaje: 35,
        campos_estado: {
          monto: normalized.match(/\d/) ? "COMPLETADO" : "PENDIENTE",
          plazo: normalized.includes("dia") || normalized.includes("mes") ? "COMPLETADO" : "PENDIENTE",
        },
        sidebar_steps: [
          { id: "parametros", label: "Parametros", status: "EN_PROCESO" },
          { id: "oferta_directa", label: "Oferta directa", status: "PENDIENTE" },
        ],
      },
    };
  }

  if (normalized.includes("cuenta")) {
    return {
      respuesta_texto: "Para evaluar una cuenta corriente necesito renta, antiguedad laboral y nivel de estudios.",
      conversation_id: conversationId,
      intencion: "APERTURA_CUENTA",
      ui_metadata: {
        flujo: "CUENTA_CORRIENTE",
        hito_actual: "datos",
        progreso_porcentaje: 20,
        campos_estado: {
          renta_declarada: normalized.match(/\d/) ? "COMPLETADO" : "PENDIENTE",
          antiguedad_meses: "PENDIENTE",
          nivel_estudios: "PENDIENTE",
        },
        sidebar_steps: [
          { id: "datos", label: "Datos", status: "EN_PROCESO" },
          { id: "acreditacion", label: "Acreditacion", status: "PENDIENTE" },
          { id: "evaluacion", label: "Evaluacion", status: "PENDIENTE" },
          { id: "propuesta", label: "Propuesta", status: "PENDIENTE" },
        ],
      },
    };
  }

  if (normalized.includes("renta") || normalized.includes("universitario") || normalized.includes("meses") || normalized.includes("plazo")) {
    return {
      respuesta_texto: "Hecho. Con esos datos ya puedo preparar una propuesta preliminar para tu credito.",
      conversation_id: conversationId,
      intencion: "SOLICITUD_CREDITO",
      datos_extraidos: {
        renta_declarada: 1500000,
        monto: 2000000,
      },
      tarjeta_transparencia: {
        tipo: "OFERTA_CREDITO",
        estado: "APROBADO",
        resumen: {
          monto_solicitado: 2000000,
          cuota_mensual: 98500,
          tasa_mensual_porcentaje: 1.2,
          cae_porcentaje: 15.4,
          costo_total: 2364000,
          categoria_riesgo: "BAJO",
        },
        mensaje_usuario: "Excelentes noticias. Tenemos una oferta competitiva para el monto solicitado.",
        requiere_confirmacion: true,
        sugerencia: "Puedes aceptar para avanzar a acreditacion y firma.",
      },
      ui_metadata: metadataCredito("oferta", 80),
    };
  }

  return {
    respuesta_texto: "Perfecto. Para avanzar con el credito necesito tu renta liquida mensual, antiguedad laboral, nivel de estudios, monto y plazo.",
    conversation_id: conversationId,
    intencion: "SOLICITUD_CREDITO",
    ui_metadata: metadataCredito("recoleccion_datos", 12),
  };
}

function metadataCredito(hitoActual, progreso, signed = false) {
  const statuses = {
    recoleccion_datos: "PENDIENTE",
    simulacion: "PENDIENTE",
    acreditacion: "PENDIENTE",
    oferta: "PENDIENTE",
    formalizacion: "PENDIENTE",
  };

  const order = ["recoleccion_datos", "simulacion", "acreditacion", "oferta", "formalizacion"];
  const currentIndex = order.indexOf(hitoActual);
  order.forEach((id, index) => {
    if (index < currentIndex || signed) statuses[id] = "COMPLETADO";
    if (index === currentIndex && !signed) statuses[id] = "EN_PROCESO";
  });

  return {
    flujo: "CREDITO_CONSUMO",
    application_id: "app-demo-123",
    hito_actual: hitoActual,
    progreso_porcentaje: progreso,
    campos_estado: {
      renta_declarada: currentIndex >= 3 || signed ? "COMPLETADO" : "PENDIENTE",
      antiguedad_meses: currentIndex >= 3 || signed ? "COMPLETADO" : "PENDIENTE",
      nivel_estudios: currentIndex >= 3 || signed ? "COMPLETADO" : "PENDIENTE",
      monto: currentIndex >= 1 || signed ? "COMPLETADO" : "PENDIENTE",
      plazo: currentIndex >= 1 || signed ? "COMPLETADO" : "PENDIENTE",
    },
    sidebar_steps: [
      { id: "recoleccion_datos", label: "Datos Personales", status: statuses.recoleccion_datos },
      { id: "simulacion", label: "Simulacion", status: statuses.simulacion },
      { id: "acreditacion", label: "Acreditacion", status: statuses.acreditacion },
      { id: "oferta", label: "Oferta Final", status: statuses.oferta },
      { id: "formalizacion", label: "Firma y Cierre", status: statuses.formalizacion },
    ],
  };
}

function fieldLabel(key) {
  const labels = {
    renta_declarada: "Renta declarada",
    antiguedad_meses: "Antiguedad laboral",
    nivel_estudios: "Nivel de estudios",
    monto: "Monto",
    plazo: "Plazo",
  };
  return labels[key] || humanize(key);
}

function humanize(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatMoney(value) {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return "No informado";
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

function formatPercent(value) {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return "No informado";
  return `${Number(value).toLocaleString("es-CL")}%`;
}

function shortConversationId(id) {
  if (!id) return "Sin conversacion";
  return id.length > 14 ? `${id.slice(0, 8)}...${id.slice(-4)}` : id;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

init();
