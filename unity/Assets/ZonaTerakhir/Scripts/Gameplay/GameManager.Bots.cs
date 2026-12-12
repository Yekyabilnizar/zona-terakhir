// AI bot: menjarah, bertarung, jongkok/tiarap, scope, lari ke zona, mengobati diri.
// Port dari js/entities.js (bagian bot AI).
using UnityEngine;

namespace ZonaTerakhir
{
    public partial class GameManager
    {
        static int BotBestSlot(Fighter b)
        {
            int best = -1, bt = -1;
            for (int s = 0; s < 3; s++)
            {
                var w = b.weapons[s];
                if (w == null) continue;
                var D = w.D;
                if (w.mag <= 0 && b.ammo[D.ammo] <= 0) continue;
                if (D.tier > bt) { bt = D.tier; best = s; }
            }
            return best;
        }

        void BotThink(Fighter b)
        {
            Fighter best = null; float bd = float.MaxValue;
            foreach (var e in entities)
            {
                if (!e.alive || e == b) continue;
                float range = diff.detect * (1 + Mathf.Max(0, b.scope - 1) * 0.12f) * (e.inBush ? 0.4f : 1)
                    * (e.posture == Posture.Prone ? 0.6f : e.posture == Posture.Crouch ? 0.85f : 1);
                if (e.vehicle != null) range = Mathf.Max(range, 90);
                if (gameTime < 25) range = Mathf.Min(range, 15);
                if (e == b.alert && b.alertT > 0) range = Mathf.Max(range, 140);
                float d = U.D2(b.x, b.y, e.x, e.y);
                if (d < range * range && d < bd && World.Los(b.x, b.y, World.GH(b) + 1.4f, e.x, e.y, World.GH(e) + 1.4f)) { bd = d; best = e; }
            }
            if (best != b.target) { b.target = best; b.react = diff.react * U.Rand(0.7f, 1.3f); }
            int s = BotBestSlot(b);
            if (s >= 0 && s != b.slot && b.reloadT <= 0) SwitchSlot(b, s);
            b.lootGoal = null;
            if (b.target == null)
            {
                float lbd = 28 * 28;
                foreach (var l in loot)
                {
                    float d = U.D2(b.x, b.y, l.x, l.y);
                    if (d > lbd || l.cool > 0) continue;
                    bool want;
                    if (l.type == "weapon")
                    {
                        var D = Data.WEAPONS[l.id];
                        if (D.slot == 2) want = b.weapons[2] == null;
                        else want = b.weapons[0] == null || b.weapons[1] == null || D.tier > Mathf.Min(b.weapons[0].D.tier, b.weapons[1].D.tier);
                    }
                    else
                    {
                        want = LootWanted(b, l);
                        if (want && l.type == "ammo")
                        {
                            bool usable = false;
                            foreach (var w in b.weapons) if (w != null && w.D.ammo == l.ammo) usable = true;
                            want = usable;
                        }
                    }
                    if (want && !OutsideZoneAt(l.x, l.y, -3)) { lbd = d; b.lootGoal = l; }
                }
            }
        }

        Vector3 SafeTarget()
        {
            if (zone.stage == "done") return new Vector3(zone.x, zone.y, Mathf.Max(zone.r, 0.1f));
            return new Vector3(zone.toX, zone.toY, zone.toR);   // (x, y, r)
        }

        void UpdateBot(Fighter b, float dt)
        {
            b.thinkT -= dt; b.alertT -= dt; b.strafeT -= dt; b.wanderT -= dt; b.postureT -= dt;
            if (b.thinkT <= 0) { b.thinkT = U.Rand(0.15f, 0.3f); BotThink(b); }
            if (b.target != null && !b.target.alive) b.target = null;
            float mx = 0, my = 0;
            float wantAngle = b.angle, wantPitch = 0;
            b.ads = false; b.wantSprint = false;
            var safe = SafeTarget();
            float distSafe = U.Hypot(b.x - safe.x, b.y - safe.y);
            bool needZone = OutsideZoneAt(b.x, b.y, -4) || (zone.stage == "shrink" && distSafe > safe.z * 0.85f) || (zone.stage == "wait" && zone.t < 15 && distSafe > safe.z * 0.85f);
            var w = b.Cur;
            Vector3? shootAt = null;
            if (b.target != null)
            {
                var t = b.target;
                float dx = t.x - b.x, dy = t.y - b.y, dist = U.Hypot(dx, dy);
                var D = w?.D;
                float err = diff.aimErr * (t.moving ? 1.3f : 1) * (t.inBush ? 1.5f : 1) * (t.vehicle != null ? 1.6f : 1);
                b.aimNoiseT -= dt;
                if (b.aimNoiseT <= 0) { b.aimNoise = U.Rand(-err, err); b.aimNoiseP = U.Rand(-err, err) * 0.6f; b.aimNoiseT = U.Rand(0.2f, 0.5f); }
                float flight = D != null ? dist / D.speed : 0;
                float px = t.x + t.vx * flight * 0.8f, py = t.y + t.vy * flight * 0.8f;
                wantAngle = Mathf.Atan2(py - b.y, px - b.x);
                if (b.strafeT <= 0) { b.strafe = Random.value < 0.5f ? -1 : 1; b.strafeT = U.Rand(0.8f, 2.2f); }
                float nx = dx / (dist > 0 ? dist : 1), ny = dy / (dist > 0 ? dist : 1);
                bool hasAmmo = w != null && (w.mag > 0 || b.ammo[D.ammo] > 0);
                if (w == null || !hasAmmo)
                {
                    if (dist < 6 && w == null)
                    {
                        mx = nx; my = ny;
                        if (dist < 1.2f && Mathf.Abs(U.AngDiff(b.angle, wantAngle)) < 0.4f) Punch(b);
                    }
                    else { mx = -nx; my = -ny; wantAngle = Mathf.Atan2(-ny, -nx); b.wantSprint = true; }
                    if (b.posture != Posture.Stand) SetPosture(b, Posture.Stand);
                }
                else
                {
                    float pref = Mathf.Min(D.range * 0.4f, D.kind == "shotgun" ? 8 : D.kind == "smg" || D.kind == "pistol" ? 20 : 45);
                    float radial = dist > pref + 4 ? 0.8f : dist < pref - 4 ? -0.7f : 0;
                    mx = -ny * b.strafe * 0.8f + nx * radial;
                    my = nx * b.strafe * 0.8f + ny * radial;
                    if (b.hp < 35 && dist > 25 && (b.heals["medkit"] > 0 || b.heals["fak"] > 0 || b.heals["bandage"] > 0))
                    {
                        mx = -nx; my = -ny; b.wantSprint = true;
                        if (b.posture != Posture.Stand) SetPosture(b, Posture.Stand);
                    }
                    else
                    {
                        if (b.postureT <= 0)
                        {
                            b.postureT = U.Rand(1.5f, 4);
                            float r = Random.value;
                            if ((D.kind == "sniper" || D.kind == "dmr") && dist > 60 && r < 0.35f) SetPosture(b, Posture.Prone);
                            else if (r < 0.35f) SetPosture(b, Posture.Crouch);
                            else SetPosture(b, Posture.Stand);
                        }
                        if (dist > 30 && (b.scope > 1 || D.kind == "sniper")) b.ads = true;
                        if (b.posture == Posture.Prone) { mx *= 0.1f; my *= 0.1f; }
                    }
                    b.react -= dt;
                    if (w.mag <= 0 && b.reloadT <= 0) StartReload(b);
                    if (b.react <= 0 && dist < D.range * 1.05f && Mathf.Abs(U.AngDiff(b.angle, wantAngle)) < 0.15f)
                    {
                        float aim = b.angle + b.aimNoise;
                        float drop = 0.5f * Data.GRAV * flight * flight;
                        float th = World.GH(t) + (t.posture == Posture.Prone ? 0.25f : t.posture == Posture.Crouch ? 0.85f : t.vehicle != null ? 1.3f : 1.2f) + drop + b.aimNoiseP * dist;
                        shootAt = new Vector3(b.x + Mathf.Cos(aim) * dist, b.y + Mathf.Sin(aim) * dist, th);
                    }
                }
                wantPitch = Mathf.Atan2((World.GH(t) + 1.2f) - (World.GH(b) + 1.38f), dist);
            }
            else
            {
                if (b.posture != Posture.Stand && b.postureT <= 0) SetPosture(b, Posture.Stand);
                string h = BestHeal(b);
                if (h != null && b.healT <= 0 && !needZone && (b.hp < 75 || h == "drink")) StartHeal(b, h);
                if (w != null && w.mag < w.D.mag * 0.5f && b.healT <= 0) StartReload(b);
                float gx, gy;
                if (needZone) { gx = safe.x; gy = safe.y; b.wantSprint = true; }
                else if (b.lootGoal != null && loot.Contains(b.lootGoal)) { gx = b.lootGoal.x; gy = b.lootGoal.y; }
                else
                {
                    if (b.wander == null || b.wanderT <= 0 || U.D2(b.x, b.y, b.wander.Value.x, b.wander.Value.y) < 9)
                    {
                        float zr = zone.stage == "done" ? zone.r : Mathf.Min(zone.r, safe.z + 10);
                        float cx = zone.stage == "done" ? zone.x : safe.x, cy = zone.stage == "done" ? zone.y : safe.y;
                        float a = U.Rand(0, Mathf.PI * 2), r = Mathf.Sqrt(Random.value) * zr * 0.8f;
                        b.wander = new Vector2(Mathf.Clamp(cx + Mathf.Cos(a) * r, 5, Data.WORLD - 5), Mathf.Clamp(cy + Mathf.Sin(a) * r, 5, Data.WORLD - 5));
                        b.wanderT = U.Rand(8, 16);
                    }
                    gx = b.wander.Value.x; gy = b.wander.Value.y;
                    b.wantSprint = U.D2(b.x, b.y, gx, gy) > 40 * 40 && b.stamina > 60;
                }
                float ddx = gx - b.x, ddy = gy - b.y, l = U.Hypot(ddx, ddy);
                if (l > 0.5f) { mx = ddx / l; my = ddy / l; }
                if (b.healT > 0) { mx *= 0.3f; my *= 0.3f; }
                if (mx != 0 || my != 0) wantAngle = Mathf.Atan2(my, mx);
                if (b.alert != null && b.alertT > 0 && b.alert.alive)
                {
                    wantAngle = Mathf.Atan2(b.alert.y - b.y, b.alert.x - b.x);
                    SetPosture(b, Posture.Crouch); b.postureT = 2;
                }
            }
            // keluar dari posisi tersangkut
            b.stuckT += dt;
            if (b.stuckT > 0.5f)
            {
                float moved = U.Hypot(b.x - b.lastX, b.y - b.lastY);
                if ((mx != 0 || my != 0) && moved < 0.4f && b.unstickT <= 0 && b.posture != Posture.Prone)
                {
                    b.unstickT = U.Rand(0.4f, 0.9f);
                    b.unstickAng = Mathf.Atan2(my, mx) + (Random.value < 0.5f ? 1 : -1) * U.Rand(Mathf.PI / 2, Mathf.PI * 0.9f);
                    if (Random.value < 0.3f) Jump(b);
                }
                b.lastX = b.x; b.lastY = b.y; b.stuckT = 0;
            }
            if (b.unstickT > 0) { b.unstickT -= dt; mx = Mathf.Cos(b.unstickAng); my = Mathf.Sin(b.unstickAng); }
            float da = U.AngDiff(b.angle, wantAngle);
            b.angle += Mathf.Clamp(da, -diff.turn * dt, diff.turn * dt);
            b.pitch += (wantPitch - b.pitch) * Mathf.Min(1, dt * 6);
            Move(b, mx, my, dt);
            if (shootAt.HasValue) TryShoot(b, shootAt.Value.x, shootAt.Value.y, shootAt.Value.z);
        }
    }
}
