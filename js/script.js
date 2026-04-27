import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getFirestore,
    collection,
    addDoc,
    onSnapshot,
    getDocs,
    doc,
    updateDoc,
    query,
    where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ============================
// FIREBASE CONFIG
// ============================
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
    apiKey: "AIzaSyCx2SB2OTdINqjnPOMDBypIhuhzuuSiRvQ",
    authDomain: "control-horario-7c577.firebaseapp.com",
    projectId: "control-horario-7c577",
    storageBucket: "control-horario-7c577.firebasestorage.app",
    messagingSenderId: "524349497626",
    appId: "1:524349497626:web:1bbf2e0577a65a80cb8ca3",
    measurementId: "G-X2S0PY050F"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// ============================
// DOM REFS
// ============================
const lista = document.getElementById("historial");
const inputNombre = document.getElementById("nombre");
const inputHora = document.getElementById("hora");
const toastEl = document.getElementById("toast");
const estadoLabel = document.getElementById("estado-label");
const totalDiasEl = document.getElementById("total-dias");
const fechaHoyEl = document.getElementById("fecha-hoy");

let chart;
let toastTimeout;

// ============================
// INIT: nombre guardado + hora actual + fecha
// ============================
inputNombre.value = localStorage.getItem("nombre") || "";
inputNombre.addEventListener("input", () => {
    localStorage.setItem("nombre", inputNombre.value.trim());
});

setHoraActual();

fechaHoyEl.textContent = new Date().toLocaleDateString("es-ES", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
});

// ============================
// UTILIDADES
// ============================

/** Muestra un toast de feedback */
function showToast(msg, tipo = "info") {
    clearTimeout(toastTimeout);
    toastEl.textContent = msg;
    toastEl.className = `toast ${tipo} show`;
    toastTimeout = setTimeout(() => {
        toastEl.classList.remove("show");
    }, 3000);
}

/** Valida nombre e hora; muestra toast si falta algo */
function validarCampos() {
    if (!inputNombre.value.trim()) {
        showToast("⚠ Introduce tu nombre", "error");
        inputNombre.focus();
        return false;
    }
    if (!inputHora.value) {
        showToast("⚠ Selecciona una hora", "error");
        inputHora.focus();
        return false;
    }
    return true;
}

/** Devuelve un timestamp dado el valor HH:MM de inputHora */
function getTimestampFromInput() {
    const [h, m] = inputHora.value.split(":").map(Number);
    const fecha = new Date();
    fecha.setHours(h, m, 0, 0);
    return fecha.getTime();
}

/** Convierte milisegundos a "Xh Ym" */
function formatHoras(horas) {
    const h = Math.floor(horas);
    const m = Math.round((horas - h) * 60);
    if (h === 0) return `${m}m`;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/** Desactiva botones mientras se procesa */
function setBotones(loading) {
    document.querySelectorAll(".btn").forEach(b => b.disabled = loading);
}

// ============================
// HORA ACTUAL
// ============================
window.setHoraActual = function () {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, "0");
    const m = String(now.getMinutes()).padStart(2, "0");
    inputHora.value = `${h}:${m}`;
};

// ============================
// LISTENER FIRESTORE
// ============================
onSnapshot(collection(db, "registros"), (snapshot) => {
    const porDia = {};

    snapshot.forEach((docu) => {
        const data = docu.data();
        if (!data.entrada || !data.salida) return;

        const fecha = new Date(data.entrada).toLocaleDateString("es-ES", {
            weekday: "short", year: "numeric", month: "short", day: "numeric"
        });

        const horas = (data.salida - data.entrada) / 3_600_000; // ms → horas

        if (!porDia[fecha]) porDia[fecha] = {};
        porDia[fecha][data.nombre] = (porDia[fecha][data.nombre] || 0) + horas;
    });

    renderHistorial(porDia);
    renderGrafica(porDia);
});

// ============================
// RENDER HISTORIAL
// ============================
function renderHistorial(porDia) {
    lista.innerHTML = "";

    const dias = Object.keys(porDia).sort((a, b) => new Date(b) - new Date(a));

    totalDiasEl.textContent = `${dias.length} día${dias.length !== 1 ? "s" : ""}`;

    if (dias.length === 0) {
        lista.innerHTML = `<div class="historial-empty">Sin registros aún</div>`;
        return;
    }

    dias.forEach(dia => {
        const entries = Object.entries(porDia[dia]);
        const totalHoras = entries.reduce((acc, [, h]) => acc + h, 0);

        const div = document.createElement("div");
        div.classList.add("dia");

        div.innerHTML = `
            <div class="dia-header">
                <span class="dia-fecha">📅 ${dia}</span>
                <span class="dia-total">Total: ${formatHoras(totalHoras)}</span>
            </div>
            ${entries.map(([nombre, horas]) => `
                <div class="dia-persona">
                    <span class="dia-persona-nombre">${nombre}</span>
                    <span class="dia-persona-horas">${formatHoras(horas)}</span>
                </div>
            `).join("")}
        `;

        lista.appendChild(div);
    });
}

// ============================
// RENDER GRÁFICA
// ============================
function renderGrafica(porDia) {
    const dias = Object.keys(porDia).sort((a, b) => new Date(a) - new Date(b));

    const totalHoras = dias.map(dia =>
        Object.values(porDia[dia]).reduce((acc, h) => acc + h, 0)
    );

    if (chart) chart.destroy();

    chart = new Chart(document.getElementById("grafica"), {
        type: "bar",
        data: {
            labels: dias,
            datasets: [{
                label: "Horas totales",
                data: totalHoras,
                backgroundColor: "rgba(0, 232, 122, 0.15)",
                borderColor: "#00e87a",
                borderWidth: 2,
                borderRadius: 6,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    ticks: { color: "#6b7280", font: { size: 10 } },
                    grid: { color: "rgba(255,255,255,0.04)" }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        color: "#6b7280",
                        font: { size: 10 },
                        callback: v => `${v}h`
                    },
                    grid: { color: "rgba(255,255,255,0.04)" }
                }
            }
        }
    });
}

// ============================
// FICHAR ENTRADA
// ============================
window.ficharEntrada = async () => {
    if (!validarCampos()) return;

    const nombre = inputNombre.value.trim();
    const timestamp = getTimestampFromInput();

    // Comprobar si ya hay una entrada abierta
    const snapshot = await getDocs(collection(db, "registros"));
    const yaFichado = snapshot.docs.some(d => {
        const data = d.data();
        return data.nombre === nombre && data.salida === null;
    });

    if (yaFichado) {
        showToast(`${nombre} ya tiene una entrada abierta`, "error");
        return;
    }

    setBotones(true);
    try {
        await addDoc(collection(db, "registros"), {
            nombre,
            entrada: timestamp,
            salida: null
        });
        showToast(`✓ Entrada registrada para ${nombre}`, "success");
        estadoLabel.textContent = `${nombre} fichado a las ${inputHora.value}`;
    } catch (e) {
        showToast("Error al guardar. Revisa la conexión.", "error");
        console.error(e);
    } finally {
        setBotones(false);
    }
};

// ============================
// FICHAR SALIDA
// ============================
window.ficharSalida = async () => {
    if (!validarCampos()) return;

    const nombre = inputNombre.value.trim();
    const timestamp = getTimestampFromInput();

    setBotones(true);
    try {
        const snapshot = await getDocs(collection(db, "registros"));

        const abiertos = snapshot.docs.filter(d => {
            const data = d.data();
            return data.nombre === nombre && data.salida === null;
        });

        if (abiertos.length === 0) {
            showToast(`No hay entrada abierta para ${nombre}`, "error");
            return;
        }

        // Actualizar el más reciente
        const masReciente = abiertos.sort((a, b) => b.data().entrada - a.data().entrada)[0];

        if (timestamp <= masReciente.data().entrada) {
            showToast("La salida debe ser posterior a la entrada", "error");
            return;
        }

        await updateDoc(doc(db, "registros", masReciente.id), { salida: timestamp });

        const horasTrabajadas = (timestamp - masReciente.data().entrada) / 3_600_000;
        showToast(`✓ Salida de ${nombre} — ${formatHoras(horasTrabajadas)} trabajadas`, "success");
        estadoLabel.textContent = `Sin fichajes activos`;
    } catch (e) {
        showToast("Error al guardar. Revisa la conexión.", "error");
        console.error(e);
    } finally {
        setBotones(false);
    }
};