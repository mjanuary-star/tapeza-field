"""Send projects to the Tapeza Field phone app, encrypted, through the GitHub site that hosts the app –
each person sees only the projects you assign to them.

Tapeza.exe --task prioritise --sync setup          one-time: repository, GitHub token, your own passphrase
Tapeza.exe --task prioritise --sync users          the tick grid: people (with their passphrases) x projects
Tapeza.exe --task prioritise --sync push <run>     send one run (done automatically after exports and data checks)
Tapeza.exe --task prioritise --sync all            send every finished run
Tapeza.exe --task prioritise --sync remove <run>   take a run off the site
Tapeza.exe --task prioritise --sync status

How it is locked: every project has its own random 256-bit key (AES-256-CTR + HMAC-SHA256) and is stored as
projects/<random code>.tpz. Every person has a list, projects/u-<code>.tpz, locked with that person's passphrase
(PBKDF2-SHA256, 200 000 rounds) and holding only the names and keys of the projects assigned to them; the file name
is also worked out from the passphrase, so the phone needs nothing but the passphrase. You (the administrator) see
every project. When someone loses access to a project, the project gets a new key and is uploaded again, so their old
list no longer opens it (a copy already loaded on their phone stays there). The GitHub token and all passphrases are
kept in Windows Credential Manager; project keys in %USERPROFILE%/Tapeza/phone_keys.json.
"""
import base64, datetime as dt, glob, hashlib, hmac, io, json, os, re, struct, sys, urllib.error, urllib.request, zipfile

HOME = os.path.join(os.path.expanduser("~"), "Tapeza")
CFG = os.path.join(HOME, "phone_sync.json")
T_TOKEN, T_PASS, T_PHONETOK = "Tapeza: GitHub", "Tapeza: phone passphrase", "Tapeza: phone upload token"
MAGIC, ROUNDS = b"TPZ1", 200000
_MEM = {}


LOGF = os.path.join(os.path.expanduser("~"), "Tapeza", "phone_sync_log.txt")
ERRS = []


def log(*a):
    t = " ".join(str(x) for x in a)
    print(t, flush=True)
    try:
        os.makedirs(os.path.dirname(LOGF), exist_ok=True)
        with open(LOGF, "a", encoding="utf-8") as f:
            f.write(f"{dt.datetime.now():%Y-%m-%d %H:%M:%S}  {t}\n")
    except Exception:
        pass


# ------------------------------------------------------------------ secrets (Windows Credential Manager)
def _wc():
    try:
        import win32cred
        return win32cred
    except Exception:
        return None


# Windows Credential Manager straight through advapi32 (pywin32's CredRead needs win32timezone, which the build lacks)
def _adv():
    if os.name != "nt":
        return None
    try:
        import ctypes
        from ctypes import wintypes as W

        class CRED(ctypes.Structure):
            _fields_ = [("Flags", W.DWORD), ("Type", W.DWORD), ("TargetName", W.LPWSTR), ("Comment", W.LPWSTR),
                        ("LastWritten", W.FILETIME), ("CredentialBlobSize", W.DWORD), ("CredentialBlob", ctypes.POINTER(ctypes.c_ubyte)),
                        ("Persist", W.DWORD), ("AttributeCount", W.DWORD), ("Attributes", ctypes.c_void_p),
                        ("TargetAlias", W.LPWSTR), ("UserName", W.LPWSTR)]
        a = ctypes.WinDLL("advapi32", use_last_error=True)
        a.CredReadW.argtypes = [W.LPCWSTR, W.DWORD, W.DWORD, ctypes.POINTER(ctypes.POINTER(CRED))]; a.CredReadW.restype = W.BOOL
        a.CredWriteW.argtypes = [ctypes.POINTER(CRED), W.DWORD]; a.CredWriteW.restype = W.BOOL
        a.CredDeleteW.argtypes = [W.LPCWSTR, W.DWORD, W.DWORD]; a.CredDeleteW.restype = W.BOOL
        a.CredFree.argtypes = [ctypes.c_void_p]; a.CredFree.restype = None
        return ctypes, CRED, a
    except Exception as ex:
        log(f"Windows Credential Manager could not be opened: {ex}")
        return None


def secret_get(target):
    A = _adv()
    if A is None:
        env = {T_TOKEN: "TAPEZA_GITHUB_TOKEN", T_PASS: "TAPEZA_PHONE_PASS"}.get(target)
        return _MEM.get(target) or (os.environ.get(env) if env else None)
    ctypes, CRED, a = A
    p = ctypes.POINTER(CRED)()
    if not a.CredReadW(target, 1, 0, ctypes.byref(p)):            # 1 = CRED_TYPE_GENERIC
        e = ctypes.get_last_error()
        if e != 1168 and target in (T_TOKEN, T_PASS):              # 1168 = not found
            log(f"Could not read '{target}' from Windows Credential Manager (error {e})")
        return None
    try:
        c = p.contents
        raw = bytes(c.CredentialBlob[:c.CredentialBlobSize]) if c.CredentialBlobSize else b""
    finally:
        a.CredFree(p)
    try:
        return raw.decode("utf-16-le")
    except Exception:
        return raw.decode("utf-8", "replace")


def secret_set(target, value, user="tapeza"):
    A = _adv()
    if A is None:
        log("Windows Credential Manager is not available; keeping the secret for this session only.")
        _MEM[target] = value; return
    ctypes, CRED, a = A
    blob = value.encode("utf-16-le"); buf = (ctypes.c_ubyte * len(blob)).from_buffer_copy(blob)
    c = CRED(); c.Type = 1; c.TargetName = target; c.UserName = user; c.Persist = 2      # 2 = CRED_PERSIST_LOCAL_MACHINE
    c.Comment = "Used by Tapeza to send projects to the phone app"
    c.CredentialBlobSize = len(blob); c.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte))
    if not a.CredWriteW(ctypes.byref(c), 0):
        raise RuntimeError(f"Windows Credential Manager refused to save '{target}' (error {ctypes.get_last_error()})")
    if secret_get(target) != value:
        raise RuntimeError(f"'{target}' was saved but could not be read back")


def config():
    try:
        return json.load(open(CFG, encoding="utf-8"))
    except Exception:
        return {}


def configured():
    c = config()
    return bool(c.get("repo") and c.get("enabled", True) and secret_get(T_TOKEN) and secret_get(T_PASS))


# ------------------------------------------------------------------ encryption
_SBOX = None


def _aes_tables():
    global _SBOX
    if _SBOX:
        return _SBOX
    sbox = [0] * 256
    p = q = 1
    while True:
        p = p ^ ((p << 1) & 0xFF) ^ (0x1B if p & 0x80 else 0)
        q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 0xFF
        if q & 0x80:
            q ^= 0x09
        x = q ^ ((q << 1) | (q >> 7)) & 0xFF ^ ((q << 2) | (q >> 6)) & 0xFF ^ ((q << 3) | (q >> 5)) & 0xFF ^ ((q << 4) | (q >> 4)) & 0xFF
        sbox[p] = (x ^ 0x63) & 0xFF
        if p == 1:
            break
    sbox[0] = 0x63
    _SBOX = sbox
    return sbox


def _xt(a):
    return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else a << 1


def _expand(key):
    S = _aes_tables()
    nk, nr = len(key) // 4, len(key) // 4 + 6
    w = [list(key[4 * i:4 * i + 4]) for i in range(nk)]
    rc = 1
    for i in range(nk, 4 * (nr + 1)):
        t = list(w[i - 1])
        if i % nk == 0:
            t = [S[b] for b in t[1:] + t[:1]]; t[0] ^= rc; rc = _xt(rc)
        elif nk > 6 and i % nk == 4:
            t = [S[b] for b in t]
        w.append([w[i - nk][j] ^ t[j] for j in range(4)])
    return [sum(w[4 * r:4 * r + 4], []) for r in range(nr + 1)]


def _enc_block(rk, blk):
    S = _aes_tables()
    s = [b ^ k for b, k in zip(blk, rk[0])]
    nr = len(rk) - 1
    for r in range(1, nr + 1):
        s = [S[b] for b in s]
        s = [s[(i + 4 * (i % 4)) % 16] for i in range(16)]           # shift rows (column-major state)
        if r != nr:
            m = []
            for c in range(4):
                a = s[4 * c:4 * c + 4]; t = a[0] ^ a[1] ^ a[2] ^ a[3]
                m += [a[0] ^ t ^ _xt(a[0] ^ a[1]), a[1] ^ t ^ _xt(a[1] ^ a[2]), a[2] ^ t ^ _xt(a[2] ^ a[3]), a[3] ^ t ^ _xt(a[3] ^ a[0])]
            s = m
        s = [b ^ k for b, k in zip(s, rk[r])]
    return bytes(s)


def aes_ctr(key, iv, data):
    try:
        from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
        e = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
        return e.update(data) + e.finalize()
    except Exception:
        pass
    rk = _expand(key)
    ctr = int.from_bytes(iv, "big")
    out = bytearray(len(data))
    for i in range(0, len(data), 16):
        ks = _enc_block(rk, ((ctr + i // 16) % (1 << 128)).to_bytes(16, "big"))
        chunk = data[i:i + 16]
        out[i:i + len(chunk)] = bytes(a ^ b for a, b in zip(chunk, ks))
    return bytes(out)


def keys(passphrase, salt):
    k = hashlib.pbkdf2_hmac("sha256", passphrase.encode("utf-8"), salt, ROUNDS, 64)
    return k[:32], k[32:]


def lock(data, passphrase):
    salt, iv = os.urandom(16), os.urandom(16)
    ek, mk = keys(passphrase, salt)
    ct = aes_ctr(ek, iv, data)
    head = MAGIC + salt + iv
    return head + ct + hmac.new(mk, head + ct, hashlib.sha256).digest()


def unlock(blob, passphrase):
    if blob[:4] != MAGIC:
        raise ValueError("not a Tapeza file")
    salt, iv, ct, tag = blob[4:20], blob[20:36], blob[36:-32], blob[-32:]
    ek, mk = keys(passphrase, salt)
    if not hmac.compare_digest(tag, hmac.new(mk, blob[:-32], hashlib.sha256).digest()):
        raise ValueError("wrong passphrase or damaged file")
    return aes_ctr(ek, iv, ct)


# ------------------------------------------------------------------ GitHub
def gh(method, path, token, body=None):
    req = urllib.request.Request("https://api.github.com" + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
                                          "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Tapeza"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            t = r.read()
            return r.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:
            return e.code, {}


def get_file(repo, path, token):
    code, j = gh("GET", f"/repos/{repo}/contents/{path}", token)
    if code == 200 and isinstance(j, dict):
        raw = base64.b64decode(j.get("content", "")) if j.get("content") else None
        if raw is None and j.get("git_url"):
            c2, b = gh("GET", j["git_url"].replace("https://api.github.com", ""), token)
            raw = base64.b64decode(b.get("content", "")) if c2 == 200 else None
        return raw, j.get("sha")
    return None, None


def put_file(repo, path, data, token, msg):
    _, sha = get_file(repo, path, token)
    body = {"message": msg, "content": base64.b64encode(data).decode()}
    if sha:
        body["sha"] = sha
    code, j = gh("PUT", f"/repos/{repo}/contents/{path}", token, body)
    if code not in (200, 201):
        raise RuntimeError(f"GitHub refused {path}: {code} {j.get('message', '')}")


def delete_file(repo, path, token, msg):
    _, sha = get_file(repo, path, token)
    if sha:
        gh("DELETE", f"/repos/{repo}/contents/{path}", token, {"message": msg, "sha": sha})



def secret_del(target):
    A = _adv()
    if A is None:
        _MEM.pop(target, None); return
    A[2].CredDeleteW(target, 1, 0)


def save_config(c):
    os.makedirs(HOME, exist_ok=True)
    json.dump(c, open(CFG, "w", encoding="utf-8"), indent=1)


# ------------------------------------------------------------------ per-project keys and per-user lists
KEYS = os.path.join(HOME, "phone_keys.json")
ADMIN = "admin"
WORDS = ("amber basalt beacon cobalt copper dolerite emerald falcon granite gravel harbour hilltop indigo jasper kopje "
         "lantern marble meadow nickel ochre olive pebble quartz river saddle shale silver summit tamarind timber "
         "umber valley willow zebra baobab msasa mopane impala kudu eland sable acacia tsetse riverbed ridge reef "
         "anvil compass hammer lens drill core shaft adit dyke vein lode").split()


def site_url(c=None):
    c = c or config()
    owner, _, name = (c.get("repo") or "mjanuary-star/tapeza-field").partition("/")
    return f"https://{owner.lower()}.github.io/{name}/"


def norm_phone(p):
    """digits only; Zimbabwe numbers written 07… become 2637…"""
    d = re.sub(r"\D", "", str(p or ""))
    if d.startswith("00"):
        d = d[2:]
    if len(d) == 10 and d.startswith("0"):
        d = "263" + d[1:]
    return d


def norm_email(e):
    e = str(e or "").strip().lower()
    return e if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", e) else ""


def invite_link(c, pw):
    return site_url(c) + "#join=" + base64.urlsafe_b64encode(pw.encode()).decode().rstrip("=")


def invite_text(c, name, pw, sender="Martin January"):
    first = (name or "").split()[0] if name else ""
    return (f"Hi {first}, {sender} has invited you to Tapeza Field, the phone app for checking exploration targets in the field.\n\n"
            f"1. Open this link on your phone: {invite_link(c, pw)}\n"
            "2. Confirm your phone number or email when it asks.\n"
            "3. Add it to your home screen – iPhone: Safari › Share › Add to Home Screen. Android: Chrome › ⋮ › Install app.\n\n"
            f"Your projects appear once they are assigned to you. You can also start a field project and send the data back.\n"
            f"If the app asks for a passcode: {pw}\n\nKeep this message private – it is your key to the app.")


def add_invited(c, name, phone="", email="", pw=None, assign=(), by="laptop"):
    """a new person with a passcode; returns (uid, pw). Caller writes the lists (rebuild_lists) afterwards."""
    phone, email = norm_phone(phone), norm_email(email)
    if not (phone or email):
        raise ValueError("give a phone number or an email address (or both)")
    for u in c.get("users", []):
        if (phone and u.get("phone") == phone) or (email and u.get("email") == email):
            raise ValueError(f"{u['name']} already has that phone number or email")
    pw = pw or make_passphrase()
    uid = hashlib.sha256((name + os.urandom(8).hex()).encode()).hexdigest()[:10]
    secret_set(f"Tapeza: phone user {uid}", pw, name)
    c.setdefault("users", []).append({"id": uid, "name": name, "phone": phone, "email": email, "invited": dt.date.today().isoformat(),
                                      "invited_from": by, "added": dt.date.today().isoformat()})
    for rid in assign:
        c.setdefault("assign", {}).setdefault(rid, []).append(uid)
    if c.get("default") == "all":
        for rid in c.get("projects", {}):
            if uid not in c.setdefault("assign", {}).setdefault(rid, []):
                c["assign"][rid].append(uid)
    log(f"Invited {name} ({', '.join(x for x in (phone, email) if x)}) from the {by}")
    return uid, pw


def make_passphrase():
    import secrets
    return "-".join(secrets.choice(WORDS) for _ in range(3)) + "-" + str(secrets.randbelow(90) + 10)


def user_code(pw):
    """the file name of a user's project list, worked out from the passphrase (slow on purpose)"""
    return hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), b"tapeza-user-index", 100000, 8).hex()


def lock_key(data, key):
    iv = os.urandom(16)
    ek, mk = hashlib.sha256(key + b"enc").digest(), hashlib.sha256(key + b"mac").digest()
    ct = aes_ctr(ek, iv, data)
    head = b"TPZ2" + iv
    return head + ct + hmac.new(mk, head + ct, hashlib.sha256).digest()


def unlock_key(blob, key):
    if blob[:4] != b"TPZ2":
        raise ValueError("not a project file")
    ek, mk = hashlib.sha256(key + b"enc").digest(), hashlib.sha256(key + b"mac").digest()
    if not hmac.compare_digest(blob[-32:], hmac.new(mk, blob[:-32], hashlib.sha256).digest()):
        raise ValueError("wrong key")
    return aes_ctr(ek, blob[4:20], blob[20:-32])


def load_keys():
    try:
        return json.load(open(KEYS, encoding="utf-8"))
    except Exception:
        return {}


def save_keys(k):
    os.makedirs(HOME, exist_ok=True)
    json.dump(k, open(KEYS, "w", encoding="utf-8"))


def upload_keys():
    """each person's key for locking the field data their phone sends back (made when first needed)"""
    return load_keys().get("_upload", {})


def upload_key(uid):
    K = load_keys(); U = K.setdefault("_upload", {})
    if uid not in U:
        U[uid] = base64.b64encode(os.urandom(32)).decode(); save_keys(K)
    return U[uid]


# ------------------------------------------------------------------ phones that asked for access (signed in with their own key)
_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
_A = _P - 3
_B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
_G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
      0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _ec_add(p, q):
    if p is None:
        return q
    if q is None:
        return p
    if p[0] == q[0] and (p[1] + q[1]) % _P == 0:
        return None
    if p == q:
        l = (3 * p[0] * p[0] + _A) * pow(2 * p[1], -1, _P) % _P
    else:
        l = (q[1] - p[1]) * pow(q[0] - p[0], -1, _P) % _P
    x = (l * l - p[0] - q[0]) % _P
    return x, (l * (p[0] - x) - p[1]) % _P


def _ec_mul(k, p):
    r = None
    while k:
        if k & 1:
            r = _ec_add(r, p)
        p = _ec_add(p, p); k >>= 1
    return r


def _pt(raw):
    if len(raw) != 65 or raw[0] != 4:
        raise ValueError("not a phone key")
    x, y = int.from_bytes(raw[1:33], "big"), int.from_bytes(raw[33:], "big")
    if (y * y - (x * x * x + _A * x + _B)) % _P:
        raise ValueError("not a phone key")
    return x, y


def _raw(p):
    return b"\x04" + p[0].to_bytes(32, "big") + p[1].to_bytes(32, "big")


def device_lock(data, pub_raw):
    """lock data so that only the phone holding the matching private key can open it (ECDH P-256 + the TPZ2 lock)"""
    q = _pt(pub_raw)
    e = int.from_bytes(os.urandom(32), "big") % (_N - 1) + 1
    shared = _ec_mul(e, q)[0].to_bytes(32, "big")
    return b"TPZ3" + _raw(_ec_mul(e, _G)) + lock_key(data, shared)


def device_unlock(blob, priv):          # for tests: the phone does this in the browser
    shared = _ec_mul(priv, _pt(blob[4:69]))[0].to_bytes(32, "big")
    return unlock_key(blob[69:], shared)


def device_file(pub_b64):
    return "d-" + hashlib.sha256(base64.b64decode(pub_b64)).hexdigest()[:24] + ".tpz"


def request_code(pub_b64):
    h = hashlib.sha256(base64.b64decode(pub_b64)).hexdigest().upper()
    return h[:3] + "-" + h[3:6]


def parse_request(text):
    """'TAPEZA-REQUEST:<base64url json>' as sent from the phone app -> {name, contact, pub, code}"""
    m = re.search(r"TAPEZA-REQUEST:([A-Za-z0-9_\-]+=*)", text or "")
    if not m:
        raise ValueError("No Tapeza access request found. Paste the whole message the person sent from the phone app.")
    t = m.group(1); t += "=" * (-len(t) % 4)
    try:
        j = json.loads(base64.urlsafe_b64decode(t).decode("utf-8"))
        pub = j["k"]; _pt(base64.b64decode(pub))
    except Exception:
        raise ValueError("The request is damaged (part of the message may be missing). Ask the person to send it again.")
    name = str(j.get("n", "")).strip()[:60] or "Phone user"
    return {"name": name, "contact": str(j.get("c", "")).strip()[:80], "pub": pub, "code": request_code(pub),
            "phone": norm_phone(j.get("p", "")), "email": norm_email(j.get("e", "")), "asked": str(j.get("t", ""))[:20]}


def approve_request(c, req):
    """add a person who asked from their phone; returns their id (they then need projects ticked + Apply)"""
    for u in c.get("users", []):
        if u.get("pub") == req["pub"]:
            return u["id"]
    uid = hashlib.sha256((req["name"] + req["pub"]).encode()).hexdigest()[:10]
    c.setdefault("users", []).append({"id": uid, "name": req["name"], "contact": req["contact"], "pub": req["pub"],
                                      "phone": req.get("phone", ""), "email": req.get("email", ""),
                                      "code": req["code"], "added": dt.date.today().isoformat()})
    if c.get("default") == "all":
        for rid in c.get("projects", {}):
            c.setdefault("assign", {}).setdefault(rid, []).append(uid)
    log(f"Approved access request from {req['name']} (code {req['code']})")
    return uid


def users(c=None):
    c = c or config()
    return [{"id": ADMIN, "name": "Me (administrator)"}] + list(c.get("users", []))


def user_pass(uid):
    return secret_get(T_PASS) if uid == ADMIN else secret_get(f"Tapeza: phone user {uid}")


def code_for(run_id):
    return hashlib.sha256(("tapeza:" + run_id + os.urandom(8).hex()).encode()).hexdigest()[:16]


def ctx():
    c = config()
    return c, c["repo"], secret_get(T_TOKEN)


def rebuild_lists(c=None):
    """write one locked project list per person (you see everything)"""
    c, repo, tok = (c, c["repo"], secret_get(T_TOKEN)) if c else ctx()
    K = load_keys(); P = c.get("projects", {}); A = c.get("assign", {})
    codes = c.get("codes", {}); new_codes = {}
    if not tok:
        raise RuntimeError("the GitHub token could not be read back from Windows Credential Manager")
    fname = lambda v: v.get("file") or f"u-{v['code']}.tpz"
    for u in users(c):
        pw = None if u.get("pub") else user_pass(u["id"])
        if u.get("pub"):
            fn = device_file(u["pub"]); ph = "device"
        elif not pw:
            if u["id"] == ADMIN:
                raise RuntimeError("your own passphrase could not be read back from Windows Credential Manager")
            log(f"No passphrase stored for {u['name']}; their list was not written.")
            continue
        else:
            ph = hashlib.sha256(pw.encode()).hexdigest(); old = codes.get(u["id"], {})
            fn = fname(old) if old.get("pwhash") == ph and (old.get("file") or old.get("code")) else f"u-{user_code(pw)}.tpz"
        mine = [dict(P[r], key=K[r]) for r in P if r in K and not r.startswith("_") and (u["id"] == ADMIN or u["id"] in A.get(r, []))]
        mine.sort(key=lambda p: p.get("updated", ""), reverse=True)
        doc = {"user": u["name"], "uid": u["id"], "projects": [{k: v for k, v in p.items() if k != "folder"} for p in mine],
               "updated": dt.datetime.now().isoformat(timespec="seconds")}
        if c.get("inbox_repo") and secret_get(T_PHONETOK):       # how this phone sends field data back
            doc["inbox"] = {"repo": c["inbox_repo"], "token": secret_get(T_PHONETOK), "key": upload_key(u["id"])}
        doc["phone"], doc["email"] = u.get("phone", ""), u.get("email", "")
        if u["id"] == ADMIN and doc.get("inbox"):           # your phone can read and answer each person's messages
            up = upload_keys()
            doc["dm"] = [{"uid": v["id"], "name": v["name"], "key": upload_key(v["id"])} for v in c.get("users", []) if v["id"] != ADMIN]
        for p in doc["projects"]:                          # who is on each project (names only), for the team chat
            p["team"] = [v["name"] for v in c.get("users", []) if v["id"] in A.get(p["id"], [])]
        body = json.dumps(doc).encode()
        put_file(repo, f"projects/{fn}", device_lock(body, base64.b64decode(u["pub"])) if u.get("pub") else lock(body, pw),
                 tok, "Update a project list")
        new_codes[u["id"]] = {"file": fn, "pwhash": ph}
    for uid, v in codes.items():                     # lists of removed people, or old passphrases
        if uid not in new_codes or fname(new_codes[uid]) != fname(v):
            delete_file(repo, f"projects/{fname(v)}", tok, "Remove an old project list")
    c["codes"] = new_codes
    _, legacy = get_file(repo, "projects/index.tpz", tok)
    if legacy:
        delete_file(repo, "projects/index.tpz", tok, "Replace the shared list with lists per person")
    save_config(c)


def run_meta(run):
    pz = os.path.join(run, "exports", "Phone_package.zip")
    if not os.path.exists(pz):
        return None, None
    with zipfile.ZipFile(pz) as z:
        meta = json.loads(z.read("project.json")) if "project.json" in z.namelist() else {}
        n = p1 = None
        if "Targets_for_phone.csv" in z.namelist():
            import csv
            rows = list(csv.DictReader(io.StringIO(z.read("Targets_for_phone.csv").decode("utf-8"))))
            n = len(rows); p1 = sum(1 for r in rows if str(r.get("priority", "")).strip() in ("1", "1.0"))
    rid = meta.get("id") or os.path.basename(os.path.normpath(run))
    return pz, dict(id=rid, title=meta.get("title") or rid, deposit=meta.get("deposit", ""), targets=n, p1=p1,
                    updated=dt.datetime.now().isoformat(timespec="minutes"), folder=os.path.abspath(run))


def upload(c, run, new_key=False):
    """lock a run's phone package with its own key and put it on the site (no list update)"""
    repo, tok = c["repo"], secret_get(T_TOKEN)
    pz, meta = run_meta(run)
    if not pz:
        return None
    rid = meta["id"]; K = load_keys(); P = c.setdefault("projects", {})
    old = P.get(rid, {})
    if new_key or rid not in K:
        K[rid] = base64.b64encode(os.urandom(32)).decode(); save_keys(K)
    if new_key or not old.get("code"):
        if old.get("code"):
            delete_file(repo, f"projects/{old['code']}.tpz", tok, "Replace a project")
            if old.get("reports"):
                delete_file(repo, f"projects/{old['code']}-r.tpz", tok, "Replace a project's reports")
                old.pop("reports", None)
        meta["code"] = code_for(rid)
    else:
        meta["code"] = old["code"]
    if not tok:
        raise RuntimeError("the GitHub token could not be read back from Windows Credential Manager")
    put_file(repo, f"projects/{meta['code']}.tpz", lock_key(open(pz, "rb").read(), base64.b64decode(K[rid])), tok, "Update a project")
    meta["bytes"] = os.path.getsize(pz)
    for k in ("reports", "reports_at"):              # reports already on the site stay listed
        if old.get(k) and not new_key:
            meta[k] = old[k]
    P[rid] = meta
    if rid not in c.setdefault("assign", {}):
        c["assign"][rid] = [u["id"] for u in c.get("users", [])] if c.get("default", "admin") == "all" else []
    return meta


REPORT_NAMES = [("Spectral_Anomaly_Maps.pdf", "Targeting report (maps)"), ("Drill_design_report.pdf", "Drill design report"),
                ("Data_checks.pdf", "Data checks and structural measurements"), ("NASA_thermal_radar.pdf", "NASA thermal and radar"),
                ("Field_photos.pdf", "Field photos"), ("Tapeza_scorecard.pdf", "Scorecard"), ("Analogue_search.pdf", "Analogue deposits"),
                ("Survey_plan_drone.png", "Magnetic survey plan (drone)")]
REPORT_CAP = 45 * 1024 * 1024        # what one upload to the site can safely carry


def report_files(run):
    """the reports a run has: [(path, file name, title, bytes)], newest copy of each, best first"""
    out, seen = [], set()
    for name, title in REPORT_NAMES:
        hits = [h for h in glob.glob(os.path.join(run, "**", name), recursive=True) if "received" not in h]
        if hits:
            h = max(hits, key=os.path.getmtime); out.append((h, name, title, os.path.getsize(h))); seen.add(name)
    for h in sorted(glob.glob(os.path.join(run, "reports", "*.pdf"))):
        n = os.path.basename(h)
        if n not in seen:
            out.append((h, n, n[:-4].replace("_", " "), os.path.getsize(h))); seen.add(n)
    cm = glob.glob(os.path.join(run, "exports", "*_Client_map.html"))
    if cm:
        h = max(cm, key=os.path.getmtime); out.append((h, "Client_map.html", "Client map (opens offline)", os.path.getsize(h)))
    return out


def send_reports(c, run, names=None):
    """lock the chosen reports with the project's own key and put them on the site, next to the project"""
    files = [f for f in report_files(run) if names is None or f[1] in names]
    if not files:
        return None, []
    rid = (run_meta(run)[1] or {}).get("id") or os.path.basename(os.path.normpath(run))
    P = c.setdefault("projects", {})
    if rid not in P or rid not in load_keys():
        if not upload(c, run):
            raise RuntimeError("this run has no phone package yet, so it cannot be sent")
    meta, K, tok = P[rid], load_keys(), secret_get(T_TOKEN)
    buf, sent, skipped, total = io.BytesIO(), [], [], 0
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for path, name, title, n in files:
            if total + n > REPORT_CAP:
                skipped.append(title); continue
            z.write(path, name); total += n
            sent.append({"name": name, "title": title, "bytes": n,
                         "made": dt.datetime.fromtimestamp(os.path.getmtime(path)).isoformat(timespec="minutes")})
    if not sent:
        return meta, skipped
    put_file(c["repo"], f"projects/{meta['code']}-r.tpz", lock_key(buf.getvalue(), base64.b64decode(K[rid])), tok, "Reports for the phones")
    meta["reports"] = sent; meta["reports_at"] = dt.datetime.now().isoformat(timespec="minutes")
    return meta, skipped


def push(run, quiet=False):
    if not configured():
        if not quiet:
            log("Phone sync is not set up. Run the desktop shortcut 'Tapeza - Phone sync setup' first.")
        return False
    try:
        c = config()
        meta = upload(c, run)
        if not meta:
            if not quiet:
                log("No exports\\Phone_package.zip in this run yet – run the GIS exports first.")
            return False
        rep = ""
        if c.get("auto_reports", True):                 # the reports go with the project after every run
            try:
                m2, skipped = send_reports(c, run)
                if m2 and m2.get("reports"):
                    rep = f", with {len(m2['reports'])} report(s)" + (f" (too large to send: {', '.join(skipped)})" if skipped else "")
            except Exception as ex:
                log(f"Reports not sent: {ex}")
        save_config(c); rebuild_lists(c)
        who = [u["name"] for u in c.get("users", []) if u["id"] in c["assign"].get(meta["id"], [])]
        log(f"Sent to the phones: {meta['title']} ({meta['targets']} targets){rep} – for you"
            + (", " + ", ".join(who) if who else " only (assign people in 'Tapeza - Phone users')") + ".")
        return True
    except Exception as ex:
        log(f"Phone sync failed: {ex}")
        return False


def apply_changes(c, new_assign, on_site, progress=None):
    """new_assign: {run_id: [user ids]}; on_site: {run_id: folder or None (= take off the site)}"""
    repo, tok = c["repo"], secret_get(T_TOKEN)
    P = c.setdefault("projects", {}); A = c.setdefault("assign", {})
    steps = 0
    for rid, folder in on_site.items():
        if folder is None and rid in P:                         # take off the site
            delete_file(repo, f"projects/{P[rid]['code']}.tpz", tok, "Remove a project")
            if P[rid].get("reports"):
                delete_file(repo, f"projects/{P[rid]['code']}-r.tpz", tok, "Remove a project's reports")
            P.pop(rid, None); A.pop(rid, None); K = load_keys(); K.pop(rid, None); save_keys(K)
        elif folder and rid not in P:
            progress and progress(f"Sending {os.path.basename(folder)}")
            upload(c, folder)
        steps += 1
    for rid, who in new_assign.items():
        if rid not in P:
            continue
        before = set(A.get(rid, [])); after = set(who)
        if before - after:                                      # someone lost access: new key so old lists stop working
            progress and progress(f"New key for {P[rid]['title']}")
            folder = P[rid].get("folder")
            if folder and os.path.isdir(folder):
                had = bool(P[rid].get("reports"))
                upload(c, folder, new_key=True)
                if had:
                    try:
                        send_reports(c, folder)
                    except Exception as ex:
                        log(f"Reports for {P[rid]['title']} not re-sent: {ex}")
        A[rid] = sorted(after)
    progress and progress("Writing the project lists")
    save_config(c); rebuild_lists(c)


def remove(run_or_id):
    c = config(); rid = run_or_id
    if os.path.isdir(run_or_id):
        _, m = run_meta(run_or_id); rid = m["id"] if m else os.path.basename(os.path.normpath(run_or_id))
    apply_changes(c, {}, {rid: None}); log(f"Removed {rid} from the phones.")


def finished_runs():
    return sorted([d for d in glob.glob(os.path.join(HOME, "*")) if os.path.exists(os.path.join(d, "exports", "Phone_package.zip"))],
                  key=os.path.getmtime)


# ------------------------------------------------------------------ setup dialog (token and your own passphrase)
def setup():
    from PySide6 import QtWidgets
    app = QtWidgets.QApplication.instance() or QtWidgets.QApplication(sys.argv)
    d = QtWidgets.QDialog(); d.setWindowTitle("Tapeza – phone sync setup"); d.resize(640, 460)
    f = QtWidgets.QFormLayout(d)
    c = config()
    intro = QtWidgets.QLabel("Tapeza locks each finished run and puts it on your Tapeza Field site. Each person gets their own "
                             "passphrase and sees only the projects you assign to them (shortcut 'Tapeza - Phone users').\n\n"
                             "GitHub token: on github.com open Settings › Developer settings › Personal access tokens › "
                             "Fine-grained tokens › Generate new token; Repository access: only tapeza-field; Permissions: "
                             "Contents = Read and write. It is stored in Windows Credential Manager.")
    intro.setWordWrap(True); f.addRow(intro)
    repo = QtWidgets.QLineEdit(c.get("repo", "mjanuary-star/tapeza-field")); f.addRow("Repository", repo)
    tok = QtWidgets.QLineEdit(); tok.setEchoMode(QtWidgets.QLineEdit.Password)
    tok.setPlaceholderText("already saved – leave empty to keep" if secret_get(T_TOKEN) else "github_pat_…"); f.addRow("GitHub token", tok)
    p1 = QtWidgets.QLineEdit(); p1.setEchoMode(QtWidgets.QLineEdit.Password)
    p1.setPlaceholderText("already saved – leave empty to keep" if secret_get(T_PASS) else "at least 10 characters"); f.addRow("Your own passphrase", p1)
    p2 = QtWidgets.QLineEdit(); p2.setEchoMode(QtWidgets.QLineEdit.Password); f.addRow("Passphrase again", p2)
    sep = QtWidgets.QLabel("<b>Field data back from the phones (optional)</b><br><span style='color:#5B6475'>Create a second, "
                           "<b>private</b> repository, e.g. tapeza-inbox. Give the token above access to it too. Then make a second "
                           "fine-grained token for the phones: only the inbox repository, Contents = Read and write. Phones get it "
                           "inside their locked project list; they never type it.</span>")
    sep.setWordWrap(True); f.addRow(sep)
    inbox = QtWidgets.QLineEdit(c.get("inbox_repo", "")); inbox.setPlaceholderText("mjanuary-star/tapeza-inbox  (leave empty to skip)")
    f.addRow("Inbox repository", inbox)
    ptok = QtWidgets.QLineEdit(); ptok.setEchoMode(QtWidgets.QLineEdit.Password)
    ptok.setPlaceholderText("already saved – leave empty to keep" if secret_get(T_PHONETOK) else "github_pat_… (inbox only)"); f.addRow("Phone upload token", ptok)
    allr = QtWidgets.QCheckBox("Send all finished runs now (to you only; assign people afterwards)"); allr.setChecked(True); f.addRow("", allr)
    msg = QtWidgets.QLabel(""); msg.setWordWrap(True); f.addRow(msg)
    bb = QtWidgets.QDialogButtonBox(QtWidgets.QDialogButtonBox.Save | QtWidgets.QDialogButtonBox.Cancel); f.addRow(bb)
    bb.rejected.connect(d.reject)

    def save():
        r = repo.text().strip().strip("/")
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", r):
            msg.setText("Repository must look like user/name, e.g. mjanuary-star/tapeza-field"); return
        t = tok.text().strip() or secret_get(T_TOKEN)
        if not t:
            msg.setText("Paste the GitHub token."); return
        pw = p1.text()
        if pw or not secret_get(T_PASS):
            if len(pw) < 10:
                msg.setText("Use a passphrase of at least 10 characters (e.g. three words and a number)."); return
            if pw != p2.text():
                msg.setText("The two passphrases differ."); return
        else:
            pw = secret_get(T_PASS)
        msg.setText("Checking with GitHub…"); app.processEvents()
        code, j = gh("GET", f"/repos/{r}", t)
        if code != 200:
            msg.setText(f"GitHub did not accept the token for {r} ({code} {j.get('message', '')})."); return
        if not (j.get("permissions") or {}).get("push", True):
            msg.setText("The token cannot write to this repository: give it Contents = Read and write."); return
        ib = inbox.text().strip().strip("/")
        if ib:
            if not re.fullmatch(r"[\w.-]+/[\w.-]+", ib):
                msg.setText("Inbox repository must look like user/name, e.g. mjanuary-star/tapeza-inbox"); return
            c2, j2 = gh("GET", f"/repos/{ib}", t)
            if c2 != 200:
                msg.setText(f"The token above cannot open {ib} ({c2}). Give it access to the inbox repository too."); return
            if not j2.get("private", False):
                msg.setText(f"{ib} is public. Make it private (Settings › General › Danger zone › Change visibility)."); return
            pt = ptok.text().strip() or secret_get(T_PHONETOK)
            if not pt:
                msg.setText("Paste the phone upload token (inbox only)."); return
            c3, j3 = gh("GET", f"/repos/{ib}", pt)
            if c3 != 200:
                msg.setText(f"The phone upload token cannot open {ib} ({c3})."); return
            if c3 == 200 and gh("GET", f"/repos/{r}", pt)[0] == 200 and (gh("GET", f"/repos/{r}", pt)[1].get("permissions") or {}).get("push"):
                msg.setText("The phone upload token can also change the app site. Make it for the inbox repository only."); return
            secret_set(T_PHONETOK, pt)
        secret_set(T_TOKEN, t, r.split("/")[0]); secret_set(T_PASS, pw)
        c.update({"repo": r, "enabled": True, "inbox_repo": ib}); c.setdefault("default", "admin"); save_config(c)
        _, nj = get_file(r, ".nojekyll", t)
        if not nj:
            try:
                put_file(r, ".nojekyll", b"", t, "Serve files as they are")
            except Exception:
                pass
        d.accept()
    bb.accepted.connect(save)
    if d.exec() != QtWidgets.QDialog.Accepted:
        return 1
    c = config()
    runs = finished_runs() if allr.isChecked() else []
    if runs:
        pdg = QtWidgets.QProgressDialog("Sending runs…", "Stop", 0, len(runs)); pdg.setWindowTitle("Tapeza")
        for i, run in enumerate(runs):
            if pdg.wasCanceled():
                break
            pdg.setValue(i); pdg.setLabelText(os.path.basename(run)); app.processEvents()
            try:
                upload(c, run)
                log(f"Sent {os.path.basename(run)}")
            except Exception as ex:
                log(f"{os.path.basename(run)}: {ex}"); ERRS.append(f"{os.path.basename(run)}: {ex}")
        pdg.setValue(len(runs))
    save_config(c)
    sent = len(c.get("projects", {}))
    log(f"Setup: {len(runs)} finished runs found, {sent} on the site, {len(ERRS)} failed")
    if ERRS:
        QtWidgets.QMessageBox.warning(None, "Tapeza", f"{len(ERRS)} of {len(runs)} runs could not be sent. First problem:\n\n{ERRS[0]}"
                                      f"\n\nAll details: {LOGF}")
    try:
        rebuild_lists(c)
        log("Project lists written for: " + ", ".join(c.get("codes", {}).keys()))
    except Exception as ex:
        log(f"Could not write the project lists: {ex}")
        QtWidgets.QMessageBox.warning(None, "Tapeza", f"Could not write the project lists: {ex}\n\nDetails: {LOGF}"); return 1
    if not sent:
        QtWidgets.QMessageBox.warning(None, "Tapeza", f"No projects are on the site yet ({len(runs)} finished runs found). Details: {LOGF}"); return 1
    QtWidgets.QMessageBox.information(None, "Tapeza", "Phone sync is on. Next, open 'Tapeza - Phone users' to add people and tick "
                                      "which projects each may see.")
    return 0


# ------------------------------------------------------------------ phone users and projects (the tick grid)
def send_invite_dialog(parent, c, u, pw):
    from PySide6 import QtWidgets, QtGui, QtCore
    from urllib.parse import quote
    txt = invite_text(c, u["name"], pw)
    d = QtWidgets.QDialog(parent); d.setWindowTitle(f"Tapeza – invitation for {u['name']}"); d.resize(560, 420)
    v = QtWidgets.QVBoxLayout(d)
    v.addWidget(QtWidgets.QLabel(f"<b>Send this to {u['name']}</b>" + (f" · +{u['phone']}" if u.get("phone") else "") + (f" · {u['email']}" if u.get("email") else "")))
    box = QtWidgets.QPlainTextEdit(txt); box.setReadOnly(True); v.addWidget(box, 1)
    row = QtWidgets.QHBoxLayout()
    def go(url):
        QtGui.QDesktopServices.openUrl(QtCore.QUrl(url))
    if u.get("phone"):
        b = QtWidgets.QPushButton("WhatsApp"); b.clicked.connect(lambda: go(f"https://wa.me/{u['phone']}?text={quote(txt)}")); row.addWidget(b)
        b = QtWidgets.QPushButton("SMS"); b.clicked.connect(lambda: go(f"sms:+{u['phone']}?body={quote(txt)}")); row.addWidget(b)
    if u.get("email"):
        b = QtWidgets.QPushButton("Email"); b.clicked.connect(lambda: go(f"mailto:{u['email']}?subject={quote('Your invitation to Tapeza Field')}&body={quote(txt)}"))
        row.addWidget(b)
    b = QtWidgets.QPushButton("Copy"); b.clicked.connect(lambda: (QtWidgets.QApplication.clipboard().setText(txt), b.setText("Copied ✓"))); row.addWidget(b)
    row.addStretch(1); ok = QtWidgets.QPushButton("Done"); ok.clicked.connect(d.accept); row.addWidget(ok)
    v.addLayout(row)
    v.addWidget(QtWidgets.QLabel("<span style='color:#5B6475'>Then tick the projects they may see and press Apply changes. "
                                 "To stop someone, select them and Remove person.</span>"))
    d.exec()


def reports_dialog(parent, run):
    """choose which of a run's reports go to the phones of the people on this project"""
    from PySide6 import QtWidgets, QtCore
    c = config(); files = report_files(run)
    if not files:
        QtWidgets.QMessageBox.information(parent, "Tapeza", "This run has no reports yet."); return False
    _, meta = run_meta(run); rid = (meta or {}).get("id") or os.path.basename(os.path.normpath(run))
    on = {r["name"] for r in c.get("projects", {}).get(rid, {}).get("reports", [])}
    d = QtWidgets.QDialog(parent); d.setWindowTitle("Tapeza – send reports to the phones"); d.resize(520, 420)
    v = QtWidgets.QVBoxLayout(d)
    who = [u["name"] for u in c.get("users", []) if u["id"] in c.get("assign", {}).get(rid, [])]
    v.addWidget(QtWidgets.QLabel(f"<b>{(meta or {}).get('title', rid)}</b><br><span style='color:#5B6475'>Goes to your phone"
                                 + (" and " + ", ".join(who) if who else " only (assign people in Phone users and projects)")
                                 + ". The reports are locked with the project's key, like the project itself.</span>"))
    lst = QtWidgets.QListWidget(); v.addWidget(lst, 1)
    for path, name, title, n in files:
        it = QtWidgets.QListWidgetItem(f"{title}   ·   {n / 1e6:.1f} MB" + ("   (on the phones)" if name in on else ""))
        it.setData(QtCore.Qt.UserRole, name); it.setFlags(it.flags() | QtCore.Qt.ItemIsUserCheckable)
        it.setCheckState(QtCore.Qt.Checked if (name in on or not on) else QtCore.Qt.Unchecked); lst.addItem(it)
    auto = QtWidgets.QCheckBox("Send the reports automatically after every run"); auto.setChecked(c.get("auto_reports", True)); v.addWidget(auto)
    bb = QtWidgets.QDialogButtonBox(); send = bb.addButton("Send to the phones", QtWidgets.QDialogButtonBox.AcceptRole)
    bb.addButton(QtWidgets.QDialogButtonBox.Cancel); bb.accepted.connect(d.accept); bb.rejected.connect(d.reject); v.addWidget(bb)
    if d.exec() != QtWidgets.QDialog.Accepted:
        return False
    names = [lst.item(i).data(QtCore.Qt.UserRole) for i in range(lst.count()) if lst.item(i).checkState() == QtCore.Qt.Checked]
    c["auto_reports"] = auto.isChecked()
    QtWidgets.QApplication.setOverrideCursor(QtCore.Qt.WaitCursor)
    try:
        m, skipped = send_reports(c, run, names)
        save_config(c); rebuild_lists(c)
    except Exception as ex:
        QtWidgets.QApplication.restoreOverrideCursor(); log(f"Reports not sent: {ex}")
        QtWidgets.QMessageBox.warning(parent, "Tapeza", f"Reports not sent: {ex}"); return False
    QtWidgets.QApplication.restoreOverrideCursor()
    n = len((m or {}).get("reports", []))
    log(f"Sent {n} report(s) for {(m or {}).get('title', rid)} to the phones.")
    QtWidgets.QMessageBox.information(parent, "Tapeza", f"{n} report(s) sent. They appear on the phones under the project's Reports."
                                      + (f"\n\nToo large to send: {', '.join(skipped)}" if skipped else ""))
    return True


def admin():
    from PySide6 import QtCore, QtGui, QtWidgets
    from PySide6.QtCore import Qt
    app = QtWidgets.QApplication.instance() or QtWidgets.QApplication(sys.argv)
    if not configured():
        if setup() != 0:
            return 1
    NAVY = "#1F3864"

    class W(QtWidgets.QDialog):
        def __init__(self):
            super().__init__()
            self.setWindowTitle("Tapeza – phone users and projects"); self.resize(1100, 640)
            self.c = config()
            v = QtWidgets.QVBoxLayout(self)
            hd = QtWidgets.QLabel("<b style='font-size:15px;color:%s'>Who sees which project on their phone</b><br>"
                                  "<span style='color:#5B6475'>One row per project, one column per person. Tick a box to give that "
                                  "person the project; untick to take it away. You always see everything. Nothing changes on the "
                                  "phones until you press <b>Apply changes</b>.</span>" % NAVY)
            hd.setWordWrap(True); v.addWidget(hd)
            h = QtWidgets.QHBoxLayout(); v.addLayout(h, 1)
            # people
            left = QtWidgets.QGroupBox("People"); lv = QtWidgets.QVBoxLayout(left); left.setFixedWidth(260)
            self.ul = QtWidgets.QListWidget(); lv.addWidget(self.ul, 1)
            ib = QtWidgets.QPushButton("Invite someone…"); ib.clicked.connect(self.invite)
            ib.setStyleSheet(f"QPushButton{{background:#C9A227;color:{NAVY};border-radius:5px;padding:5px;font-weight:700}}"); lv.addWidget(ib)
            ab = QtWidgets.QPushButton("Approve an access request…"); ab.clicked.connect(self.approve)
            ab.setStyleSheet(f"QPushButton{{background:{NAVY};color:white;border-radius:5px;padding:5px;font-weight:600}}"); lv.addWidget(ab)
            for txt, fn in [("Add person with a passphrase…", self.add_user), ("Show passphrase / request code", self.show_pw),
                            ("Give new passphrase", self.new_pw), ("Remove person", self.del_user)]:
                b = QtWidgets.QPushButton(txt); b.clicked.connect(fn); lv.addWidget(b)
            note = QtWidgets.QLabel("New people: <b>Invite someone</b> sends them the app link by WhatsApp, SMS or email; they confirm "
                                    "their phone number or email and are in. Or they tap <b>Ask for access</b> in the app and you approve it. "
                                    "Then tick their projects and Apply."); note.setWordWrap(True)
            note.setStyleSheet("color:#5B6475"); lv.addWidget(note)
            h.addWidget(left)
            # grid
            right = QtWidgets.QVBoxLayout(); h.addLayout(right, 1)
            self.tbl = QtWidgets.QTableWidget(); self.tbl.verticalHeader().setVisible(False)
            self.tbl.setSelectionMode(QtWidgets.QAbstractItemView.NoSelection); self.tbl.itemChanged.connect(self.changed)
            right.addWidget(self.tbl, 1)
            rb = QtWidgets.QHBoxLayout()
            rb.addWidget(QtWidgets.QLabel("New runs go to:"))
            self.default = QtWidgets.QComboBox(); self.default.addItems(["Only me, until I assign them", "Everyone in the list"])
            self.default.setCurrentIndex(1 if self.c.get("default") == "all" else 0); self.default.currentIndexChanged.connect(self.changed)
            rb.addWidget(self.default); rb.addStretch(1)
            self.pend = QtWidgets.QLabel(""); self.pend.setStyleSheet("color:#A15C00;font-weight:600"); rb.addWidget(self.pend)
            self.apply_b = QtWidgets.QPushButton("Apply changes"); self.apply_b.setMinimumHeight(34)
            self.apply_b.setStyleSheet(f"QPushButton{{background:{NAVY};color:white;border-radius:6px;padding:4px 18px;font-weight:600}}"
                                       "QPushButton:disabled{background:#9AA3B2}")
            self.apply_b.clicked.connect(self.apply); rb.addWidget(self.apply_b)
            close = QtWidgets.QPushButton("Close"); close.clicked.connect(self.close); rb.addWidget(close)
            right.addLayout(rb)
            self.fill()

        # ---- people
        def fill_users(self):
            self.ul.clear()
            for u in users(self.c):
                it = QtWidgets.QListWidgetItem(u["name"] + ("   📱" if u.get("pub") else ""))
                it.setToolTip(f"Signed in from their phone · request code {u.get('code', '')}" + (f" · {u['contact']}" if u.get("contact") else "")
                              if u.get("pub") else " · ".join(x for x in (u.get("phone") and "+" + u["phone"], u.get("email")) if x) or "Signs in with a passphrase")
                it.setData(Qt.UserRole, u["id"]); self.ul.addItem(it)

        def sel_user(self, allow_admin=False):
            it = self.ul.currentItem()
            if not it or (it.data(Qt.UserRole) == ADMIN and not allow_admin):
                QtWidgets.QMessageBox.information(self, "Tapeza", "Choose a person in the list first."); return None
            return it.data(Qt.UserRole)

        def pw_box(self, name, pw):
            m = QtWidgets.QMessageBox(self); m.setWindowTitle("Tapeza")
            m.setText(f"Passphrase for {name}:\n\n{pw}\n\nGive it to {name} in person or by phone call. They type it once in the "
                      "Tapeza Field app: Send › Check for projects.")
            cp = m.addButton("Copy", QtWidgets.QMessageBox.ActionRole); m.addButton(QtWidgets.QMessageBox.Ok); m.exec()
            if m.clickedButton() == cp:
                QtWidgets.QApplication.clipboard().setText(pw)

        def unique(self, pw):
            return all(user_pass(u["id"]) != pw for u in users(self.c))

        def add_user(self):
            name, ok = QtWidgets.QInputDialog.getText(self, "Tapeza", "Name of the person (or team):")
            name = (name or "").strip()
            if not ok or not name:
                return
            if any(u["name"].lower() == name.lower() for u in users(self.c)):
                QtWidgets.QMessageBox.information(self, "Tapeza", f"{name} is already in the list."); return
            pw = make_passphrase()
            while not self.unique(pw):
                pw = make_passphrase()
            uid = hashlib.sha256((name + os.urandom(8).hex()).encode()).hexdigest()[:10]
            secret_set(f"Tapeza: phone user {uid}", pw, name)
            self.c.setdefault("users", []).append({"id": uid, "name": name, "added": dt.date.today().isoformat()})
            if self.c.get("default") == "all":
                for rid in self.c.get("projects", {}):
                    self.c.setdefault("assign", {}).setdefault(rid, []).append(uid)
            save_config(self.c); self.dirty = True
            self.fill(); self.pend.setText("Not applied yet")
            self.pw_box(name, pw)

        def invite(self, again=None):
            """new person (or a person already listed: again=uid): passcode, list written, message sent from here"""
            if again:
                u = next(x for x in users(self.c) if x["id"] == again); name, pw = u["name"], user_pass(again)
            else:
                d = QtWidgets.QDialog(self); d.setWindowTitle("Tapeza – invite someone to Tapeza Field"); d.resize(460, 260)
                f = QtWidgets.QFormLayout(d)
                f.addRow(QtWidgets.QLabel("They get the app link with their own passcode, and confirm their phone number or email "
                                          "when they open it. Give a phone number, an email, or both."))
                en, ep, ee = QtWidgets.QLineEdit(), QtWidgets.QLineEdit(), QtWidgets.QLineEdit()
                ep.setPlaceholderText("e.g. 0772 123 456 – for WhatsApp or SMS"); ee.setPlaceholderText("e.g. name@example.com")
                f.addRow("Name", en); f.addRow("Phone number", ep); f.addRow("Email", ee)
                bb = QtWidgets.QDialogButtonBox(QtWidgets.QDialogButtonBox.Ok | QtWidgets.QDialogButtonBox.Cancel)
                bb.button(QtWidgets.QDialogButtonBox.Ok).setText("Create invitation"); f.addRow(bb)
                bb.accepted.connect(d.accept); bb.rejected.connect(d.reject)
                if d.exec() != QtWidgets.QDialog.Accepted:
                    return
                name = en.text().strip() or (ee.text().split("@")[0] if ee.text() else ep.text())
                try:
                    uid, pw = add_invited(self.c, name, ep.text(), ee.text())
                except ValueError as ex:
                    QtWidgets.QMessageBox.warning(self, "Tapeza", str(ex)); return
                save_config(self.c)
                QtWidgets.QApplication.setOverrideCursor(Qt.WaitCursor)
                try:
                    rebuild_lists(self.c)                     # their (empty) list exists before they open the link
                except Exception as ex:
                    QtWidgets.QApplication.restoreOverrideCursor()
                    QtWidgets.QMessageBox.warning(self, "Tapeza", f"The invitation is made, but their list could not be written yet: {ex}\n"
                                                  "Press Apply changes when you have signal."); self.dirty = True
                else:
                    QtWidgets.QApplication.restoreOverrideCursor()
                self.c = config(); self.fill()
                u = next(x for x in users(self.c) if x["id"] == uid)
            send_invite_dialog(self, self.c, u, pw)

        def approve(self):
            cb = QtWidgets.QApplication.clipboard().text() or ""
            d = QtWidgets.QDialog(self); d.setWindowTitle("Tapeza – approve an access request"); d.resize(560, 360)
            v = QtWidgets.QVBoxLayout(d)
            v.addWidget(QtWidgets.QLabel("Paste the whole message the person sent from the phone app:"))
            box = QtWidgets.QPlainTextEdit(cb if "TAPEZA-REQUEST:" in cb else ""); v.addWidget(box, 1)
            info = QtWidgets.QLabel(""); info.setWordWrap(True); v.addWidget(info)
            bb = QtWidgets.QDialogButtonBox(); ok = bb.addButton("Approve", QtWidgets.QDialogButtonBox.AcceptRole)
            bb.addButton(QtWidgets.QDialogButtonBox.Cancel); v.addWidget(bb); bb.rejected.connect(d.reject)
            st = {}

            def look():
                try:
                    r = parse_request(box.toPlainText()); st["r"] = r
                    known = next((u for u in self.c.get("users", []) if u.get("pub") == r["pub"]), None)
                    info.setText(f"<b>{r['name']}</b>" + (f" · {r['contact']}" if r["contact"] else "") +
                                 f"<br>Request code on their phone: <b style='font-size:16px'>{r['code']}</b><br>"
                                 + ("<span style='color:#A15C00'>Already approved – tick projects in the grid.</span>" if known else
                                    "<span style='color:#5B6475'>If you did not expect this request, phone the person and check "
                                    "that their screen shows the same code before you approve.</span>"))
                    ok.setEnabled(not known)
                except Exception as ex:
                    st.pop("r", None); info.setText(f"<span style='color:#B00020'>{ex}</span>" if box.toPlainText().strip() else "")
                    ok.setEnabled(False)
            box.textChanged.connect(look); look()
            ok.clicked.connect(d.accept)
            if d.exec() != QtWidgets.QDialog.Accepted or "r" not in st:
                return
            self.approve_request(st["r"])

        def approve_request(self, r):
            if any(u["name"].lower() == r["name"].lower() and not u.get("pub") == r["pub"] for u in users(self.c)):
                r = dict(r, name=f"{r['name']} ({r['code']})")
            uid = approve_request(self.c, r); save_config(self.c); self.dirty = True
            self.fill(); self.pend.setText("Not applied yet")
            col = 3 + [u["id"] for u in users(self.c)].index(uid)
            self.tbl.scrollToItem(self.tbl.item(0, col)) if self.tbl.rowCount() else None
            QtWidgets.QMessageBox.information(self, "Tapeza", f"{r['name']} is approved. Tick the projects they may see in their "
                                              "column, then press Apply changes. Their phone picks them up by itself.")

        def show_pw(self):
            uid = self.sel_user(allow_admin=True)
            u = next((x for x in users(self.c) if x["id"] == uid), None) if uid else None
            if u and u.get("pub"):
                QtWidgets.QMessageBox.information(self, "Tapeza", f"{u['name']} signs in from their own phone, no passphrase.\n\n"
                                                  f"Request code: {u.get('code', '')}\nContact: {u.get('contact') or '–'}\n"
                                                  f"Approved: {u.get('added', '')}"); return
            if uid and uid != ADMIN and u and (u.get("phone") or u.get("email")) and user_pass(uid):
                if QtWidgets.QMessageBox.question(self, "Tapeza", f"Send {u['name']} the invitation again (same passcode)?") == QtWidgets.QMessageBox.Yes:
                    self.invite(again=uid); return
            if uid:
                self.pw_box(next(u["name"] for u in users(self.c) if u["id"] == uid), user_pass(uid) or "(not saved on this laptop)")

        def new_pw(self):
            uid = self.sel_user()
            if not uid:
                return
            name = next(u["name"] for u in users(self.c) if u["id"] == uid)
            if next(u for u in users(self.c) if u["id"] == uid).get("pub"):
                QtWidgets.QMessageBox.information(self, "Tapeza", f"{name} signs in from their phone and has no passphrase. If they "
                                                  "changed phones, remove them and approve the new phone's request."); return
            if QtWidgets.QMessageBox.question(self, "Tapeza", f"Give {name} a new passphrase? Their old one stops working once you "
                                              "press Apply changes.") != QtWidgets.QMessageBox.Yes:
                return
            pw = make_passphrase()
            while not self.unique(pw):
                pw = make_passphrase()
            secret_set(f"Tapeza: phone user {uid}", pw, name); self.dirty = True; self.pend.setText("Not applied yet")
            self.pw_box(name, pw)

        def del_user(self):
            uid = self.sel_user()
            if not uid:
                return
            name = next(u["name"] for u in users(self.c) if u["id"] == uid)
            if QtWidgets.QMessageBox.question(self, "Tapeza", f"Remove {name}? Their phone stops receiving projects and updates once "
                                              "you press Apply changes. (Projects already loaded on that phone stay there.)") != QtWidgets.QMessageBox.Yes:
                return
            self.c["users"] = [u for u in self.c.get("users", []) if u["id"] != uid]
            save_config(self.c); self.removed = getattr(self, "removed", set()) | {uid}
            self.fill(); self.pend.setText("Not applied yet")

        # ---- grid
        def fill(self):
            self.fill_users()
            self.loading = True
            U = users(self.c); P = self.c.get("projects", {}); A = self.c.get("assign", {})
            runs = {}
            for f in finished_runs():
                _, m = run_meta(f)
                if m:
                    runs[m["id"]] = (f, m)
            for rid, p in P.items():
                if rid not in runs:
                    runs[rid] = (p.get("folder"), p)
            self.rows = sorted(runs.items(), key=lambda kv: kv[1][1].get("updated", ""), reverse=True)
            self.tbl.clear()
            self.tbl.setColumnCount(3 + len(U)); self.tbl.setRowCount(len(self.rows))
            self.tbl.setHorizontalHeaderLabels(["Project", "Sent", "On the site"] + [("You" if u["id"] == ADMIN else u["name"]) for u in U])
            hh = self.tbl.horizontalHeader(); hh.setSectionResizeMode(0, QtWidgets.QHeaderView.Stretch)
            for i, (rid, (folder, m)) in enumerate(self.rows):
                sent = rid in P
                t = QtWidgets.QTableWidgetItem(f"{m.get('title', rid)}  ·  {str(m.get('deposit', '')).replace('_', ' ')}  ·  {m.get('targets', '?')} targets")
                t.setFlags(Qt.ItemIsEnabled); t.setToolTip(folder or ""); self.tbl.setItem(i, 0, t)
                s = QtWidgets.QTableWidgetItem((P[rid].get("updated", "") or "").replace("T", " ") if sent else "not sent")
                s.setFlags(Qt.ItemIsEnabled); self.tbl.setItem(i, 1, s)
                on = QtWidgets.QTableWidgetItem(); on.setFlags(Qt.ItemIsEnabled | Qt.ItemIsUserCheckable)
                on.setCheckState(Qt.Checked if sent else Qt.Unchecked); on.setData(Qt.UserRole, rid); self.tbl.setItem(i, 2, on)
                for j, u in enumerate(U):
                    it = QtWidgets.QTableWidgetItem()
                    if u["id"] == ADMIN:
                        it.setFlags(Qt.ItemIsUserCheckable); it.setCheckState(Qt.Checked if sent else Qt.Unchecked)
                        it.setToolTip("You always see every project on the site")
                    else:
                        it.setFlags(Qt.ItemIsEnabled | Qt.ItemIsUserCheckable)
                        it.setCheckState(Qt.Checked if u["id"] in A.get(rid, []) else Qt.Unchecked)
                    it.setTextAlignment(Qt.AlignCenter); self.tbl.setItem(i, 3 + j, it)
                    if not sent:
                        it.setBackground(QtGui.QColor("#F2F3F6"))
            for j in range(1, 3 + len(U)):
                self.tbl.resizeColumnToContents(j)
                if j >= 3:
                    self.tbl.setColumnWidth(j, max(84, self.tbl.columnWidth(j)))
            self.loading = False
            self.changed()

        def wanted(self):
            U = users(self.c); assign, site = {}, {}
            for i, (rid, (folder, m)) in enumerate(self.rows):
                on = self.tbl.item(i, 2).checkState() == Qt.Checked
                ticks = [u["id"] for j, u in enumerate(U) if u["id"] != ADMIN and self.tbl.item(i, 3 + j).checkState() == Qt.Checked]
                if ticks and not on:              # ticking a person puts the project on the site
                    on = True
                site[rid] = (folder if on else None)
                assign[rid] = ticks if on else []
            return assign, site

        def changed(self, *a):
            if getattr(self, "loading", False):
                return
            self.loading = True
            U = users(self.c)
            for i, (rid, _) in enumerate(self.rows):           # keep the grid consistent
                on = self.tbl.item(i, 2).checkState() == Qt.Checked
                anyt = any(self.tbl.item(i, 3 + j).checkState() == Qt.Checked for j, u in enumerate(U) if u["id"] != ADMIN)
                if anyt and not on:
                    self.tbl.item(i, 2).setCheckState(Qt.Checked); on = True
                if not on:
                    for j, u in enumerate(U):
                        if u["id"] != ADMIN:
                            self.tbl.item(i, 3 + j).setCheckState(Qt.Unchecked)
                for j, u in enumerate(U):
                    if u["id"] == ADMIN:
                        self.tbl.item(i, 3 + j).setCheckState(Qt.Checked if on else Qt.Unchecked)
            self.loading = False
            assign, site = self.wanted()
            P, A = self.c.get("projects", {}), self.c.get("assign", {})
            n = sum(1 for r, f in site.items() if (f is None) == (r in P))
            n += sum(1 for r, w in assign.items() if r in P and site[r] and sorted(w) != sorted(A.get(r, [])))
            n += (["admin", "all"][self.default.currentIndex()] != self.c.get("default", "admin"))
            n += bool(getattr(self, "removed", None)) + bool(getattr(self, "dirty", False))
            self.pend.setText(f"{n} change(s) not applied yet" if n else "Everything is up to date")
            self.apply_b.setEnabled(bool(n))

        def apply(self):
            assign, site = self.wanted()
            self.c["default"] = ["admin", "all"][self.default.currentIndex()]
            for rid in list(self.c.get("assign", {})):          # drop removed people
                self.c["assign"][rid] = [u for u in self.c["assign"][rid] if u in {x["id"] for x in self.c.get("users", [])}]
            pdg = QtWidgets.QProgressDialog("Sending to the site…", None, 0, 0, self); pdg.setWindowTitle("Tapeza")
            pdg.setWindowModality(Qt.WindowModal); pdg.show(); app.processEvents()
            try:
                apply_changes(self.c, assign, {r: f for r, f in site.items()},
                              progress=lambda t: (pdg.setLabelText(t), app.processEvents()))
                for uid in getattr(self, "removed", set()):
                    secret_del(f"Tapeza: phone user {uid}")
                self.removed = set(); self.dirty = False
                pdg.close()
                QtWidgets.QMessageBox.information(self, "Tapeza", "Done. Phones see the changes within about 10 minutes, the next time "
                                                  "the app is opened with signal.")
            except Exception as ex:
                pdg.close(); QtWidgets.QMessageBox.warning(self, "Tapeza", f"Not all changes were sent: {ex}")
            self.c = config(); self.fill()

        def closeEvent(self, e):
            if self.apply_b.isEnabled() and QtWidgets.QMessageBox.question(self, "Tapeza", "Close without applying the changes?") != QtWidgets.QMessageBox.Yes:
                e.ignore(); return
            e.accept()

    w = W()
    if os.environ.get("TAPEZA_ADMIN_APPROVE"):
        QtCore.QTimer.singleShot(250, w.approve)
    if os.environ.get("TAPEZA_ADMIN_INVITE"):
        QtCore.QTimer.singleShot(250, w.invite)
    return w.exec()


def main():
    a = sys.argv[1:]
    if not a or a[0] == "setup":
        return setup()
    if a[0] in ("users", "admin"):
        return admin()
    if a[0] == "push" and len(a) > 1:
        return 0 if push(a[1]) else 1
    if a[0] == "all":
        ok = sum(bool(push(r, quiet=True)) for r in finished_runs()); log(f"{ok} runs sent."); return 0
    if a[0] == "remove" and len(a) > 1:
        remove(a[1]); return 0
    if a[0] == "status":
        c = config(); log(f"repository: {c.get('repo')}  token: {'saved' if secret_get(T_TOKEN) else 'missing'}  "
                          f"people: {', '.join(u['name'] for u in c.get('users', [])) or 'none'}  projects on the site: {len(c.get('projects', {}))}")
        return 0
    log(__doc__); return 1


if __name__ == "__main__":
    sys.exit(main())
