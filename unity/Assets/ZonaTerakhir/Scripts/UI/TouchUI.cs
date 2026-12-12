// Kontrol sentuh untuk HP/tablet (mode landscape): joystick kiri, geser layar kanan untuk melihat,
// tombol TEMBAK kanan & kiri, BIDIK, lompat, jongkok, tiarap, isi, obat, lari, tas, FPP/TPP, naik mobil,
// dan saat menyetir: ◀ ▶ GAS REM. Posisi tombol bisa diatur di menu Opsi (disimpan di PlayerPrefs).
// Port dari bagian "touch input" di js/main.js dan js/lobby.js.
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public class TButton
    {
        public string id, label, mode;   // mode: foot / drive / both
        public float dx, dy, r;           // posisi bawaan (pecahan layar) dan jari-jari (satuan desain, tinggi 720)
        public bool hold, toggle;
        public int touchId = -1;
        public Vector2 last;
    }

    public static class TouchUI
    {
        public static readonly List<TButton> Buttons = new List<TButton>
        {
            new TButton { id = "fire",   label = "TEMBAK", mode = "foot",  dx = 0.885f, dy = 0.6f,  r = 60, hold = true },
            new TButton { id = "fireL",  label = "TEMBAK", mode = "foot",  dx = 0.075f, dy = 0.36f, r = 40, hold = true },
            new TButton { id = "aim",    label = "BIDIK",  mode = "foot",  dx = 0.77f,  dy = 0.45f, r = 36, toggle = true },
            new TButton { id = "jump",   label = "Lompat", mode = "foot",  dx = 0.945f, dy = 0.84f, r = 32 },
            new TButton { id = "crouch", label = "Jongkok", mode = "foot", dx = 0.84f,  dy = 0.88f, r = 30 },
            new TButton { id = "prone",  label = "Tiarap", mode = "foot",  dx = 0.74f,  dy = 0.9f,  r = 30 },
            new TButton { id = "reload", label = "Isi",    mode = "foot",  dx = 0.74f,  dy = 0.7f,  r = 30 },
            new TButton { id = "heal",   label = "Obat",   mode = "foot",  dx = 0.635f, dy = 0.9f,  r = 28 },
            new TButton { id = "sprint", label = "Lari",   mode = "foot",  dx = 0.2f,   dy = 0.42f, r = 28, toggle = true },
            new TButton { id = "bag",    label = "Tas",    mode = "both",  dx = 0.4f,   dy = 0.07f, r = 26 },
            new TButton { id = "view",   label = "FPP",    mode = "both",  dx = 0.5f,   dy = 0.07f, r = 26, toggle = true },
            new TButton { id = "car",    label = "Mobil",  mode = "both",  dx = 0.64f,  dy = 0.6f,  r = 32 },
            new TButton { id = "left",   label = "◀",      mode = "drive", dx = 0.08f,  dy = 0.74f, r = 42, hold = true },
            new TButton { id = "right",  label = "▶",      mode = "drive", dx = 0.22f,  dy = 0.74f, r = 42, hold = true },
            new TButton { id = "gas",    label = "GAS",    mode = "drive", dx = 0.9f,   dy = 0.7f,  r = 52, hold = true },
            new TButton { id = "brake",  label = "REM",    mode = "drive", dx = 0.76f,  dy = 0.8f,  r = 42, hold = true },
        };

        static int moveId = -1, lookId = -1;
        public static Vector2 moveOrigin, movePos;   // dalam satuan desain
        static Vector2 lookLast;

        public static float S => Hud.S;
        // satuan desain (tinggi 720) -> kira-kira piksel CSS di HP, supaya ambang joystick sama dengan versi web
        const float PX = 0.6f;
        public static Vector2 DesignSize => new Vector2(Screen.width / S, Screen.height / S);

        public static Vector2 Center(TButton b)
        {
            var bp = Settings.GetBtn(b.id);
            var d = DesignSize;
            return bp != null ? new Vector2(bp.x * d.x, bp.y * d.y) : new Vector2(b.dx * d.x, b.dy * d.y);
        }
        public static float Radius(TButton b)
        {
            var bp = Settings.GetBtn(b.id);
            return b.r * Settings.opts.btnSize * (bp != null ? bp.s : 1);
        }
        public static bool Visible(TButton b, bool driving, bool editing, string editMode)
        {
            string m = editing ? editMode : (driving ? "drive" : "foot");
            if (b.mode != "both" && b.mode != m) return false;
            if (b.id == "car" && !editing)
            {
                var g = GameManager.I; var p = g.player;
                return p != null && p.alive && (p.vehicle != null || g.NearestCar(p, 5) != null);
            }
            return true;
        }
        public static bool On(TButton b)
        {
            switch (b.id)
            {
                case "aim": return PlayerControl.tAds;
                case "sprint": return PlayerControl.tSprint;
                case "view": return PlayerControl.fppView;
                default: return b.touchId >= 0;
            }
        }

        public static void ResetTouches()
        {
            moveId = lookId = -1;
            foreach (var b in Buttons) b.touchId = -1;
            PlayerControl.stickDelta = null;
            PlayerControl.tFire = false;
        }

        // dipanggil tiap frame dari PlayerControl.HandleInput
        public static void Process(bool playing)
        {
            var g = GameManager.I;
            if (!playing || Hud.OptionsOpen || g.player == null || !g.player.alive)
            {
                if (moveId >= 0 || lookId >= 0) ResetTouches();
                foreach (var b in Buttons) if (b.hold && b.touchId >= 0) Release(b);
                return;
            }
            var p = g.player;
            bool driving = p.vehicle != null;
            foreach (var t in InputWrap.Touches)
            {
                var pos = t.pos / S;
                if (t.phase == TPhase.Began)
                {
                    if (PlayerControl.mapOpen) { PlayerControl.mapOpen = false; continue; }
                    if (PlayerControl.bagOpen) continue;   // tas memakai tombol GUI biasa
                    if (Hud.InMinimap(pos)) { PlayerControl.mapOpen = true; continue; }
                    int slot = Hud.SlotAt(pos);
                    if (slot >= 0) { g.SwitchSlot(p, slot); continue; }
                    if (Hud.GearAt(pos)) continue;
                    TButton hit = null; float best = float.MaxValue;
                    foreach (var b in Buttons)
                    {
                        if (!Visible(b, driving, false, null)) continue;
                        float d = (pos - Center(b)).magnitude;
                        if (d < Radius(b) * 1.15f && d < best) { best = d; hit = b; }
                    }
                    if (hit != null) { Press(hit, t.id, pos); continue; }
                    var ds = DesignSize;
                    if (pos.x < ds.x * 0.4f && pos.y > ds.y * 0.3f && moveId < 0) { moveId = t.id; moveOrigin = movePos = pos; }
                    else if (lookId < 0) { lookId = t.id; lookLast = pos; }
                }
                else if (t.phase == TPhase.Moved)
                {
                    if (t.id == moveId) movePos = pos;
                    if (t.id == lookId) { PlayerControl.Look((pos.x - lookLast.x) * PX, (pos.y - lookLast.y) * PX, 1.7f); lookLast = pos; }
                    foreach (var b in Buttons)
                        if (b.touchId == t.id && (b.id == "fire" || b.id == "fireL"))
                        {   // geser tombol tembak untuk membidik sambil menembak
                            PlayerControl.Look((pos.x - b.last.x) * PX, (pos.y - b.last.y) * PX, 1.7f);
                            b.last = pos;
                        }
                }
                else
                {
                    if (t.id == moveId) moveId = -1;
                    if (t.id == lookId) lookId = -1;
                    foreach (var b in Buttons) if (b.touchId == t.id) Release(b);
                }
            }
            PlayerControl.stickDelta = moveId >= 0 ? (movePos - moveOrigin) * PX : (Vector2?)null;
        }
        public static bool StickActive => moveId >= 0;

        static void Press(TButton b, int id, Vector2 pos)
        {
            var g = GameManager.I; var p = g.player;
            b.touchId = id; b.last = pos;
            switch (b.id)
            {
                case "fire": case "fireL": PlayerControl.tFire = true; break;
                case "aim": PlayerControl.tAds = !PlayerControl.tAds; break;
                case "jump": g.Jump(p); break;
                case "crouch": PlayerControl.TogglePosture(Posture.Crouch); break;
                case "prone": PlayerControl.TogglePosture(Posture.Prone); break;
                case "reload": g.StartReload(p); break;
                case "heal": PlayerControl.QuickHeal(); break;
                case "sprint": PlayerControl.tSprint = !PlayerControl.tSprint; break;
                case "bag": PlayerControl.bagOpen = !PlayerControl.bagOpen; break;
                case "view": PlayerControl.fppView = !PlayerControl.fppView; break;
                case "car": PlayerControl.InteractCar(); break;
                case "gas": PlayerControl.tGas = true; break;
                case "brake": PlayerControl.tBrake = true; break;
                case "left": PlayerControl.tLeft = true; break;
                case "right": PlayerControl.tRight = true; break;
            }
            if (!b.hold) b.touchId = -1;
        }
        static void Release(TButton b)
        {
            b.touchId = -1;
            switch (b.id)
            {
                case "fire": case "fireL":
                    bool other = false;
                    foreach (var o in Buttons) if ((o.id == "fire" || o.id == "fireL") && o.touchId >= 0) other = true;
                    if (!other) PlayerControl.tFire = false;
                    break;
                case "gas": PlayerControl.tGas = false; break;
                case "brake": PlayerControl.tBrake = false; break;
                case "left": PlayerControl.tLeft = false; break;
                case "right": PlayerControl.tRight = false; break;
            }
        }
    }
}
