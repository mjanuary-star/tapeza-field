"""Tapeza - messages between the administrator and the field teams.

Messages travel through the inbox repository, locked so only the right people can read them:
  chat/p-<project code>/...   the project team (everyone assigned to the project, and you) - locked with the project's key
  chat/u-<person id>/...      one person and the administrator - locked with that person's own inbox key
Each message is one small file: {"from", "name", "text", "kind" (message, query, request), "at", "project"}.
"""
import base64, datetime as dt, json, os, re, secrets, sys

import phone_sync as PS

STORE = os.path.join(PS.HOME, "messages")
KINDS = ["message", "query", "request"]
ME_NAME = "Martin January (administrator)"


def threads(c=None):
    """[{id, title, key, kind}] - every conversation the administrator can read"""
    c = c or PS.config(); K = PS.load_keys(); T = []
    for rid, p in c.get("projects", {}).items():
        if rid in K and p.get("code") and not rid.startswith("_"):
            team = [u["name"] for u in c.get("users", []) if u["id"] in c.get("assign", {}).get(rid, [])]
            T.append({"id": f"p-{p['code']}", "title": f"{p.get('title', rid)} – project team", "key": K[rid], "kind": "project",
                      "people": team})
    up = PS.upload_keys()
    for u in c.get("users", []):
        if u["id"] != PS.ADMIN and u["id"] in up:
            T.append({"id": f"u-{u['id']}", "title": u["name"], "key": up[u["id"]], "kind": "person", "people": [u["name"]]})
    return T


def _cache(tid):
    try:
        return json.load(open(os.path.join(STORE, f"{tid}.json"), encoding="utf-8"))
    except Exception:
        return {"msgs": {}, "read": ""}


def _save(tid, d):
    os.makedirs(STORE, exist_ok=True)
    json.dump(d, open(os.path.join(STORE, f"{tid}.json"), "w", encoding="utf-8"))


def fetch(t, c=None):
    """new messages in one conversation -> all messages, oldest first"""
    c = c or PS.config(); repo, tok = c.get("inbox_repo"), PS.secret_get(PS.T_TOKEN)
    d = _cache(t["id"])
    if not (repo and tok):
        return d
    code, files = PS.gh("GET", f"/repos/{repo}/contents/chat/{t['id']}", tok)
    if code == 200 and isinstance(files, list):
        key = base64.b64decode(t["key"])
        for f in files:
            n = f["name"]
            if not n.endswith(".tpz") or n in d["msgs"]:
                continue
            raw, _ = PS.get_file(repo, f"chat/{t['id']}/{n}", tok)
            try:
                m = json.loads(PS.unlock_key(raw, key).decode("utf-8"))
                d["msgs"][n] = {k: str(m.get(k, ""))[:4000] for k in ("from", "name", "text", "kind", "at", "project")}
                if isinstance(m.get("pos"), list) and len(m["pos"]) >= 2:
                    d["msgs"][n]["pos"] = [float(x) for x in m["pos"][:3]]
            except Exception:
                d["msgs"][n] = {"from": "?", "name": "?", "text": "(could not be opened – locked with an older key)", "kind": "message",
                                "at": n[:4] + "-" + n[4:6] + "-" + n[6:8], "project": ""}
        _save(t["id"], d)
    return d


def ordered(d):
    return [d["msgs"][k] | {"file": k} for k in sorted(d["msgs"])]


def unread(t, d=None):
    d = d or _cache(t["id"])
    return sum(1 for k, m in d["msgs"].items() if k > d.get("read", "") and m.get("from") not in (PS.ADMIN, "assistant"))


def mark_read(t):
    d = _cache(t["id"])
    if d["msgs"]:
        d["read"] = max(d["msgs"]); _save(t["id"], d)


def send(t, text, kind="message", c=None):
    return send_as(t, text, ME_NAME, PS.ADMIN, c, kind)


def send_as(t, text, name, sender, c=None, kind="message", after="", extra=None):
    c = c or PS.config(); repo, tok = c.get("inbox_repo"), PS.secret_get(PS.T_TOKEN)
    if not (repo and tok):
        raise RuntimeError("messages need the inbox repository (Phone sync setup)")
    at = dt.datetime.now().isoformat(timespec="seconds")
    m = {"from": sender, "name": name, "text": text.strip()[:4000], "kind": kind if kind in KINDS else "message", "at": at,
         "project": t["title"].replace(" – project team", "") if t["kind"] == "project" else ""}
    if extra:
        m.update(extra)
    stamp = re.sub(r"\D", "", at)[:14]
    if after and stamp <= after[:14]:                  # always listed after the message it answers
        stamp = (dt.datetime.strptime(after[:14], "%Y%m%d%H%M%S") + dt.timedelta(seconds=1)).strftime("%Y%m%d%H%M%S")
    n = stamp + f"_{sender}_{secrets.token_hex(3)}.tpz"
    PS.put_file(repo, f"chat/{t['id']}/{n}", PS.lock_key(json.dumps(m).encode(), base64.b64decode(t["key"])), tok, "Message")
    d = _cache(t["id"]); d["msgs"][n] = m
    if sender == PS.ADMIN:
        d["read"] = max(d["read"], n)
    _save(t["id"], d)
    return m


def check_all():
    """fetch every conversation; returns total unread"""
    c = PS.config(); n = 0
    if not c.get("inbox_repo"):
        return 0
    for t in threads(c):
        try:
            n += unread(t, fetch(t, c))
        except Exception as ex:
            PS.log(f"Messages for {t['title']} not read: {ex}")
    return n


def window(parent=None):
    from PySide6 import QtCore, QtGui, QtWidgets
    c = PS.config()
    if not c.get("inbox_repo"):
        QtWidgets.QMessageBox.information(parent, "Tapeza", "Messages travel through the inbox repository. Set it in Phone sync setup first.")
        return
    d = QtWidgets.QDialog(parent); d.setWindowTitle("Tapeza – messages"); d.resize(860, 560)
    h = QtWidgets.QHBoxLayout(d)
    left = QtWidgets.QListWidget(); left.setMaximumWidth(290); h.addWidget(left)
    rv = QtWidgets.QVBoxLayout(); h.addLayout(rv, 1)
    head = QtWidgets.QLabel(""); head.setWordWrap(True); rv.addWidget(head)
    view = QtWidgets.QTextBrowser(); rv.addWidget(view, 1)
    row = QtWidgets.QHBoxLayout()
    kind = QtWidgets.QComboBox(); kind.addItems(["Message", "Query", "Request"]); row.addWidget(kind)
    box = QtWidgets.QLineEdit(); box.setPlaceholderText("Type a message and press Enter"); row.addWidget(box, 1)
    sb = QtWidgets.QPushButton("Send"); row.addWidget(sb)
    ab = QtWidgets.QPushButton("Assistant…"); row.addWidget(ab)
    rv.addLayout(row)
    T = threads(c)
    colours = {"query": "#1F6FB2", "request": "#B5651D", "message": "#1F3864"}

    def fill_left():
        cur = left.currentRow(); left.clear()
        for t in T:
            u = unread(t)
            it = QtWidgets.QListWidgetItem(("👥 " if t["kind"] == "project" else "👤 ") + t["title"] + (f"   ({u} new)" if u else ""))
            f = it.font(); f.setBold(bool(u)); it.setFont(f); left.addItem(it)
        left.setCurrentRow(cur if 0 <= cur < len(T) else 0)

    def show(i):
        if i < 0 or i >= len(T):
            return
        t = T[i]; msgs = ordered(_cache(t["id"]))
        head.setText(f"<b>{t['title']}</b><br><span style='color:#5B6475'>" +
                     ("Team: you, " + ", ".join(t["people"]) if t["kind"] == "project" and t["people"] else
                      "Only you on this project so far" if t["kind"] == "project" else "Only you and this person") + "</span>")
        html = []
        for m in msgs:
            me = m.get("from") == PS.ADMIN
            if m.get("from") == "assistant":
                m = m | {"name": "🤖 " + m.get("name", "Assistant")}
            tag = "" if m.get("kind") in ("", "message") else f"<b style='color:{colours.get(m['kind'], '#333')}'>{m['kind'].upper()}</b> · "
            html.append(f"<div style='margin:6px 0;{'text-align:right' if me else ''}'><span style='color:#5B6475;font-size:11px'>"
                        f"{'You' if me else _esc(m.get('name', '?'))} · {m.get('at', '').replace('T', ' ')[:16]}</span><br>"
                        f"<span style='background:{'#E6EEF8' if me else '#F3F0E6'}'>&nbsp;{tag}{_esc(m.get('text', ''))}&nbsp;</span></div>")
        view.setHtml("".join(html) or "<p style='color:#5B6475'>No messages yet.</p>")
        view.verticalScrollBar().setValue(view.verticalScrollBar().maximum())
        mark_read(t)
        it = left.item(i)
        if it:
            f = it.font(); f.setBold(False); it.setFont(f); it.setText(it.text().split("   (")[0])

    def refresh():
        QtWidgets.QApplication.setOverrideCursor(QtCore.Qt.WaitCursor)
        try:
            for t in T:
                try:
                    fetch(t, c)
                except Exception as ex:
                    PS.log(f"Messages not read: {ex}")
        finally:
            QtWidgets.QApplication.restoreOverrideCursor()
        i = left.currentRow(); fill_left(); show(left.currentRow() if i < 0 else i)

    def do_send():
        i = left.currentRow(); txt = box.text().strip()
        if i < 0 or not txt:
            return
        try:
            send(T[i], txt, kind.currentText().lower(), c); box.clear(); show(i)
        except Exception as ex:
            QtWidgets.QMessageBox.warning(d, "Tapeza", f"Not sent: {ex}")

    def assistant():
        import assistant as AS
        AS.settings_dialog(d)
    ab.clicked.connect(assistant)
    left.currentRowChanged.connect(show); sb.clicked.connect(do_send); box.returnPressed.connect(do_send)
    tm = QtCore.QTimer(d); tm.timeout.connect(refresh); tm.start(60000)
    if not T:
        head.setText("No conversations yet: send a project to the phones or add people first.")
    fill_left(); QtCore.QTimer.singleShot(50, refresh)
    d.exec()


def _esc(t):
    return (t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br>"))


if __name__ == "__main__":
    from PySide6 import QtWidgets
    app = QtWidgets.QApplication.instance() or QtWidgets.QApplication(sys.argv)
    window()
