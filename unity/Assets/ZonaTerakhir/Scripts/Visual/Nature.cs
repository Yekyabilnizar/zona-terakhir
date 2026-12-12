// Alam yang lebih realistis, semuanya dibuat dari kode: rumput (helai), bunga, semak bergelombang,
// pohon rindang bercabang, pohon cemara bertingkat, dan batu tidak beraturan.
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class Nature
    {
        static Mesh[] blobs;      // bola "penyok" untuk daun, semak, batu
        static Mesh grassClump, flower;

        static float Hash3(Vector3 p) { float h = Mathf.Sin(Vector3.Dot(p, new Vector3(12.9898f, 78.233f, 37.719f))) * 43758.5453f; return h - Mathf.Floor(h); }

        static void Init()
        {
            if (blobs != null) return;
            blobs = new Mesh[4];
            for (int k = 0; k < 4; k++) blobs[k] = Blob(Mats.LowSphere, k * 7.3f + 1, 0.22f);
            grassClump = MakeGrass();
            flower = MakeFlower();
        }

        // ubah bentuk bola low-poly dengan derau supaya tampak alami
        static Mesh Blob(Mesh src, float seed, float amount)
        {
            var v = src.vertices;
            var map = new Dictionary<Vector3, float>();   // titik yang sama (jahitan UV) bergeser sama
            for (int i = 0; i < v.Length; i++)
            {
                var key = new Vector3(Mathf.Round(v[i].x * 1000), Mathf.Round(v[i].y * 1000), Mathf.Round(v[i].z * 1000));
                if (!map.TryGetValue(key, out float n)) { n = 1 + (Hash3(v[i] * 3.1f + Vector3.one * seed) - 0.5f) * 2 * amount; map[key] = n; }
                v[i] *= n;
            }
            var m = new Mesh { name = "Gumpalan" };
            m.vertices = v; m.uv = src.uv; m.triangles = src.triangles;
            m.RecalculateNormals(); m.RecalculateBounds();
            return m;
        }

        // satu rumpun rumput: 6 helai segitiga melengkung, normal menghadap atas (cahaya lembut)
        static Mesh MakeGrass()
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            for (int i = 0; i < 6; i++)
            {
                float a = i * 1.047f + i * 0.37f, r = 0.06f + (i % 3) * 0.05f;
                var c = new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r);
                var side = new Vector3(-Mathf.Sin(a), 0, Mathf.Cos(a)) * 0.035f;
                float hgt = 0.32f + (i % 3) * 0.1f;
                var lean = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) * 0.12f;
                int b = v.Count;
                v.Add(c - side); v.Add(c + side); v.Add(c + side * 0.4f + lean * 0.5f + Vector3.up * hgt * 0.55f); v.Add(c + lean + Vector3.up * hgt);
                for (int k = 0; k < 4; k++) n.Add(Vector3.up);
                uv.Add(new Vector2(0, 0)); uv.Add(new Vector2(1, 0)); uv.Add(new Vector2(0.7f, 0.55f)); uv.Add(new Vector2(0.5f, 1));
                t.AddRange(new[] { b, b + 2, b + 1, b, b + 3, b + 2 });
            }
            var m = new Mesh { name = "Rumput" };
            m.SetVertices(v); m.SetNormals(n); m.SetUVs(0, uv); m.SetTriangles(t, 0); m.RecalculateBounds();
            return m;
        }
        static Mesh MakeFlower()
        {
            var v = new List<Vector3>(); var t = new List<int>();
            for (int i = 0; i < 5; i++)
            {
                float a = i * Mathf.PI * 2 / 5;
                int b = v.Count;
                v.Add(new Vector3(0, 0.3f, 0)); v.Add(new Vector3(Mathf.Cos(a - 0.4f) * 0.06f, 0.31f, Mathf.Sin(a - 0.4f) * 0.06f)); v.Add(new Vector3(Mathf.Cos(a + 0.4f) * 0.06f, 0.31f, Mathf.Sin(a + 0.4f) * 0.06f));
                t.AddRange(new[] { b, b + 2, b + 1 });
            }
            var m = new Mesh { name = "Bunga" };
            m.SetVertices(v); m.SetTriangles(t, 0); m.RecalculateNormals(); m.RecalculateBounds();
            return m;
        }

        static Material TwoSided(Material m) { if (m.HasProperty("_Cull")) m.SetFloat("_Cull", 0); m.doubleSidedGI = true; return m; }

        // ---------- pohon, batu, semak ----------
        public static void Tree(MeshBatch B, Obstacle o)
        {
            Init();
            float s = o.scale, g = o.gy, x = o.x, y = o.y;
            var bark = Mats.Get(new Color(0.36f, 0.28f, 0.2f), 0.05f, 0, Mats.TexBark, new Vector2(1, 3));
            int seed = Mathf.Abs((int)(x * 31 + y * 17));
            if (o.pine)
            {
                var needles = Mats.Get(new Color(0.13f, 0.27f, 0.15f), 0.05f, 0, Mats.TexLeaf);
                var needles2 = Mats.Get(new Color(0.17f, 0.32f, 0.17f), 0.05f, 0, Mats.TexLeaf);
                B.Add(Mats.Cyl, bark, new Vector3(x, g + 3.2f * s, y), Quaternion.identity, new Vector3(o.r * 1.8f, 3.2f * s, o.r * 1.8f));
                for (int k = 0; k < 5; k++)
                {
                    float r = (2.6f - k * 0.45f) * s, hh = (2.2f - k * 0.2f) * s;
                    var tilt = Quaternion.Euler((seed % 7 - 3) * 1.5f, k * 37 + seed % 90, (seed % 5 - 2) * 1.5f);
                    B.Add(Mats.Cone, k % 2 == 0 ? needles : needles2, new Vector3(x, g + (2.2f + k * 1.35f) * s + hh / 2, y), tilt, new Vector3(r * 2, hh, r * 2));
                }
            }
            else
            {
                var leafA = Mats.Get(new Color(0.22f, 0.4f, 0.17f), 0.08f, 0, Mats.TexLeaf);
                var leafB = Mats.Get(new Color(0.3f, 0.47f, 0.19f), 0.08f, 0, Mats.TexLeaf);
                var leafC = Mats.Get(new Color(0.37f, 0.5f, 0.22f), 0.08f, 0, Mats.TexLeaf);
                Material[] leaves = { leafA, leafB, leafC };
                B.Add(Mats.Cyl, bark, new Vector3(x, g + 2.4f * s, y), Quaternion.Euler((seed % 5 - 2) * 2, 0, (seed % 3 - 1) * 2), new Vector3(o.r * 2, 2.4f * s, o.r * 2));
                // cabang
                for (int k = 0; k < 3; k++)
                {
                    float a = k * 120 + seed % 120;
                    var dir = Quaternion.Euler(0, a, 0) * new Vector3(0, 0, 1);
                    B.Add(Mats.Cyl, bark, new Vector3(x, g + 4.1f * s, y) + dir * 0.6f * s, Quaternion.Euler(0, a, 0) * Quaternion.Euler(45, 0, 0), new Vector3(o.r, 0.9f * s, o.r));
                }
                // tajuk: 7 gumpalan daun
                for (int k = 0; k < 7; k++)
                {
                    float a = k * 51.4f * Mathf.Deg2Rad + seed;
                    float rr = k == 0 ? 0 : 1.3f * s, hgt = k == 0 ? 6.2f * s : (5.0f + (k % 3) * 0.7f) * s;
                    float sz = k == 0 ? 3.6f : 2.5f + (k % 2) * 0.6f;
                    B.Add(blobs[(seed + k) % 4], leaves[(seed + k) % 3], new Vector3(x + Mathf.Cos(a) * rr, g + hgt, y + Mathf.Sin(a) * rr),
                        Quaternion.Euler(0, k * 63, 0), new Vector3(sz, sz * 0.78f, sz) * s);
                }
            }
        }
        public static void Rock(MeshBatch B, Obstacle o)
        {
            Init();
            var rock = Mats.Get(new Color(0.53f, 0.52f, 0.49f), 0.18f, 0, Mats.TexRock);
            var moss = Mats.Get(new Color(0.36f, 0.42f, 0.27f), 0.05f, 0, Mats.TexRock);
            int seed = Mathf.Abs((int)(o.x * 13 + o.y * 7));
            B.Add(blobs[seed % 4], rock, new Vector3(o.x, o.gy + o.r * 0.5f, o.y), Quaternion.Euler(seed % 25, seed % 360, seed % 15), new Vector3(o.r * 2.1f, o.r * 1.45f, o.r * 1.8f));
            if (o.r > 1.1f) B.Add(blobs[(seed + 1) % 4], moss, new Vector3(o.x, o.gy + o.r * 0.95f, o.y), Quaternion.Euler(0, seed % 360, 0), new Vector3(o.r * 1.3f, o.r * 0.35f, o.r * 1.1f));
            for (int k = 0; k < 3; k++)
            {
                float a = seed + k * 2.1f, d = o.r + 0.4f + k * 0.3f, px = o.x + Mathf.Cos(a) * d, py = o.y + Mathf.Sin(a) * d;
                B.Add(blobs[k % 4], rock, new Vector3(px, World.HAt(px, py) + 0.05f, py), Quaternion.Euler(k * 40, k * 70, 0), Vector3.one * (0.2f + k * 0.08f));
            }
        }
        public static void Bush(MeshBatch B, Bush b)
        {
            Init();
            var m1 = Mats.Get(new Color(0.26f, 0.42f, 0.18f), 0.08f, 0, Mats.TexLeaf);
            var m2 = Mats.Get(new Color(0.33f, 0.48f, 0.2f), 0.08f, 0, Mats.TexLeaf);
            float g = World.HAt(b.x, b.y);
            int seed = Mathf.Abs((int)(b.x * 19 + b.y * 23));
            for (int k = 0; k < 4; k++)
            {
                float a = seed + k * 1.6f, d = k == 0 ? 0 : b.r * 0.45f;
                float sz = b.r * (k == 0 ? 1.6f : 1.05f);
                B.Add(blobs[(seed + k) % 4], k % 2 == 0 ? m1 : m2, new Vector3(b.x + Mathf.Cos(a) * d, g + sz * 0.32f, b.y + Mathf.Sin(a) * d), Quaternion.Euler(0, k * 80, 0), new Vector3(sz, sz * 0.75f, sz));
            }
        }

        // ---------- rumput & bunga, dibagi per petak 50 m agar hanya yang terlihat yang digambar ----------
        public static void Grass(Transform root)
        {
            Init();
            bool mobile = Application.isMobilePlatform;
            int perChunk = mobile ? 90 : 260;
            const float CH = 50;
            var mats = new[]
            {
                TwoSided(new Material(Mats.Get(new Color(0.33f, 0.5f, 0.21f), 0.15f))),
                TwoSided(new Material(Mats.Get(new Color(0.42f, 0.56f, 0.24f), 0.15f))),
                TwoSided(new Material(Mats.Get(new Color(0.5f, 0.55f, 0.28f), 0.15f))),
            };
            var flowerMats = new[] { Mats.Get(new Color(0.95f, 0.85f, 0.2f), 0.3f), Mats.Get(new Color(0.95f, 0.95f, 0.95f), 0.3f), Mats.Get(new Color(0.65f, 0.4f, 0.85f), 0.3f), Mats.Get(new Color(0.9f, 0.35f, 0.3f), 0.3f) };
            var parent = new GameObject("Rumput").transform; parent.SetParent(root, false);
            int n = Mathf.CeilToInt(Data.WORLD / CH);
            for (int cy = 0; cy < n; cy++)
                for (int cx = 0; cx < n; cx++)
                {
                    var B = new MeshBatch();
                    for (int i = 0; i < perChunk; i++)
                    {
                        float x = cx * CH + Random.value * CH, y = cy * CH + Random.value * CH;
                        float h = World.HAt(x, y);
                        if (h < 0.7f || World.OnRoad(x, y, 1.5f)) continue;
                        float slope = Mathf.Abs(World.HAt(x + 1, y) - World.HAt(x - 1, y)) + Mathf.Abs(World.HAt(x, y + 1) - World.HAt(x, y - 1));
                        if (slope > 1.6f) continue;
                        bool inHouse = false;
                        foreach (var b in World.buildings) if (x > b.x - 0.5f && x < b.x + b.w + 0.5f && y > b.y - 0.5f && y < b.y + b.h + 0.5f) { inHouse = true; break; }
                        if (inHouse || World.Blocked3(x, y, h + 0.2f)) continue;
                        float sc = U.Rand(0.8f, 1.5f);
                        B.Add(grassClump, mats[Random.Range(0, 3)], new Vector3(x, h - 0.02f, y), Quaternion.Euler(0, Random.value * 360, 0), new Vector3(sc, sc * U.Rand(0.8f, 1.3f), sc));
                        if (Random.value < 0.06f) B.Add(flower, flowerMats[Random.Range(0, 4)], new Vector3(x + 0.1f, h, y), Quaternion.Euler(0, Random.value * 360, 0), Vector3.one * U.Rand(0.8f, 1.2f));
                    }
                    var chunk = new GameObject($"petak_{cx}_{cy}").transform; chunk.SetParent(parent, false);
                    B.Build(chunk, "rumput", false);
                }
        }
    }
}
