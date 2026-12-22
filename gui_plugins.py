"""New commands in the Tapeza window, loaded at start-up by Tapeza.exe 2.9.8p and later.

Tapeza.exe (from 2.9.8p) runs this file before it builds the window. It wraps gui_shell.install so that, once the
normal ribbon exists, these commands are added to it:
  Home     › Guided       New claim (guided) · Client map · Basic screen
  Field    › Phones       Phone users and projects · Get field data · Field projects · Add map to phone · Phone sync setup
  Design   › Geophysics   Magnetic survey plan (drone and walking) · Open survey plan files
  Analysis › More checks  Field photos report · Macrostrat geology
  Help     › Update       What's new
Every command is also found by the ribbon's command search (Ctrl+F). Because this file lives in the tools folder,
later updates can add or change commands without rebuilding Tapeza.exe. If anything here fails, the window still
opens as before and the reason is written to %USERPROFILE%/Tapeza/gui_plugins_log.txt.
"""
import datetime as dt, glob, json, os, subprocess, sys, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
HOME = os.path.join(os.path.expanduser("~"), "Tapeza")
VERSION = "2.9.8q"


def _log(msg):
    try:
        os.makedirs(HOME, exist_ok=True)
        with open(os.path.join(HOME, "gui_plugins_log.txt"), "a", encoding="utf-8") as f:
            f.write(f"{dt.datetime.now():%Y-%m-%d %H:%M:%S}  {msg}\n")
    except Exception:
        pass


def install():
    """called by Tapeza.exe before the window is created"""
    try:
        import wincred; wincred.patch_builtin()
    except Exception:
        pass
    import gui_shell
    orig = gui_shell.install
    if getattr(orig, "_tapeza_plus", False):
        return

    def wrapped(m, *a, **k):
        r = orig(m, *a, **k)
        try:
            add_features(m, *a, **k)
        except Exception:
            _log("commands not added:\n" + traceback.format_exc())
        try:
            import basic_home as BH
            if BH.ui_get("start_simple", True) and not getattr(m, "_tapeza_home_done", False):
                m._tapeza_home_done = True
                show_home(m, animate=False)           # before the window first appears: no flash of the full view
        except Exception:
            _log("start screen not shown:\n" + traceback.format_exc())
        return r
    wrapped._tapeza_plus = True
    gui_shell.install = wrapped


def _fade(w, a, b, ms=230, done=None):
    from PySide6 import QtCore, QtWidgets
    eff = QtWidgets.QGraphicsOpacityEffect(w); eff.setOpacity(a); w.setGraphicsEffect(eff)
    an = QtCore.QPropertyAnimation(eff, b"opacity", w); an.setDuration(ms); an.setStartValue(a); an.setEndValue(b)
    an.setEasingCurve(QtCore.QEasingCurve.OutCubic)

    def fin():
        w.setGraphicsEffect(None)          # no effect left on the widget: full speed afterwards
        if done:
            done()
    an.finished.connect(fin); w._tz_anim = an; an.start()


def show_home(m, animate=True):
    """the start screen lies over the full window, in the same window: same size and place, a short fade between them"""
    from PySide6 import QtCore, QtWidgets
    from PySide6.QtCore import Qt
    import basic_home as BH
    h = getattr(m, "_tapeza_home", None)
    if h is None:
        h = BH.gui()(show_expert=lambda: hide_home(m))
        h.setParent(m); h.setWindowFlags(Qt.Widget); m._tapeza_home = h

        class Fit(QtCore.QObject):
            def eventFilter(self, o, e):
                if e.type() == QtCore.QEvent.Resize and h.isVisible():
                    h.setGeometry(m.rect())
                return False
        m._tz_fit = Fit(m); m.installEventFilter(m._tz_fit)
    else:
        QtCore.QTimer.singleShot(260, lambda: (h.fill(), h.phone_status()))     # refresh the list after the fade
    if h.isVisible() and not getattr(h, "_tz_leaving", False):
        return
    h._tz_leaving = False
    m._tz_title = m.windowTitle() if not h.isVisible() else getattr(m, "_tz_title", m.windowTitle())
    h.setGeometry(m.rect()); h.show(); h.raise_(); m.setWindowTitle("Tapeza")
    if animate:
        _fade(h, 0.0, 1.0)


def hide_home(m):
    h = getattr(m, "_tapeza_home", None)
    if h is None or not h.isVisible():
        return
    h._tz_leaving = True
    m.setWindowTitle(getattr(m, "_tz_title", m.windowTitle()))

    def gone():
        if h._tz_leaving:
            h.hide(); h._tz_leaving = False
    _fade(h, 1.0, 0.0, 200, gone)


def _task_cmd(*args):
    exe = sys.executable if getattr(sys, "frozen", False) else None
    return ([exe] if exe else [sys.executable, os.path.join(HERE, "..", "spectral_targeting_gui.py")]) + ["--task", "prioritise", *args]


def add_features(m, home=None, open_path=None, *a, **k):
    from PySide6 import QtCore, QtGui, QtWidgets
    from PySide6.QtCore import Qt
    R = getattr(m, "ribbon", None)
    if R is None:
        _log("no ribbon on the window"); return
    open_path = open_path or (lambda p: QtGui.QDesktopServices.openUrl(QtCore.QUrl.fromLocalFile(p)))

    def page(name):
        return R.pages.get(name) or R.pages.get("Tapeza+") or R.add_tab("Tapeza+")

    def busy(fn):
        def go():
            QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
            try:
                return fn()
            except Exception as ex:
                QtWidgets.QApplication.restoreOverrideCursor()
                _log(traceback.format_exc())
                QtWidgets.QMessageBox.warning(m, "Tapeza", f"That did not work: {ex}")
            finally:
                if QtWidgets.QApplication.overrideCursor():
                    QtWidgets.QApplication.restoreOverrideCursor()
        return go

    def run_folder():
        f = getattr(m, "folder", None)
        if not f or not os.path.isdir(f) or not (os.path.exists(os.path.join(f, "run_config.json")) or os.path.exists(os.path.join(f, "Claim.geojson"))):
            QtWidgets.QMessageBox.information(m, "Tapeza", "Open a finished run first: pick one in the Project pane on the left "
                                              "(or use the start screen: choose the project, then More ▾).")
            return None
        return f

    def crs_of(f):
        try:
            return f"EPSG:{json.load(open(os.path.join(f, 'run_config.json'), encoding='utf-8')).get('epsg', 32735)}"
        except Exception:
            return "EPSG:32735"

    # ---------- Home › Guided
    def new_claim():
        import wizard as WZ
        W = WZ.gui()(); W.show(); m._tapeza_wizard = W

    def client_map():
        f = run_folder()
        if not f:
            return
        import client_view as CV
        out = CV.build(f); open_path(out)
        m.statusBar().showMessage(f"Client map: {out}", 8000)

    def basic():
        show_home(m)

    try:
        back = QtWidgets.QPushButton("‹  Start screen"); back.setCursor(Qt.PointingHandCursor)
        back.setStyleSheet("QPushButton{background:#1F3864;color:white;border:0;border-radius:5px;padding:3px 12px;font-weight:600}"
                           "QPushButton:hover{background:#2B4A80}")
        back.setToolTip("Back to the start screen: new claim, projects, phones")
        back.clicked.connect(basic); m.statusBar().insertPermanentWidget(0, back)
    except Exception:
        _log("no start screen button:\n" + traceback.format_exc())

    # the run's text log stays out of sight behind "Show details"; the progress panel is what you watch
    try:
        log = getattr(m, "log", None)
        lay = log.parentWidget().layout() if isinstance(log, QtWidgets.QPlainTextEdit) and log.parentWidget() else None
        if lay is not None and lay.indexOf(log) >= 0 and not getattr(m, "_tz_logbtn", None):
            det = QtWidgets.QToolButton(); det.setText("Show details ▸"); det.setCheckable(True)
            det.setStyleSheet("QToolButton{border:0;color:#5B6475;text-decoration:underline;background:transparent}")
            lay.insertWidget(lay.indexOf(log), det); log.hide(); m._tz_logbtn = det
            det.toggled.connect(lambda on: (log.setVisible(on), det.setText("Hide details ▾" if on else "Show details ▸")))
            fin = getattr(m, "_finish", None)
            if callable(fin):
                def _finish(ok, msg, *a, **k):
                    if not ok:
                        det.setChecked(True)          # a stopped run shows what happened
                    return fin(ok, msg, *a, **k)
                m._finish = _finish
    except Exception:
        _log("run log not tucked away:\n" + traceback.format_exc())

    # every run now ends with the newer steps: NASA thermal and radar (when signed in) and the data checks
    #   (Macrostrat geology, analogue search, Euler depths, survey plan, second opinion, client map)
    try:
        post = getattr(m, "_post_steps", None)
        if callable(post) and not getattr(m, "_tz_post", False):
            def _post_steps(folder, deposit, epsg, title, ground, *a, **k):
                steps = list(post(folder, deposit, epsg, title, ground, *a, **k))
                crs = f"EPSG:{epsg}"
                steps.append(("NASA thermal and radar (ECOSTRESS, NISAR)", "prioritise", ["--nasa", folder, "--auto"], (0, 1, 2)))
                steps.append(("Data checks, geology databases and client map", "prioritise",
                              ["--checks", folder, "--crs", crs, "--deposit", deposit], (0, 1, 2)))
                return steps
            m._post_steps = _post_steps; m._tz_post = True
    except Exception:
        _log("extra run steps not added:\n" + traceback.format_exc())

    p = page("Home"); g = R.add_group(p, "Guided")
    R.add_button(g, "New claim\n(guided)", "wizard-hat", new_claim, "Four steps: claim, deposit type, data, run – then the client map")
    R.add_button(g, "Client\nmap", "map-search-outline", busy(client_map), "One web page for the client or field team: map, score slider, why each target ranks")
    R.add_button(g, "Start\nscreen", "view-dashboard-outline", basic, "The simple start screen: new claim, projects, phones")

    # ---------- Field › Phones
    def users():
        import phone_sync as PS
        if not PS.configured() and PS.setup() != 0:
            return
        PS.admin()

    def setup():
        import phone_sync as PS
        PS.setup()

    def get_field():
        import field_inbox as FI, phone_sync as PS
        if not PS.config().get("inbox_repo"):
            QtWidgets.QMessageBox.information(m, "Tapeza", "Field data comes back by itself once the inbox is set up: Phone sync setup › "
                                              "Inbox repository and Phone upload token. Until then use Field › Import phone field data.")
            return
        got = FI.fetch(quiet=True)
        if not got:
            QtWidgets.QMessageBox.information(m, "Tapeza", "Nothing new from the phones."); return
        import client_view as CV
        lines = []
        for who, run, n, fo in got:
            lines.append(f"{who}: " + (", ".join(f"{v} {k}" for k, v in n.items()) or "nothing new") + " → "
                         + ("field project " if fo else "") + os.path.basename(run))
            if not fo and os.path.exists(os.path.join(run, "results", "Targets_prioritised.csv")):
                try:
                    CV.build(run)
                except Exception:
                    pass
        try:
            m._refresh_runs() if hasattr(m, "_refresh_runs") else None
        except Exception:
            pass
        QtWidgets.QMessageBox.information(m, "Tapeza", "Field data received:\n\n" + "\n".join(lines))

    def field_projects():
        import field_inbox as FI, wizard as WZ
        P = [p for p in FI.field_projects() if not os.path.exists(os.path.join(p["folder"], "joined_run.json"))]
        if not P:
            QtWidgets.QMessageBox.information(m, "Tapeza", "No field projects waiting. On the phone: Send › Start a field project."); return
        names = [f"{p.get('project')}  ({p.get('by') or 'field team'}, {str(p.get('updated', ''))[:10]})" for p in P]
        it, ok = QtWidgets.QInputDialog.getItem(m, "Tapeza – field projects", "Run Tapeza on the area of:", names, 0, False)
        if not ok:
            return
        p = P[names.index(it)]
        WZ.PREFILL.clear(); WZ.PREFILL.update(name=p.get("project") or "", claim=p["area"] if os.path.exists(p["area"]) else "", field=p["folder"])
        W = WZ.gui()(); WZ.PREFILL.clear(); W.show(); m._tapeza_wizard = W

    def add_map():
        f = run_folder()
        if not f:
            return
        fn, _ = QtWidgets.QFileDialog.getOpenFileName(m, "Map for the phone", HOME, "Maps (*.tif *.tiff *.jpg *.jpeg *.png *.kmz *.kml);;All files (*.*)")
        if not fn:
            return
        nm, ok = QtWidgets.QInputDialog.getText(m, "Tapeza", "Name shown on the phone:", text=os.path.splitext(os.path.basename(fn))[0].replace("_", " "))
        if not ok:
            return
        epsg = 32735
        if fn.lower().endswith((".jpg", ".jpeg", ".png")):
            ch = {"UTM 35S (WGS 84)": 32735, "UTM 36S (WGS 84)": 32736, "UTM 35S (Arc 1950)": 20935, "UTM 36S (Arc 1950)": 20936, "Latitude/longitude": 4326}
            itm, ok2 = QtWidgets.QInputDialog.getItem(m, "Tapeza", "Coordinates of the world file:", list(ch), 0, False)
            if not ok2:
                return
            epsg = ch[itm]
        QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
        try:
            import phone_map as PM, phone_extras as PE
            PM.add(f, fn, nm or None, epsg)
            PE.refresh(f, crs_of(f))
        finally:
            QtWidgets.QApplication.restoreOverrideCursor()
        QtWidgets.QMessageBox.information(m, "Tapeza", "The map is in this run's phone package (and sent to the phones if phone sync is on). "
                                          "On the phone it is under Geology.")

    p = page("Field"); g = R.add_group(p, "Phones")
    R.add_button(g, "Phone users\nand projects", "account-group-outline", users, "Tick which person sees which project on their phone")
    R.add_button(g, "Get field\ndata", "cloud-download-outline", busy(get_field), "Records and photos the phones sent – into their runs")
    R.add_button(g, "Field\nprojects", "map-marker-path", field_projects, "Areas visited with the phone before any run: run Tapeza on one")
    R.add_button(g, "Add map\nto phone", "map-plus", add_map, "A GeoTIFF, scanned map with world file or Google Earth overlay, for the phone's Geology layers")
    R.add_button(g, "Phone sync\nsetup", "cellphone-cog", setup, "GitHub site, token, your passphrase and the field-data inbox")

    # ---------- Design › Geophysics
    def survey():
        f = run_folder()
        if not f:
            return
        import survey_plan as SP
        d = SP.run(f, crs_of(f), mode="drone")
        g_ = SP.run(f, crs_of(f), mode="ground")
        try:                                                  # the lines go to the phones with the project
            import phone_extras as PE; PE.refresh(f, crs_of(f))
        except Exception as ex:
            print(f"Survey lines not sent to the phones: {ex}")
        png = os.path.join(f, "results", "Survey_plan_drone.png")
        if os.path.exists(png):
            open_path(png)
        QtWidgets.QMessageBox.information(m, "Tapeza – magnetic survey plan",
            f"Lines {d['line_azimuth_true_deg']:.0f}° true / {d['line_azimuth_magnetic_deg']:.0f}° magnetic, across the "
            f"{d['structural_trend_deg']:.0f}° trend.\n\nDrone: {d['survey_lines']} lines at {d['line_spacing_m']:.0f} m + {d['infill_lines']} infill + "
            f"{d['tie_lines']} ties, {d['line_km']} line-km, about {d['flight_minutes']:.0f} min in {d['sorties']} sorties.\n"
            f"Walking: {g_['survey_lines']} lines at {g_['line_spacing_m']:.0f} m, {g_['stations']} stations, about {g_['field_days']} field days.\n\n"
            "Files in results: Survey_plan_drone.kml (terrain following), Survey_plan_drone_drape.kml (absolute heights), "
            "Survey_plan_ground_stations.gpx, .csv and .png.")

    p = page("Design"); g = R.add_group(p, "Geophysics")
    R.add_button(g, "Magnetic\nsurvey plan", "magnet", busy(survey), "Drone and walking magnetic lines across the structure, with drape, infill and sorties")
    R.add_button(g, "Survey plan\nfiles", "folder-marker-outline",
                 lambda: (lambda f: f and open_path(os.path.join(f, "results")))(run_folder()), "The run's results folder (KML, GPX, CSV)")

    # ---------- Analysis › More checks
    def photos():
        f = run_folder()
        if not f:
            return
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        from matplotlib.backends.backend_pdf import PdfPages
        import field_photos as FP
        os.makedirs(os.path.join(f, "reports"), exist_ok=True)
        out = os.path.join(f, "reports", "Field_photos.pdf")
        with PdfPages(out) as pdf:
            s = FP.report_pages(pdf, f, plt)
        if not s:
            QtWidgets.QMessageBox.information(m, "Tapeza", "No field photos or checks in this run yet."); return
        open_path(out)

    def macro():
        f = run_folder()
        if not f:
            return
        import macrostrat as MS
        out = MS.fetch(f, log=lambda *x: None)
        QtWidgets.QMessageBox.information(m, "Tapeza", "Macrostrat geology saved: geology_macrostrat.geojson (it goes to the phone with the next export)."
                                          if out else "Macrostrat did not answer (no internet?) or has no map here.")

    p = page("Analysis"); g = R.add_group(p, "More checks")
    R.add_button(g, "Field photos\nreport", "image-multiple-outline", busy(photos), "Each visited target: what was predicted and what was found, with photos")
    R.add_button(g, "Macrostrat\ngeology", "earth-box", busy(macro), "Global geological map units around the claim (CC-BY 4.0)")

    # ---------- Help › Update
    def whats_new():
        cands = sorted(glob.glob(os.path.join(os.path.dirname(sys.executable), "updates", "*", "README_update.txt")), key=os.path.getmtime)
        if cands:
            open_path(cands[-1])
        else:
            QtWidgets.QMessageBox.information(m, "Tapeza", f"Tapeza {VERSION}")

    p = page("Help"); g = R.add_group(p, "Update")
    R.add_button(g, "What's\nnew", "new-box", whats_new, f"What the latest update added (Tapeza {VERSION})")

    def about():
        import basic_home as BH
        h = getattr(m, "_tapeza_home", None)
        (h or BH.gui()()).about() if h else QtWidgets.QMessageBox.about(m, "About Tapeza",
            f"Tapeza {VERSION}\n\nDeveloped by Martin January, independent consultant\nmartinjanuary@gmail.com · +263 773 734 444\n\n© 2026 Martin January. All rights reserved.")
    R.add_button(g, "About\nTapeza", "information-outline", about, "Version and developer: Martin January")

    try:
        R.index_commands(list(getattr(R, "_extra", {}).items()))
    except Exception:
        pass
    try:
        t = m.windowTitle()
        if VERSION not in t:
            m.setWindowTitle(f"{t}  ·  {VERSION}" if t else f"Tapeza {VERSION}")
    except Exception:
        pass
    _log(f"{VERSION}: commands added")
