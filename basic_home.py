"""Tapeza Basic: a simple home screen for routine work; the full window stays as Expert mode.

Tapeza.exe --task prioritise --basic

Big buttons for the jobs done most days (new claim, open results, import coordinates, phone files) and a list of
recent runs with one-click client map, report, data checks, phone package and folder. "Open full Tapeza (Expert)"
starts the normal window with every tool. The "Tapeza" shortcut still opens Expert; "Tapeza Basic" opens this screen.
"""
import datetime as dt, glob, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
HOME = os.path.join(os.path.expanduser("~"), "Tapeza")
UI = os.path.join(HOME, "ui.json")


def ui_get(k, d=None):
    try:
        return json.load(open(UI, encoding="utf-8")).get(k, d)
    except Exception:
        return d


def ui_set(k, v):
    try:
        u = json.load(open(UI, encoding="utf-8"))
    except Exception:
        u = {}
    u[k] = v
    os.makedirs(HOME, exist_ok=True); json.dump(u, open(UI, "w", encoding="utf-8"), indent=1)


def claim_key(title, folder):
    """the same claim run several times (Bona, Bona_rerun, ZSM_Experimental_Mine_RErun …) gets one key"""
    t = title or re.sub(r"^\d{8}_\d{4}_", "", os.path.basename(folder)).rsplit("_", 1)[0]
    t = re.sub(r"(?i)[\s_]*(re-?run\d*|\(\d+\))\s*$", "", t)
    return re.sub(r"[^a-z0-9]", "", t.lower())


def nice_name(title):
    t = re.sub(r"(?i)[\s_]*(re-?run\d*|\(\d+\))\s*$", "", title or "").replace("_", " ").strip()
    return t[:1].upper() + t[1:] if t else (title or "")


def runs(limit=400):
    out = []
    for d in glob.glob(os.path.join(HOME, "*")):
        cfgp = os.path.join(d, "run_config.json")
        if not os.path.isfile(cfgp):
            continue
        try:
            c = json.load(open(cfgp, encoding="utf-8"))
        except Exception:
            c = {}
        tp = os.path.join(d, "results", "Targets_prioritised.csv")
        n, p1 = None, None
        if os.path.exists(tp):
            try:
                import pandas as pd
                t = pd.read_csv(tp, usecols=lambda c_: c_ in ("target_id", "priority"))
                n = len(t); p1 = int((t["priority"] == 1).sum()) if "priority" in t else None
            except Exception:
                pass
        m = re.match(r"(\d{8})_(\d{4})", os.path.basename(d))
        when = dt.datetime.strptime(m.group(1) + m.group(2), "%Y%m%d%H%M") if m else dt.datetime.fromtimestamp(os.path.getmtime(d))
        out.append(dict(folder=d, claim=claim_key(c.get("title"), d),
                        title=c.get("title") or os.path.basename(d), deposit=(c.get("deposit") or "").replace("_", " "),
                        epsg=c.get("epsg") or 32735, when=when, n=n, p1=p1, finished=os.path.exists(tp)))
    out.sort(key=lambda r: r["when"], reverse=True)
    return out[:limit]


def gui():
    from PySide6 import QtCore, QtGui, QtWidgets
    from PySide6.QtCore import Qt
    import wizard as WZ
    NAVY, GOLD = "#1F3864", "#E0B43C"

    def open_path(p):
        if p and os.path.exists(p):
            QtGui.QDesktopServices.openUrl(QtCore.QUrl.fromLocalFile(p)); return True
        return False

    class Tile(QtWidgets.QPushButton):
        def __init__(self, title, sub):
            super().__init__()
            self.setMinimumHeight(86); self.setCursor(Qt.PointingHandCursor)
            lay = QtWidgets.QVBoxLayout(self); lay.setContentsMargins(16, 10, 16, 10)
            a = QtWidgets.QLabel(title); a.setStyleSheet(f"font-size:16px;font-weight:600;color:{NAVY};background:transparent")
            b = QtWidgets.QLabel(sub); b.setWordWrap(True); b.setStyleSheet("color:#5B6475;background:transparent")
            for w in (a, b):
                w.setAttribute(Qt.WA_TransparentForMouseEvents); lay.addWidget(w)
            self.setStyleSheet("QPushButton{background:white;border:1px solid #D9DEE8;border-radius:10px;text-align:left}"
                               f"QPushButton:hover{{border-color:{NAVY}}}")

    class Home(QtWidgets.QMainWindow):
        def __init__(self, show_expert=None):
            super().__init__()
            self.show_expert = show_expert          # set when the full window is in the same program (Tapeza.exe)
            self.setWindowTitle("Tapeza")
            ico = os.path.join(HERE, "..", "app.ico")
            if os.path.exists(ico):
                self.setWindowIcon(QtGui.QIcon(ico))
            self.resize(1120, 740)
            w = QtWidgets.QWidget(); w.setStyleSheet("background:#F4F6FA"); self.setCentralWidget(w)
            v = QtWidgets.QVBoxLayout(w); v.setContentsMargins(0, 0, 0, 0); v.setSpacing(0)
            # ---- top bar
            bar = QtWidgets.QWidget(); bar.setFixedHeight(56); bar.setStyleSheet(f"background:{NAVY}")
            hb = QtWidgets.QHBoxLayout(bar); hb.setContentsMargins(18, 0, 14, 0)
            ttl = QtWidgets.QLabel("Tapeza  <span style='font-weight:400;font-size:13px;color:#cfd6e6'>· satellite exploration targeting · developed by Martin January</span>")
            ttl.setTextFormat(Qt.RichText); ttl.setStyleSheet("color:white;font-size:20px;font-weight:650")
            hb.addWidget(ttl); hb.addStretch(1)
            ex = QtWidgets.QPushButton("All tools (full Tapeza) ›"); ex.setCursor(Qt.PointingHandCursor)
            ex.setStyleSheet("QPushButton{background:transparent;color:white;border:1px solid #8FA3C8;border-radius:6px;padding:6px 14px;font-weight:600}"
                             "QPushButton:hover{background:#2B4A80}")
            ex.clicked.connect(self.expert); hb.addWidget(ex)
            v.addWidget(bar)
            body = QtWidgets.QWidget(); b = QtWidgets.QHBoxLayout(body); b.setContentsMargins(20, 18, 20, 12); b.setSpacing(18)
            v.addWidget(body, 1)
            # ---- left: three jobs
            left = QtWidgets.QVBoxLayout(); left.setSpacing(12); b.addLayout(left, 0)
            hl = QtWidgets.QLabel("What do you want to do?"); hl.setStyleSheet(f"font-size:16px;font-weight:650;color:{NAVY}"); left.addWidget(hl)
            t1 = Tile("1   New claim", "Guided in four steps: claim corners, deposit type, data, run. Ends with the client map.")
            t2 = Tile("2   See results", "Pick a project on the right, then Client map or Report.")
            t3 = Tile("3   Phones and field work", "Who sees which project, approve new people, field data coming back.")
            for t in (t1, t2, t3):
                t.setFixedWidth(330); left.addWidget(t)
            t1.clicked.connect(self.new_claim); t2.clicked.connect(self.client_map); t3.clicked.connect(self.phone)
            small = QtWidgets.QHBoxLayout()
            for txt, fn in [("Import claim coordinates…", self.import_claim), ("Field projects…", self.field_projects)]:
                bt = QtWidgets.QPushButton(txt); bt.setStyleSheet(f"QPushButton{{border:0;color:{NAVY};text-decoration:underline;background:transparent;text-align:left}}")
                bt.setCursor(Qt.PointingHandCursor); bt.clicked.connect(fn); small.addWidget(bt)
            small.addStretch(1); left.addLayout(small)
            # phones box
            pb = QtWidgets.QFrame(); pb.setStyleSheet("QFrame{background:white;border:1px solid #D9DEE8;border-radius:10px}"); pb.setFixedWidth(330)
            pv = QtWidgets.QVBoxLayout(pb); pv.setContentsMargins(14, 10, 14, 10)
            pt = QtWidgets.QLabel("Phones"); pt.setStyleSheet(f"font-weight:650;color:{NAVY};border:0;font-size:14px"); pv.addWidget(pt)
            self.pmsg = QtWidgets.QLabel(""); self.pmsg.setWordWrap(True); self.pmsg.setStyleSheet("color:#5B6475;border:0"); pv.addWidget(self.pmsg)
            self.fmsg = QtWidgets.QLabel("Field data: not checked yet"); self.fmsg.setWordWrap(True); self.fmsg.setStyleSheet("color:#5B6475;border:0"); pv.addWidget(self.fmsg)
            ph = QtWidgets.QHBoxLayout()
            for txt, fn in [("Messages", self.messages), ("Invite…", self.invite), ("Approve a request…", self.approve), ("Get field data", lambda: self.get_field(False))]:
                bt = QtWidgets.QPushButton(txt); bt.clicked.connect(fn); ph.addWidget(bt)
                if txt == "Messages":
                    self.msg_btn = bt
            pv.addLayout(ph)
            self.fp_btn = QtWidgets.QPushButton(""); self.fp_btn.setVisible(False); self.fp_btn.clicked.connect(self.field_projects)
            self.fp_btn.setStyleSheet("QPushButton{background:#C9A227;color:#1F3864;border-radius:5px;padding:6px;font-weight:700}")
            pv.addWidget(self.fp_btn)
            left.addWidget(pb)
            # data sources: what each run uses and whether a sign-in is missing
            db = QtWidgets.QFrame(); db.setStyleSheet("QFrame{background:white;border:1px solid #D9DEE8;border-radius:10px}"); db.setFixedWidth(330)
            dv = QtWidgets.QVBoxLayout(db); dv.setContentsMargins(14, 10, 14, 10)
            dt_ = QtWidgets.QLabel("Data sources for every run"); dt_.setStyleSheet(f"font-weight:650;color:{NAVY};border:0;font-size:14px"); dv.addWidget(dt_)
            self.dsrc = QtWidgets.QLabel(""); self.dsrc.setWordWrap(True); self.dsrc.setTextFormat(Qt.RichText)
            self.dsrc.setStyleSheet("color:#38404F;border:0"); dv.addWidget(self.dsrc)
            self.dsrc.setToolTip("Planetary Computer: Sentinel-2, Landsat, ASTER, ALOS PALSAR, land cover. NASA Earthdata: ECOSTRESS thermal "
                                 "and NISAR radar (free account). EMIT hyperspectral: Google Earth Engine, set up in full Tapeza › New run.")
            self.nasa_btn = QtWidgets.QPushButton("Sign in to NASA Earthdata…"); self.nasa_btn.clicked.connect(self.nasa_signin)
            dv.addWidget(self.nasa_btn); left.addWidget(db)
            left.addStretch(1)
            ab_ = QtWidgets.QPushButton("About Tapeza"); ab_.setCursor(Qt.PointingHandCursor)
            ab_.setStyleSheet(f"QPushButton{{border:0;color:{NAVY};text-decoration:underline;background:transparent;text-align:left}}")
            ab_.clicked.connect(self.about); left.addWidget(ab_)
            self.start_cb = QtWidgets.QCheckBox("Open Tapeza on this screen"); self.start_cb.setChecked(ui_get("start_simple", True))
            self.start_cb.toggled.connect(lambda on: ui_set("start_simple", on)); self.start_cb.setStyleSheet("color:#5B6475")
            left.addWidget(self.start_cb)
            # ---- right: projects
            right = QtWidgets.QVBoxLayout(); right.setSpacing(8); b.addLayout(right, 1)
            rh = QtWidgets.QHBoxLayout()
            lab = QtWidgets.QLabel("Projects"); lab.setStyleSheet(f"font-size:16px;font-weight:650;color:{NAVY}"); rh.addWidget(lab)
            self.q = QtWidgets.QLineEdit(); self.q.setPlaceholderText("Search: claim, deposit, date…"); self.q.setClearButtonEnabled(True)
            self.q.setMinimumHeight(32); self.q.setStyleSheet("QLineEdit{background:white;border:1px solid #D9DEE8;border-radius:6px;padding:2px 8px}")
            self.q.textChanged.connect(self.fill); rh.addWidget(self.q, 1)
            self.allruns = QtWidgets.QCheckBox("Show every rerun"); self.allruns.toggled.connect(self.fill); rh.addWidget(self.allruns)
            right.addLayout(rh)
            self.tbl = QtWidgets.QTableWidget(0, 5)
            self.tbl.setHorizontalHeaderLabels(["Claim", "Deposit", "Last run", "Targets", "Priority 1"])
            self.tbl.horizontalHeader().setSectionResizeMode(QtWidgets.QHeaderView.ResizeToContents); self.tbl.horizontalHeader().setSectionResizeMode(0, QtWidgets.QHeaderView.Stretch)
            self.tbl.verticalHeader().setVisible(False); self.tbl.setSelectionBehavior(QtWidgets.QAbstractItemView.SelectRows)
            self.tbl.setSelectionMode(QtWidgets.QAbstractItemView.SingleSelection); self.tbl.setEditTriggers(QtWidgets.QAbstractItemView.NoEditTriggers)
            self.tbl.setStyleSheet("QTableWidget{background:white;border:1px solid #D9DEE8;border-radius:8px;font-size:13px}"
                                   f"QTableWidget::item:selected{{background:#DCE4F2;color:{NAVY}}}")
            self.tbl.verticalHeader().setDefaultSectionSize(30)
            self.tbl.doubleClicked.connect(lambda *_: self.client_map())
            self.tbl.itemSelectionChanged.connect(self.selected)
            right.addWidget(self.tbl, 1)
            # action bar for the chosen project
            ab = QtWidgets.QHBoxLayout()
            self.selname = QtWidgets.QLabel(""); self.selname.setStyleSheet(f"font-weight:650;color:{NAVY}"); ab.addWidget(self.selname, 1)
            cm = QtWidgets.QPushButton("Open client map"); cm.setMinimumHeight(36)
            cm.setStyleSheet(f"QPushButton{{background:{NAVY};color:white;border-radius:6px;padding:4px 16px;font-weight:600}}")
            cm.clicked.connect(lambda: self.client_map()); ab.addWidget(cm)
            rp = QtWidgets.QPushButton("Report"); rp.setMinimumHeight(36); rp.clicked.connect(self.report); ab.addWidget(rp)
            more = QtWidgets.QPushButton("More ▾"); more.setMinimumHeight(36); mm = QtWidgets.QMenu(more)
            for txt, fn in [("Data checks report", self.checks), ("Run the data checks again (newest databases)", self.checks_run),
                            ("NASA thermal and radar", self.nasa_run), ("Magnetic survey plan", self.survey), ("Phone package folder", self.package),
                            ("Send to phones now", self.send_phones), ("Send reports to the phones…", self.send_reports),
                            ("Open run folder", self.folder)]:
                mm.addAction(txt, fn)
            more.setMenu(mm); ab.addWidget(more)
            right.addLayout(ab)
            self.status = self.statusBar(); self.status.setStyleSheet("background:white;color:#5B6475")
            self.fill(); self.phone_status(); self.sources(); self.field_waiting()
            QtCore.QTimer.singleShot(900, lambda: self.get_field(True))
            self._mt = QtCore.QTimer(self); self._mt.timeout.connect(lambda: self.isVisible() and self.msg_count()); self._mt.start(180000)

        def phone_status(self):
            try:
                import phone_sync as PS
                c = PS.config()
                if not c.get("repo"):
                    self.pmsg.setText("Not set up yet – press 3 to start."); return
                ppl = [u for u in c.get("users", [])]
                self.pmsg.setText(f"{len(c.get('projects', {}))} projects on the phone site · {len(ppl)} "
                                  f"{'person' if len(ppl) == 1 else 'people'} besides you")
            except Exception as ex:
                self.pmsg.setText(f"Could not read the phone settings: {ex}")

        def about(self):
            try:
                import gui_plugins as GP
                ver = GP.VERSION
            except Exception:
                ver = ""
            QtWidgets.QMessageBox.about(self, "About Tapeza",
                f"<h3 style='color:{NAVY};margin:0'>Tapeza {ver}</h3>"
                "<p>Satellite and geophysics exploration targeting, with the Tapeza Field phone app.</p>"
                "<p><b>Developed by Martin January</b><br>Independent consultant<br>"
                "martinjanuary@gmail.com · +263 773 734 444</p>"
                "<p style='color:#5B6475'>© 2026 Martin January. All rights reserved.<br>"
                "Uses open data from Microsoft Planetary Computer (ESA Copernicus, USGS/NASA Landsat, ASTER, JAXA ALOS), "
                "NASA Earthdata, Macrostrat (CC-BY 4.0) and OpenStreetMap contributors.</p>")

        def sources(self):
            ok, no = "<span style='color:#1E7B34'>✔</span>", "<span style='color:#B26A00'>●</span>"
            try:
                import nasa_fetch as NF
                who = NF.signed_in()
            except Exception:
                who = None
            rows = [f"{ok} Sentinel-2, Landsat, ASTER, ALOS – no sign-in",
                    f"{ok} Zimbabwe geology, mines, magnetics – built in",
                    f"{ok} Macrostrat world geology – no sign-in",
                    (f"{ok} NASA thermal and radar – signed in" if who else f"{no} NASA thermal and radar – <b>not signed in</b>"),
                    f"{no} EMIT via Earth Engine – optional"]
            self.dsrc.setText("<br>".join(rows))
            self.nasa_btn.setText("Change NASA Earthdata sign-in…" if who else "Sign in to NASA Earthdata (free)…")

        def nasa_signin(self):
            try:
                import nasa_fetch as NF
                QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
                try:
                    QtWidgets.QApplication.restoreOverrideCursor()
                    who = NF.sign_in_now(self)
                finally:
                    QtWidgets.QApplication.restoreOverrideCursor()
                if who:
                    QtWidgets.QMessageBox.information(self, "Tapeza", f"Signed in to NASA Earthdata as {who}. Every run from now on adds "
                                                      "ECOSTRESS thermal and NISAR radar. For a finished run: choose it, then More ▾ › NASA thermal and radar.")
            except PermissionError:
                QtWidgets.QMessageBox.warning(self, "Tapeza", "NASA Earthdata did not accept the user name or password. "
                                              "Check them at urs.earthdata.nasa.gov and try again.")
            except Exception as ex:
                QtWidgets.QMessageBox.warning(self, "Tapeza", f"Could not sign in: {ex}")
            self.sources()

        def nasa_run(self):
            r = self.sel()
            if not r:
                return
            self.task(["--task", "prioritise", "--nasa", r["folder"]], wait=False)
            self.status.showMessage("NASA thermal and radar is running for " + nice_name(r["title"]) + " – the report appears in its reports folder", 15000)

        def checks_run(self):
            r = self.sel()
            if not r:
                return
            self.task(["--task", "prioritise", "--checks", r["folder"], "--crs", f"EPSG:{r['epsg']}", "--deposit", r["deposit"]], wait=False)
            self.status.showMessage("Data checks are running for " + nice_name(r["title"]) + " (Macrostrat geology, analogue search, survey plan, client map)", 15000)

        def messages(self):
            import messages as MS
            MS.window(self); self.phone_status(); self.msg_count(0)

        def msg_count(self, n=None):
            try:
                if n is None:
                    import messages as MS
                    n = MS.check_all()
                    try:
                        import assistant as AS
                        AS.run_once(fetch=False)
                    except Exception as ex:
                        import phone_sync as PS; PS.log(f"Assistant: {ex}")
                self.msg_btn.setText(f"Messages ({n} new)" if n else "Messages")
                self.msg_btn.setStyleSheet("QPushButton{background:#C0392B;color:white;font-weight:700}" if n else "")
            except Exception:
                pass

        def invite(self):
            import phone_sync as PS
            if not PS.configured() and PS.setup() != 0:
                return
            os.environ["TAPEZA_ADMIN_INVITE"] = "1"
            try:
                PS.admin()
            finally:
                os.environ.pop("TAPEZA_ADMIN_INVITE", None); self.phone_status()

        def approve(self):
            import phone_sync as PS
            if not PS.configured() and PS.setup() != 0:
                return
            os.environ["TAPEZA_ADMIN_APPROVE"] = "1"
            try:
                PS.admin()
            finally:
                os.environ.pop("TAPEZA_ADMIN_APPROVE", None); self.phone_status()

        def selected(self):
            r = self.cur()
            self.selname.setText(f"{nice_name(r['title'])}  ·  {r['when'].strftime('%d %b %Y')}" if r else "")

        def survey(self):
            r = self.sel()
            if not r:
                return
            import survey_plan as SP
            QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
            try:
                d = SP.run(r["folder"], f"EPSG:{r['epsg']}", mode="drone")
                SP.run(r["folder"], f"EPSG:{r['epsg']}", mode="ground")
                try:                                          # the lines go to the phones with the project
                    import phone_extras as PE; PE.refresh(r["folder"], f"EPSG:{r['epsg']}")
                except Exception as ex:
                    print(f"Survey lines not sent to the phones: {ex}")
            except Exception as ex:
                QtWidgets.QApplication.restoreOverrideCursor(); QtWidgets.QMessageBox.warning(self, "Tapeza", f"Survey plan not made: {ex}"); return
            QtWidgets.QApplication.restoreOverrideCursor()
            png = os.path.join(r["folder"], "results", "Survey_plan_drone.png")
            open_path(png); open_path(os.path.join(r["folder"], "results"))

        def send_phones(self):
            r = self.sel()
            if not r:
                return
            import phone_sync as PS
            if not PS.configured() and PS.setup() != 0:
                return
            QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
            try:
                ok = PS.push(r["folder"])
            finally:
                QtWidgets.QApplication.restoreOverrideCursor()
            QtWidgets.QMessageBox.information(self, "Tapeza", "Sent to the phones." if ok else f"Not sent – details in {PS.LOGF}")
            self.phone_status()

        def send_reports(self):
            r = self.sel()
            if not r:
                return
            import phone_sync as PS
            if not PS.configured() and PS.setup() != 0:
                return
            PS.reports_dialog(self, r["folder"]); self.phone_status()

        def get_field(self, quiet):
            import field_inbox as FI, phone_sync as PS
            if not PS.config().get("inbox_repo"):
                self.fmsg.setText("Field data from the phones: arrives by itself once the inbox is set up (Phone users and projects › setup)")
                if not quiet:
                    PS.setup()
                return
            QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
            try:
                got = FI.fetch(quiet=True)
            except Exception as ex:
                got = None; self.fmsg.setText(f"Field data: could not check ({ex})")
            finally:
                QtWidgets.QApplication.restoreOverrideCursor()
            if got is None:
                return
            when = dt.datetime.now().strftime("%H:%M")
            self.msg_count()
            if FI.CMDS:
                self.phone_status()
                QtWidgets.QMessageBox.information(self, "Tapeza", "From your phone:\n\n" + "\n".join(FI.CMDS) +
                                                  "\n\nTick their projects in Phone users and projects, then Apply changes.")
            self.field_waiting()
            if not got:
                self.fmsg.setText(f"Field data from the phones: nothing new (checked {when})")
                return
            lines = []
            for who, run, n, fo in got:
                what = ", ".join(f"{v} {k}" for k, v in n.items()) or "nothing new"
                lines.append(f"{who}: {what} → " + ("field project " if fo else "") + os.path.basename(run))
                if not fo:
                    try:
                        import client_view as CV
                        CV.build(run)
                    except Exception:
                        pass
            self.fmsg.setText(f"Field data received {when}: {len(got)} upload(s)")
            self.fill()
            QtWidgets.QMessageBox.information(self, "Tapeza", "Field data received from the phones:\n\n" + "\n".join(lines) +
                                              "\n\nTo learn from the hits and misses and redesign holes, open the run in the full Tapeza "
                                              "window (Field menu). Field projects collected before a run: 'Field projects…'.")

        def field_waiting(self):
            """field projects that came from the phones and still need a Tapeza run"""
            try:
                import field_inbox as FI
                P = [p for p in FI.field_projects() if not os.path.exists(os.path.join(p["folder"], "joined_run.json"))]
            except Exception:
                P = []
            self.fp_btn.setVisible(bool(P))
            self.fp_btn.setText(f"Run Tapeza on {len(P)} field project{'s' if len(P) != 1 else ''} from the phones ›")

        def field_projects(self):
            import field_inbox as FI
            P = [p for p in FI.field_projects() if not os.path.exists(os.path.join(p["folder"], "joined_run.json"))]
            if not P:
                QtWidgets.QMessageBox.information(self, "Tapeza", "No field projects waiting. On the phone: Send › Start a field project; "
                                                  "the records come here by themselves."); return
            d = QtWidgets.QDialog(self); d.setWindowTitle("Field projects – collected before a Tapeza run"); d.resize(640, 360)
            v = QtWidgets.QVBoxLayout(d)
            v.addWidget(QtWidgets.QLabel("These areas were visited with the phone before any Tapeza run. Choose one and run Tapeza on it: "
                                         "the area around the field points becomes the claim, and the field records join the run."))
            lst = QtWidgets.QListWidget(); v.addWidget(lst, 1)
            for p in P:
                n = 0
                gp = os.path.join(p["folder"], "edits", "Phone_field_points.geojson")
                try:
                    n = len(json.load(open(gp, encoding="utf-8"))["features"])
                except Exception:
                    pass
                it = QtWidgets.QListWidgetItem(f"{p.get('project')}  ·  {n} field points  ·  by {p.get('by') or 'field team'}  ·  {str(p.get('updated', ''))[:16].replace('T', ' ')}")
                it.setData(Qt.UserRole, p); lst.addItem(it)
            lst.setCurrentRow(0)
            hb = QtWidgets.QHBoxLayout(); v.addLayout(hb)
            for txt, fn in [("Open folder", lambda: open_path(lst.currentItem().data(Qt.UserRole)["folder"])),
                            ("Run Tapeza on this area", lambda: (d.accept(), self.run_field(lst.currentItem().data(Qt.UserRole))))]:
                bt = QtWidgets.QPushButton(txt); bt.clicked.connect(fn); hb.addWidget(bt)
            hb.addStretch(1); cl = QtWidgets.QPushButton("Close"); cl.clicked.connect(d.reject); hb.addWidget(cl)
            d.exec()

        def run_field(self, p):
            WZ.PREFILL.clear(); WZ.PREFILL.update(name=p.get("project") or "", claim=p["area"] if os.path.exists(p["area"]) else "", field=p["folder"])
            self.new_claim()

        def fill(self, *a):
            allr = runs(); q = self.q.text().strip().lower() if hasattr(self, "q") else ""
            if not (hasattr(self, "allruns") and self.allruns.isChecked()):
                seen, keep = set(), []
                for r in allr:                                   # newest finished run of each claim (unfinished only if nothing else)
                    if r["claim"] in seen:
                        continue
                    fin = next((x for x in allr if x["claim"] == r["claim"] and x["finished"]), None)
                    keep.append(dict(fin or r, reruns=sum(1 for x in allr if x["claim"] == r["claim"]) - 1)); seen.add(r["claim"])
                allr = keep
            if q:
                allr = [r for r in allr if q in f"{r['title']} {r['deposit']} {r['when']:%d %b %Y} {os.path.basename(r['folder'])}".lower()]
            self.R = allr
            self.tbl.setRowCount(len(self.R))
            for i, r in enumerate(self.R):
                more = f"   (+{r['reruns']} older)" if r.get("reruns") else ""
                vals = [(r["title"] if self.allruns.isChecked() else nice_name(r["title"])) + more, r["deposit"], r["when"].strftime("%d %b %Y %H:%M"),
                        "" if r["n"] is None else str(r["n"]), "" if r["p1"] is None else str(r["p1"])]
                for j, val in enumerate(vals):
                    it = QtWidgets.QTableWidgetItem(val if r["finished"] or j else f"{val}  (not finished)")
                    if j >= 3:
                        it.setTextAlignment(Qt.AlignCenter)
                    self.tbl.setItem(i, j, it)
            if self.R:
                self.tbl.selectRow(0)
            self.status.showMessage(f"{len(self.R)} projects" + (f" matching '{q}'" if q else "") + f" · runs are in {HOME}")
            self.selected()

        def cur(self):
            i = self.tbl.currentRow()
            return self.R[i] if 0 <= i < len(getattr(self, "R", [])) else None

        def sel(self):
            r = self.cur()
            if not r:
                QtWidgets.QMessageBox.information(self, "Tapeza", "Choose a project in the list first.")
            return r

        def task(self, args, wait=True):
            cmd = WZ.exe_cmd() + args
            self.status.showMessage("Working…"); QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
            try:
                kw = {"creationflags": 0x08000000} if os.name == "nt" else {}
                p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", **kw) if wait else subprocess.Popen(cmd, **kw)
                return p
            finally:
                QtWidgets.QApplication.restoreOverrideCursor(); self.status.clearMessage()

        def client_map(self, r=None):
            r = r if isinstance(r, dict) else (self.cur() or next((x for x in runs() if x["finished"]), None))
            if not r:
                return
            if not r["finished"]:
                QtWidgets.QMessageBox.information(self, "Tapeza", "This run has no targets yet."); return
            import client_view as CV
            try:
                out = CV.build(r["folder"])
            except Exception as ex:
                QtWidgets.QMessageBox.warning(self, "Tapeza", f"The client map could not be made: {ex}"); return
            open_path(out); self.status.showMessage(f"Client map: {out}", 8000)

        def latest(self):
            fin = [r for r in runs() if r["finished"]]
            if not fin:
                QtWidgets.QMessageBox.information(self, "Tapeza", "No finished runs yet. Start with New claim."); return
            self.client_map(fin[0])

        def report(self):
            r = self.sel()
            if r and not open_path(os.path.join(r["folder"], "Spectral_Anomaly_Maps.pdf")):
                QtWidgets.QMessageBox.information(self, "Tapeza", "No report in this run yet.")

        def checks(self):
            r = self.sel()
            if not r:
                return
            p = os.path.join(r["folder"], "reports", "Data_checks.pdf")
            if not os.path.exists(p):
                if QtWidgets.QMessageBox.question(self, "Tapeza", "The data checks have not been run for this claim. Run them now (a few minutes)?") != QtWidgets.QMessageBox.Yes:
                    return
                self.task(["--task", "prioritise", "--checks", r["folder"], "--crs", f"EPSG:{r['epsg']}",
                           "--deposit", r["deposit"].replace(" ", "_") or "gold"])
            if not open_path(p):
                QtWidgets.QMessageBox.information(self, "Tapeza", "The data checks report was not made; see the run log.")

        def package(self):
            r = self.sel()
            if r and not open_path(os.path.join(r["folder"], "exports")):
                QtWidgets.QMessageBox.information(self, "Tapeza", "No exports in this run yet.")

        def folder(self):
            r = self.sel()
            if r:
                open_path(r["folder"])

        def new_claim(self):
            if not getattr(self, "_prefilled", False) and not WZ.PREFILL.get("field"):
                WZ.PREFILL.clear()
            W = WZ.gui()()
            WZ.PREFILL.clear()
            W.setWindowModality(Qt.ApplicationModal)
            W.finished.connect(lambda *_: self.fill())
            W.show(); self._wiz = W

        def import_claim(self):
            f, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Choose the file with the claim coordinates", HOME,
                                                         "Claim coordinates (*.kml *.kmz *.gpx *.csv *.txt *.xlsx *.xls *.dxf *.geojson *.json *.zip *.shp);;All files (*.*)")
            if not f:
                return
            arc = QtWidgets.QMessageBox.question(self, "Tapeza", "Are these UTM coordinates on the old Arc 1950 datum (old surveys, Mining Commissioner maps)?") == QtWidgets.QMessageBox.Yes
            z, ok = QtWidgets.QInputDialog.getItem(self, "Tapeza", "UTM zone if the file gives X/Y without a zone:", ["35", "36"], 0, False)
            if not ok:
                return
            import claim_import as CI
            try:
                info = CI.run(f, arc, z)
                QtWidgets.QMessageBox.information(self, "Tapeza", f"Claim read: {info['corners']} corners, {info['area_ha']} ha.\n\n"
                                                  f"Boundary file: {info['geojson']}\n"
                                                  + ("The corners are on the clipboard.\n" if info.get("clipboard") else "")
                                                  + "\nUse New claim to run it, or the full Tapeza window.")
            except Exception as ex:
                QtWidgets.QMessageBox.warning(self, "Tapeza", f"Could not read the claim: {ex}")

        def phone(self):
            import phone_sync as PS
            if not PS.configured() and PS.setup() != 0:
                return
            PS.admin()

        def expert(self):
            if self.show_expert:
                self.show_expert(); return
            cmd = WZ.exe_cmd()
            if os.environ.get("TAPEZA_EXE") or not getattr(sys, "frozen", False):
                QtWidgets.QMessageBox.information(self, "Tapeza", "Start Tapeza from its normal shortcut."); return
            kw = {"creationflags": 0x00000008} if os.name == "nt" else {}
            subprocess.Popen(cmd, **kw)

    return Home


def main():
    from PySide6 import QtWidgets
    app = QtWidgets.QApplication.instance() or QtWidgets.QApplication(sys.argv)
    H = gui()(); H.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
