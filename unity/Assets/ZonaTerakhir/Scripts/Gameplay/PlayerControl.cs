// Kontrol pemain (PC & HP) dan kamera orang ketiga / pertama.
// Port dari js/main.js (updatePlayer, aimPoint, updateCamera, input).
using System.Linq;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class PlayerControl
    {
        public static float pitch = -0.08f, camShake, curFov = 70, recoilKick, lastLookT;
        public static bool fpMode, fppView, mapOpen, bagOpen;
        static bool adsHold, adsToggle, firedThisPress;
        static float rightDownT;
        const float SENS = 0.0022f;
        static Vector3 camSmooth; static bool camInit;

        // status tombol sentuh (diisi oleh TouchUI)
        public static bool tFire, tSprint, tAds, tGas, tBrake, tLeft, tRight;
        public static Vector2? stickDelta;   // joystick: selisih dari titik awal (piksel GUI)

        static GameManager G => GameManager.I;
        static Fighter P => GameManager.I.player;

        public static void ResetForMatch()
        {
            pitch = -0.06f; recoilKick = 0; camShake = 0; adsToggle = adsHold = false; mapOpen = false; bagOpen = false; camInit = false; fppView = false;
            tFire = tSprint = tAds = tGas = tBrake = tLeft = tRight = false; stickDelta = null;
            LockCursor();
        }
        public static void ClearDriveInput() { tGas = tBrake = tLeft = tRight = false; }

        // ---------- kursor (PC) ----------
        public static void LockCursor()
        {
            if (InputWrap.IsTouch) return;
            Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false;
        }
        public static void ReleaseCursor() { Cursor.lockState = CursorLockMode.None; Cursor.visible = true; }
        static bool Locked => Cursor.lockState == CursorLockMode.Locked;

        public static void Look(float dx, float dy, float mul)
        {
            if (G.state != GameState.Play || P == null || !P.alive || bagOpen) return;
            if (Mathf.Abs(dx) > 1) lastLookT = Time.time;
            float zoomMul = curFov / 72f * Settings.opts.sens * (P.ads ? Settings.opts.ads : 1);
            // di Unity (tangan kiri) sudut bertambah = belok kiri, jadi geser ke kanan mengurangi sudut
            P.angle -= dx * SENS * mul * zoomMul;
            pitch = Mathf.Clamp(pitch - dy * SENS * mul * zoomMul, -1.3f, 1.1f);
        }

        public static void OnRecoil(float kick)
        {
            recoilKick += kick;
            pitch = Mathf.Clamp(pitch + kick, -1.3f, 1.1f);
            P.angle += U.Rand(-kick, kick) * 0.4f;
            camShake = Mathf.Min(0.05f, camShake + kick * 0.8f);
        }

        public static void Interact()
        {
            var p = P;
            if (!p.alive) return;
            if (p.vehicle != null) { G.ExitVehicle(p); return; }
            var c = G.NearestCar(p, 5);
            var items = G.NearbyLoot(p, 2.4f).Where(l => l.type == "weapon" || !G.LootWanted(p, l)).ToList();
            if (c != null && (items.Count == 0 || U.D2(p.x, p.y, c.x, c.y) < U.D2(p.x, p.y, items[0].x, items[0].y))) { G.EnterVehicle(p, c); return; }
            if (items.Count > 0) G.PlayerTake(items[0]);
        }
        public static void InteractCar()
        {
            if (P.vehicle != null) G.ExitVehicle(P);
            else { var c = G.NearestCar(P, 5); if (c != null) G.EnterVehicle(P, c); }
        }
        public static void UseHeal(string id) { if (P.alive) G.StartHeal(P, id); }
        public static void QuickHeal()
        {
            string h = GameManager.BestHeal(P) ?? Data.HealIds.FirstOrDefault(k => G.CanHeal(P, k));
            if (h != null) G.StartHeal(P, h); else G.Announce("Tidak ada obat yang bisa dipakai");
        }
        public static void ToggleFireMode()
        {
            var w = P.Cur;
            if (w == null || !w.D.auto) return;
            w.auto = !w.auto;
            G.Announce(w.auto ? "Mode tembak: otomatis" : "Mode tembak: tunggal");
        }
        public static void TogglePosture(Posture p) => G.SetPosture(P, P.posture == p ? Posture.Stand : p);

        // ---------- input per frame ----------
        public static void HandleInput(float dt)
        {
            if (G.state != GameState.Play || P == null) { TouchUI.Process(false); return; }
            // tombol keyboard
            if (InputWrap.KeyDown(K.M)) mapOpen = !mapOpen;
            if (InputWrap.KeyDown(K.Esc)) { mapOpen = false; bagOpen = false; ReleaseCursor(); }
            if (P.alive)
            {
                if (InputWrap.KeyDown(K.R)) G.StartReload(P);
                if (InputWrap.KeyDown(K.F)) Interact();
                if (InputWrap.KeyDown(K.C)) TogglePosture(Posture.Crouch);
                if (InputWrap.KeyDown(K.Z)) TogglePosture(Posture.Prone);
                if (InputWrap.KeyDown(K.Space) && P.vehicle == null) G.Jump(P);
                if (InputWrap.KeyDown(K.B)) ToggleFireMode();
                if (InputWrap.KeyDown(K.D1)) G.SwitchSlot(P, 0);
                if (InputWrap.KeyDown(K.D2)) G.SwitchSlot(P, 1);
                if (InputWrap.KeyDown(K.D3)) G.SwitchSlot(P, 2);
                if (InputWrap.KeyDown(K.X)) G.SwitchSlot(P, -1);
                if (InputWrap.KeyDown(K.D7)) UseHeal("bandage");
                if (InputWrap.KeyDown(K.D8)) UseHeal("fak");
                if (InputWrap.KeyDown(K.D9)) UseHeal("medkit");
                if (InputWrap.KeyDown(K.D0)) UseHeal("drink");
                if (InputWrap.KeyDown(K.Tab)) { bagOpen = !bagOpen; if (bagOpen) ReleaseCursor(); else LockCursor(); }
                if (InputWrap.KeyDown(K.V)) fppView = !fppView;
            }
            if (InputWrap.KeyDown(K.N)) { Settings.muted = !Settings.muted; Settings.ApplyGfx(); }

            // mouse (PC)
            if (!InputWrap.IsTouch && !Hud.OptionsOpen)
            {
                if (!Locked)
                {
                    if (InputWrap.MouseLeftDown && !bagOpen && !Hud.MouseOverUi) { if (mapOpen) mapOpen = false; LockCursor(); }
                }
                else
                {
                    Look(InputWrap.MouseDelta.x, -InputWrap.MouseDelta.y, 1);
                    if (InputWrap.MouseLeftDown) { if (mapOpen) mapOpen = false; firedThisPress = false; }
                    if (InputWrap.MouseRightDown) { adsHold = true; rightDownT = Time.time; }
                    if (InputWrap.Scroll != 0 && P.alive)
                    {
                        var order = new[] { 0, 1, 2 }.Where(s => P.weapons[s] != null).ToList();
                        if (order.Count > 0)
                        {
                            int i = order.IndexOf(P.slot);
                            i = ((i < 0 ? 0 : i) + (InputWrap.Scroll < 0 ? 1 : -1) + order.Count) % order.Count;
                            G.SwitchSlot(P, order[i]);
                        }
                    }
                }
                if (InputWrap.MouseLeftUp) firedThisPress = false;
                if (InputWrap.MouseRightUp && adsHold)
                {
                    adsHold = false;
                    adsToggle = Time.time - rightDownT < 0.25f ? !adsToggle : false;
                }
            }
            TouchUI.Process(true);
        }

        public static void DriveInput(out float throttle, out float steer, out bool brake)
        {
            throttle = (InputWrap.Key(K.W) || InputWrap.Key(K.Up) ? 1 : 0) - (InputWrap.Key(K.S) || InputWrap.Key(K.Down) ? 1 : 0);
            steer = (InputWrap.Key(K.D) || InputWrap.Key(K.Right) ? 1 : 0) - (InputWrap.Key(K.A) || InputWrap.Key(K.Left) ? 1 : 0);
            brake = InputWrap.Key(K.Space);
            if (stickDelta.HasValue)
            {
                var d = stickDelta.Value;
                if (Mathf.Abs(d.x) > 6) steer = Mathf.Clamp((d.x - Mathf.Sign(d.x) * 6) / 38f, -1, 1);
                if (!tGas && !tBrake && Mathf.Abs(d.y) > 14) throttle = Mathf.Clamp(-d.y / 45f, -1, 1);
            }
            if (tLeft) steer = -1;
            if (tRight) steer = 1;
            if (tLeft && tRight) steer = 0;
            if (tGas) throttle = 1;
            if (tBrake) throttle = -1;
        }

        // ---------- pemain ----------
        static Vector3 CamForward()
        {
            float a = P.angle;
            return new Vector3(Mathf.Cos(pitch) * Mathf.Cos(a), Mathf.Cos(pitch) * Mathf.Sin(a), Mathf.Sin(pitch)); // (x, y, h)
        }
        // telusuri garis pandang kamera untuk menemukan titik yang dibidik crosshair
        static Vector3 AimPoint()
        {
            var f = CamForward();
            var cp = G.cam.transform.position;
            float cx = cp.x, cy = cp.z, ch = cp.y;
            float startD = fpMode ? 0.4f : U.Hypot(cx - P.x, cy - P.y, ch - (World.GH(P) + GameManager.EyeH(P))) + 0.5f;
            const float maxD = 700;
            float step = 0.35f;
            for (float d = startD; d < maxD; d += step)
            {
                if (d > 60) step = 0.8f;
                float x = cx + f.x * d, y = cy + f.y * d, h = ch + f.z * d;
                if (x < 0 || y < 0 || x > Data.WORLD || y > Data.WORLD) return new Vector3(x, y, h);
                if (World.Blocked3(x, y, h) || G.BulletHitsCar(x, y, h, P) != null) return new Vector3(x, y, h);
                foreach (var e in G.entities)
                {
                    if (!e.alive || e == P || e.vehicle != null) continue;
                    if (U.D2(x, y, e.x, e.y) > 2) continue;
                    if (GameManager.HitTest(e, x, y, h) > 0) return new Vector3(x, y, h);
                }
            }
            return new Vector3(cx + f.x * maxD, cy + f.y * maxD, ch + f.z * maxD);
        }

        public static void UpdatePlayer(float dt)
        {
            var p = P;
            p.pitch = pitch;
            if (p.vehicle != null)
            {
                p.ads = false;
                // kamera pelan-pelan kembali ke belakang mobil saat menyetir
                var c = p.vehicle;
                if (Mathf.Abs(c.speed) > 1.5f && Time.time - lastLookT > 0.7f)
                {
                    p.angle += U.AngDiff(p.angle, c.angle) * Mathf.Min(1, dt * 3.5f);
                    pitch += (-0.12f - pitch) * Mathf.Min(1, dt * 2);
                }
                return;
            }
            float fwd = 0, side = 0;
            if (InputWrap.Key(K.W) || InputWrap.Key(K.Up)) fwd += 1;
            if (InputWrap.Key(K.S) || InputWrap.Key(K.Down)) fwd -= 1;
            if (InputWrap.Key(K.D) || InputWrap.Key(K.Right)) side += 1;
            if (InputWrap.Key(K.A) || InputWrap.Key(K.Left)) side -= 1;
            bool stickRun = false;
            if (stickDelta.HasValue)
            {
                var d = stickDelta.Value;
                if (d.magnitude > 8) { side = Mathf.Clamp(d.x / 55f, -1, 1); fwd = Mathf.Clamp(-d.y / 55f, -1, 1); stickRun = d.y < -75; }
            }
            float fx = Mathf.Cos(p.angle), fy = Mathf.Sin(p.angle);
            // kanan dari arah hadap (x, y) = (sin a, -cos a) karena sumbu y logika = sumbu z Unity
            float mx = fx * fwd + fy * side, my = fy * fwd - fx * side;
            bool mouseFire = Locked && InputWrap.MouseLeft;
            bool firing = mouseFire || tFire;
            p.ads = (adsHold || adsToggle || tAds) && p.healT <= 0 && p.Cur != null;
            if (!p.ads) adsToggle = adsToggle && p.Cur != null;
            p.wantSprint = (InputWrap.Key(K.Shift) || tSprint || stickRun) && !firing && fwd > 0.3f;
            if (p.wantSprint && p.posture == Posture.Crouch) G.SetPosture(p, Posture.Stand);
            G.Move(p, mx, my, dt);
            var w = p.Cur;
            if (firing)
            {
                if (w == null) { if (!firedThisPress) { G.Punch(p); firedThisPress = true; } }
                else if (G.CanShoot(p) && (w.auto || !firedThisPress))
                {
                    if (w.mag <= 0) { G.StartReload(p); firedThisPress = true; }
                    else
                    {
                        var a = AimPoint();
                        if (G.TryShoot(p, a.x, a.y, a.z)) firedThisPress = true;
                    }
                }
            }
            else firedThisPress = false;
            // pemulihan recoil
            if (recoilKick > 0)
            {
                float r = Mathf.Min(recoilKick, dt * 0.25f);
                recoilKick -= r; pitch -= r * 0.55f;
            }
        }

        // ---------- kamera ----------
        public static void UpdateCamera(float dt)
        {
            var f = G.FocusEntity();
            if (f == null) return;
            var cam = G.cam;
            bool isMe = f == P && P.alive;
            float yaw = f.angle;
            float pit = isMe ? pitch : -0.12f;
            bool ads = isMe && P.ads;
            bool inCar = isMe && P.vehicle != null;
            fpMode = isMe && !inCar && ((ads && P.scope >= 1) || fppView);
            float targetFov = 72;
            if (ads) targetFov = P.scope >= 1 ? Data.SCOPE_FOV[P.scope] : (fpMode ? 55 : 52);
            if (inCar) targetFov = 75;
            curFov += (targetFov - curFov) * Mathf.Min(1, dt * 14);
            cam.fieldOfView = curFov;
            float fx = Mathf.Cos(pit) * Mathf.Cos(yaw), fy = Mathf.Cos(pit) * Mathf.Sin(yaw), fh = Mathf.Sin(pit);
            // kanan kamera di bidang (x, y)
            float rx = Mathf.Sin(yaw), ry = -Mathf.Cos(yaw);
            float px, py, ph;
            if (fpMode)
            {
                float eh = World.GH(f) + GameManager.EyeH(f) + 0.03f;
                float fwdOff = f.posture == Posture.Prone ? 0.55f : 0.12f;
                px = f.x + Mathf.Cos(yaw) * fwdOff; py = f.y + Mathf.Sin(yaw) * fwdOff; ph = eh;
            }
            else
            {
                float headX = f.x, headY = f.y, headH = World.GH(f) + GameManager.EyeH(f) + 0.1f;
                float dist = ads ? 1.6f : 3.2f, sideOff = ads ? 0.55f : 0.7f, up = ads ? 0.2f : 0.35f;
                if (f.posture == Posture.Prone) { dist = 2.6f; up = 0.5f; }
                if (f.vehicle != null) { var c = f.vehicle; headX = c.x; headY = c.y; headH = World.HAt(c.x, c.y) + 1.8f; dist = 7.5f; sideOff = 0; up = 1.4f; }
                float t = 1;
                const int steps = 14;
                for (int i = 1; i <= steps; i++)
                {
                    float k = (float)i / steps;
                    float x = headX + (-fx * dist + rx * sideOff) * k, y = headY + (-fy * dist + ry * sideOff) * k, h = headH + (-fh * dist + up) * k;
                    if (World.Blocked3(x, y, h) || h < World.HAt(x, y) + 0.25f) { t = Mathf.Max(0.12f, (i - 1.5f) / steps); break; }
                }
                px = headX + (-fx * dist + rx * sideOff) * t;
                py = headY + (-fy * dist + ry * sideOff) * t;
                ph = Mathf.Max(World.HAt(px, py) + 0.3f, headH + (-fh * dist + up) * t);
            }
            var target = new Vector3(px, ph, py);
            if (!fpMode && camInit)
            {
                float k = 1 - Mathf.Exp(-dt * (f.vehicle != null ? 10 : 22));
                target = Vector3.Lerp(camSmooth, target, k);
            }
            camSmooth = target; camInit = true;
            float sh = camShake;
            cam.transform.position = target + new Vector3(U.Rand(-sh, sh), U.Rand(-sh, sh), U.Rand(-sh, sh));
            cam.transform.rotation = Quaternion.LookRotation(new Vector3(fx, fh, fy));
            // bayangan matahari mengikuti pemain
            if (G.sun) G.sun.transform.position = new Vector3(f.x, World.HAt(f.x, f.y) + 60, f.y);
        }
    }
}
