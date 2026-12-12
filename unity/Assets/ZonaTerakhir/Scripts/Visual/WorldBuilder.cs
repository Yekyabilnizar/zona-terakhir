// Membuat tampilan 3D peta dari data World: tanah, laut, jalan, rumah, kontainer, peti, pohon, batu, semak, tiang.
// Port dari js/world.js (buildGroundMesh, buildWorldMeshes).
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class WorldBuilder
    {
        public static Texture2D ColorMap;   // dipakai juga untuk minimap
        static readonly Color GRASS = new Color(0.37f, 0.52f, 0.25f), GRASS_DRY = new Color(0.55f, 0.57f, 0.33f), DIRT = new Color(0.45f, 0.38f, 0.27f),
            ROCKC = new Color(0.48f, 0.47f, 0.44f), SAND = new Color(0.85f, 0.78f, 0.56f), ASPHALT = new Color(0.27f, 0.28f, 0.3f), FLOOR = new Color(0.56f, 0.48f, 0.36f);

        public static void Build(Transform root)
        {
            BuildGround(root);
            var batch = new MeshBatch();
            BuildBuildings(batch);
            BuildProps(batch);
            batch.Build(root, "Dunia");
            var bushBatch = new MeshBatch();
            var bushMat = Mats.Get(new Color(0.3f, 0.45f, 0.2f), 0.1f, 0, Mats.TexLeaf);
            foreach (var b in World.bushes)
            {
                float g = World.HAt(b.x, b.y);
                bushBatch.Add(Mats.LowSphere, bushMat, new Vector3(b.x, g + b.r * 0.35f, b.y), Quaternion.Euler(0, b.x * 37 % 360, 0), new Vector3(b.r * 2, b.r * 1.1f, b.r * 1.8f));
                bushBatch.Add(Mats.LowSphere, bushMat, new Vector3(b.x + b.r * 0.4f, g + b.r * 0.5f, b.y - b.r * 0.2f), Quaternion.identity, new Vector3(b.r * 1.2f, b.r, b.r * 1.2f));
            }
            bushBatch.Build(root, "Semak", false);
        }

        // ---------- tanah: mesh dari heightmap + peta warna (rumput, tanah, batu, pasir, jalan) ----------
        static void BuildGround(Transform root)
        {
            int N = World.HM_N;
            var verts = new Vector3[N * N]; var uvs = new Vector2[N * N];
            for (int iy = 0; iy < N; iy++)
                for (int ix = 0; ix < N; ix++)
                {
                    int i = iy * N + ix;
                    verts[i] = new Vector3(ix * World.HM_STEP, World.HM[i], iy * World.HM_STEP);
                    uvs[i] = new Vector2((float)ix / (N - 1), (float)iy / (N - 1));
                }
            var tris = new int[(N - 1) * (N - 1) * 6]; int t = 0;
            for (int iy = 0; iy < N - 1; iy++)
                for (int ix = 0; ix < N - 1; ix++)
                {
                    int a = iy * N + ix, d = a + 1, b = a + N, c = b + 1;
                    // triangulasi sama dengan World.HAt: (A, B, D) dan (D, B, C)
                    tris[t++] = a; tris[t++] = b; tris[t++] = d;
                    tris[t++] = d; tris[t++] = b; tris[t++] = c;
                }
            var mesh = new Mesh { name = "Tanah", indexFormat = UnityEngine.Rendering.IndexFormat.UInt32 };
            mesh.vertices = verts; mesh.uv = uvs; mesh.triangles = tris;
            mesh.RecalculateNormals(); mesh.RecalculateBounds();
            ColorMap = MakeColorMap(Application.isMobilePlatform ? 1024 : 2048);
            var go = new GameObject("Tanah");
            go.transform.SetParent(root, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = Mats.Terrain(ColorMap);
            // laut & pantai
            var sea = Part.Make(Mats.Quad, Mats.Get(new Color(0.16f, 0.47f, 0.66f), 0.92f, 0.1f, Mats.TexWater, new Vector2(400, 400)), root,
                new Vector3(Data.WORLD / 2, -0.8f, Data.WORLD / 2), new Vector3(6000, 6000, 1), new Vector3(90, 0, 0), false);
            sea.name = "Laut";
            var sand = Part.Make(Mats.Quad, Mats.Get(SAND, 0.05f), root, new Vector3(Data.WORLD / 2, -0.3f, Data.WORLD / 2), new Vector3(Data.WORLD + 60, Data.WORLD + 60, 1), new Vector3(90, 0, 0), false);
            sand.name = "Pasir";
        }

        static Texture2D MakeColorMap(int size)
        {
            var px = new Color32[size * size];
            float s = Data.WORLD / size;
            for (int py = 0; py < size; py++)
                for (int pxi = 0; pxi < size; pxi++)
                {
                    float x = (pxi + 0.5f) * s, y = (py + 0.5f) * s;
                    float h = World.HAt(x, y);
                    float slope = Mathf.Abs(World.HAt(x + 1, y) - World.HAt(x - 1, y)) + Mathf.Abs(World.HAt(x, y + 1) - World.HAt(x, y - 1));
                    float n = Mats.Noise(pxi, py), n2 = Mats.Noise(pxi / 9, py / 9), n3 = Mats.Noise(pxi / 37 + 7, py / 37 + 3);
                    Color c = Color.Lerp(GRASS, GRASS_DRY, Mathf.Clamp01(n3 * 1.2f - 0.3f + h * 0.01f));
                    c = Color.Lerp(c, DIRT, Mathf.Clamp01((slope - 0.6f) * 1.2f));
                    c = Color.Lerp(c, ROCKC, Mathf.Clamp01((slope - 1.6f) * 1.5f));
                    c = Color.Lerp(SAND, c, U.Smooth01(0.2f, 1.1f, h));
                    c *= 0.88f + n * 0.12f + n2 * 0.1f;
                    px[py * size + pxi] = c;
                }
            // jalan: aspal, bahu jalan, marka tengah putus-putus dan marka tepi
            foreach (var r in World.roads) PaintRoad(px, size, r);
            foreach (var b in World.buildings) PaintRect(px, size, b.x, b.y, b.w, b.h, FLOOR, 0.1f);
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, true) { name = "PetaWarna", wrapMode = TextureWrapMode.Clamp, anisoLevel = 4 };
            tex.SetPixels32(px); tex.Apply(true);
            return tex;
        }
        static void PaintRect(Color32[] px, int size, float x, float y, float w, float h, Color col, float noise)
        {
            float s = Data.WORLD / size;
            int x0 = Mathf.Max(0, (int)(x / s)), x1 = Mathf.Min(size - 1, (int)((x + w) / s));
            int y0 = Mathf.Max(0, (int)(y / s)), y1 = Mathf.Min(size - 1, (int)((y + h) / s));
            for (int py = y0; py <= y1; py++) for (int pxi = x0; pxi <= x1; pxi++)
                    px[py * size + pxi] = col * (1 - noise + Mats.Noise(pxi, py) * noise);
        }
        static void PaintRoad(Color32[] px, int size, Road r)
        {
            float s = Data.WORLD / size;
            PaintRect(px, size, r.x - (r.horiz ? 0 : 1.2f), r.y - (r.horiz ? 1.2f : 0), r.w + (r.horiz ? 0 : 2.4f), r.h + (r.horiz ? 2.4f : 0), new Color(0.5f, 0.45f, 0.36f), 0.15f);
            PaintRect(px, size, r.x, r.y, r.w, r.h, ASPHALT, 0.12f);
            float len = r.horiz ? r.w : r.h, mid = r.horiz ? r.y + r.h / 2 : r.x + r.w / 2;
            for (float a = 0; a < len; a += 6)
            {
                if (r.horiz) PaintRect(px, size, r.x + a, mid - 0.12f, 3, 0.24f, new Color(0.95f, 0.85f, 0.3f), 0);
                else PaintRect(px, size, mid - 0.12f, r.y + a, 0.24f, 3, new Color(0.95f, 0.85f, 0.3f), 0);
            }
            var white = new Color(0.9f, 0.9f, 0.88f);
            if (r.horiz) { PaintRect(px, size, r.x, r.y + 0.4f, r.w, 0.18f, white, 0); PaintRect(px, size, r.x, r.y + r.h - 0.58f, r.w, 0.18f, white, 0); }
            else { PaintRect(px, size, r.x + 0.4f, r.y, 0.18f, r.h, white, 0); PaintRect(px, size, r.x + r.w - 0.58f, r.y, 0.18f, r.h, white, 0); }
        }

        // ---------- rumah ----------
        static readonly Color[] ROOF_COLORS = { new Color(0.6f, 0.35f, 0.28f), new Color(0.54f, 0.54f, 0.54f), new Color(0.37f, 0.43f, 0.35f), new Color(0.42f, 0.42f, 0.48f), new Color(0.69f, 0.44f, 0.31f) };
        static void BuildBuildings(MeshBatch B)
        {
            var wallMat = Mats.Get(Color.white, 0.1f, 0, Mats.TexWall, new Vector2(1, 1));
            var brickMat = Mats.Get(Color.white, 0.1f, 0, Mats.TexBrick, new Vector2(1, 1));
            var floorMat = Mats.Get(new Color(0.62f, 0.52f, 0.38f), 0.2f, 0, Mats.TexConcrete);
            var glass = Mats.Get(new Color(0.25f, 0.38f, 0.48f), 0.95f, 0.3f);
            var frame = Mats.Get(new Color(0.92f, 0.92f, 0.9f), 0.3f);
            foreach (var b in World.buildings)
            {
                float gz = b.gz;
                B.Box(floorMat, new Vector3(b.x + b.w / 2, gz - 0.35f, b.y + b.h / 2), new Vector3(b.w, 0.8f, b.h));
                foreach (var o in b.obs)
                {
                    if (o.type == "roof") continue;
                    var m = o.mat == "brick" ? brickMat : wallMat;
                    float h = o.ht - o.baseH;
                    B.Box(m, new Vector3(o.x + o.w / 2, gz + o.baseH + h / 2, o.y + o.h / 2), new Vector3(o.w, h, o.h));
                }
                foreach (var wn in b.wins)
                {
                    bool thinX = wn.w < wn.h;   // dinding sepanjang y
                    var c = new Vector3(wn.x + wn.w / 2, gz + 1.55f, wn.y + wn.h / 2);
                    B.Box(glass, c, new Vector3(thinX ? 0.05f : wn.w - 0.1f, 1.05f, thinX ? wn.h - 0.1f : 0.05f));
                    B.Box(frame, c + Vector3.up * 0.55f, new Vector3(thinX ? 0.36f : wn.w, 0.08f, thinX ? wn.h : 0.36f));
                    B.Box(frame, c - Vector3.up * 0.55f, new Vector3(thinX ? 0.4f : wn.w, 0.08f, thinX ? wn.h : 0.4f));
                }
                // atap pelana (dua bidang miring) mengikuti sisi panjang
                var roofMat = Mats.Get(U.Pick(ROOF_COLORS), 0.2f, 0, Mats.TexRoof, new Vector2(2, 2));
                bool alongX = b.w >= b.h;
                float span = (alongX ? b.h : b.w) + 0.8f, length = (alongX ? b.w : b.h) + 0.8f;
                float rise = Mathf.Min(2.2f, span * 0.3f);
                float slant = Mathf.Sqrt(span * span / 4 + rise * rise);
                float ang = Mathf.Atan2(rise, span / 2) * Mathf.Rad2Deg;
                float top = gz + 3.2f;
                var cxz = new Vector3(b.x + b.w / 2, top + rise / 2, b.y + b.h / 2);
                for (int side = -1; side <= 1; side += 2)
                {
                    Vector3 off = alongX ? new Vector3(0, 0, side * span / 4) : new Vector3(side * span / 4, 0, 0);
                    Quaternion q = alongX ? Quaternion.Euler(side * ang, 0, 0) : Quaternion.Euler(0, 0, -side * ang);
                    Vector3 size = alongX ? new Vector3(length, 0.16f, slant) : new Vector3(slant, 0.16f, length);
                    B.Add(Mats.Cube, roofMat, cxz + off, q, size);
                }
                // dinding segitiga di ujung atap (pakai kotak bertingkat sederhana)
                for (int end = -1; end <= 1; end += 2)
                {
                    for (int k = 0; k < 4; k++)
                    {
                        float f = (k + 0.5f) / 4f, wdt = (span - 0.8f) * (1 - f), hh = rise / 4;
                        Vector3 p = alongX ? new Vector3(b.x + b.w / 2 + end * (b.w / 2 - 0.15f), top + hh * (k + 0.5f), b.y + b.h / 2)
                                           : new Vector3(b.x + b.w / 2, top + hh * (k + 0.5f), b.y + b.h / 2 + end * (b.h / 2 - 0.15f));
                        B.Box(b.mat == "brick" ? brickMat : wallMat, p, alongX ? new Vector3(0.3f, hh, wdt) : new Vector3(wdt, hh, 0.3f));
                    }
                }
                // langit-langit agar dari dalam tidak tembus
                B.Box(Mats.Get(new Color(0.85f, 0.83f, 0.78f), 0.1f), new Vector3(b.x + b.w / 2, top + 0.05f, b.y + b.h / 2), new Vector3(b.w, 0.1f, b.h));
                // cerobong
                if (Random.value < 0.5f)
                    B.Box(brickMat, new Vector3(b.x + b.w * 0.25f, top + rise * 0.8f, b.y + b.h * 0.3f), new Vector3(0.6f, rise * 1.4f, 0.6f));
            }
        }

        // ---------- benda lain ----------
        static void BuildProps(MeshBatch B)
        {
            var crateMat = Mats.Get(Color.white, 0.15f, 0, Mats.TexCrate);
            var concrete = Mats.Get(Color.white, 0.1f, 0, Mats.TexConcrete);
            var bark = Mats.Get(new Color(0.4f, 0.3f, 0.2f), 0.05f, 0, Mats.TexBark);
            var leaf1 = Mats.Get(new Color(0.22f, 0.4f, 0.18f), 0.05f, 0, Mats.TexLeaf);
            var leaf2 = Mats.Get(new Color(0.3f, 0.48f, 0.2f), 0.05f, 0, Mats.TexLeaf);
            var pine = Mats.Get(new Color(0.15f, 0.3f, 0.17f), 0.05f, 0, Mats.TexLeaf);
            var rock = Mats.Get(new Color(0.55f, 0.55f, 0.52f), 0.15f, 0, Mats.TexRock);
            var wood = Mats.Get(new Color(0.36f, 0.27f, 0.18f), 0.1f, 0, Mats.TexBark);
            var wire = Mats.Get(new Color(0.1f, 0.1f, 0.1f), 0.3f);
            foreach (var o in World.obstacles)
            {
                if (o.kind == ObsKind.Rect)
                {
                    float h = o.ht - o.baseH;
                    var c = new Vector3(o.x + o.w / 2, o.gy + o.baseH + h / 2, o.y + o.h / 2);
                    if (o.type == "container")
                    {
                        B.Box(Mats.Get(o.color, 0.35f, 0.3f, Mats.TexContainer, new Vector2(3, 1)), c, new Vector3(o.w, h, o.h));
                        B.Box(Mats.Get(o.color * 0.7f, 0.3f, 0.3f), c + Vector3.up * (h / 2 + 0.03f), new Vector3(o.w - 0.1f, 0.06f, o.h - 0.1f));
                    }
                    else if (o.type == "crate") B.Box(crateMat, c, new Vector3(o.w, h, o.h));
                    else if (o.type == "cover") B.Box(concrete, c, new Vector3(o.w, h, o.h));
                }
                else
                {
                    float g = o.gy;
                    if (o.type == "tree")
                    {
                        float s = o.scale;
                        B.Add(Mats.Cyl, bark, new Vector3(o.x, g + 2.2f * s, o.y), Quaternion.identity, new Vector3(o.r * 2, 2.2f * s, o.r * 2));
                        if (o.pine)
                        {
                            for (int k = 0; k < 3; k++)
                            {
                                float r = (2.4f - k * 0.6f) * s, hh = (2.6f - k * 0.3f) * s;
                                B.Add(Mats.Cone, pine, new Vector3(o.x, g + (3.0f + k * 1.7f) * s + hh / 2, o.y), Quaternion.Euler(0, k * 40, 0), new Vector3(r * 2, hh, r * 2));
                            }
                        }
                        else
                        {
                            var lm = (int)(o.x * 7) % 2 == 0 ? leaf1 : leaf2;
                            B.Add(Mats.LowSphere, lm, new Vector3(o.x, g + 5.6f * s, o.y), Quaternion.identity, new Vector3(4.2f, 3.4f, 4.2f) * s);
                            B.Add(Mats.LowSphere, lm, new Vector3(o.x + 1.1f * s, g + 6.6f * s, o.y + 0.5f * s), Quaternion.identity, new Vector3(2.8f, 2.4f, 2.8f) * s);
                            B.Add(Mats.LowSphere, lm, new Vector3(o.x - 0.9f * s, g + 6.4f * s, o.y - 0.7f * s), Quaternion.identity, new Vector3(2.6f, 2.2f, 2.6f) * s);
                        }
                    }
                    else if (o.type == "rock")
                    {
                        B.Add(Mats.LowSphere, rock, new Vector3(o.x, g + o.r * 0.55f, o.y), Quaternion.Euler(o.x * 13 % 30, o.y * 31 % 360, 0), new Vector3(o.r * 2.1f, o.r * 1.5f, o.r * 1.8f));
                    }
                    else if (o.type == "pole")
                    {
                        B.Add(Mats.Cyl, wood, new Vector3(o.x, g + 4, o.y), Quaternion.identity, new Vector3(0.28f, 4, 0.28f));
                        B.Box(wood, new Vector3(o.x, g + 7.4f, o.y), o.horiz ? new Vector3(0.15f, 0.15f, 1.8f) : new Vector3(1.8f, 0.15f, 0.15f));
                        // kabel ke tiang berikutnya
                        Vector3 dir = o.horiz ? Vector3.right : Vector3.forward;
                        foreach (float off in new[] { -0.7f, 0.7f })
                        {
                            Vector3 side = o.horiz ? new Vector3(0, 0, off) : new Vector3(off, 0, 0);
                            B.Add(Mats.Cube, wire, new Vector3(o.x, g + 7.3f, o.y) + side + dir * 16, Quaternion.identity, o.horiz ? new Vector3(32, 0.03f, 0.03f) : new Vector3(0.03f, 0.03f, 32));
                        }
                    }
                }
            }
        }
    }
}
