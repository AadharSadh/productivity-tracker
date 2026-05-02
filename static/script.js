let pieChart = null;
let barChart = null;

let focusInterval = null;
let focusSeconds = 0;

let blockedApps = [];
let weeklyRawDates = [];

// -------------------- INIT --------------------
window.onload = () => {
    loadWeekly();
    loadFocusStatus();
};

// -------------------- API --------------------
async function fetchJSON(url, options = {}) {
    try {
        const res = await fetch(url, options);
        return await res.json();
    } catch {
        alert("Backend error");
    }
}

// -------------------- LOAD --------------------
async function loadWeekly() {
    const data = await fetchJSON("/tracker/weekly");
    if (!data) return;

    weeklyRawDates = data.labels;

    renderBarChart(
        data.labels.map(formatDate),
        data.values
    );

    if (data.labels.length) {
        loadDay(data.labels[data.labels.length - 1]);
    }
}

async function loadDay(date) {
    const data = await fetchJSON(`/tracker/day/${date}`);
    if (!data) return;

    renderPieChart(
        data.map(r => r.app),
        data.map(r => r.duration)
    );

    renderTable(data);
}

// -------------------- CHARTS --------------------
function renderBarChart(labels, values) {
    const ctx = document.getElementById("weekChart");

    if (barChart) barChart.destroy();

    barChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels,
            datasets: [{
                data: values
            }]
        },
        options: {
            onClick: (_, elements) => {
                if (elements.length) {
                    loadDay(weeklyRawDates[elements[0].index]);
                }
            }
        }
    });
}

function renderPieChart(labels, values) {
    const ctx = document.getElementById("pieChart");

    if (pieChart) pieChart.destroy();

    pieChart = new Chart(ctx, {
        type: "pie",
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: labels.map((_, i) =>
                    `hsl(${i * 360 / labels.length}, 70%, 50%)`
                )
            }]
        }
    });
}

// -------------------- TABLE --------------------
function renderTable(data) {
    const table = document.getElementById("data-table");
    table.innerHTML = "";

    data.forEach(row => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${row.app}</td>
            <td>${formatTime(row.duration)}</td>
        `;
        table.appendChild(tr);
    });
}

// -------------------- FOCUS --------------------
function loadFocusStatus() {
    fetchJSON("/focus/status").then(data => {
        if (!data) return;

        if (data.focus_mode) startFocus();
        else stopFocus(false);
    });
}

function toggleFocus() {
    fetchJSON("/focus/toggle").then(data => {
        if (!data) return;

        if (data.focus_mode) startFocus();
        else stopFocus(true);
    });
}

function startFocus() {
    const circle = document.getElementById("focusCircle");
    const label = document.getElementById("focusLabel");

    circle.classList.add("active");
    label.innerText = "Focus Mode";

    focusSeconds = 0;

    clearInterval(focusInterval);

    focusInterval = setInterval(() => {
        focusSeconds++;
        document.getElementById("focusTime").innerText =
            formatTimeFull(focusSeconds);
    }, 1000);
}

function stopFocus(showAlert = true) {
    const circle = document.getElementById("focusCircle");
    const label = document.getElementById("focusLabel");

    circle.classList.remove("active");
    label.innerText = "Start Focus";

    clearInterval(focusInterval);
    focusInterval = null;

    document.getElementById("focusTime").innerText = "00:00:00";

    if (showAlert && focusSeconds > 0) {
        alert(`You focused for ${formatTime(focusSeconds)} 👏`);
    }

    focusSeconds = 0;
}

// -------------------- BLOCK APPS --------------------
function openBlockModal() {
    fetchJSON("/focus/status").then(data => {
        blockedApps = [...data.blocked_apps];
        renderBlockedList();
        document.getElementById("modal").style.display = "block";
    });
}

function closeModal() {
    document.getElementById("modal").style.display = "none";
}

function renderBlockedList() {
    const list = document.getElementById("appList");
    list.innerHTML = "";

    blockedApps.forEach((app, i) => {
        const li = document.createElement("li");
        li.innerHTML = `${app} <button onclick="removeApp(${i})">✖</button>`;
        list.appendChild(li);
    });
}

function addApp() {
    const input = document.getElementById("appInput");
    const app = input.value.trim().toLowerCase();

    if (app && !blockedApps.includes(app)) {
        blockedApps.push(app);
        input.value = "";
        renderBlockedList();
    }
}

function removeApp(i) {
    blockedApps.splice(i, 1);
    renderBlockedList();
}

function saveBlockedApps() {
    fetch("/block_apps", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ apps: blockedApps })
    }).then(closeModal);
}

// -------------------- HELPERS --------------------
function formatDate(d) {
    return new Date(d).toDateString();
}

function formatTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h ${m}m`;
}

function formatTimeFull(sec) {
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
}