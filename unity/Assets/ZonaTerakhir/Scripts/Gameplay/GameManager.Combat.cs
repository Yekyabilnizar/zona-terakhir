// Zona, hitbox, pertarungan, loot, dan gerakan. Port dari js/entities.js.
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace ZonaTerakhir
{
    public class Zone
    {
        public float x, y, r, toX, toY, toR, fromX, fromY, fromR, t, dmg = 0.6f;
        public int phase;
        public string stage = "wait";
    }

    public partial class GameManager
    {
        public Zone zone;

        // ---------- zona ----------
        void InitZone()
        {
            zone = new Zone { x = Data.WORLD / 2, y = Data.WORLD / 2, r = Data.WORLD * 0.72f, phase = 0, stage = "wait", t = Data.PHASES[0].wait, dmg = 0.6f };
            SetupNextZone();
        }
        void SetupNextZone()
        {
            var P = Data.PHASES[zone.phase];
            float toR = zone.phase == 0 ? Data.WORLD * 0.36f : zone.r * P.f;
            float off = Random.value * Mathf.Max(0, zone.r - toR) * 0.8f;
            float a = U.Rand(0, Mathf.PI * 2);
            zone.toR = toR;
            zone.toX = Mathf.Clamp(zone.x + Mathf.Cos(a) * off, toR * 0.5f + 15, Data.WORLD - toR * 0.5f - 15);
            zone.toY = Mathf.Clamp(zone.y + Mathf.Sin(a) * off, toR * 0.5f + 15, Data.WORLD - toR * 0.5f - 15);
        }
        void UpdateZone(float dt)
        {
            if (zone.stage == "done") return;
            zone.t -= dt;
            var P = Data.PHASES[zone.phase];
            if (zone.stage == "wait" && zone.t <= 0)
            {
                zone.stage = "shrink"; zone.t = P.shrink;
                zone.fromX = zone.x; zone.fromY = zone.y; zone.fromR = zone.r;
                zone.dmg = P.dmg;
                Announce("Zona mulai menyusut!");
            }
            else if (zone.stage == "shrink")
            {
                float p = Mathf.Clamp01(1 - zone.t / P.shrink);
                zone.x = zone.fromX + (zone.toX - zone.fromX) * p;
                zone.y = zone.fromY + (zone.toY - zone.fromY) * p;
                zone.r = zone.fromR + (zone.toR - zone.fromR) * p;
                if (zone.t <= 0)
                {
                    zone.phase++;
                    if (zone.phase >= Data.PHASES.Length) { zone.stage = "done"; zone.dmg = Data.PHASES[Data.PHASES.Length - 1].dmg; return; }
                    zone.stage = "wait"; zone.t = Data.PHASES[zone.phase].wait;
                    SetupNextZone();
                    if (zone.phase >= 1) Announce("Zona berikutnya ditandai di peta");
                }
            }
        }
        public bool OutsideZone(Fighter e) => U.D2(e.x, e.y, zone.x, zone.y) > zone.r * zone.r;
        bool OutsideZoneAt(float x, float y, float margin) => U.D2(x, y, zone.x, zone.y) > (zone.r + margin) * (zone.r + margin);

        // ---------- hitbox ----------
        public static float BodyTop(Fighter e) => e.posture == Posture.Crouch ? 1.3f : e.posture == Posture.Prone ? 0.45f : e.posture == Posture.Sit ? 1.45f : 1.8f;
        public static float EyeH(Fighter e) => e.posture == Posture.Crouch ? 1.12f : e.posture == Posture.Prone ? 0.38f : 1.62f;
        // 0 = meleset, 1 = badan, 2 = kepala
        public static int HitTest(Fighter e, float x, float y, float h)
        {
            float hh = h - World.GH(e) - (e.vehicle != null ? 0.1f : 0);
            if (e.posture == Posture.Prone)
            {
                if (hh < 0 || hh > 0.5f) return 0;
                float fx = Mathf.Cos(e.angle), fy = Mathf.Sin(e.angle);
                float dx = x - e.x, dy = y - e.y;
                float along = dx * fx + dy * fy, side = -dx * fy + dy * fx;
                if (along < -0.95f || along > 0.95f || Mathf.Abs(side) > 0.3f) return 0;
                return along > 0.62f ? 2 : 1;
            }
            float top = BodyTop(e);
            if (hh < 0 || hh > top) return 0;
            if (U.D2(x, y, e.x, e.y) > 0.36f * 0.36f) return 0;
            return hh > top - 0.3f ? 2 : 1;
        }

        // ---------- pertarungan ----------
        public Vector3 Muzzle(Fighter e)
        {
            float fx = Mathf.Cos(e.angle), fy = Mathf.Sin(e.angle);
            var w = e.Cur;
            float len = w != null ? (w.id == "p9" ? 0.55f : 1.0f) : 0.5f;
            float h = e.posture == Posture.Prone ? 0.3f : e.posture == Posture.Crouch ? 1.0f : 1.38f;
            // laras di sisi kanan badan; kanan = (fy, -fx) di bidang (x, y)
            return new Vector3(e.x + fx * len + fy * 0.12f, World.GH(e) + h, e.y + fy * len - fx * 0.12f); // (x, h, y)
        }
        public bool CanShoot(Fighter e)
        {
            var w = e.Cur;
            return w != null && e.reloadT <= 0 && e.healT <= 0 && e.cool <= 0 && e.vehicle == null;
        }
        // tembak ke titik 3D (tx, ty, th)
        public bool TryShoot(Fighter e, float tx, float ty, float th)
        {
            var w = e.Cur;
            if (w == null || e.reloadT > 0 || e.healT > 0 || e.cool > 0 || e.vehicle != null) return false;
            if (w.mag <= 0) { StartReload(e); return false; }
            var D = w.D;
            e.cool = D.rate;
            e.sprinting = false;
            w.mag--;
            var m3 = Muzzle(e);
            float mx = m3.x, my = m3.z, mh = m3.y;
            if (World.Blocked3(mx, my, mh)) { mx = e.x; my = e.y; }
            float dx = tx - mx, dy = ty - my, dh = th - mh;
            float yaw = Mathf.Atan2(dy, dx), horiz = U.Hypot(dx, dy), pit = Mathf.Atan2(dh, horiz);
            float post = e.posture == Posture.Prone ? 0.45f : e.posture == Posture.Crouch ? 0.75f : 1;
            float acc = (e.ads ? 0.3f : 1) * (e.moving ? 1.7f : 1) * (e.jy > 0.05f ? 3 : 1) * post;
            bool sg = D.kind == "shotgun";
            for (int i = 0; i < D.pellets; i++)
            {
                float a = yaw + (Random.value + Random.value - 1) * D.spread * (sg ? 1 : acc);
                float p = pit + (Random.value + Random.value - 1) * D.spread * (sg ? 1 : acc);
                float sp = D.speed * U.Rand(0.97f, 1.03f);
                bullets.Add(new Bullet
                {
                    x = mx, y = my, h = mh, vx = Mathf.Cos(a) * Mathf.Cos(p) * sp, vy = Mathf.Sin(a) * Mathf.Cos(p) * sp, vh = Mathf.Sin(p) * sp,
                    dmg = D.dmg, owner = e, life = D.range / D.speed * 1.4f, sx = mx, sy = my, sh = mh, dist = 0, range = D.range
                });
            }
            Fx.Spark(mx, my, mh, new Color(1, 0.85f, 0.45f), 3, 0.06f);
            Fx.Flash(mx, mh, my);
            Sfx.Shot(e.x, e.y, w.id);
            AddShotPing(e, w.id);
            if (e.isPlayer) PlayerControl.OnRecoil(D.recoil * (e.ads ? 0.7f : 1) * post);
            if (w.mag <= 0 && e.ammo[D.ammo] > 0) StartReload(e);
            return true;
        }
        public void Punch(Fighter e)
        {
            if (e.cool > 0 || e.healT > 0 || e.vehicle != null) return;
            e.cool = 0.55f; e.punchT = 0.25f;
            float fx = Mathf.Cos(e.angle), fy = Mathf.Sin(e.angle);
            foreach (var t in entities)
            {
                if (!t.alive || t == e || t.vehicle != null) continue;
                float dx = t.x - e.x, dy = t.y - e.y, d = U.Hypot(dx, dy);
                if (d < 1.3f && (dx * fx + dy * fy) / (d > 0 ? d : 1) > 0.6f)
                {
                    Damage(t, 11, e, false); Sfx.Play("hit", t.x, t.y);
                    if (e.isPlayer) hitMarker = 0.15f;
                    break;
                }
            }
        }
        public void StartReload(Fighter e)
        {
            var w = e.Cur;
            if (w == null || e.reloadT > 0 || e.healT > 0) return;
            var D = w.D;
            if (w.mag >= D.mag || e.ammo[D.ammo] <= 0) return;
            e.reloadT = D.reload;
            if (e.isPlayer) Sfx.Play("reload", e.x, e.y);
        }
        public bool CanHeal(Fighter e, string id)
        {
            if (!Data.HEALS.TryGetValue(id, out var H)) return false;
            if (e.heals[id] <= 0 || e.healT > 0 || (e.vehicle != null && e.vehicle.driver == e && Mathf.Abs(e.vehicle.speed) > 1)) return false;
            if (id == "drink") return e.boost < 95;
            return e.hp < H.cap;
        }
        public bool StartHeal(Fighter e, string id)
        {
            if (!CanHeal(e, id)) return false;
            e.reloadT = 0; e.healT = Data.HEALS[id].time; e.healId = id; e.ads = false;
            return true;
        }
        public static string BestHeal(Fighter e)
        {
            if (e.hp < 60 && e.heals["medkit"] > 0) return "medkit";
            if (e.hp < 70 && e.heals["fak"] > 0) return "fak";
            if (e.hp < 75 && e.heals["bandage"] > 0) return "bandage";
            if (e.boost < 60 && e.heals["drink"] > 0) return "drink";
            if (e.hp < 100 && e.heals["medkit"] > 0) return "medkit";
            return null;
        }
        public void SwitchSlot(Fighter e, int s)
        {
            if (s == e.slot) return;
            if (s >= 0 && e.weapons[s] == null) return;
            e.slot = s; e.reloadT = 0; e.cool = Mathf.Max(e.cool, 0.35f);
        }
        public void Damage(Fighter t, float amount, Fighter src, bool head)
        {
            if (!t.alive) return;
            if (head)
            {
                amount *= 2.0f;
                if (t.helmet > 0) { float ab = amount * Data.ARMOR_RED[t.helmet]; t.helmetDur -= ab; amount -= ab; if (t.helmetDur <= 0) t.helmet = 0; }
            }
            else if (src != null && t.vest > 0)
            {
                float ab = amount * Data.ARMOR_RED[t.vest]; t.vestDur -= ab; amount -= ab; if (t.vestDur <= 0) t.vest = 0;
            }
            t.hp -= amount;
            t.hitT = 0.12f;
            if (src != null && src != t) { t.alert = src; t.alertT = 5; t.lastAttacker = src; }
            if (t.isPlayer && src != null)
            {
                PlayerControl.camShake = Mathf.Min(0.08f, PlayerControl.camShake + 0.03f);
                dmgFlash = 0.4f; dmgDir = Mathf.Atan2(src.y - t.y, src.x - t.x);
            }
            if (t.healT > 0 && src != null) t.healT = 0;
            if (t.hp <= 0) Kill(t, src, head);
        }
        void Kill(Fighter t, Fighter src, bool head)
        {
            if (t.vehicle != null) ExitVehicle(t, true);
            t.alive = false; t.hp = 0; t.deadT = 0; t.posture = Posture.Dead;
            int aliveNow = entities.Count(e => e.alive);
            if (t.isPlayer) playerRank = aliveNow + 1;
            // semua barang bawaan jatuh ke tanah
            void Drop(Loot o) { o.x = t.x + U.Rand(-1.1f, 1.1f); o.y = t.y + U.Rand(-1.1f, 1.1f); AddLoot(o); }
            foreach (var w in t.weapons) if (w != null) Drop(new Loot { type = "weapon", id = w.id, mag = w.mag });
            foreach (var a in Data.AmmoIds) if (t.ammo[a] > 0) Drop(new Loot { type = "ammo", ammo = a, amount = t.ammo[a] });
            foreach (var h in Data.HealIds) for (int i = 0; i < t.heals[h]; i++) Drop(new Loot { type = "heal", id = h, amount = 1 });
            if (t.helmet > 0) Drop(new Loot { type = "helmet", level = t.helmet });
            if (t.vest > 0) Drop(new Loot { type = "vest", level = t.vest });
            if (t.scope > 0) Drop(new Loot { type = "scope", level = t.scope });
            t.weapons = new WeaponInst[3]; t.slot = -1; t.scope = 0; t.helmet = 0; t.vest = 0;
            foreach (var a in Data.AmmoIds) t.ammo[a] = 0;
            foreach (var h in Data.HealIds) t.heals[h] = 0;
            string msg;
            var killer = src != null && src != t ? src : null;
            if (killer != null) { killer.kills++; msg = $"{killer.name} ⟶ {t.name}{(head ? " (headshot)" : "")}"; }
            else if (t.lastAttacker != null && t.lastAttacker != t) msg = $"{t.name} tumbang";
            else msg = $"{t.name} tumbang di luar zona";
            feed.Insert(0, new FeedItem { text = msg, t = 6, mine = (killer != null && killer.isPlayer) || t.isPlayer });
            if (feed.Count > 6) feed.RemoveAt(feed.Count - 1);
            Sfx.Play("death", t.x, t.y);
            if (killer != null && killer.isPlayer) Announce(head ? $"Headshot! {killer.kills} eliminasi" : $"{killer.kills} eliminasi");
            if (t.isPlayer)
            {
                spectate = killer != null && killer.alive ? killer : null;
                ShowEndLater(false, 1.8f);
            }
            else if (aliveNow == 1 && player.alive) ShowEndLater(true, 1.2f);
        }

        // ---------- loot ----------
        public void SpawnRandomLoot(float x, float y, bool rich)
        {
            string type = rich ? U.Weighted(("weapon", 32), ("ammo", 20), ("heal", 20), ("helmet", 8), ("vest", 8), ("scope", 12))
                               : U.Weighted(("weapon", 26), ("ammo", 28), ("heal", 22), ("helmet", 8), ("vest", 8), ("scope", 8));
            int Lvl() => int.Parse(U.Weighted(("1", 55), ("2", 35), ("3", 10)));
            if (type == "weapon")
            {
                string id = rich ? U.Weighted(("p9", 8), ("smg", 18), ("sg", 14), ("ar5", 20), ("rk7", 16), ("dmr", 9), ("sr", 5))
                                 : U.Weighted(("p9", 18), ("smg", 22), ("sg", 16), ("ar5", 16), ("rk7", 14), ("dmr", 6), ("sr", 3));
                var D = Data.WEAPONS[id];
                AddLoot(new Loot { x = x, y = y, type = type, id = id, mag = 0 });
                AddLoot(new Loot { x = x + U.Rand(-0.8f, 0.8f), y = y + U.Rand(-0.8f, 0.8f), type = "ammo", ammo = D.ammo, amount = Data.AMMO[D.ammo].box * U.Randi(1, 2) });
            }
            else if (type == "ammo")
            {
                string a = U.Weighted(("9mm", 30), ("556", 28), ("762", 24), ("12g", 12), ("300", 6));
                AddLoot(new Loot { x = x, y = y, type = type, ammo = a, amount = Data.AMMO[a].box * U.Randi(1, 2) });
            }
            else if (type == "heal") AddLoot(new Loot { x = x, y = y, type = type, id = U.Weighted(("bandage", 45), ("fak", 25), ("medkit", 8), ("drink", 22)), amount = 1 });
            else if (type == "helmet" || type == "vest") AddLoot(new Loot { x = x, y = y, type = type, level = Lvl() });
            else AddLoot(new Loot { x = x, y = y, type = type, level = int.Parse(U.Weighted(("1", 30), ("2", 22), ("3", 15), ("4", 18), ("6", 9), ("8", 6))) });
        }
        public Loot AddLoot(Loot l)
        {
            l.go = LootModel.Build(l, DynRoot);
            l.go.transform.position = new Vector3(l.x, World.HAt(l.x, l.y) + 0.02f, l.y);
            l.go.transform.rotation = Quaternion.Euler(0, Random.value * 360, 0);
            loot.Add(l);
            return l;
        }
        void RemoveLootAt(int i)
        {
            var l = loot[i];
            if (l.go) Destroy(l.go);
            loot.RemoveAt(i);
        }
        public static string LootLabel(Loot l)
        {
            switch (l.type)
            {
                case "weapon": return Data.WEAPONS[l.id].name;
                case "ammo": return $"Peluru {Data.AMMO[l.ammo].name} ×{l.amount}";
                case "heal": return Data.HEALS[l.id].name;
                case "helmet": return $"Helm Lv.{l.level}";
                case "vest": return $"Rompi Lv.{l.level}";
                default: return Data.SCOPES[l.level];
            }
        }
        public bool LootWanted(Fighter e, Loot l)
        {
            if (l.cool > 0) return false;
            switch (l.type)
            {
                case "ammo": return e.ammo[l.ammo] < 300;
                case "heal": return e.heals[l.id] < (l.id == "medkit" ? 2 : l.id == "fak" ? 5 : 10);
                case "helmet": return l.level > e.helmet || (l.level == e.helmet && e.helmetDur < Data.ARMOR_DUR[e.helmet] * 0.6f);
                case "vest": return l.level > e.vest || (l.level == e.vest && e.vestDur < Data.ARMOR_DUR[e.vest] * 0.6f);
                case "scope": return l.level > e.scope;
            }
            return false;
        }
        void TakeLoot(Fighter e, int i)
        {
            var l = loot[i];
            if (l.type == "ammo")
            {
                int take = Mathf.Min(l.amount, 300 - e.ammo[l.ammo]);
                e.ammo[l.ammo] += take; l.amount -= take;
                if (l.amount <= 0) RemoveLootAt(i);
            }
            else if (l.type == "heal") { e.heals[l.id]++; RemoveLootAt(i); }
            else if (l.type == "helmet" || l.type == "vest")
            {
                bool hel = l.type == "helmet";
                int old = hel ? e.helmet : e.vest; float oldDur = hel ? e.helmetDur : e.vestDur;
                if (hel) { e.helmet = l.level; e.helmetDur = Data.ARMOR_DUR[l.level]; } else { e.vest = l.level; e.vestDur = Data.ARMOR_DUR[l.level]; }
                RemoveLootAt(i);
                if (old > 0 && oldDur > 20) AddLoot(new Loot { x = e.x + U.Rand(-0.5f, 0.5f), y = e.y + U.Rand(-0.5f, 0.5f), type = l.type, level = old, cool = 3 });
            }
            else if (l.type == "scope")
            {
                int old = e.scope;
                e.scope = l.level; RemoveLootAt(i);
                if (old > 0) AddLoot(new Loot { x = e.x + U.Rand(-0.5f, 0.5f), y = e.y + U.Rand(-0.5f, 0.5f), type = "scope", level = old, cool = 3 });
                if (e.isPlayer) Announce($"{Data.SCOPES[e.scope]} terpasang");
            }
            else if (l.type == "weapon")
            {
                var D = Data.WEAPONS[l.id];
                int slot;
                if (D.slot == 2) slot = 2;
                else if (e.weapons[0] == null) slot = 0;
                else if (e.weapons[1] == null) slot = 1;
                else slot = e.slot == 0 || e.slot == 1 ? e.slot : 0;
                var old = e.weapons[slot];
                e.weapons[slot] = new WeaponInst { id = l.id, mag = l.mag, auto = D.auto };
                RemoveLootAt(i);
                if (old != null) AddLoot(new Loot { x = e.x + U.Rand(-0.5f, 0.5f), y = e.y + U.Rand(-0.5f, 0.5f), type = "weapon", id = old.id, mag = old.mag, cool = 3 });
                if (e.slot < 0 || e.weapons[e.slot] == null || (old == null && e.slot == 2 && slot != 2)) e.slot = slot;
                if (old != null && e.slot == slot) e.reloadT = 0;
            }
            if (e.isPlayer) Sfx.Play("pick");
        }
        // ambil otomatis: peluru, obat, armor/scope yang lebih baik, senjata ke slot kosong
        void PickupAuto(Fighter e)
        {
            for (int i = loot.Count - 1; i >= 0; i--)
            {
                if (i >= loot.Count) continue;
                var l = loot[i];
                if (U.D2(e.x, e.y, l.x, l.y) > 1.3f * 1.3f) continue;
                if (l.type == "weapon")
                {
                    if (l.cool > 0) continue;
                    var D = Data.WEAPONS[l.id];
                    bool empty = D.slot == 2 ? e.weapons[2] == null : (e.weapons[0] == null || e.weapons[1] == null);
                    bool botWants = !e.isPlayer && D.slot != 2 && e.weapons[0] != null && e.weapons[1] != null
                        && D.tier > Mathf.Min(e.weapons[0].D.tier, e.weapons[1].D.tier);
                    if (empty) TakeLoot(e, i);
                    else if (botWants) { e.slot = e.weapons[0].D.tier <= e.weapons[1].D.tier ? 0 : 1; TakeLoot(e, i); }
                }
                else if (LootWanted(e, l)) TakeLoot(e, i);
            }
        }
        public List<Loot> NearbyLoot(Fighter e, float r)
        {
            return loot.Where(l => U.D2(e.x, e.y, l.x, l.y) < r * r).OrderBy(l => U.D2(e.x, e.y, l.x, l.y)).ToList();
        }
        public void PlayerTake(Loot l)
        {
            int i = loot.IndexOf(l);
            if (i < 0 || !player.alive || U.D2(player.x, player.y, l.x, l.y) > 2.6f * 2.6f) return;
            TakeLoot(player, i);
        }

        // ---------- gerakan ----------
        static void CollideRect(ref float ex, ref float ey, float er, Obstacle o)
        {
            float cx = Mathf.Clamp(ex, o.x, o.x + o.w), cy = Mathf.Clamp(ey, o.y, o.y + o.h);
            float dx = ex - cx, dy = ey - cy, dd = dx * dx + dy * dy;
            if (dd < er * er)
            {
                if (dd > 1e-6f) { float d = Mathf.Sqrt(dd); ex = cx + dx / d * er; ey = cy + dy / d * er; }
                else
                {
                    float l = ex - o.x, r = o.x + o.w - ex, t = ey - o.y, b = o.y + o.h - ey, m = Mathf.Min(Mathf.Min(l, r), Mathf.Min(t, b));
                    if (m == l) ex = o.x - er; else if (m == r) ex = o.x + o.w + er; else if (m == t) ey = o.y - er; else ey = o.y + o.h + er;
                }
            }
        }
        static void CollideObs(ref float ex, ref float ey, float er, Obstacle o)
        {
            if (o.kind == ObsKind.Circle)
            {
                float dx = ex - o.x, dy = ey - o.y, m = er + o.r, dd = dx * dx + dy * dy;
                if (dd < m * m && dd > 1e-6f) { float d = Mathf.Sqrt(dd); ex = o.x + dx / d * m; ey = o.y + dy / d * m; }
            }
            else CollideRect(ref ex, ref ey, er, o);
        }
        void Collide(Fighter e)
        {
            e.x = Mathf.Clamp(e.x, e.r, Data.WORLD - e.r);
            e.y = Mathf.Clamp(e.y, e.r, Data.WORLD - e.r);
            foreach (var o in World.CellAt(e.x, e.y))
            {
                if (!o.solid) continue;
                CollideObs(ref e.x, ref e.y, e.r, o);
            }
            foreach (var c in cars) CollideWithCar(e, c);
        }
        public void Move(Fighter e, float mx, float my, float dt)
        {
            float len = U.Hypot(mx, my);
            if (len > 1) { mx /= len; my /= len; len = 1; }
            bool wants = len > 0.1f;
            bool canRun = e.posture == Posture.Stand && !e.ads && e.healT <= 0 && e.stamina > 0 && !(!e.sprinting && e.stamina < 15);
            e.sprinting = e.wantSprint && wants && canRun;
            if (e.sprinting) e.stamina = Mathf.Max(0, e.stamina - 12 * dt);
            else e.stamina = Mathf.Min(100, e.stamina + (wants ? 8 : 15) * dt);
            float postureMul = e.posture == Posture.Crouch ? 0.6f : e.posture == Posture.Prone ? 0.22f : 1;
            float boostMul = e.boost > 60 ? 1.06f : 1;
            float speed = 4.7f * postureMul * boostMul * (e.healT > 0 ? 0.4f : 1) * (e.reloadT > 0 ? 0.85f : 1) * (e.sprinting ? 1.45f : 1) * (e.ads ? 0.55f : 1);
            // bukit: lebih lambat menanjak, sedikit lebih cepat menurun
            float slopeMul = 1;
            if (wants && e.vehicle == null)
            {
                float sl = World.SlopeAlong(e.x, e.y, mx / Mathf.Max(len, 0.01f), my / Mathf.Max(len, 0.01f));
                slopeMul = sl > 0 ? 1 - Mathf.Min(0.5f, sl * 1.1f) : 1 + Mathf.Min(0.12f, -sl * 0.35f);
            }
            float tvx = mx * speed * slopeMul, tvy = my * speed * slopeMul;
            float acc = Mathf.Min(1, dt * (wants ? 8 : 11) * (e.jy > 0 ? 0.25f : 1));
            e.mvx += (tvx - e.mvx) * acc;
            e.mvy += (tvy - e.mvy) * acc;
            float ox = e.x, oy = e.y;
            e.x += e.mvx * dt;
            e.y += e.mvy * dt;
            Collide(e);
            e.vx = (e.x - ox) / dt; e.vy = (e.y - oy) / dt;
            e.spd = U.Hypot(e.vx, e.vy);
            e.moving = e.spd > 0.4f;
            if (e.moving)
            {
                int before = Mathf.FloorToInt(e.walkPh / Mathf.PI);
                e.walkPh += dt * e.spd * (e.posture == Posture.Prone ? 2.2f : e.posture == Posture.Crouch ? 2.6f : 1.85f);
                if (Mathf.FloorToInt(e.walkPh / Mathf.PI) != before && e.jy <= 0) Sfx.Footstep(e);
            }
            float da = U.AngDiff(float.IsNaN(e.prevAngle) ? e.angle : e.prevAngle, e.angle);
            e.turnRate = Mathf.Lerp(e.turnRate, da / dt, Mathf.Min(1, dt * 8));
            e.prevAngle = e.angle;
            if (e.jy > 0 || e.jv > 0)
            {
                e.jv -= 20 * dt; e.jy += e.jv * dt;
                if (e.jy <= 0) { e.jy = 0; e.jv = 0; }
            }
        }
        public void Jump(Fighter e)
        {
            if (e.vehicle != null) return;
            if (e.posture != Posture.Stand) { SetPosture(e, Posture.Stand); return; }
            if (e.jy <= 0 && e.healT <= 0) { e.jv = 5.6f; e.jy = 0.001f; }
        }
        public void SetPosture(Fighter e, Posture p)
        {
            if (e.vehicle != null || e.posture == p) return;
            if (p == Posture.Stand && World.Blocked3(e.x, e.y, World.GH(e) + 1.7f)) return;
            e.posture = p;
        }

        void UpdateEntity(Fighter e, float dt)
        {
            e.cool -= dt; e.hitT -= dt; e.punchT -= dt;
            if (e.reloadT > 0)
            {
                e.reloadT -= dt;
                if (e.reloadT <= 0)
                {
                    var w = e.Cur;
                    if (w != null) { var D = w.D; int take = Mathf.Min(D.mag - w.mag, e.ammo[D.ammo]); w.mag += take; e.ammo[D.ammo] -= take; }
                    e.reloadT = 0;
                }
            }
            if (e.healT > 0)
            {
                e.healT -= dt;
                if (e.healT <= 0)
                {
                    var H = Data.HEALS[e.healId];
                    e.healT = 0;
                    if (e.heals[e.healId] > 0)
                    {
                        e.heals[e.healId]--;
                        if (H.boost > 0) e.boost = Mathf.Min(100, e.boost + H.boost);
                        else e.hp = Mathf.Max(e.hp, Mathf.Min(H.cap, e.hp + H.add));
                        if (e.isPlayer) Sfx.Play("pick");
                    }
                }
            }
            if (e.boost > 0)
            {
                e.boost = Mathf.Max(0, e.boost - dt * 1.2f);
                if (e.hp < 100) e.hp = Mathf.Min(100, e.hp + dt * (e.boost > 60 ? 1.2f : e.boost > 20 ? 0.6f : 0.25f));
            }
            if (OutsideZone(e)) Damage(e, zone.dmg * dt, null, false);
            if (!e.alive) return;
            e.inBush = false;
            if (e.vehicle == null)
            {
                foreach (var b in World.bushes) if (U.D2(e.x, e.y, b.x, b.y) < b.r * b.r) { e.inBush = true; break; }
                PickupAuto(e);
            }
        }

        // ---------- tanda suara tembakan di minimap ----------
        const float PING_T = 3.5f;
        void AddShotPing(Fighter e, string wid)
        {
            if (player == null || e == player || state != GameState.Play) return;
            var lis = player.alive ? player : FocusEntity();
            float range = wid == "sr" || wid == "dmr" ? 420 : wid == "p9" || wid == "smg" ? 180 : 260;
            if (U.D2(e.x, e.y, lis.x, lis.y) > range * range) return;
            var p = shotPings.FirstOrDefault(q => q.e == e);
            if (p == null) { p = new ShotPing { e = e }; shotPings.Add(p); }
            p.x = e.x; p.y = e.y; p.t = PING_T; p.big = wid == "sr" || wid == "dmr";
        }
    }
}
