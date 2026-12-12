// Pembuatan peta & tabrakan. Port dari js/world.js.
// Peta: pulau 500x500 m, 4 jalan raya, kota, bukit, kontainer, peti, pohon, batu, semak, loot.
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class World
    {
        public const float HM_STEP = 2.5f;
        public static readonly int HM_N = Mathf.RoundToInt(Data.WORLD / HM_STEP) + 1;
        public const float ROAD_H = 0.5f;

        public static float[] HM;
        public static List<Obstacle> obstacles = new List<Obstacle>();
        public static List<Obstacle>[] grid;
        public static List<Building> buildings = new List<Building>();
        public static List<Obstacle> windows = new List<Obstacle>();
        public static List<Bush> bushes = new List<Bush>();
        public static List<Road> roads = new List<Road>();

        struct Hill { public float x, y, h, rx, ry, c, s; }
        static readonly List<Hill> hills = new List<Hill>();
        static readonly float[] ph = new float[4];
        static readonly List<Obstacle> EMPTY = new List<Obstacle>();

        // ---------- tinggi tanah ----------
        // tinggi tanah persis (triangulasi sama seperti mesh tanah)
        public static float HAt(float x, float y)
        {
            if (HM == null) return 0;
            float fx = Mathf.Clamp(x / HM_STEP, 0, HM_N - 1.0001f), fy = Mathf.Clamp(y / HM_STEP, 0, HM_N - 1.0001f);
            int ix = (int)fx, iy = (int)fy; float tx = fx - ix, ty = fy - iy;
            int i = iy * HM_N + ix;
            float A = HM[i], D = HM[i + 1], B = HM[i + HM_N], C = HM[i + HM_N + 1];
            if (tx + ty <= 1) return A + (D - A) * tx + (B - A) * ty;
            return C + (B - C) * (1 - tx) + (D - C) * (1 - ty);
        }
        public static float GH(Fighter e) => HAt(e.x, e.y) + e.jy;
        public static float SlopeAlong(float x, float y, float dx, float dy) => (HAt(x + dx * 0.8f, y + dy * 0.8f) - HAt(x - dx * 0.8f, y - dy * 0.8f)) / 1.6f;

        static float RawHeight(float x, float y)
        {
            float h = 1.3f + 1.1f * Mathf.Sin(x * 0.029f + ph[0]) * Mathf.Sin(y * 0.025f + ph[1]) + 0.4f * Mathf.Sin(x * 0.087f + ph[2]) * Mathf.Cos(y * 0.079f + ph[3]);
            foreach (var k in hills)
            {
                float dx = x - k.x, dy = y - k.y;
                float u = (dx * k.c + dy * k.s) / k.rx, v = (-dx * k.s + dy * k.c) / k.ry;
                float q = u * u + v * v;
                if (q < 9) h += k.h * Mathf.Exp(-q);
            }
            return h;
        }
        public static float DistRect(float x, float y, float rx, float ry, float rw, float rh)
        {
            float dx = Mathf.Max(rx - x, Mathf.Max(0, x - (rx + rw))), dy = Mathf.Max(ry - y, Mathf.Max(0, y - (ry + rh)));
            return U.Hypot(dx, dy);
        }
        static float RoadDist(float x, float y) { float d = 1e9f; foreach (var r in roads) d = Mathf.Min(d, DistRect(x, y, r.x, r.y, r.w, r.h)); return d; }
        static float BaseHeight(float x, float y) => Mathf.Lerp(ROAD_H, RawHeight(x, y), U.Smooth01(1.2f, 20, RoadDist(x, y)));

        static void MakeHills()
        {
            for (int i = 0; i < 4; i++) ph[i] = U.Rand(0, 6.3f);
            hills.Clear();
            int tries = 0;
            while (hills.Count < 13 && tries++ < 400)
            {
                float x = U.Rand(25, Data.WORLD - 25), y = U.Rand(25, Data.WORLD - 25);
                if (RoadDist(x, y) < 26) continue;
                bool near = false;
                foreach (var k in hills) if (U.D2(k.x, k.y, x, y) < 55 * 55) { near = true; break; }
                if (near) continue;
                bool big = hills.Count < 5;
                float rx = big ? U.Rand(40, 70) : U.Rand(22, 42), a = U.Rand(0, Mathf.PI);
                hills.Add(new Hill { x = x, y = y, h = big ? U.Rand(14, 26) : U.Rand(5, 12), rx = rx, ry = rx * U.Rand(0.55f, 1), c = Mathf.Cos(a), s = Mathf.Sin(a) });
            }
        }
        static void BuildHeightmap()
        {
            foreach (var b in buildings) b.gz = BaseHeight(b.x + b.w / 2, b.y + b.h / 2);
            HM = new float[HM_N * HM_N];
            for (int iy = 0; iy < HM_N; iy++)
                for (int ix = 0; ix < HM_N; ix++)
                {
                    float x = ix * HM_STEP, y = iy * HM_STEP;
                    float h = BaseHeight(x, y);
                    float bw = 0, bz = 0;
                    foreach (var b in buildings)
                    {
                        float w = 1 - U.Smooth01(1.5f, 14, DistRect(x, y, b.x, b.y, b.w, b.h));
                        if (w > bw) { bw = w; bz = b.gz; }
                    }
                    h = Mathf.Lerp(h, bz, bw);
                    float edge = Mathf.Min(Mathf.Min(x, y), Mathf.Min(Data.WORLD - x, Data.WORLD - y));
                    h = Mathf.Lerp(-0.2f, h, U.Smooth01(2, 30, edge));
                    HM[iy * HM_N + ix] = h;
                }
        }

        // ---------- grid & tabrakan ----------
        static float ObsGround(Obstacle o)
        {
            if (o.kind == ObsKind.Circle) return HAt(o.x, o.y) - (o.type == "pole" ? 0.3f : o.type == "rock" ? o.r * 0.25f : 0.4f);
            return Mathf.Min(Mathf.Min(HAt(o.x, o.y), HAt(o.x + o.w, o.y)), Mathf.Min(Mathf.Min(HAt(o.x, o.y + o.h), HAt(o.x + o.w, o.y + o.h)), HAt(o.x + o.w / 2, o.y + o.h / 2))) - 0.05f;
        }
        static void GridAdd(Obstacle o)
        {
            const float m = 2.5f;
            float x0, y0, x1, y1;
            if (o.kind == ObsKind.Circle) { x0 = o.x - o.r - m; y0 = o.y - o.r - m; x1 = o.x + o.r + m; y1 = o.y + o.r + m; }
            else { x0 = o.x - m; y0 = o.y - m; x1 = o.x + o.w + m; y1 = o.y + o.h + m; }
            int cx0 = Mathf.Clamp(Mathf.FloorToInt(x0 / Data.CELL), 0, Data.GN - 1), cx1 = Mathf.Clamp(Mathf.FloorToInt(x1 / Data.CELL), 0, Data.GN - 1);
            int cy0 = Mathf.Clamp(Mathf.FloorToInt(y0 / Data.CELL), 0, Data.GN - 1), cy1 = Mathf.Clamp(Mathf.FloorToInt(y1 / Data.CELL), 0, Data.GN - 1);
            for (int cy = cy0; cy <= cy1; cy++) for (int cx = cx0; cx <= cx1; cx++) grid[cy * Data.GN + cx].Add(o);
        }
        public static List<Obstacle> CellAt(float x, float y)
        {
            if (grid == null || x < 0 || y < 0 || x >= Data.WORLD || y >= Data.WORLD) return EMPTY;
            return grid[Mathf.FloorToInt(y / Data.CELL) * Data.GN + Mathf.FloorToInt(x / Data.CELL)];
        }
        // apakah titik (x, y) pada tinggi h ada di dalam rintangan?
        public static bool Blocked3(float x, float y, float h)
        {
            if (h < HAt(x, y)) return true;
            foreach (var o in CellAt(x, y))
            {
                float rh = h - o.gy;
                if (rh > o.ht || rh < o.baseH) continue;
                if (o.kind == ObsKind.Circle) { if (U.D2(x, y, o.x, o.y) < o.r * o.r) return true; }
                else if (x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return true;
            }
            return false;
        }
        public static bool Los(float ax, float ay, float ah, float bx, float by, float bh)
        {
            float dist = U.Hypot(bx - ax, by - ay);
            int steps = Mathf.CeilToInt(dist / 0.7f);
            for (int i = 1; i < steps; i++)
            {
                float t = (float)i / steps;
                if (Blocked3(ax + (bx - ax) * t, ay + (by - ay) * t, ah + (bh - ah) * t)) return false;
            }
            return true;
        }
        public static bool CircleFree(float x, float y, float r)
        {
            if (x < r || y < r || x > Data.WORLD - r || y > Data.WORLD - r) return false;
            foreach (var o in obstacles)
            {
                if (o.kind == ObsKind.Circle) { if (U.D2(x, y, o.x, o.y) < (r + o.r) * (r + o.r)) return false; }
                else
                {
                    float cx = Mathf.Clamp(x, o.x, o.x + o.w), cy = Mathf.Clamp(y, o.y, o.y + o.h);
                    if (U.D2(x, y, cx, cy) < r * r) return false;
                }
            }
            return true;
        }
        public static bool OnRoad(float x, float y, float m = 0)
        {
            foreach (var r in roads) if (x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m) return true;
            return false;
        }
        static bool RectHitsRoad(float x, float y, float w, float h, float m)
        {
            foreach (var r in roads) if (x < r.x + r.w + m && x + w + m > r.x && y < r.y + r.h + m && y + h + m > r.y) return true;
            return false;
        }

        static Obstacle AddObs(Obstacle o)
        {
            o.gy = HM != null ? ObsGround(o) : 0;
            o.solid = o.baseH < 1.0f;
            obstacles.Add(o);
            return o;
        }
        static Obstacle AddRect(float x, float y, float w, float h, float bas, float ht, string type, string mat)
            => AddObs(new Obstacle { kind = ObsKind.Rect, x = x, y = y, w = w, h = h, baseH = bas, ht = ht, type = type, mat = mat });

        // dinding dari (x, y) sepanjang +x (horiz) atau +y, dibagi jadi jendela / pintu / dinding penuh
        static void AddWallLine(Building b, float x, float y, float len, bool horiz, float t, float ht, string mat, int doorAt)
        {
            int n = Mathf.Max(1, Mathf.RoundToInt(len / 2.6f));
            float seg = len / n;
            for (int i = 0; i < n; i++)
            {
                float a = i * seg;
                float px = horiz ? x + a : x, py = horiz ? y : y + a;
                float w = horiz ? seg : t, h = horiz ? t : seg;
                string kind = "solid";
                if (i == doorAt) kind = "door";
                else if (i > 0 && i < n - 1 && Random.value < 0.45f) kind = "window";
                if (kind == "solid") b.obs.Add(AddRect(px, py, w, h, 0, ht, "wall", mat));
                else if (kind == "window")
                {
                    b.obs.Add(AddRect(px, py, w, h, 0, 1.0f, "wall", mat));
                    b.obs.Add(AddRect(px, py, w, h, 2.1f, ht, "wall", mat));
                    var wn = new Obstacle { kind = ObsKind.Rect, x = px, y = py, w = w, h = h, baseH = 1.0f, ht = 2.1f, type = "window" };
                    windows.Add(wn); b.wins.Add(wn);
                }
                else
                {
                    // pintu: celah 1.4 m di tengah segmen
                    float gap = Mathf.Min(1.5f, seg - 0.4f), side = (seg - gap) / 2;
                    if (horiz)
                    {
                        b.obs.Add(AddRect(px, py, side, h, 0, ht, "wall", mat)); b.obs.Add(AddRect(px + side + gap, py, side, h, 0, ht, "wall", mat));
                        b.obs.Add(AddRect(px + side, py, gap, h, 2.3f, ht, "wall", mat));
                    }
                    else
                    {
                        b.obs.Add(AddRect(px, py, w, side, 0, ht, "wall", mat)); b.obs.Add(AddRect(px, py + side + gap, w, side, 0, ht, "wall", mat));
                        b.obs.Add(AddRect(px, py + side, w, gap, 2.3f, ht, "wall", mat));
                    }
                }
            }
        }
        static void AddBuilding(float x, float y, float w, float h)
        {
            const float t = 0.3f, ht = 3.2f;
            var b = new Building { x = x, y = y, w = w, h = h, mat = Random.value < 0.55f ? "wall" : "brick" };
            int nx = Mathf.Max(1, Mathf.RoundToInt(w / 2.6f)), ny = Mathf.Max(1, Mathf.RoundToInt(h / 2.6f));
            AddWallLine(b, x, y, w, true, t, ht, b.mat, U.Randi(1, Mathf.Max(1, nx - 2)));
            AddWallLine(b, x, y + h - t, w, true, t, ht, b.mat, Random.value < 0.6f ? U.Randi(1, Mathf.Max(1, nx - 2)) : -1);
            AddWallLine(b, x, y + t, h - 2 * t, false, t, ht, b.mat, Random.value < 0.5f ? U.Randi(0, ny - 1) : -1);
            AddWallLine(b, x + w - t, y + t, h - 2 * t, false, t, ht, b.mat, -1);
            // dinding dalam dengan pintu
            if (w > 11) AddWallLine(b, x + w * 0.5f, y + t, h - 2 * t, false, 0.2f, ht, "wall", U.Randi(0, ny - 1));
            b.obs.Add(AddRect(x - 0.3f, y - 0.3f, w + 0.6f, h + 0.6f, ht, ht + 0.3f, "roof", "roof"));
            buildings.Add(b);
        }
        static bool InsideBuilding(float x, float y, float m)
        {
            foreach (var b in buildings) if (x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m) return true;
            return false;
        }

        // ---------- pembuatan peta ----------
        public static void Generate()
        {
            obstacles.Clear(); buildings.Clear(); windows.Clear(); bushes.Clear(); roads.Clear(); HM = null;
            grid = new List<Obstacle>[Data.GN * Data.GN];
            for (int i = 0; i < grid.Length; i++) grid[i] = new List<Obstacle>();
            const float W = Data.WORLD;
            // jalan: 2 horizontal + 2 vertikal
            const float RW = 9;
            float[] hs = { U.Rand(90, 200), U.Rand(300, 410) }, vs = { U.Rand(90, 200), U.Rand(300, 410) };
            foreach (var y in hs) roads.Add(new Road { x = 0, y = y - RW / 2, w = W, h = RW, horiz = true });
            foreach (var x in vs) roads.Add(new Road { x = x - RW / 2, y = 0, w = RW, h = W, horiz = false });

            // rumah: kebanyakan di pinggir jalan (kota), sebagian tersebar
            int tries = 0;
            while (buildings.Count < 46 && tries++ < 3000)
            {
                float w = U.Rand(8, 16), h = U.Rand(7, 12);
                float x, y;
                if (Random.value < 0.72f)
                {
                    var r = U.Pick(roads); float side = Random.value < 0.5f ? -1 : 1, gap = U.Rand(4, 12);
                    if (r.horiz) { x = U.Rand(15, W - 15 - w); y = side < 0 ? r.y - gap - h : r.y + r.h + gap; }
                    else { y = U.Rand(15, W - 15 - h); x = side < 0 ? r.x - gap - w : r.x + r.w + gap; }
                }
                else { x = U.Rand(15, W - 15 - w); y = U.Rand(15, W - 15 - h); }
                if (x < 10 || y < 10 || x + w > W - 10 || y + h > W - 10) continue;
                if (RectHitsRoad(x, y, w, h, 3)) continue;
                bool ov = false;
                foreach (var b in buildings) if (x < b.x + b.w + 7 && x + w + 7 > b.x && y < b.y + b.h + 7 && y + h + 7 > b.y) { ov = true; break; }
                if (ov) continue;
                AddBuilding(x, y, w, h);
            }
            // tanah: bukit di antara jalan, rata di bawah jalan dan rumah
            MakeHills();
            BuildHeightmap();
            foreach (var b in buildings) { foreach (var o in b.obs) o.gy = b.gz; foreach (var wn in b.wins) wn.gy = b.gz; }

            // kontainer
            tries = 0; int cont = 0;
            string[] contColors = { "#a8432e", "#2e6aa8", "#3d7a3a", "#c29a2e", "#7a7a7a" };
            while (cont < 22 && tries++ < 1500)
            {
                const float lng = 6.1f, sht = 2.45f; bool rot = Random.value < 0.5f;
                float w = rot ? lng : sht, h = rot ? sht : lng;
                float x = U.Rand(10, W - 10 - w), y = U.Rand(10, W - 10 - h);
                if (RectHitsRoad(x, y, w, h, 2) || InsideBuilding(x + w / 2, y + h / 2, 6)) continue;
                if (!CircleFree(x + w / 2, y + h / 2, 5)) continue;
                float a1 = HAt(x, y), a2 = HAt(x + w, y + h), a3 = HAt(x + w, y), a4 = HAt(x, y + h);
                if (Mathf.Max(Mathf.Max(a1, a2), Mathf.Max(a3, a4)) - Mathf.Min(Mathf.Min(a1, a2), Mathf.Min(a3, a4)) > 1.0f) continue;
                var o = AddRect(x, y, w, h, 0, 2.6f, "container", "container");
                o.color = U.Hex(U.Pick(contColors));
                cont++;
            }
            // peti & tembok rendah
            tries = 0; int crates = 0;
            while (crates < 170 && tries++ < 4000)
            {
                float s = U.Rand(1.2f, 2.0f);
                bool low = Random.value < 0.35f;
                float w = low ? s * 2.6f : s, h = low ? 0.5f : s;
                if (low && Random.value < 0.5f) { float t = w; w = h; h = t; }
                float x = U.Rand(5, W - 5 - w), y = U.Rand(5, W - 5 - h);
                if (RectHitsRoad(x, y, w, h, 1)) continue;
                if (InsideBuilding(x + w / 2, y + h / 2, 3)) continue;
                if (!CircleFree(x + w / 2, y + h / 2, Mathf.Max(w, h) / 2 + 2.5f)) continue;
                AddRect(x, y, w, h, 0, low ? 1.1f : U.Rand(1.0f, 1.9f), low ? "cover" : "crate", low ? "concrete" : "crate");
                crates++;
            }
            // pohon & batu
            tries = 0; int round = 0;
            while (round < 620 && tries++ < 8000)
            {
                bool tree = Random.value < 0.68f;
                float r = tree ? U.Rand(0.25f, 0.42f) : U.Rand(0.7f, 2.3f);
                float x = U.Rand(4, W - 4), y = U.Rand(4, W - 4);
                if (OnRoad(x, y, r + 2) || InsideBuilding(x, y, r + 3)) continue;
                if (!CircleFree(x, y, tree ? 2.6f : r + 2.5f)) continue;
                AddObs(new Obstacle { kind = ObsKind.Circle, x = x, y = y, r = r, ht = tree ? 9.4f : r * 1.4f, type = tree ? "tree" : "rock", scale = tree ? U.Rand(0.8f, 1.35f) : 1, pine = Random.value < 0.45f });
                round++;
            }
            // tiang listrik di sisi jalan
            foreach (var r in roads)
            {
                float len = r.horiz ? r.w : r.h;
                for (float a = 12; a < len - 12; a += 32)
                {
                    float x = r.horiz ? r.x + a : r.x - 1.2f, y = r.horiz ? r.y - 1.2f : r.y + a;
                    if (!CircleFree(x, y, 0.8f)) continue;
                    AddObs(new Obstacle { kind = ObsKind.Circle, x = x, y = y, r = 0.14f, ht = 8, type = "pole", horiz = r.horiz });
                }
            }
            foreach (var o in obstacles) GridAdd(o);
            // semak (tempat bersembunyi, tidak menghalangi)
            tries = 0;
            while (bushes.Count < 320 && tries++ < 6000)
            {
                float r = U.Rand(0.9f, 1.7f);
                float x = U.Rand(4, W - 4), y = U.Rand(4, W - 4);
                if (OnRoad(x, y, r) || InsideBuilding(x, y, r)) continue;
                if (!CircleFree(x, y, 0.5f)) continue;
                bool ov = false;
                foreach (var b in bushes) if (U.D2(b.x, b.y, x, y) < (b.r + r) * (b.r + r)) { ov = true; break; }
                if (ov) continue;
                bushes.Add(new Bush { x = x, y = y, r = r });
            }
        }

        // loot di dalam rumah dan di alam terbuka (dipanggil setelah Generate)
        public static void SpawnLoot(GameManager g)
        {
            foreach (var b in buildings)
            {
                int n = U.Randi(4, 7);
                for (int i = 0; i < n; i++)
                {
                    float x, y; int k = 0;
                    do { x = U.Rand(b.x + 1, b.x + b.w - 1); y = U.Rand(b.y + 1, b.y + b.h - 1); } while (Blocked3(x, y, b.gz + 0.5f) && k++ < 12);
                    if (!Blocked3(x, y, b.gz + 0.5f)) g.SpawnRandomLoot(x, y, true);
                }
            }
            int tries = 0, open = 0;
            while (open < 200 && tries++ < 4000)
            {
                float x = U.Rand(4, Data.WORLD - 4), y = U.Rand(4, Data.WORLD - 4);
                if (!CircleFree(x, y, 1)) continue;
                g.SpawnRandomLoot(x, y, false);
                open++;
            }
        }
    }
}
