// Material, tekstur prosedural, dan mesh dasar.
// Semua model dibuat dari kode (pengganti sementara). Ganti dengan aset realistis
// dari Asset Store lewat HumanModel / CarModel / WorldBuilder (lihat PANDUAN.md).
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class Mats
    {
        static Material lit, unlitT, terrainMat, litEmissive;
        static readonly Dictionary<string, Material> cache = new Dictionary<string, Material>();
        public static Material Particle;
        public static Mesh Cube, Cyl, Sphere, Capsule, Cone, Quad, LowSphere;
        public static Texture2D TexGrass, TexWall, TexBrick, TexRoof, TexCrate, TexContainer, TexConcrete, TexFabric, TexBark, TexLeaf, TexRock, TexWater;

        public static void Init(Material litM, Material unlitM, Material terrM)
        {
            // URP aktif? Jika tidak (pipeline bawaan), pakai shader Standard supaya tidak berwarna pink.
            bool urp = UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline != null;
            if (!urp) { litM = unlitM = terrM = null; Debug.LogWarning("[Zona Terakhir] URP tidak aktif, memakai shader Standard. Buat proyek dengan template Universal 3D untuk grafis terbaik."); }
            lit = litM ? litM : urp ? Resources.Load<Material>("ZT_Lit") : null;
            if (!lit)
            {
                var sh = (urp ? Shader.Find("Universal Render Pipeline/Lit") : null) ?? Shader.Find("Standard");
                lit = new Material(sh);
            }
            unlitT = unlitM ? unlitM : urp ? Resources.Load<Material>("ZT_UnlitTransparent") : null;
            if (!unlitT)
            {
                var sh = (urp ? Shader.Find("Universal Render Pipeline/Unlit") : null) ?? Shader.Find("Sprites/Default");
                unlitT = new Material(sh);
                if (urp) MakeTransparent(unlitT);
            }
            if (IsBroken(lit)) { Debug.LogWarning($"[Zona Terakhir] Material dasar '{(lit ? lit.name : "kosong")}' rusak, memakai cadangan."); lit = SafeBase(); }
            if (IsBroken(unlitT)) unlitT = SafeBase();
            if (terrM && IsBroken(terrM)) terrM = null;
            terrainMat = terrM;
            litEmissive = urp ? Resources.Load<Material>("ZT_LitEmissive") : null;
            if (litEmissive && IsBroken(litEmissive)) litEmissive = null;
            Particle = urp ? Resources.Load<Material>("ZT_Particle") : null;
            if (!Particle)
            {
                var sh = (urp ? Shader.Find("Universal Render Pipeline/Particles/Unlit") : null) ?? Shader.Find("Particles/Standard Unlit") ?? Shader.Find("Sprites/Default");
                Particle = new Material(sh);
            }
            Cube = PrimMesh(PrimitiveType.Cube); Cyl = PrimMesh(PrimitiveType.Cylinder); Sphere = PrimMesh(PrimitiveType.Sphere);
            Capsule = PrimMesh(PrimitiveType.Capsule); Quad = PrimMesh(PrimitiveType.Quad);
            Cone = MakeCone(16);
            LowSphere = MakeLowSphere(10, 7);
            MakeTextures();
        }

        // bola low-poly (±80 verteks) untuk daun, semak, batu yang jumlahnya ratusan
        static Mesh MakeLowSphere(int lon, int lat)
        {
            var v = new List<Vector3>(); var uv = new List<Vector2>(); var tri = new List<int>();
            for (int j = 0; j <= lat; j++)
            {
                float th = j * Mathf.PI / lat;
                for (int i = 0; i <= lon; i++)
                {
                    float ph = i * Mathf.PI * 2 / lon;
                    v.Add(new Vector3(Mathf.Sin(th) * Mathf.Cos(ph), Mathf.Cos(th), Mathf.Sin(th) * Mathf.Sin(ph)) * 0.5f);
                    uv.Add(new Vector2((float)i / lon, 1 - (float)j / lat));
                }
            }
            for (int j = 0; j < lat; j++)
                for (int i = 0; i < lon; i++)
                {
                    int a = j * (lon + 1) + i, b = a + lon + 1;
                    tri.AddRange(new[] { a, a + 1, b, a + 1, b + 1, b });
                }
            var m = new Mesh { name = "BolaRendah" };
            m.SetVertices(v); m.SetUVs(0, uv); m.SetTriangles(tri, 0);
            m.RecalculateNormals(); m.RecalculateBounds();
            return m;
        }

        // atur material URP Unlit menjadi transparan (cadangan jika material dari editor tidak ada)
        public static void MakeTransparent(Material m)
        {
            m.SetFloat("_Surface", 1); m.SetFloat("_Blend", 0); m.SetFloat("_Cull", 0);
            m.SetFloat("_SrcBlend", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
            m.SetFloat("_DstBlend", (float)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
            m.SetFloat("_ZWrite", 0);
            m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            m.renderQueue = 3000;
        }

        static Mesh PrimMesh(PrimitiveType t)
        {
            var go = GameObject.CreatePrimitive(t);
            var m = go.GetComponent<MeshFilter>().sharedMesh;
            Object.Destroy(go);
            return m;
        }
        static Mesh MakeCone(int n)
        {
            var v = new List<Vector3>(); var tri = new List<int>(); var uv = new List<Vector2>();
            // alas di y=-0.5, puncak di y=0.5, jari-jari 0.5 (sama seperti silinder bawaan)
            for (int i = 0; i < n; i++)
            {
                float a0 = i * Mathf.PI * 2 / n, a1 = (i + 1) * Mathf.PI * 2 / n;
                var p0 = new Vector3(Mathf.Cos(a0) * 0.5f, -0.5f, Mathf.Sin(a0) * 0.5f);
                var p1 = new Vector3(Mathf.Cos(a1) * 0.5f, -0.5f, Mathf.Sin(a1) * 0.5f);
                int b = v.Count;
                v.Add(p0); v.Add(new Vector3(0, 0.5f, 0)); v.Add(p1);
                uv.Add(new Vector2(0, 0)); uv.Add(new Vector2(0.5f, 1)); uv.Add(new Vector2(1, 0));
                tri.Add(b); tri.Add(b + 1); tri.Add(b + 2);
                b = v.Count;
                v.Add(p0); v.Add(p1); v.Add(new Vector3(0, -0.5f, 0));
                uv.Add(Vector2.zero); uv.Add(Vector2.right); uv.Add(Vector2.up);
                tri.Add(b); tri.Add(b + 1); tri.Add(b + 2);
            }
            var m = new Mesh { name = "Kerucut" };
            m.SetVertices(v); m.SetTriangles(tri, 0); m.SetUVs(0, uv);
            m.RecalculateNormals(); m.RecalculateBounds();
            return m;
        }

        // ---------- pengaman material pink ----------
        // Material berwarna pink/magenta = shader rusak atau tidak didukung. Cari renderer seperti itu
        // dan ganti dengan material cadangan yang pasti jalan, lalu laporkan di Console.
        static readonly Dictionary<Material, (Color c, Texture t)> info = new Dictionary<Material, (Color, Texture)>();
        static Material safeBase;
        static bool loggedOnce;
        static void Remember(Material m, Color c, Texture t) { if (m) info[m] = (c, t); }
        public static bool IsBroken(Material m)
        {
            if (!m || !m.shader) return true;
            var sh = m.shader;
            return !sh.isSupported || sh.name == "Hidden/InternalErrorShader" || sh.passCount == 0;
        }
        static Material SafeBase()
        {
            if (safeBase) return safeBase;
            foreach (var n in new[] { "Universal Render Pipeline/Lit", "Universal Render Pipeline/Simple Lit", "Universal Render Pipeline/Unlit", "Standard", "Unlit/Color", "Sprites/Default" })
            {
                var sh = Shader.Find(n);
                if (sh && sh.isSupported) { safeBase = new Material(sh) { name = "ZT_Cadangan" }; break; }
            }
            return safeBase;
        }
        // material dasar yang pasti ada (tidak pernah null)
        static Material Base(Material m)
        {
            if (m) return m;
            var b = SafeBase();
            if (b) return b;
            throw new System.Exception("Tidak ada shader yang bisa dipakai (URP/Lit, Standard, Unlit/Color tidak ditemukan)");
        }
        public static int FixBroken(Transform root)
        {
            if (!root) return 0;
            int fixedCount = 0; var names = new List<string>();
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                if (r is ParticleSystemRenderer) continue;
                var mats = r.sharedMaterials; bool changed = false;
                for (int i = 0; i < mats.Length; i++)
                {
                    var m = mats[i];
                    if (!IsBroken(m)) continue;
                    var b = SafeBase(); if (!b) continue;
                    Color c = new Color(0.5f, 0.5f, 0.45f); Texture t = null;
                    if (m && info.TryGetValue(m, out var inf)) { c = inf.c; t = inf.t; }
                    else if (m && m.HasProperty("_BaseColor")) c = m.GetColor("_BaseColor");
                    else if (m && m.HasProperty("_Color")) c = m.GetColor("_Color");
                    var nm = new Material(b) { name = (m ? m.name : "null") + "_cadangan", color = c };
                    if (nm.HasProperty("_BaseColor")) nm.SetColor("_BaseColor", c);
                    if (t) nm.mainTexture = t;
                    mats[i] = nm; changed = true; fixedCount++;
                    if (names.Count < 6) names.Add($"{r.name} (shader: {(m && m.shader ? m.shader.name : "kosong")})");
                }
                if (changed) r.sharedMaterials = mats;
            }
            if (fixedCount > 0 && !loggedOnce)
            {
                loggedOnce = true;
                Debug.LogWarning($"[Zona Terakhir] {fixedCount} material rusak (pink) diganti cadangan, contoh: {string.Join(", ", names)}");
            }
            return fixedCount;
        }

        public static Material Get(Color c, float smooth = 0.25f, float metal = 0, Texture tex = null, Vector2? tiling = null)
        {
            string key = ColorUtility.ToHtmlStringRGBA(c) + smooth + "_" + metal + "_" + (tex ? tex.name : "") + "_" + tiling;
            if (cache.TryGetValue(key, out var m)) return m;
            m = new Material(Base(lit)) { color = c };
            m.SetFloat("_Smoothness", smooth); m.SetFloat("_Glossiness", smooth);
            m.SetFloat("_Metallic", metal);
            if (tex) { m.mainTexture = tex; if (tiling.HasValue) m.mainTextureScale = tiling.Value; }
            Remember(m, c, tex);
            cache[key] = m;
            return m;
        }
        public static Material Emissive(Color c)
        {
            string key = "E" + ColorUtility.ToHtmlStringRGBA(c);
            if (cache.TryGetValue(key, out var m)) return m;
            m = new Material(litEmissive ? litEmissive : Base(lit)) { color = c };
            m.EnableKeyword("_EMISSION");
            m.SetColor("_EmissionColor", c * 2f);
            Remember(m, c, null);
            cache[key] = m;
            return m;
        }
        public static Material Transparent(Color c)
        {
            var m = new Material(Base(unlitT));
            m.color = c; m.SetColor("_BaseColor", c);
            Remember(m, c, null);
            return m;
        }
        public static Material Terrain(Texture2D colorMap)
        {
            var m = new Material(terrainMat ? terrainMat : Base(lit)) { color = Color.white };
            m.mainTexture = colorMap;
            m.SetFloat("_Smoothness", 0.05f); m.SetFloat("_Glossiness", 0.05f);
            Remember(m, Color.white, colorMap);
            return m;
        }

        // ---------- tekstur prosedural ----------
        static float Hash(int x, int y) { uint h = (uint)(x * 374761393 + y * 668265263); h = (h ^ (h >> 13)) * 1274126177; return (h & 0xffff) / 65535f; }
        static Texture2D Tex(string name, int size, System.Func<int, int, Color> f)
        {
            var t = new Texture2D(size, size, TextureFormat.RGBA32, true) { name = name, wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 4 };
            var px = new Color[size * size];
            for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) px[y * size + x] = f(x, y);
            t.SetPixels(px); t.Apply(true);
            return t;
        }
        static void MakeTextures()
        {
            TexGrass = Tex("rumput", 128, (x, y) => { float n = Hash(x, y) * 0.25f + Hash(x / 4, y / 4) * 0.15f; return new Color(0.82f + n, 0.9f + n, 0.78f + n * 0.5f); });
            TexWall = Tex("dinding", 128, (x, y) => { float n = Hash(x, y) * 0.12f; float b = y < 14 ? 0.8f : 1; return new Color((0.85f + n) * b, (0.8f + n) * b, (0.71f + n) * b); });
            TexBrick = Tex("bata", 128, (x, y) =>
            {
                bool mortar = y % 16 < 2 || ((x + ((y / 16) % 2 == 0 ? 16 : 0)) % 32) < 2;
                float n = Hash(x, y) * 0.1f;
                return mortar ? new Color(0.72f, 0.67f, 0.6f) : new Color(0.54f + n, 0.29f + n * 0.5f, 0.21f);
            });
            TexRoof = Tex("atap", 128, (x, y) => { float n = Hash(x, y) * 0.08f; float s = y % 12 < 2 ? 0.75f : 1; return new Color((0.9f + n) * s, (0.9f + n) * s, (0.9f + n) * s); });
            TexCrate = Tex("peti", 128, (x, y) =>
            {
                bool edge = x < 10 || y < 10 || x > 117 || y > 117 || Mathf.Abs(x - y) < 6;
                float n = Hash(x, y / 3) * 0.08f; float plank = y % 21 < 3 ? 0.8f : 1;
                return edge ? new Color(0.35f, 0.23f, 0.1f) : new Color((0.55f + n) * plank, (0.39f + n) * plank, 0.21f * plank);
            });
            TexContainer = Tex("kontainer", 128, (x, y) => { float s = x % 10 < 4 ? 0.82f : 1; float n = Hash(x, y) * 0.05f; return new Color(s - n, s - n, s - n); });
            TexConcrete = Tex("beton", 128, (x, y) => { float n = Hash(x, y) * 0.15f + Hash(x / 8, y / 8) * 0.08f; return new Color(0.62f + n, 0.62f + n, 0.6f + n); });
            TexFabric = Tex("kain", 64, (x, y) => { float n = (y % 2 == 0 ? 0.05f : 0) + Hash(x, y) * 0.08f; return new Color(0.92f - n, 0.92f - n, 0.92f - n); });
            TexBark = Tex("kulit_kayu", 64, (x, y) => { float n = Hash(x / 2, y / 9) * 0.3f; return new Color(0.75f - n, 0.75f - n, 0.75f - n); });
            TexLeaf = Tex("daun", 64, (x, y) => { float n = Hash(x, y) * 0.35f; return new Color(0.75f + n, 0.8f + n, 0.7f + n); });
            TexRock = Tex("batu", 64, (x, y) => { float n = Hash(x, y) * 0.15f + Hash(x / 6, y / 6) * 0.2f; return new Color(0.7f + n, 0.7f + n, 0.68f + n); });
            TexWater = Tex("air", 128, (x, y) => { float n = Hash(x / 3, y) * 0.12f; return new Color(0.9f + n, 0.95f + n, 1f); });
        }
        public static float Noise(int x, int y) => Hash(x, y);
    }

    // Menggabungkan banyak bagian statis menjadi sedikit mesh (per material) agar ringan di HP.
    public class MeshBatch
    {
        class Part { public Mesh mesh; public Matrix4x4 m; }
        readonly Dictionary<Material, List<Part>> parts = new Dictionary<Material, List<Part>>();

        public void Add(Mesh mesh, Material mat, Vector3 pos, Quaternion rot, Vector3 scale)
        {
            if (!parts.TryGetValue(mat, out var list)) parts[mat] = list = new List<Part>();
            list.Add(new Part { mesh = mesh, m = Matrix4x4.TRS(pos, rot, scale) });
        }
        public void Box(Material mat, Vector3 center, Vector3 size, float yawDeg = 0) => Add(Mats.Cube, mat, center, Quaternion.Euler(0, yawDeg, 0), size);

        public void Build(Transform parent, string name, bool shadows = true)
        {
            foreach (var kv in parts)
            {
                var list = kv.Value;
                // potong per ±60 ribu verteks
                int start = 0;
                while (start < list.Count)
                {
                    var ci = new List<CombineInstance>(); int verts = 0;
                    while (start < list.Count && verts + list[start].mesh.vertexCount < 60000)
                    {
                        ci.Add(new CombineInstance { mesh = list[start].mesh, transform = list[start].m });
                        verts += list[start].mesh.vertexCount; start++;
                    }
                    if (ci.Count == 0) { start++; continue; }
                    var mesh = new Mesh { name = name };
                    mesh.CombineMeshes(ci.ToArray(), true, true);
                    mesh.RecalculateBounds();
                    var go = new GameObject(name + "_" + kv.Key.name);
                    go.transform.SetParent(parent, false);
                    go.AddComponent<MeshFilter>().sharedMesh = mesh;
                    var mr = go.AddComponent<MeshRenderer>();
                    mr.sharedMaterial = kv.Key;
                    mr.shadowCastingMode = shadows ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
                }
            }
            parts.Clear();
        }
    }

    // pembantu membuat bagian model dinamis (orang, mobil, loot)
    public static class Part
    {
        public static Transform Make(Mesh mesh, Material mat, Transform parent, Vector3 pos, Vector3 scale, Vector3? euler = null, bool shadow = true)
        {
            var go = new GameObject(mesh.name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localRotation = Quaternion.Euler(euler ?? Vector3.zero);
            go.transform.localScale = scale;
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = shadow ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
            return go.transform;
        }
        public static Transform Group(string name, Transform parent, Vector3 pos)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            return go.transform;
        }
    }
}
