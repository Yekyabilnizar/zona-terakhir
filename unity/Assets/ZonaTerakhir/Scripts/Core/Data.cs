// ZONA TERAKHIR — data permainan (senjata, peluru, obat, zona, tingkat kesulitan).
// Port dari js/core.js. Logika permainan memakai bidang tanah (x, y) dalam meter,
// tinggi = h. Di Unity: Vector3(x, h, y).
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public class AmmoDef
    {
        public string id, name; public Color color; public int box;
        public AmmoDef(string id, string name, string hex, int box) { this.id = id; this.name = name; color = U.Hex(hex); this.box = box; }
    }

    public class WeaponDef
    {
        public string id, name, kind, ammo;
        public float dmg, rate, speed, spread, reload, range, recoil;
        public int mag, pellets, tier, slot;
        public bool auto, wood;
    }

    public class HealDef
    {
        public string id, name; public float time, add, cap, boost; public Color color;
    }

    public class DiffDef
    {
        public string id, name; public int bots; public float aimErr, react, detect, turn;
    }

    public class PhaseDef
    {
        public float wait, shrink, f, dmg;
        public PhaseDef(float wait, float shrink, float f, float dmg) { this.wait = wait; this.shrink = shrink; this.f = f; this.dmg = dmg; }
    }

    public static class Data
    {
        public const float WORLD = 500f;   // ukuran pulau (meter)
        public const float CELL = 10f;     // ukuran sel grid tabrakan
        public const int GN = (int)(WORLD / CELL);
        public const float GRAV = 9.8f;

        public static readonly string[] AmmoIds = { "9mm", "556", "762", "12g", "300" };
        public static readonly Dictionary<string, AmmoDef> AMMO = new Dictionary<string, AmmoDef>
        {
            { "9mm", new AmmoDef("9mm", "9mm", "#e6c23a", 30) },
            { "556", new AmmoDef("556", "5.56mm", "#7fd36a", 30) },
            { "762", new AmmoDef("762", "7.62mm", "#e88a3a", 30) },
            { "12g", new AmmoDef("12g", "12 Gauge", "#e65a5a", 12) },
            { "300", new AmmoDef("300", ".300", "#5aa8e6", 10) },
        };

        static WeaponDef W(string id, string name, string kind, string ammo, float dmg, float rate, float speed, float spread, int mag, float reload,
            float range, int pellets, int tier, bool auto, float recoil, int slot, bool wood = false)
        {
            return new WeaponDef { id = id, name = name, kind = kind, ammo = ammo, dmg = dmg, rate = rate, speed = speed, spread = spread, mag = mag, reload = reload,
                range = range, pellets = pellets, tier = tier, auto = auto, recoil = recoil, slot = slot, wood = wood };
        }

        // semua nama senjata orisinal
        public static readonly Dictionary<string, WeaponDef> WEAPONS = new Dictionary<string, WeaponDef>
        {
            { "p9",  W("p9",  "Pistol P9",    "pistol",  "9mm", 22, 0.22f,  360, 0.014f,  15, 1.6f, 90,   1, 1, false, 0.010f, 2) },
            { "smg", W("smg", "SMG Kilat",    "smg",     "9mm", 15, 0.07f,  380, 0.028f,  30, 2.0f, 110,  1, 2, true,  0.005f, 0) },
            { "sg",  W("sg",  "Shotgun S12",  "shotgun", "12g", 14, 0.9f,   330, 0.07f,   5,  2.8f, 40,   9, 2, false, 0.035f, 0) },
            { "ar5", W("ar5", "Senapan AR-5", "rifle",   "556", 23, 0.088f, 880, 0.014f,  30, 2.2f, 500,  1, 3, true,  0.008f, 0) },
            { "rk7", W("rk7", "Senapan RK-7", "rifle",   "762", 31, 0.1f,   715, 0.02f,   30, 2.4f, 500,  1, 3, true,  0.014f, 0, true) },
            { "dmr", W("dmr", "DMR Garuda",   "dmr",     "556", 46, 0.28f,  920, 0.005f,  10, 2.6f, 700,  1, 3, false, 0.02f,  0) },
            { "sr",  W("sr",  "Sniper Elang", "sniper",  "300", 98, 1.6f,   900, 0.0008f, 5,  3.2f, 1000, 1, 4, false, 0.04f,  0, true) },
        };

        public static readonly Dictionary<int, string> SCOPES = new Dictionary<int, string>
        { { 1, "Red Dot" }, { 2, "Scope 2x" }, { 3, "Scope 3x" }, { 4, "Scope 4x" }, { 6, "Scope 6x" }, { 8, "Scope 8x" } };
        public static readonly Dictionary<int, float> SCOPE_FOV = new Dictionary<int, float>
        { { 0, 56 }, { 1, 50 }, { 2, 34 }, { 3, 24 }, { 4, 18 }, { 6, 12 }, { 8, 9 } };

        public static readonly string[] HealIds = { "bandage", "fak", "medkit", "drink" };
        public static readonly Dictionary<string, HealDef> HEALS = new Dictionary<string, HealDef>
        {
            { "bandage", new HealDef { id = "bandage", name = "Perban",         time = 3, add = 12,  cap = 75,  color = U.Hex("#f2f2f2") } },
            { "fak",     new HealDef { id = "fak",     name = "P3K",            time = 6, add = 75,  cap = 75,  color = U.Hex("#e8e2c8") } },
            { "medkit",  new HealDef { id = "medkit",  name = "Medkit",         time = 8, add = 100, cap = 100, color = U.Hex("#ff6b6b") } },
            { "drink",   new HealDef { id = "drink",   name = "Minuman Energi", time = 4, add = 0,   cap = 100, color = U.Hex("#6bd1ff"), boost = 40 } },
        };

        public static readonly float[] ARMOR_RED = { 0, 0.3f, 0.4f, 0.55f };
        public static readonly float[] ARMOR_DUR = { 0, 80, 150, 230 };

        public static readonly Dictionary<string, DiffDef> DIFFS = new Dictionary<string, DiffDef>
        {
            { "easy",   new DiffDef { id = "easy",   bots = 24, aimErr = 0.05f,  react = 0.8f, detect = 55, turn = 5,  name = "Mudah" } },
            { "normal", new DiffDef { id = "normal", bots = 34, aimErr = 0.03f,  react = 0.5f, detect = 75, turn = 8,  name = "Normal" } },
            { "hard",   new DiffDef { id = "hard",   bots = 44, aimErr = 0.016f, react = 0.3f, detect = 95, turn = 12, name = "Sulit" } },
        };
        public static readonly string[] DiffOrder = { "easy", "normal", "hard" };

        public static readonly PhaseDef[] PHASES =
        {
            new PhaseDef(70, 45, 0.55f, 1.5f),
            new PhaseDef(50, 35, 0.55f, 3),
            new PhaseDef(40, 28, 0.5f, 6),
            new PhaseDef(30, 24, 0.45f, 10),
            new PhaseDef(22, 20, 0.4f, 15),
            new PhaseDef(15, 15, 0f, 25),
        };

        public static readonly string[] BOT_NAMES =
        {
            "Elang", "Harimau", "Kobra", "Badak", "Rusa", "Komodo", "Gagak", "Banteng", "Serigala", "Macan",
            "Kancil", "Buaya", "Merak", "Hiu", "Paus", "Beruang", "Rajawali", "Musang", "Tapir", "Kijang", "Bekantan",
            "Jalak", "Cendrawasih", "Anoa", "Trenggiling", "Kakatua", "Landak", "Kelelawar", "Belibis", "Lutung", "Pesut",
            "Tarsius", "Biawak", "Rangkong", "Kuskus", "Babirusa", "Celeng", "Walet", "Garuda", "Bangau", "Cucak", "Kutilang",
            "Pelatuk", "Merpati", "Kenari",
        };

        public static readonly string[] CAR_COLORS = { "#b8322a", "#2a5fb8", "#e8e8e8", "#1e1e22", "#c9a227", "#3c7a3a", "#8a8f96", "#6b2f8a" };
    }

    // ---------- util (rand, clamp, sudut) ----------
    public static class U
    {
        public static float Rand(float a, float b) => a + Random.value * (b - a);
        public static int Randi(int a, int b) => Mathf.FloorToInt(Rand(a, b + 1 - 1e-4f));
        public static float D2(float ax, float ay, float bx, float by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
        public static float Hypot(float a, float b) => Mathf.Sqrt(a * a + b * b);
        public static float Hypot(float a, float b, float c) => Mathf.Sqrt(a * a + b * b + c * c);
        public static T Pick<T>(IList<T> list) => list[Random.Range(0, list.Count)];
        public static float AngDiff(float a, float b)
        {
            float d = b - a;
            while (d > Mathf.PI) d -= Mathf.PI * 2;
            while (d < -Mathf.PI) d += Mathf.PI * 2;
            return d;
        }
        public static string Weighted(params (string key, float w)[] table)
        {
            float total = 0;
            foreach (var t in table) total += t.w;
            float r = Random.value * total;
            foreach (var t in table) { r -= t.w; if (r <= 0) return t.key; }
            return table[0].key;
        }
        public static float Smooth01(float a, float b, float x)
        {
            float t = Mathf.Clamp01((x - a) / (b - a));
            return t * t * (3 - 2 * t);
        }
        public static Color Hex(string hex)
        {
            ColorUtility.TryParseHtmlString(hex, out var c);
            return c;
        }
        // sudut logika (0 = +x, berlawanan jarum jam di bidang x/y) -> rotasi Y Unity (derajat)
        public static float YawDeg(float angle) => 90f - angle * Mathf.Rad2Deg;
        public static Vector3 V(float x, float h, float y) => new Vector3(x, h, y);
    }
}
