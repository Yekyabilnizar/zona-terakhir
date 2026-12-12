// Mobil: muncul di jalan, naik/turun, fisika arkade, tabrakan, ditembak, meledak.
// Port dari js/vehicles.js.
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public partial class GameManager
    {
        static readonly float[] CAR_CIRCLES = { -1.45f, 0, 1.45f };
        const float CAR_R = 0.98f;
        static readonly Vector2[] circBuf = new Vector2[3];
        static readonly Vector2[] circBuf2 = new Vector2[3];

        void SpawnCars()
        {
            cars.Clear();
            int tries = 0;
            while (cars.Count < 16 && tries++ < 600)
            {
                float x, y, angle;
                if (cars.Count < 12)
                {
                    var r = U.Pick(World.roads);
                    if (r.horiz) { x = U.Rand(20, Data.WORLD - 20); y = r.y + r.h / 2 + (Random.value < 0.5f ? -2 : 2); angle = Random.value < 0.5f ? 0 : Mathf.PI; }
                    else { y = U.Rand(20, Data.WORLD - 20); x = r.x + r.w / 2 + (Random.value < 0.5f ? -2 : 2); angle = Random.value < 0.5f ? Mathf.PI / 2 : -Mathf.PI / 2; }
                }
                else { x = U.Rand(20, Data.WORLD - 20); y = U.Rand(20, Data.WORLD - 20); angle = U.Rand(-Mathf.PI, Mathf.PI); }
                float fx0 = Mathf.Cos(angle), fy0 = Mathf.Sin(angle);
                bool free = true;
                foreach (var o in CAR_CIRCLES) if (!World.CircleFree(x + fx0 * o, y + fy0 * o, CAR_R + 0.6f)) { free = false; break; }
                if (!free) continue;
                if (Mathf.Abs(World.HAt(x + fx0 * 2, y + fy0 * 2) - World.HAt(x - fx0 * 2, y - fy0 * 2)) > 1.2f
                    || Mathf.Abs(World.HAt(x - fy0, y + fx0) - World.HAt(x + fy0, y - fx0)) > 0.6f) continue;
                bool near = false;
                foreach (var c0 in cars) if (U.D2(c0.x, c0.y, x, y) < 15 * 15) { near = true; break; }
                if (near) continue;
                string kind = U.Weighted(("sedan", 45), ("pickup", 30), ("jeep", 25));
                var c = new Car { x = x, y = y, angle = angle, kind = kind };
                c.model = CarModel.Build(kind, U.Hex(U.Pick(Data.CAR_COLORS)), DynRoot);
                cars.Add(c);
            }
        }
        static Vector2[] CarCircles(Car c, Vector2[] buf)
        {
            float fx = Mathf.Cos(c.angle), fy = Mathf.Sin(c.angle);
            for (int i = 0; i < 3; i++) buf[i] = new Vector2(c.x + fx * CAR_CIRCLES[i], c.y + fy * CAR_CIRCLES[i]);
            return buf;
        }
        void CollideWithCar(Fighter e, Car c)
        {
            if (e.vehicle == c) return;
            if (U.D2(e.x, e.y, c.x, c.y) > 16) return;
            foreach (var p in CarCircles(c, circBuf))
            {
                float dx = e.x - p.x, dy = e.y - p.y, m = e.r + CAR_R, dd = dx * dx + dy * dy;
                if (dd < m * m && dd > 1e-6f) { float d = Mathf.Sqrt(dd); e.x = p.x + dx / d * m; e.y = p.y + dy / d * m; }
            }
        }
        static float CarDist(Fighter e, Car c)
        {
            float m = 1e9f;
            foreach (var p in CarCircles(c, circBuf)) m = Mathf.Min(m, U.Hypot(e.x - p.x, e.y - p.y) - CAR_R);
            return Mathf.Max(0, m);
        }
        public Car NearestCar(Fighter e, float r)
        {
            Car best = null; float bd = r;
            foreach (var c in cars)
            {
                if (c.wreck || c.driver != null) continue;
                if (U.D2(e.x, e.y, c.x, c.y) > 100) continue;
                float d = CarDist(e, c);
                if (d < bd) { bd = d; best = c; }
            }
            return best;
        }
        public void EnterVehicle(Fighter e, Car c)
        {
            if (c == null || c.wreck || c.driver != null || e.vehicle != null) return;
            c.driver = e; e.vehicle = c; e.posture = Posture.Sit; e.ads = false; e.reloadT = 0; e.healT = 0; e.sprinting = false;
            c.speed = 0; c.vx = 0; c.vy = 0;
            Sfx.Play("door", c.x, c.y);
            if (e.isPlayer)
            {
                e.angle = c.angle; PlayerControl.pitch = -0.12f; PlayerControl.lastLookT = 0;
                Sfx.StartEngine();
                Announce(InputWrap.IsTouch ? "Tahan GAS untuk jalan, ◀ ▶ untuk belok" : "W gas · S rem/mundur · A/D belok · F turun");
            }
        }
        public void ExitVehicle(Fighter e, bool force = false)
        {
            var c = e.vehicle;
            if (c == null) return;
            if (!force && Mathf.Abs(c.speed) > 9) return;
            c.driver = null; e.vehicle = null; e.posture = Posture.Stand; e.jy = 0;
            float fx = Mathf.Cos(c.angle), fy = Mathf.Sin(c.angle);
            float[,] sides = { { -fy, fx }, { fy, -fx }, { -fx, -fy }, { fx, fy } };
            for (int i = 0; i < 4; i++)
            {
                float x = c.x + sides[i, 0] * 2.1f, y = c.y + sides[i, 1] * 2.1f;
                if (!World.Blocked3(x, y, World.HAt(x, y) + 0.5f) && x > 1 && y > 1 && x < Data.WORLD - 1 && y < Data.WORLD - 1) { e.x = x; e.y = y; break; }
            }
            if (Mathf.Abs(c.speed) > 3) Damage(e, Mathf.Abs(c.speed) * 2, null, false);
            Sfx.Play("door", c.x, c.y);
            if (e.isPlayer) { Sfx.StopEngine(); PlayerControl.ClearDriveInput(); }
        }
        public void DamageCar(Car c, float amount, Fighter src)
        {
            if (c.wreck) return;
            c.hp -= amount;
            if (src != null) c.lastHit = src;
            if (c.hp <= 0) ExplodeCar(c);
        }
        void ExplodeCar(Car c)
        {
            c.wreck = true; c.hp = 0; c.speed = 0; c.burnT = 8;
            c.model.SetWrecked();
            for (int i = 0; i < 40; i++)
                Fx.Spark(c.x + U.Rand(-1, 1), c.y + U.Rand(-1, 1), World.HAt(c.x, c.y) + U.Rand(0.5f, 1.5f), new Color(1, U.Rand(0.3f, 0.7f), 0.1f), 1, U.Rand(0.4f, 1.0f), 8);
            Sfx.Play("boom", c.x, c.y);
            var src = c.lastHit;
            foreach (var e in entities.ToArray())
            {
                if (!e.alive) continue;
                float d = U.Hypot(e.x - c.x, e.y - c.y);
                if (d < 7)
                {
                    if (e.vehicle == c) ExitVehicle(e, true);
                    Damage(e, (1 - d / 7) * 130, src != null && src != e ? src : null, false);
                }
            }
        }

        void UpdateCars(float dt)
        {
            foreach (var c in cars)
            {
                if (c.burnT > 0)
                {
                    c.burnT -= dt;
                    if (Random.value < 0.5f) Fx.Spark(c.x + U.Rand(-1, 1), c.y + U.Rand(-1.5f, 1.5f), World.HAt(c.x, c.y) + 1.3f, new Color(1, U.Rand(0.35f, 0.6f), 0.05f), 1, U.Rand(0.3f, 0.7f), 1.5f);
                }
                if (c.wreck) continue;
                float throttle = 0, steerIn = 0; bool brake = false, steerUser = false;
                var d = c.driver;
                if (d != null && d.isPlayer)
                {
                    PlayerControl.DriveInput(out throttle, out steerIn, out brake);
                    steerUser = steerIn != 0;
                }
                // kemiringan tanah di bawah mobil: pitch (hidung naik = +) dan roll
                float fx = Mathf.Cos(c.angle), fy = Mathf.Sin(c.angle);
                float hf = World.HAt(c.x + fx * 1.4f, c.y + fy * 1.4f), hb = World.HAt(c.x - fx * 1.4f, c.y - fy * 1.4f);
                float hl = World.HAt(c.x + fy * 0.8f, c.y - fx * 0.8f), hr = World.HAt(c.x - fy * 0.8f, c.y + fx * 0.8f);
                float tp = Mathf.Atan2(hf - hb, 2.8f), tr = Mathf.Atan2(hl - hr, 1.6f);
                c.tp += (tp - c.tp) * Mathf.Min(1, dt * 10); c.tr += (tr - c.tr) * Mathf.Min(1, dt * 10);
                bool road = World.OnRoad(c.x, c.y, 0.5f);
                float roadMul = road ? 1 : 0.75f;
                float maxF = 30 * roadMul, maxR = -9;
                if (throttle > 0) c.speed += (c.speed < -0.5f ? 18 : 9 * (1 - Mathf.Max(0, c.speed) / 40)) * throttle * dt;
                else if (throttle < 0) c.speed += (c.speed > 0.5f ? -18 : -6) * -throttle * dt;
                else c.speed -= Mathf.Sign(c.speed) * Mathf.Min(Mathf.Abs(c.speed), (road ? 2.5f : 4) * dt);
                if (brake) c.speed -= Mathf.Sign(c.speed) * Mathf.Min(Mathf.Abs(c.speed), 20 * dt);
                // gravitasi di tanjakan (mobil parkir pakai rem tangan)
                if (d != null) c.speed -= Data.GRAV * Mathf.Sin(c.tp) * 0.85f * dt;
                if (c.speed > maxF) c.speed -= Mathf.Min(c.speed - maxF, 10 * dt);
                c.speed = Mathf.Clamp(c.speed, maxR, 34);
                // setir peka kecepatan
                float absS = Mathf.Abs(c.speed);
                float maxSteer = Mathf.Lerp(0.58f, 0.1f, Mathf.Clamp01(absS / 26));
                float target = steerIn * maxSteer;
                c.steer += (target - c.steer) * Mathf.Min(1, dt * (steerUser ? 5 : 9));
                float yawRate = c.speed * Mathf.Tan(c.steer) / 2.7f;
                float yawMax = Mathf.Min(1.9f, (brake ? 20 : 15) / Mathf.Max(absS, 1));
                yawRate = Mathf.Clamp(yawRate, -yawMax, yawMax);
                c.angle -= yawRate * dt;   // setir kanan (+) = sudut berkurang di Unity
                float nfx = Mathf.Cos(c.angle), nfy = Mathf.Sin(c.angle);
                // cengkeraman ban: kecepatan ditarik ke arah hadap; cengkeraman rendah = drift
                float grip = brake ? 2.2f : road ? 12 : 8;
                float k = Mathf.Min(1, grip * dt);
                c.vx += (nfx * c.speed - c.vx) * k; c.vy += (nfy * c.speed - c.vy) * k;
                c.x += c.vx * dt; c.y += c.vy * dt;
                c.slip = Mathf.Abs(-c.vx * nfy + c.vy * nfx);
                float accel = (c.speed - c.prevSpeed) / dt; c.prevSpeed = c.speed;
                c.roll += (Mathf.Clamp(-yawRate * absS * 0.006f, -0.07f, 0.07f) - c.roll) * Mathf.Min(1, dt * 5);
                c.pitchA += (Mathf.Clamp(-accel * 0.005f, -0.05f, 0.05f) - c.pitchA) * Mathf.Min(1, dt * 5);
                if ((brake || c.slip > 3) && absS > 8 && Random.value < 0.5f)
                    Fx.Spark(c.x - nfx * 1.4f, c.y - nfy * 1.4f, World.HAt(c.x, c.y) + 0.1f, new Color(0.5f, 0.5f, 0.5f), 1, 0.6f, 0.5f);
                // tabrakan dengan dunia
                int hit = 0;
                foreach (var p in CarCircles(c, circBuf))
                {
                    float ex = p.x, ey = p.y;
                    foreach (var o in World.CellAt(p.x, p.y))
                    {
                        if (!o.solid || o.ht < 0.4f) continue;
                        CollideObs(ref ex, ref ey, CAR_R, o);
                    }
                    ex = Mathf.Clamp(ex, 2, Data.WORLD - 2); ey = Mathf.Clamp(ey, 2, Data.WORLD - 2);
                    if (ex != p.x || ey != p.y) { c.x += ex - p.x; c.y += ey - p.y; hit = 1; }
                }
                // mobil lain
                foreach (var o in cars)
                {
                    if (o == c || U.D2(o.x, o.y, c.x, c.y) > 36) continue;
                    var A = CarCircles(c, circBuf); var B = CarCircles(o, circBuf2);
                    foreach (var p in A)
                        foreach (var q in B)
                        {
                            float dx = p.x - q.x, dy = p.y - q.y, dd = dx * dx + dy * dy, m = CAR_R * 2;
                            if (dd < m * m && dd > 1e-6f)
                            {
                                float dd2 = Mathf.Sqrt(dd), push = (m - dd2) / 2;
                                c.x += dx / dd2 * push; c.y += dy / dd2 * push;
                                if (!o.wreck) { o.x -= dx / dd2 * push; o.y -= dy / dd2 * push; o.speed *= 0.9f; }
                                hit = 1;
                            }
                        }
                }
                if (hit > 0)
                {
                    float impact = Mathf.Abs(c.speed);
                    if (impact > 7)
                    {
                        DamageCar(c, impact * 3, null);
                        if (d != null && impact > 13) Damage(d, (impact - 13) * 2.5f, null, false);
                        if (d != null && d.isPlayer) PlayerControl.camShake = 0.12f;
                        Sfx.Play("crash", c.x, c.y);
                    }
                    c.speed *= Mathf.Abs(c.speed) > 7 ? -0.2f : 0.3f;
                    c.vx *= 0.4f; c.vy *= 0.4f;
                }
                // menabrak orang
                foreach (var e in entities.ToArray())
                {
                    if (!e.alive || e.vehicle != null) continue;
                    if (U.D2(e.x, e.y, c.x, c.y) > 16) continue;
                    foreach (var p in CarCircles(c, circBuf))
                    {
                        if (U.D2(e.x, e.y, p.x, p.y) < (CAR_R + e.r) * (CAR_R + e.r))
                        {
                            if (Mathf.Abs(c.speed) > 4) { Damage(e, Mathf.Abs(c.speed) * 4.5f, d, false); c.speed *= 0.85f; }
                            break;
                        }
                    }
                }
                if (c.driver != null)
                {
                    d = c.driver;
                    d.x = c.x - nfx * 0.2f + nfy * 0.42f; d.y = c.y - nfy * 0.2f - nfx * 0.42f;
                    d.jy = 0.25f + World.HAt(c.x, c.y) - World.HAt(d.x, d.y);
                    d.moving = false; d.spd = 0; d.vx = c.vx; d.vy = c.vy;
                }
                c.wheelRot += c.speed * dt / 0.38f;
            }
        }
        void SyncCars()
        {
            foreach (var c in cars) if (c.model) c.model.Sync(c);
        }
        // apakah peluru di (x, y, h) mengenai mobil?
        public Car BulletHitsCar(float x, float y, float h, Fighter owner)
        {
            foreach (var c in cars)
            {
                if (owner != null && owner.vehicle == c) continue;
                float dx = x - c.x, dy = y - c.y;
                if (dx * dx + dy * dy > 9) continue;
                float hh = h - World.HAt(c.x, c.y);
                if (hh > 1.65f) continue;
                float fx = Mathf.Cos(c.angle), fy = Mathf.Sin(c.angle);
                float along = dx * fx + dy * fy, side = -dx * fy + dy * fx;
                if (Mathf.Abs(along) < 2.15f && Mathf.Abs(side) < 0.95f && hh > 0.2f) return c;
            }
            return null;
        }

        // ---------- peluru ----------
        static float Falloff(Bullet bl)
        {
            float k = bl.dist / bl.range;
            return bl.dmg * (k < 0.5f ? 1 : Mathf.Max(0.5f, 1 - (k - 0.5f) * 0.6f));
        }
        void UpdateBullets(float dt)
        {
            for (int i = bullets.Count - 1; i >= 0; i--)
            {
                var bl = bullets[i];
                float stepLen = U.Hypot(bl.vx, bl.vy, bl.vh) * dt;
                int steps = Mathf.Max(1, Mathf.CeilToInt(stepLen / 0.5f));
                bool dead = false;
                for (int s = 0; s < steps && !dead; s++)
                {
                    float sdt = dt / steps;
                    bl.vh -= Data.GRAV * sdt;
                    bl.x += bl.vx * sdt; bl.y += bl.vy * sdt; bl.h += bl.vh * sdt;
                    bl.dist += stepLen / steps;
                    if (bl.x < 0 || bl.y < 0 || bl.x > Data.WORLD || bl.y > Data.WORLD || bl.h > 80) { dead = true; break; }
                    if (World.Blocked3(bl.x, bl.y, bl.h))
                    {
                        dead = true;
                        Fx.Spark(bl.x, bl.y, Mathf.Max(World.HAt(bl.x, bl.y) + 0.05f, bl.h), new Color(0.9f, 0.8f, 0.55f), 3);
                        break;
                    }
                    var car = BulletHitsCar(bl.x, bl.y, bl.h, bl.owner);
                    if (car != null)
                    {
                        // tembakan lewat jendela bisa mengenai pengemudi
                        var dr = car.driver;
                        bool mine = bl.owner != null && bl.owner.isPlayer;
                        float hh = bl.h - World.HAt(car.x, car.y);
                        if (dr != null && hh > 1.05f && U.D2(bl.x, bl.y, dr.x, dr.y) < 1.2f * 1.2f && Random.value < 0.6f)
                        {
                            Damage(dr, Falloff(bl), bl.owner, hh > 1.38f);
                            if (mine) { hitMarker = 0.15f; Sfx.Play("hit"); }
                        }
                        else
                        {
                            DamageCar(car, Falloff(bl) * 0.7f, bl.owner);
                            Fx.Spark(bl.x, bl.y, bl.h, new Color(1, 0.9f, 0.6f), 3);
                            if (mine) hitMarker = 0.08f;
                        }
                        dead = true; break;
                    }
                    for (int j = 0; j < entities.Count; j++)
                    {
                        var e = entities[j];
                        if (!e.alive || e == bl.owner || e.vehicle != null) continue;
                        if (U.D2(bl.x, bl.y, e.x, e.y) > 2) continue;
                        int hz = HitTest(e, bl.x, bl.y, bl.h);
                        if (hz > 0)
                        {
                            Damage(e, Falloff(bl), bl.owner, hz == 2);
                            if (bl.owner != null && bl.owner.isPlayer) { hitMarker = hz == 2 ? 0.3f : 0.15f; Sfx.Play("hit"); }
                            Fx.Spark(bl.x, bl.y, bl.h, new Color(0.6f, 0.05f, 0.05f), 6, 0.4f, 2);
                            dead = true;
                            break;
                        }
                    }
                }
                bl.life -= dt;
                if (dead || bl.life <= 0) bullets.RemoveAt(i);
            }
        }
    }
}
