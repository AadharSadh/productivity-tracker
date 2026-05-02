import sys
import time
import threading
import webbrowser
import sqlite3
from datetime import datetime
from flask import Flask, jsonify, render_template, request
from PyQt5.QtWidgets import QApplication, QSystemTrayIcon, QMenu, QAction
import win32gui
import win32process
import psutil

app = Flask(__name__)

blocked_apps = []
focus_mode = False

# -------------------- DATABASE --------------------
def get_db():
    return sqlite3.connect("usage.db")

def init_db():
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS usage (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            app_name TEXT,
            start_time TEXT,
            end_time TEXT,
            duration INTEGER
        )
    """)
    conn.close()

def save_session(app_name, start, end):
    duration = int((end - start).total_seconds())
    if duration < 2:
        return

    conn = get_db()
    conn.execute(
        "INSERT INTO usage (app_name, start_time, end_time, duration) VALUES (?, ?, ?, ?)",
        (app_name, start.strftime("%Y-%m-%d %H:%M:%S"),
         end.strftime("%Y-%m-%d %H:%M:%S"), duration)
    )
    conn.commit()
    conn.close()

# -------------------- TRACKER --------------------
def get_active_app():
    try:
        hwnd = win32gui.GetForegroundWindow()
        _, pid = win32process.GetWindowThreadProcessId(hwnd)
        return psutil.Process(pid).name().replace(".exe", "").lower()
    except:
        return "unknown"

def run_tracker():
    current_app = None
    start_time = None

    while True:
        active_app = get_active_app()

        if active_app != current_app:
            now = datetime.now()
            if current_app:
                save_session(current_app, start_time, now)
            current_app = active_app
            start_time = now

        if focus_mode and active_app in blocked_apps:
            try:
                win32gui.ShowWindow(win32gui.GetForegroundWindow(), 6)
            except:
                pass

        time.sleep(1)

# -------------------- ROUTES --------------------
@app.route("/")
def home():
    return render_template("index.html")

@app.route("/tracker/weekly")
def weekly():
    conn = get_db()
    cursor = conn.execute("""
        SELECT date(start_time), SUM(duration)
        FROM usage
        GROUP BY date(start_time)
        ORDER BY date(start_time)
    """)
    rows = cursor.fetchall()
    conn.close()

    return jsonify({
        "labels": [r[0] for r in rows],
        "values": [r[1] for r in rows]
    })

@app.route("/tracker/day/<date>")
def day(date):
    conn = get_db()
    cursor = conn.execute("""
        SELECT app_name, SUM(duration)
        FROM usage
        WHERE date(start_time)=?
        GROUP BY app_name
        ORDER BY SUM(duration) DESC
    """, (date,))
    rows = cursor.fetchall()
    conn.close()

    return jsonify([{"app": r[0], "duration": r[1]} for r in rows])

@app.route("/focus/toggle")
def toggle_focus():
    global focus_mode
    focus_mode = not focus_mode
    return jsonify({"focus_mode": focus_mode})

@app.route("/focus/status")
def focus_status():
    return jsonify({
        "focus_mode": focus_mode,
        "blocked_apps": blocked_apps
    })

@app.route("/block_apps", methods=["POST"])
def block_apps_route():
    global blocked_apps
    blocked_apps = request.get_json().get("apps", [])
    return jsonify({"status": "ok"})

# -------------------- MAIN --------------------
def main():
    init_db()

    threading.Thread(target=lambda: app.run(port=5000, debug=False, use_reloader=False), daemon=True).start()
    threading.Thread(target=run_tracker, daemon=True).start()

    webbrowser.open("http://127.0.0.1:5000")

    qt_app = QApplication(sys.argv)
    tray = QSystemTrayIcon()
    menu = QMenu()

    open_action = QAction("Open Dashboard")
    open_action.triggered.connect(lambda: webbrowser.open("http://127.0.0.1:5000"))
    menu.addAction(open_action)

    def toggle():
        global focus_mode
        focus_mode = not focus_mode

    focus_action = QAction("Toggle Focus Mode")
    focus_action.triggered.connect(toggle)
    menu.addAction(focus_action)

    quit_action = QAction("Quit")
    quit_action.triggered.connect(qt_app.quit)
    menu.addAction(quit_action)

    tray.setContextMenu(menu)
    tray.show()

    sys.exit(qt_app.exec_())

if __name__ == "__main__":
    main()