// Antarmuka (IMGUI, tanpa aset): layar masuk, lobi, opsi, pengatur posisi tombol, HUD permainan,
// minimap + peta besar dengan tanda tembakan musuh, tas, kompas, kill feed, layar akhir.
// Port dari js/hud.js dan js/lobby.js. Bisa diganti dengan uGUI/UI Toolkit nanti.
using System;
using System.Linq;
using UnityEngine;

namespace ZonaTerakhir
{
    public class Hud : MonoBehaviour
    {
        public static float S = 1;                 // skala GUI (tinggi desain 720)
        public static bool OptionsOpen => optOpen || editing;
        public static bool MouseOverUi;
        static bool optOpen, editing;
        static string editMode = "foot", editSel;
        static Options editBackup;
        static string nameInput;
        static int typedFrame = -1;
        static Rect minimapRect, gearRect;
        static readonly Rect[] slotRects = new Rect[3];

        static Texture2D white, disc, ring, arrow, vignette;
        GUIStyle lbl, box, btn, field;
        float DW, DH;
        static GameManager G => GameManager.I;

        void Awake() { EnsureTex(); nameInput = Settings.PlayerName; }
        // tekstur dibuat ulang kapan saja jika hilang (mis. Awake belum jalan atau tekstur ikut terhapus)
        static void EnsureTex()
        {
            if (white && disc && ring && arrow && vignette) return;
            white = MakeTex(4, (x, y) => Color.white);
            disc = MakeTex(64, (x, y) => { float d = new Vector2(x - 31.5f, y - 31.5f).magnitude; return new Color(1, 1, 1, Mathf.Clamp01(32 - d)); });
            ring = MakeTex(64, (x, y) => { float d = new Vector2(x - 31.5f, y - 31.5f).magnitude; return new Color(1, 1, 1, Mathf.Clamp01(32 - d) * Mathf.Clamp01(d - 27)); });
            arrow = MakeTex(32, (x, y) =>
            {
                // segitiga menghadap ke atas (y tekstur 31 = atas)
                float t = y / 31f; float half = (1 - t) * 13;
                bool inside = Mathf.Abs(x - 15.5f) < half && y > 2;
                return inside ? Color.white : new Color(1, 1, 1, 0);
            });
            vignette = MakeTex(256, (x, y) => { float d = new Vector2(x - 127.5f, y - 127.5f).magnitude / 128f; return new Color(0, 0, 0, Mathf.Clamp01((d - 0.92f) * 30)); });
        }
        static Texture2D MakeTex(int n, Func<int, int, Color> f)
        {
            var t = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) t.SetPixel(x, y, f(x, y));
            t.Apply();
            return t;
        }

        void Styles()
        {
            if (lbl != null && box != null && btn != null && field != null) return;
            lbl = new GUIStyle(GUI.skin.label) { fontSize = 16, wordWrap = false, richText = true, clipping = TextClipping.Overflow };
            lbl.normal.textColor = Color.white;
            box = new GUIStyle(GUI.skin.box);
            box.normal.background = MakeTex(4, (x, y) => new Color(0.05f, 0.07f, 0.09f, 0.82f));
            btn = new GUIStyle(GUI.skin.button) { fontSize = 18, fontStyle = FontStyle.Bold };
            btn.normal.background = MakeTex(4, (x, y) => new Color(0.18f, 0.22f, 0.26f, 0.95f));
            btn.hover.background = MakeTex(4, (x, y) => new Color(0.26f, 0.32f, 0.38f, 0.95f));
            btn.active.background = MakeTex(4, (x, y) => new Color(0.95f, 0.7f, 0.25f, 0.95f));
            btn.normal.textColor = btn.hover.textColor = Color.white; btn.active.textColor = Color.black;
            field = new GUIStyle(GUI.skin.textField) { fontSize = 22, alignment = TextAnchor.MiddleCenter };
        }

        // ---------- pembantu gambar ----------
        static Rect R(float x, float y, float w, float h) => new Rect(x, y, w, h);
        static void Fill(Rect r, Color c) { if (!white) return; var o = GUI.color; GUI.color = c; GUI.DrawTexture(r, white); GUI.color = o; }
        static void Tex(Rect r, Texture t, Color c) { if (!t) return; var o = GUI.color; GUI.color = c; GUI.DrawTexture(r, t); GUI.color = o; }
        static void Rotated(float deg, Vector2 pivot, Action draw)
        {
            var m = GUI.matrix;
            GUI.matrix = m * Matrix4x4.TRS(pivot, Quaternion.Euler(0, 0, deg), Vector3.one) * Matrix4x4.TRS(-pivot, Quaternion.identity, Vector3.one);
            draw();
            GUI.matrix = m;
        }
        static void Line(Vector2 a, Vector2 b, float w, Color c)
        {
            var d = b - a; float len = d.magnitude;
            if (len < 0.01f) return;
            Rotated(Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg, a, () => Fill(new Rect(a.x, a.y - w / 2, len, w), c));
        }
        // garis yang dipotong ke dalam kotak (Liang–Barsky)
        static void ClipLine(Vector2 a, Vector2 b, Rect r, float w, Color c)
        {
            float t0 = 0, t1 = 1, dx = b.x - a.x, dy = b.y - a.y;
            float[] p = { -dx, dx, -dy, dy }, q = { a.x - r.xMin, r.xMax - a.x, a.y - r.yMin, r.yMax - a.y };
            for (int i = 0; i < 4; i++)
            {
                if (p[i] == 0) { if (q[i] < 0) return; continue; }
                float t = q[i] / p[i];
                if (p[i] < 0) { if (t > t1) return; if (t > t0) t0 = t; }
                else { if (t < t0) return; if (t < t1) t1 = t; }
            }
            Line(a + new Vector2(dx, dy) * t0, a + new Vector2(dx, dy) * t1, w, c);
        }
        static void CircleLines(Vector2 c, float rad, Color col, float w, Rect clip, int seg = 56)
        {
            Vector2 prev = c + new Vector2(rad, 0);
            for (int i = 1; i <= seg; i++)
            {
                float a = i * Mathf.PI * 2 / seg;
                var p = c + new Vector2(Mathf.Cos(a) * rad, Mathf.Sin(a) * rad);
                ClipLine(prev, p, clip, w, col);
                prev = p;
            }
        }
        void Text(Rect r, string s, int size, Color c, TextAnchor a = TextAnchor.UpperLeft, bool bold = false, bool shadow = true)
        {
            lbl.fontSize = size; lbl.alignment = a; lbl.fontStyle = bold ? FontStyle.Bold : FontStyle.Normal;
            if (shadow) { lbl.normal.textColor = new Color(0, 0, 0, 0.7f * c.a); GUI.Label(new Rect(r.x + 1, r.y + 1, r.width, r.height), s, lbl); }
            lbl.normal.textColor = c; GUI.Label(r, s, lbl);
        }
        // Tombol yang tetap bisa diklik walau IMGUI tidak menerima klik mouse/sentuh
        // (terjadi di sebagian proyek Unity 6 yang hanya memakai Input System baru).
        static bool imguiAlive;      // true setelah IMGUI pernah menerima klik sendiri
        static int clickUsedFrame = -1;
        bool Button(Rect r, string s, int size = 18)
        {
            btn.fontSize = size;
            bool hit = GUI.Button(r, s, btn);
            if (!hit && !imguiAlive && Event.current.type == EventType.Repaint && InputWrap.PointerDown && clickUsedFrame != Time.frameCount)
            {
                var p = GUI.matrix.inverse.MultiplyPoint3x4(InputWrap.PointerPos);
                if (r.Contains(p)) { hit = true; clickUsedFrame = Time.frameCount; }
            }
            return hit;
        }
        // geser slider dengan mouse/jari jika IMGUI tidak menerima event
        static float FallbackSlider(Rect r, float v, float min, float max)
        {
            if (imguiAlive || Event.current.type != EventType.Repaint) return v;
            bool held = InputWrap.MouseLeft || InputWrap.Touches.Count > 0;
            if (!held) return v;
            Vector2 pos = InputWrap.Touches.Count > 0 ? InputWrap.Touches[0].pos : InputWrap.MousePos;
            var p = GUI.matrix.inverse.MultiplyPoint3x4(pos);
            var hr = new Rect(r.x - 6, r.y - 12, r.width + 12, r.height + 24);
            if (!hr.Contains(p)) return v;
            return Mathf.Lerp(min, max, Mathf.Clamp01((p.x - r.x) / r.width));
        }
        static string Time2(float t) { int m = Mathf.FloorToInt(t / 60), s = Mathf.FloorToInt(t % 60); return $"{m}:{s:00}"; }

        // ---------- untuk TouchUI ----------
        public static bool InMinimap(Vector2 p) => minimapRect.Contains(p);
        public static bool GearAt(Vector2 p) => gearRect.Contains(p);
        public static int SlotAt(Vector2 p) { for (int i = 0; i < 3; i++) if (slotRects[i].Contains(p)) return i; return -1; }

        static string lastError; static int errorCount;
        void OnGUI()
        {
            try { DrawAll(); }
            catch (Exception ex)
            {
                GUI.matrix = Matrix4x4.identity;
                lbl = null;   // bangun ulang gaya tampilan di frame berikutnya
                string msg = ex.GetType().Name + ": " + ex.Message;
                if (msg != lastError || errorCount < 3) Debug.LogError("[Zona Terakhir] Error di tampilan: " + ex);
                if (msg != lastError) errorCount = 0;
                lastError = msg; errorCount++;
                var st = new GUIStyle(GUI.skin.label) { fontSize = 16, wordWrap = true };
                st.normal.textColor = new Color(1, 0.4f, 0.4f);
                GUI.Label(new Rect(10, 10, Screen.width - 20, 200), "Error tampilan: " + msg + "\n" + FirstLines(ex.StackTrace, 3), st);
            }
        }
        static string FirstLines(string s, int n) => s == null ? "" : string.Join("\n", s.Split('\n').Take(n));
        void DrawAll()
        {
            EnsureTex();
            if (nameInput == null) nameInput = Settings.PlayerName;
            if (Event.current.type == EventType.MouseDown || Event.current.type == EventType.KeyDown && Event.current.character != 0) imguiAlive = true;
            Styles();
            S = Mathf.Max(0.5f, Screen.height / 720f);
            DW = Screen.width / S; DH = 720;
            GUI.matrix = Matrix4x4.TRS(Vector3.zero, Quaternion.identity, new Vector3(S, S, 1));
            MouseOverUi = gearRect.Contains(Event.current.mousePosition);
            if (InputWrap.IsTouch && Screen.height > Screen.width)
            {
                Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.9f));
                Text(R(0, DH / 2 - 30, DW, 60), "Putar HP ke mode landscape", 34, Color.white, TextAnchor.MiddleCenter, true);
                return;
            }
            if (G == null)
            {
                Text(R(0, DH / 2 - 30, DW, 60), "Menunggu GameManager... (jalankan menu Zona Terakhir > Siapkan Scene)", 22, Color.white, TextAnchor.MiddleCenter, true);
                return;
            }
            if (editing) { DrawLayoutEditor(); return; }
            switch (G.state)
            {
                case GameState.Login: DrawLogin(); break;
                case GameState.Lobby: DrawLobby(); break;
                default:
                    DrawGame();
                    if (G.state == GameState.Won || G.state == GameState.Lost) DrawEnd();
                    break;
            }
            if (optOpen) DrawOptions();
            if (!string.IsNullOrEmpty(GameManager.LastError))
            {
                var er = R(10, DH - 90, DW - 20, 80);
                Fill(er, new Color(0.4f, 0, 0, 0.85f));
                lbl.wordWrap = true;
                Text(new Rect(er.x + 10, er.y + 6, er.width - 20, er.height - 12), GameManager.LastError + "  (detail di Console)", 15, Color.white);
                lbl.wordWrap = false;
            }
        }

        // ---------- layar masuk & lobi ----------
        void Title(float y)
        {
            Text(R(0, y, DW, 70), "ZONA TERAKHIR", 58, new Color(0.95f, 0.76f, 0.3f), TextAnchor.MiddleCenter, true);
            Text(R(0, y + 66, DW, 30), "Battle royale 3D · versi Unity", 18, new Color(1, 1, 1, 0.8f), TextAnchor.MiddleCenter);
        }
        void DrawLogin()
        {
            Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.35f));
            Title(120);
            var p = R(DW / 2 - 220, 270, 440, 230);
            GUI.Box(p, "", box);
            Text(R(p.x, p.y + 20, p.width, 30), "Masukkan nama pemain", 20, Color.white, TextAnchor.MiddleCenter);
            nameInput = GUI.TextField(R(p.x + 40, p.y + 64, p.width - 80, 50), nameInput ?? "", 14, field);
            // cadangan: ketik nama lewat Input System jika kotak teks IMGUI tidak menerima ketikan
            bool enter = false;
            if (!imguiAlive && Event.current.type == EventType.Repaint && InputWrap.Typed.Length > 0 && typedFrame != Time.frameCount)
            {
                typedFrame = Time.frameCount;
                foreach (char c in InputWrap.Typed)
                {
                    if (c == '\b') { if (nameInput.Length > 0) nameInput = nameInput.Substring(0, nameInput.Length - 1); }
                    else if (c == '\n') enter = true;
                    else if (!char.IsControl(c) && nameInput.Length < 14) nameInput += c;
                }
            }
            if (Event.current.type == EventType.KeyDown && (Event.current.keyCode == KeyCode.Return || Event.current.keyCode == KeyCode.KeypadEnter)) enter = true;
            if (Button(R(p.x + 40, p.y + 140, p.width - 80, 60), "MASUK", 24) || enter)
            {
                Settings.PlayerName = string.IsNullOrWhiteSpace(nameInput) ? "Pemain" : nameInput.Trim();
                G.state = GameState.Lobby;
            }
        }
        void DrawLobby()
        {
            Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.25f));
            Title(30);
            var st = Settings.stats;
            // panel pemain
            var p = R(30, 150, 330, 400);
            GUI.Box(p, "", box);
            Text(R(p.x + 20, p.y + 16, 230, 34), Settings.PlayerName, 28, Color.white, TextAnchor.UpperLeft, true);
            int lvl = Settings.Level, inLvl = st.xp % Settings.XP_LVL;
            Text(R(p.x + 20, p.y + 58, 290, 24), $"Level {lvl} · {inLvl} / {Settings.XP_LVL} XP", 17, new Color(0.95f, 0.8f, 0.4f));
            Fill(R(p.x + 20, p.y + 86, 290, 8), new Color(1, 1, 1, 0.15f));
            Fill(R(p.x + 20, p.y + 86, 290f * inLvl / Settings.XP_LVL, 8), new Color(0.95f, 0.76f, 0.3f));
            string[] k = { "Main", "Juara", "Eliminasi", "Terbaik" };
            string[] v = { st.games.ToString(), st.wins.ToString(), st.kills.ToString(), st.best > 0 ? "#" + st.best : "-" };
            for (int i = 0; i < 4; i++)
            {
                float x = p.x + 20 + (i % 2) * 150, y = p.y + 112 + (i / 2) * 76;
                Fill(R(x, y, 140, 66), new Color(1, 1, 1, 0.06f));
                Text(R(x, y + 6, 140, 30), v[i], 26, Color.white, TextAnchor.UpperCenter, true);
                Text(R(x, y + 40, 140, 20), k[i], 15, new Color(1, 1, 1, 0.7f), TextAnchor.UpperCenter);
            }
            if (Button(R(p.x + 20, p.y + 280, 140, 44), "Ganti baju", 16)) { Settings.Cycle("zt_shirt", Settings.SHIRTS.Length); }
            if (Button(R(p.x + 170, p.y + 280, 140, 44), "Ganti celana", 16)) { Settings.Cycle("zt_pants", Settings.PANTS.Length); }
            if (Button(R(p.x + 20, p.y + 334, 140, 44), "Ganti syal", 16)) { Settings.Cycle("zt_scarf", Settings.SCARVES.Length); }
            if (Button(R(p.x + 170, p.y + 334, 140, 44), "Warna kulit", 16)) { Settings.Cycle("zt_skin", Settings.SKINS.Length); }
            if (Button(R(p.x + 250, p.y + 18, 60, 30), "Ubah", 14)) { nameInput = Settings.PlayerName; G.state = GameState.Login; }
            // contoh warna baju
            var look = Settings.PlayerLook();
            Fill(R(p.x + 20, p.y + 384, 96, 8), look.skin); Fill(R(p.x + 117, p.y + 384, 96, 8), look.shirt); Fill(R(p.x + 214, p.y + 384, 96, 8), look.pants);

            // tingkat kesulitan & main
            var q = R(DW - 390, 150, 360, 400);
            GUI.Box(q, "", box);
            Text(R(q.x, q.y + 16, q.width, 30), "Tingkat kesulitan", 20, Color.white, TextAnchor.UpperCenter, true);
            for (int i = 0; i < 3; i++)
            {
                var id = Data.DiffOrder[i]; var d = Data.DIFFS[id];
                bool sel = G.selectedDiff == id;
                var r = R(q.x + 20 + i * 110, q.y + 56, 100, 56);
                if (sel) Fill(new Rect(r.x - 3, r.y - 3, r.width + 6, r.height + 6), new Color(0.95f, 0.76f, 0.3f));
                if (Button(r, d.name, 18)) G.selectedDiff = id;
            }
            Text(R(q.x, q.y + 124, q.width, 24), $"{Data.DIFFS[G.selectedDiff].bots} bot + kamu", 17, new Color(1, 1, 1, 0.8f), TextAnchor.UpperCenter);
            if (Button(R(q.x + 20, q.y + 170, q.width - 40, 90), G.Starting ? "Memuat..." : "MAIN", 40)) G.RequestStart();
            if (Button(R(q.x + 20, q.y + 280, q.width - 40, 50), "Opsi", 20)) optOpen = true;
            Text(R(q.x, q.y + 344, q.width, 40), InputWrap.IsTouch ? "Main dengan HP posisi landscape" : "Klik layar untuk mengunci mouse · Tab = tas · M = peta", 14, new Color(1, 1, 1, 0.6f), TextAnchor.UpperCenter);
        }

        // ---------- opsi ----------
        float Slider(float y, string label, float v, float min, float max, string fmt)
        {
            var p = R(DW / 2 - 260, y, 520, 40);
            Text(R(p.x, p.y + 8, 200, 24), label, 18, Color.white);
            v = GUI.HorizontalSlider(R(p.x + 200, p.y + 14, 240, 20), v, min, max);
            v = FallbackSlider(R(p.x + 200, p.y + 14, 240, 20), v, min, max);
            Text(R(p.x + 450, p.y + 8, 70, 24), string.Format(fmt, v), 18, new Color(0.95f, 0.8f, 0.4f), TextAnchor.UpperRight);
            return v;
        }
        void DrawOptions()
        {
            Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.6f));
            var p = R(DW / 2 - 300, 50, 600, 620);
            GUI.Box(p, "", box);
            Text(R(p.x, p.y + 14, p.width, 34), "Opsi", 28, Color.white, TextAnchor.UpperCenter, true);
            var o = Settings.opts;
            o.sens = Slider(p.y + 64, "Sensitivitas kamera", o.sens, 0.2f, 3f, "{0:0.0}x");
            o.ads = Slider(p.y + 110, "Sensitivitas bidik", o.ads, 0.2f, 2f, "{0:0.0}x");
            float vol = Slider(p.y + 156, "Volume", o.vol, 0, 100, "{0:0}");
            if (Mathf.Abs(vol - o.vol) > 0.01f) { o.vol = vol; Settings.ApplyGfx(); }
            Text(R(p.x + 40, p.y + 212, 200, 24), "Kualitas grafis", 18, Color.white);
            string[] q = { "low", "mid", "high" }, qn = { "Rendah", "Sedang", "Tinggi" };
            for (int i = 0; i < 3; i++)
            {
                var r = R(p.x + 240 + i * 112, p.y + 204, 104, 40);
                if (o.gfx == q[i]) Fill(new Rect(r.x - 2, r.y - 2, r.width + 4, r.height + 4), new Color(0.95f, 0.76f, 0.3f));
                if (Button(r, qn[i], 16)) { o.gfx = q[i]; Settings.ApplyGfx(); }
            }
            o.btnSize = Slider(p.y + 262, "Ukuran tombol", o.btnSize, 0.6f, 1.6f, "{0:0.0}x");
            o.btnAlpha = Slider(p.y + 308, "Transparansi tombol", o.btnAlpha, 0.2f, 1f, "{0:0.0}");
            if (Button(R(p.x + 40, p.y + 370, p.width - 80, 50), "Atur posisi tombol HP", 18))
            {
                editBackup = JsonUtility.FromJson<Options>(JsonUtility.ToJson(Settings.opts));
                editing = true; optOpen = false; editSel = null; editMode = "foot";
            }
            lbl.wordWrap = true;
            Text(R(p.x + 40, p.y + 432, p.width - 80, 90),
                "PC: WASD gerak · Shift lari · Spasi lompat · C/Z jongkok/tiarap · Klik kiri tembak · Klik kanan bidik · R isi · F ambil/mobil · 1-3 senjata · 7-0 obat · Tab tas · M peta · V FPP · N suara",
                14, new Color(1, 1, 1, 0.65f));
            lbl.wordWrap = false;
            bool inGame = G.state == GameState.Play;
            if (inGame && Button(R(p.x + 40, p.y + 500, 250, 50), "Keluar ke lobi", 18)) { optOpen = false; Settings.SaveOpts(); G.GoLobby(); PlayerControl.ReleaseCursor(); }
            if (Button(R(p.x + p.width - 290, p.y + 500, 250, 50), "Simpan & tutup", 18))
            {
                optOpen = false; Settings.SaveOpts();
                if (inGame) PlayerControl.LockCursor();
            }
            Text(R(p.x, p.y + 570, p.width, 30), "Pengaturan disimpan di perangkat ini", 14, new Color(1, 1, 1, 0.5f), TextAnchor.UpperCenter);
        }

        // ---------- pengatur posisi tombol ----------
        void DrawLayoutEditor()
        {
            Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.55f));
            Fill(R(0, DH * 0.3f, DW * 0.4f, DH * 0.7f), new Color(1, 1, 1, 0.06f));
            Text(R(0, DH * 0.6f, DW * 0.4f, 40), "Area joystick (sisi kiri layar)", 18, new Color(1, 1, 1, 0.5f), TextAnchor.MiddleCenter);
            var ev = Event.current;
            TButton hover = null;
            foreach (var b in TouchUI.Buttons)
            {
                if (!TouchUI.Visible(b, false, true, editMode)) continue;
                var c = TouchUI.Center(b); float r = TouchUI.Radius(b);
                DrawTouchButton(b, c, r, b.id == editSel);
                if ((ev.mousePosition - c).magnitude < r) hover = b;
            }
            if (ev.type == EventType.MouseDown && hover != null) { editSel = hover.id; ev.Use(); }
            if (ev.type == EventType.MouseDrag && editSel != null && ev.mousePosition.y < DH - 90)
            {
                var b = TouchUI.Buttons.First(x => x.id == editSel);
                var bp = Settings.GetBtn(b.id);
                if (bp == null) { var c0 = TouchUI.Center(b); bp = new BtnPos { id = b.id, x = c0.x / DW, y = c0.y / DH, s = 1 }; Settings.opts.layout.Add(bp); }
                bp.x = Mathf.Clamp01(ev.mousePosition.x / DW); bp.y = Mathf.Clamp01(ev.mousePosition.y / DH);
                ev.Use();
            }
            // bilah bawah
            var bar = R(0, DH - 80, DW, 80);
            Fill(bar, new Color(0.05f, 0.07f, 0.09f, 0.92f));
            float x = 16;
            if (Button(R(x, bar.y + 14, 120, 52), editMode == "foot" ? "[Jalan]" : "Jalan", 16)) { editMode = "foot"; editSel = null; }
            x += 128;
            if (Button(R(x, bar.y + 14, 120, 52), editMode == "drive" ? "[Mobil]" : "Mobil", 16)) { editMode = "drive"; editSel = null; }
            x += 140;
            if (editSel != null)
            {
                var bp = Settings.GetBtn(editSel);
                float s = bp != null ? bp.s : 1;
                Text(R(x, bar.y + 28, 90, 24), "Ukuran", 16, Color.white);
                float ns = GUI.HorizontalSlider(R(x + 70, bar.y + 34, 160, 20), s, 0.6f, 1.8f);
                if (Mathf.Abs(ns - s) > 0.001f)
                {
                    var b = TouchUI.Buttons.First(t => t.id == editSel);
                    if (bp == null) { var c0 = TouchUI.Center(b); bp = new BtnPos { id = b.id, x = c0.x / DW, y = c0.y / DH }; Settings.opts.layout.Add(bp); }
                    bp.s = ns;
                }
            }
            else Text(R(x, bar.y + 28, 260, 24), "Ketuk tombol lalu geser", 16, new Color(1, 1, 1, 0.7f));
            if (Button(R(DW - 404, bar.y + 14, 124, 52), "Reset", 16)) Settings.opts.layout.Clear();
            if (Button(R(DW - 272, bar.y + 14, 124, 52), "Batal", 16)) { Settings.opts = editBackup ?? Settings.opts; editing = false; optOpen = true; }
            if (Button(R(DW - 140, bar.y + 14, 124, 52), "Simpan", 16)) { Settings.SaveOpts(); editing = false; optOpen = true; }
        }

        void DrawTouchButton(TButton b, Vector2 c, float r, bool selected)
        {
            float a = Settings.opts.btnAlpha;
            bool on = TouchUI.On(b);
            Color bg = b.id.StartsWith("fire") ? new Color(0.85f, 0.25f, 0.2f, 0.55f * a) : b.id == "gas" ? new Color(0.2f, 0.7f, 0.3f, 0.55f * a) : new Color(0.1f, 0.12f, 0.15f, 0.5f * a);
            if (on) bg = new Color(0.95f, 0.76f, 0.3f, 0.8f * a);
            Tex(new Rect(c.x - r, c.y - r, r * 2, r * 2), disc, bg);
            Tex(new Rect(c.x - r, c.y - r, r * 2, r * 2), ring, selected ? new Color(1, 0.85f, 0.3f, 1) : new Color(1, 1, 1, 0.55f * a));
            string label = b.label;
            if (b.id == "view") label = PlayerControl.fppView ? "TPP" : "FPP";
            if (b.id == "car" && G.player != null && G.player.vehicle != null) label = "Turun";
            Text(new Rect(c.x - r, c.y - r, r * 2, r * 2), label, Mathf.RoundToInt(Mathf.Clamp(r * 0.38f, 12, 22)), new Color(1, 1, 1, Mathf.Max(0.6f, a)), TextAnchor.MiddleCenter, true);
        }

        // ---------- HUD permainan ----------
        void DrawGame()
        {
            var p = G.player;
            if (p == null) return;
            var f = G.FocusEntity();
            bool alive = p.alive;
            // lingkup scope
            if (alive && PlayerControl.fpMode && p.ads && p.scope >= 2)
            {
                float d = DH;
                Tex(R(DW / 2 - d / 2, 0, d, d), vignette, Color.white);
                Fill(R(0, 0, DW / 2 - d / 2 + 1, DH), Color.black); Fill(R(DW / 2 + d / 2 - 1, 0, DW, DH), Color.black);
                Fill(R(DW / 2 - d / 2, DH / 2 - 0.5f, d, 1), new Color(0, 0, 0, 0.8f)); Fill(R(DW / 2 - 0.5f, 0, 1, DH), new Color(0, 0, 0, 0.8f));
                Fill(R(DW / 2 - 2, DH / 2 - 2, 4, 4), new Color(1, 0.2f, 0.1f));
            }
            else if (alive && p.vehicle == null) DrawCrosshair(p);
            // kilatan kena tembak
            if (G.dmgFlash > 0)
            {
                float a = G.dmgFlash;
                Fill(R(0, 0, DW, 24), new Color(0.8f, 0, 0, a * 0.5f)); Fill(R(0, DH - 24, DW, 24), new Color(0.8f, 0, 0, a * 0.5f));
                Fill(R(0, 0, 24, DH), new Color(0.8f, 0, 0, a * 0.5f)); Fill(R(DW - 24, 0, 24, DH), new Color(0.8f, 0, 0, a * 0.5f));
                float rel = G.dmgDir - p.angle;
                var c = new Vector2(DW / 2, DH / 2) + new Vector2(-Mathf.Sin(rel), -Mathf.Cos(rel)) * 120;
                Rotated(-rel * Mathf.Rad2Deg, c, () => Tex(R(c.x - 14, c.y - 14, 28, 28), arrow, new Color(1, 0.15f, 0.1f, Mathf.Min(1, a * 2.5f))));
            }
            DrawCompass(f);
            DrawMinimap(f);
            DrawFeed();
            DrawBottom(p);
            // pengumuman
            float ay = DH * 0.28f;
            foreach (var an in G.announces)
            {
                Text(R(0, ay, DW, 34), an.text, 24, new Color(1, 0.92f, 0.6f, Mathf.Clamp01(an.t)), TextAnchor.MiddleCenter, true);
                ay += 34;
            }
            if (!alive && G.state == GameState.Play) Text(R(0, 60, DW, 30), $"Menonton: {f.name}", 20, Color.white, TextAnchor.MiddleCenter, true);
            // tombol opsi
            gearRect = R(minimapRect.x - 56, 12, 44, 44);
            if (Button(gearRect, "⚙", 22)) { optOpen = true; PlayerControl.ReleaseCursor(); }
            if (InputWrap.IsTouch && alive && !PlayerControl.bagOpen) DrawTouch(p);
            if (PlayerControl.mapOpen) DrawBigMap(f);
            if (PlayerControl.bagOpen && alive) DrawBag(p);
            if (!InputWrap.IsTouch && G.state == GameState.Play && alive && Cursor.lockState != CursorLockMode.Locked && !PlayerControl.bagOpen && !optOpen)
                Text(R(0, DH * 0.42f, DW, 30), "Klik layar untuk mengunci mouse", 20, Color.white, TextAnchor.MiddleCenter, true);
        }

        void DrawCrosshair(Fighter p)
        {
            var c = new Vector2(DW / 2, DH / 2);
            var w = p.Cur;
            float spread = w == null ? 6 : 6 + w.D.spread * 400 * (p.ads ? 0.3f : 1) * (p.moving ? 1.7f : 1);
            spread = Mathf.Min(spread, 40);
            var col = new Color(1, 1, 1, 0.9f);
            if (p.ads && p.scope == 1) { Tex(R(c.x - 3, c.y - 3, 6, 6), disc, new Color(1, 0.15f, 0.1f)); }
            else
            {
                Fill(R(c.x - 1, c.y - spread - 8, 2, 8), col); Fill(R(c.x - 1, c.y + spread, 2, 8), col);
                Fill(R(c.x - spread - 8, c.y - 1, 8, 2), col); Fill(R(c.x + spread, c.y - 1, 8, 2), col);
                Fill(R(c.x - 1, c.y - 1, 2, 2), col);
            }
            if (G.hitMarker > 0)
            {
                var hc = G.hitMarker > 0.2f ? new Color(1, 0.25f, 0.2f) : Color.white;
                Line(c + new Vector2(-12, -12), c + new Vector2(-5, -5), 2, hc); Line(c + new Vector2(12, -12), c + new Vector2(5, -5), 2, hc);
                Line(c + new Vector2(-12, 12), c + new Vector2(-5, 5), 2, hc); Line(c + new Vector2(12, 12), c + new Vector2(5, 5), 2, hc);
            }
        }

        void DrawCompass(Fighter f)
        {
            float heading = (U.YawDeg(f.angle) % 360 + 360) % 360;
            var r = R(DW / 2 - 200, 10, 400, 30);
            Fill(r, new Color(0, 0, 0, 0.35f));
            string[] names = { "U", "TL", "T", "TG", "S", "BD", "B", "BL" };   // utara, timur laut, timur, ...
            for (int d = 0; d < 360; d += 15)
            {
                float rel = Mathf.DeltaAngle(heading, d);
                if (Mathf.Abs(rel) > 60) continue;
                float x = r.center.x + rel / 60 * 200;
                if (d % 45 == 0) Text(R(x - 20, r.y + 3, 40, 24), names[d / 45], d % 90 == 0 ? 18 : 14, d == 0 ? new Color(1, 0.5f, 0.4f) : Color.white, TextAnchor.UpperCenter, true);
                else Fill(R(x - 0.5f, r.y + 20, 1, 8), new Color(1, 1, 1, 0.6f));
            }
            Fill(R(r.center.x - 1, r.yMax, 2, 6), new Color(0.95f, 0.76f, 0.3f));
            // tanda arah tembakan musuh di kompas
            foreach (var ping in G.shotPings)
            {
                float yawTo = U.YawDeg(Mathf.Atan2(ping.y - f.y, ping.x - f.x));
                float rel = Mathf.DeltaAngle(heading, yawTo);
                float x = r.center.x + Mathf.Clamp(rel, -60, 60) / 60 * 200;
                Tex(R(x - 5, r.yMax - 6, 10, 10), disc, new Color(1, 0.3f, 0.2f, Mathf.Clamp01(ping.t)));
            }
        }

        // ---------- minimap & peta ----------
        void DrawMapArea(Rect r, float cx, float cy, float span, bool full, Fighter f)
        {
            Fill(r, new Color(0.16f, 0.47f, 0.66f));
            float x0 = cx - span / 2, y0 = cy - span / 2, W = Data.WORLD;
            Vector2 ToMap(float x, float y) => new Vector2(r.x + (x - x0) / span * r.width, r.y + (1 - (y - y0) / span) * r.height);
            float wx0 = Mathf.Max(0, x0), wx1 = Mathf.Min(W, x0 + span), wy0 = Mathf.Max(0, y0), wy1 = Mathf.Min(W, y0 + span);
            if (wx1 > wx0 && wy1 > wy0 && WorldBuilder.ColorMap)
            {
                var a = ToMap(wx0, wy1); var b = ToMap(wx1, wy0);
                GUI.DrawTextureWithTexCoords(new Rect(a.x, a.y, b.x - a.x, b.y - a.y), WorldBuilder.ColorMap, new Rect(wx0 / W, wy0 / W, (wx1 - wx0) / W, (wy1 - wy0) / W));
            }
            float k = r.width / span;
            // atap rumah
            foreach (var bd in World.buildings)
            {
                var a = ToMap(bd.x, bd.y + bd.h);
                var rr = new Rect(a.x, a.y, bd.w * k, bd.h * k);
                if (rr.Overlaps(r)) { rr.xMin = Mathf.Max(rr.xMin, r.xMin); rr.yMin = Mathf.Max(rr.yMin, r.yMin); rr.xMax = Mathf.Min(rr.xMax, r.xMax); rr.yMax = Mathf.Min(rr.yMax, r.yMax); Fill(rr, new Color(0.55f, 0.4f, 0.33f)); }
            }
            var z = G.zone;
            if (z != null && G.state != GameState.Login && G.state != GameState.Lobby)
            {
                CircleLines(ToMap(z.x, z.y), z.r * k, new Color(0.45f, 0.35f, 1f, 0.95f), full ? 3 : 2, r);
                if (z.stage != "done") CircleLines(ToMap(z.toX, z.toY), z.toR * k, new Color(1, 1, 1, 0.95f), full ? 2 : 1.5f, r);
            }
            // mobil (di peta besar)
            if (full) foreach (var c in G.cars) if (!c.wreck) { var m = ToMap(c.x, c.y); Fill(R(m.x - 2.5f, m.y - 2.5f, 5, 5), new Color(0.9f, 0.9f, 0.9f, 0.8f)); }
            // tanda tembakan
            float pulse = Time.time * 1.6f % 1;
            var cm = r.center;
            foreach (var ping in G.shotPings)
            {
                var m = ToMap(ping.x, ping.y);
                float a = Mathf.Clamp01(ping.t);
                if (r.Contains(m) && Mathf.Abs(m.x - r.x) > 6 && Mathf.Abs(m.x - r.xMax) > 6 && Mathf.Abs(m.y - r.y) > 6 && Mathf.Abs(m.y - r.yMax) > 6)
                {
                    float rad = ping.big ? 5 : 4;
                    Tex(R(m.x - rad - pulse * 9, m.y - rad - pulse * 9, (rad + pulse * 9) * 2, (rad + pulse * 9) * 2), ring, new Color(1, 0.35f, 0.25f, a * (1 - pulse)));
                    for (int i = 0; i < 6; i++) { float an = i * Mathf.PI / 3 + 0.3f; Line(m + new Vector2(Mathf.Cos(an), Mathf.Sin(an)) * (rad + 1), m + new Vector2(Mathf.Cos(an), Mathf.Sin(an)) * (rad + 4), 1.6f, new Color(1, 0.83f, 0.3f, a)); }
                    Tex(R(m.x - rad, m.y - rad, rad * 2, rad * 2), disc, new Color(1, 0.29f, 0.18f, a));
                }
                else if (!full)
                {
                    // di luar minimap: panah di tepi menunjuk ke penembak
                    var d = m - cm; float pad = 9;
                    float kk = Mathf.Min((r.width / 2 - pad) / Mathf.Max(1e-4f, Mathf.Abs(d.x)), (r.height / 2 - pad) / Mathf.Max(1e-4f, Mathf.Abs(d.y)));
                    var e = cm + d * kk;
                    float ang = Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg + 90;
                    Rotated(ang, e, () => Tex(R(e.x - 7, e.y - 7, 14, 14), arrow, new Color(1, 0.29f, 0.18f, a)));
                }
            }
            // pemain
            var pm = ToMap(f.x, f.y);
            if (r.Contains(pm))
            {
                float deg = U.YawDeg(f.vehicle != null ? f.vehicle.angle : f.angle);
                Rotated(deg, pm, () => Tex(R(pm.x - 8, pm.y - 8, 16, 16), arrow, new Color(1, 0.85f, 0.3f)));
            }
        }
        void DrawMinimap(Fighter f)
        {
            float m = DH < 500 ? 140 : 175;
            minimapRect = R(DW - m - 12, 12, m, m);
            Fill(new Rect(minimapRect.x - 2, minimapRect.y - 2, m + 4, m + 4), new Color(0, 0, 0, 0.6f));
            DrawMapArea(minimapRect, f.x, f.y, 160, false, f);
            int aliveN = G.entities.Count(e => e.alive);
            Text(R(minimapRect.x, minimapRect.yMax + 6, m, 22), $"Hidup {aliveN}  ·  Kill {G.player.kills}", 16, Color.white, TextAnchor.UpperRight, true);
            var z = G.zone;
            string zs = z.stage == "done" ? "Zona terakhir" : z.stage == "wait" ? $"Zona menyusut dalam {Time2(z.t)}" : $"Zona menyusut {Time2(z.t)}";
            Text(R(minimapRect.x - 100, minimapRect.yMax + 28, m + 100, 22), zs, 15, z.stage == "shrink" ? new Color(0.8f, 0.7f, 1f) : new Color(1, 1, 1, 0.85f), TextAnchor.UpperRight, true);
            if (G.player.alive && G.OutsideZone(G.player)) Text(R(0, DH * 0.2f, DW, 30), "Kamu di luar zona! Lari ke lingkaran putih", 20, new Color(0.8f, 0.6f, 1f), TextAnchor.MiddleCenter, true);
        }
        void DrawBigMap(Fighter f)
        {
            Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.6f));
            float s = DH - 80;
            var r = R(DW / 2 - s / 2, 40, s, s);
            DrawMapArea(r, Data.WORLD / 2, Data.WORLD / 2, Data.WORLD, true, f);
            Text(R(0, DH - 36, DW, 26), InputWrap.IsTouch ? "Ketuk untuk menutup peta" : "M untuk menutup peta", 16, Color.white, TextAnchor.MiddleCenter);
        }

        void DrawFeed()
        {
            float y = 12;
            foreach (var it in G.feed)
            {
                if (it.t <= 0) continue;
                float a = Mathf.Clamp01(it.t);
                Fill(R(12, y, 320, 24), new Color(0, 0, 0, 0.35f * a));
                Text(R(18, y + 2, 310, 22), it.text, 15, it.mine ? new Color(1, 0.85f, 0.4f, a) : new Color(1, 1, 1, a));
                y += 27;
            }
        }

        void DrawBottom(Fighter p)
        {
            float cx = DW / 2;
            // slot senjata
            for (int i = 0; i < 3; i++)
            {
                var r = slotRects[i] = R(cx - 195 + i * 132, DH - 118, 126, 50);
                var w = p.weapons[i];
                bool sel = p.slot == i;
                Fill(r, sel ? new Color(0.95f, 0.76f, 0.3f, 0.85f) : new Color(0, 0, 0, 0.45f));
                var tc = sel ? Color.black : Color.white;
                Text(R(r.x + 6, r.y + 3, 20, 18), (i + 1).ToString(), 13, tc, TextAnchor.UpperLeft, false, false);
                if (w != null)
                {
                    Text(R(r.x, r.y + 4, r.width, 22), w.D.name, 15, tc, TextAnchor.UpperCenter, true, !sel);
                    Text(R(r.x, r.y + 26, r.width, 20), $"{w.mag} / {p.ammo[w.D.ammo]}", 14, tc, TextAnchor.UpperCenter, false, !sel);
                }
                else Text(R(r.x, r.y + 14, r.width, 22), "-", 16, new Color(tc.r, tc.g, tc.b, 0.5f), TextAnchor.UpperCenter, false, false);
            }
            // peluru senjata aktif besar
            var cw = p.Cur;
            if (cw != null)
            {
                Text(R(cx + 205, DH - 122, 160, 40), $"{cw.mag}", 36, cw.mag == 0 ? new Color(1, 0.4f, 0.3f) : Color.white, TextAnchor.UpperLeft, true);
                Text(R(cx + 205, DH - 84, 220, 22), $"/ {p.ammo[cw.D.ammo]}  {Data.AMMO[cw.D.ammo].name}  {(cw.auto ? "OTO" : "TGL")}", 14, new Color(1, 1, 1, 0.8f));
            }
            // HP
            var hr = R(cx - 195, DH - 58, 390, 16);
            Fill(hr, new Color(0, 0, 0, 0.5f));
            Color hpc = p.hp > 60 ? Color.white : p.hp > 30 ? new Color(1, 0.8f, 0.3f) : new Color(1, 0.3f, 0.25f);
            Fill(R(hr.x, hr.y, hr.width * Mathf.Clamp01(p.hp / 100), hr.height), hpc);
            Text(R(hr.x, hr.y - 2, hr.width - 6, 20), Mathf.CeilToInt(Mathf.Max(0, p.hp)).ToString(), 13, Color.black, TextAnchor.UpperRight, true, false);
            // boost & stamina
            Fill(R(hr.x, hr.y - 7, hr.width * p.boost / 100, 4), new Color(1, 0.75f, 0.2f));
            Fill(R(hr.x, hr.yMax + 3, hr.width * p.stamina / 100, 3), new Color(0.5f, 0.85f, 1f, 0.8f));
            // armor & scope
            string gear = (p.helmet > 0 ? $"Helm {p.helmet} ({Mathf.CeilToInt(p.helmetDur)})  " : "") + (p.vest > 0 ? $"Rompi {p.vest} ({Mathf.CeilToInt(p.vestDur)})  " : "") + (p.scope > 0 ? Data.SCOPES[p.scope] : "");
            Text(R(hr.x, hr.yMax + 8, 500, 20), gear, 13, new Color(1, 1, 1, 0.8f));
            // obat cepat
            string heals = $"Perban {p.heals["bandage"]}  P3K {p.heals["fak"]}  Medkit {p.heals["medkit"]}  Minuman {p.heals["drink"]}";
            Text(R(cx - 600, DH - 30, 380, 20), heals, 13, new Color(1, 1, 1, 0.75f), TextAnchor.UpperRight);
            // progres isi peluru / obat
            if (p.reloadT > 0 || p.healT > 0)
            {
                float total = p.reloadT > 0 ? p.Cur?.D.reload ?? 1 : Data.HEALS[p.healId].time;
                float left = p.reloadT > 0 ? p.reloadT : p.healT;
                var pr = R(cx - 90, DH * 0.62f, 180, 8);
                Fill(pr, new Color(0, 0, 0, 0.5f));
                Fill(R(pr.x, pr.y, pr.width * (1 - left / total), pr.height), new Color(0.95f, 0.76f, 0.3f));
                Text(R(pr.x, pr.y - 24, pr.width, 22), p.reloadT > 0 ? "Mengisi peluru..." : $"Memakai {Data.HEALS[p.healId].name}...", 15, Color.white, TextAnchor.UpperCenter, true);
            }
            // tawaran ambil / mobil
            if (p.alive && p.vehicle == null && !PlayerControl.bagOpen)
            {
                var car = G.NearestCar(p, 5);
                var items = G.NearbyLoot(p, 2.4f).Where(l => l.type == "weapon" || !G.LootWanted(p, l)).ToList();
                string key = InputWrap.IsTouch ? "" : "F: ";
                string hint = null;
                if (car != null && (items.Count == 0 || U.D2(p.x, p.y, car.x, car.y) < U.D2(p.x, p.y, items[0].x, items[0].y))) hint = key + "Naik mobil";
                else if (items.Count > 0) hint = key + "Ambil " + GameManager.LootLabel(items[0]) + (InputWrap.IsTouch ? " (buka Tas)" : "");
                if (hint != null) Text(R(0, DH * 0.66f, DW, 26), hint, 18, Color.white, TextAnchor.MiddleCenter, true);
            }
            // info mobil
            if (p.vehicle != null)
            {
                var c = p.vehicle;
                var vr = R(cx - 195, DH - 160, 390, 34);
                Fill(vr, new Color(0, 0, 0, 0.45f));
                Text(R(vr.x + 10, vr.y + 6, 150, 24), $"{Mathf.RoundToInt(Mathf.Abs(c.speed) * 3.6f)} km/j", 18, Color.white, TextAnchor.UpperLeft, true);
                Fill(R(vr.x + 170, vr.y + 13, 200, 8), new Color(1, 1, 1, 0.2f));
                Fill(R(vr.x + 170, vr.y + 13, 200 * c.hp / c.maxHp, 8), c.hp > 200 ? new Color(0.4f, 0.9f, 0.4f) : new Color(1, 0.4f, 0.2f));
            }
        }

        void DrawTouch(Fighter p)
        {
            bool driving = p.vehicle != null;
            foreach (var b in TouchUI.Buttons)
            {
                if (!TouchUI.Visible(b, driving, false, null)) continue;
                DrawTouchButton(b, TouchUI.Center(b), TouchUI.Radius(b), false);
            }
            if (TouchUI.StickActive)
            {
                var o = TouchUI.moveOrigin; var d = Vector2.ClampMagnitude(TouchUI.movePos - o, 70);
                Tex(R(o.x - 70, o.y - 70, 140, 140), ring, new Color(1, 1, 1, 0.5f));
                Tex(R(o.x + d.x - 30, o.y + d.y - 30, 60, 60), disc, new Color(1, 1, 1, 0.45f));
            }
            else
            {
                var c = new Vector2(DW * 0.15f, DH * 0.72f);
                Tex(R(c.x - 60, c.y - 60, 120, 120), ring, new Color(1, 1, 1, 0.18f));
            }
        }

        // ---------- tas ----------
        Vector2 bagScroll;
        void DrawBag(Fighter p)
        {
            var r = R(DW / 2 - 330, 70, 660, 520);
            GUI.Box(r, "", box);
            Text(R(r.x + 20, r.y + 12, 300, 30), "Tas", 24, Color.white, TextAnchor.UpperLeft, true);
            if (Button(R(r.xMax - 110, r.y + 10, 96, 36), "Tutup", 16)) { PlayerControl.bagOpen = false; PlayerControl.LockCursor(); }
            float y = r.y + 56, x = r.x + 20;
            Text(R(x, y, 300, 22), "Perlengkapan", 17, new Color(0.95f, 0.8f, 0.4f), TextAnchor.UpperLeft, true); y += 28;
            for (int i = 0; i < 3; i++)
            {
                var w = p.weapons[i];
                Text(R(x, y, 300, 22), $"{i + 1}. " + (w != null ? $"{w.D.name}  ({w.mag}/{w.D.mag})" : "-"), 15, Color.white); y += 24;
            }
            foreach (var a in Data.AmmoIds) if (p.ammo[a] > 0) { Text(R(x, y, 300, 22), $"Peluru {Data.AMMO[a].name}: {p.ammo[a]}", 15, Data.AMMO[a].color); y += 22; }
            if (p.helmet > 0) { Text(R(x, y, 300, 22), $"Helm Lv.{p.helmet}", 15, Color.white); y += 22; }
            if (p.vest > 0) { Text(R(x, y, 300, 22), $"Rompi Lv.{p.vest}", 15, Color.white); y += 22; }
            if (p.scope > 0) { Text(R(x, y, 300, 22), Data.SCOPES[p.scope], 15, Color.white); y += 22; }
            y += 8;
            foreach (var h in Data.HealIds)
            {
                if (p.heals[h] <= 0) continue;
                Text(R(x, y + 6, 200, 22), $"{Data.HEALS[h].name} ×{p.heals[h]}", 15, Data.HEALS[h].color);
                if (Button(R(x + 200, y, 90, 32), "Pakai", 14)) { G.StartHeal(p, h); }
                y += 38;
            }
            // barang di dekat
            float x2 = r.x + 350, y2 = r.y + 56;
            Text(R(x2, y2, 300, 22), "Di dekatmu", 17, new Color(0.95f, 0.8f, 0.4f), TextAnchor.UpperLeft, true); y2 += 28;
            var near = G.NearbyLoot(p, 2.6f);
            if (near.Count == 0) Text(R(x2, y2, 290, 22), "Tidak ada barang", 15, new Color(1, 1, 1, 0.6f));
            var car = G.NearestCar(p, 5);
            if (car != null) { if (Button(R(x2, y2, 290, 34), "Naik mobil", 15)) { G.EnterVehicle(p, car); PlayerControl.bagOpen = false; } y2 += 40; }
            bagScroll = GUI.BeginScrollView(R(x2, y2, 300, r.yMax - y2 - 14), bagScroll, R(0, 0, 280, near.Count * 40));
            for (int i = 0; i < near.Count; i++)
                if (Button(R(0, i * 40, 280, 34), "Ambil " + GameManager.LootLabel(near[i]), 14)) G.PlayerTake(near[i]);
            GUI.EndScrollView();
        }

        // ---------- layar akhir ----------
        void DrawEnd()
        {
            Fill(R(0, 0, DW, DH), new Color(0, 0, 0, 0.55f));
            bool win = G.state == GameState.Won;
            Text(R(0, 170, DW, 70), win ? "JUARA #1!" : $"PERINGKAT #{G.playerRank}", 58, win ? new Color(0.95f, 0.76f, 0.3f) : new Color(1, 0.48f, 0.42f), TextAnchor.MiddleCenter, true);
            Text(R(0, 250, DW, 30), win ? "Kamu yang terakhir bertahan di pulau." : "Kamu tersingkir. Coba lagi!", 22, Color.white, TextAnchor.MiddleCenter);
            Text(R(0, 290, DW, 30), $"Eliminasi: {G.player.kills} · Waktu bertahan: {Time2(G.gameTime)} · Kesulitan: {G.diff.name} · +{G.lastXp} XP", 18, new Color(1, 1, 1, 0.85f), TextAnchor.MiddleCenter);
            if (Button(R(DW / 2 - 250, 360, 240, 64), "Main lagi", 24)) G.StartGame();
            if (Button(R(DW / 2 + 10, 360, 240, 64), "Lobi", 24)) G.GoLobby();
        }
    }
}
