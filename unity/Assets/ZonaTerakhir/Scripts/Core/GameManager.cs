// Pengatur utama permainan: alur lobi -> main -> selesai, dan loop update.
// Port dari js/main.js (bagian game flow & loop). Bagian lain ada di file
// GameManager.*.cs (partial class) supaya mirip struktur versi JS.
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace ZonaTerakhir
{
    public enum GameState { Login, Lobby, Play, Won, Lost }

    public partial class GameManager : MonoBehaviour
    {
        // Selalu bisa dipakai: jika belum terisi (mis. urutan Awake berbeda atau "Enter Play Mode"
        // tanpa domain reload), cari GameManager di scene secara otomatis.
        static GameManager inst;
        public static GameManager I
        {
            get { if (!inst) inst = FindFirstObjectByType<GameManager>(); return inst; }
            private set => inst = value;
        }

        [Header("Opsional: material URP (otomatis dibuat oleh menu Zona Terakhir > Siapkan Scene)")]
        public Material litMaterial;
        public Material unlitTransparentMaterial;
        public Material terrainMaterial;

        public GameState state = GameState.Login;
        public DiffDef diff = Data.DIFFS["normal"];
        public string selectedDiff = "normal";

        public List<Fighter> entities = new List<Fighter>();
        public List<Car> cars = new List<Car>();
        public List<Loot> loot = new List<Loot>();
        public List<Bullet> bullets = new List<Bullet>();
        public List<FeedItem> feed = new List<FeedItem>();
        public List<Announce> announces = new List<Announce>();
        public List<ShotPing> shotPings = new List<ShotPing>();
        public Fighter player, spectate;
        public float gameTime, hitMarker, dmgFlash, dmgDir;
        public int playerRank;
        public int lastXp;

        public Camera cam;
        public Light sun;
        Transform worldRoot, dynRoot;
        float menuT, endTimer = -1; bool endWin;

        // Jika scene belum punya GameManager (mis. langsung menekan Play di SampleScene), buat otomatis.
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void AutoBoot()
        {
            if (FindFirstObjectByType<GameManager>() == null) new GameObject("GameManager").AddComponent<GameManager>();
        }

        void Awake()
        {
            I = this;
            Application.targetFrameRate = 60;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            // HUD dipasang paling awal supaya layar masuk tetap muncul walau langkah lain gagal
            if (GetComponent<Hud>() == null) gameObject.AddComponent<Hud>();
            // setiap langkah dijaga: jika satu gagal, Console menyebut langkah mana dan game tetap jalan
            Step("material", () => Mats.Init(litMaterial, unlitTransparentMaterial, terrainMaterial));
            Step("pengaturan", Settings.Load);
            Step("kamera & cahaya", SetupCameraAndLight);
            Step("efek kamera", () => PostFx.Init(cam, sun));
            Step("suara", () => Sfx.Init(gameObject));
            Step("kualitas grafis", Settings.ApplyGfx);
            Step("membuat pulau", NewWorld);
            state = string.IsNullOrEmpty(PlayerPrefs.GetString("zt_name", "")) ? GameState.Login : GameState.Lobby;
        }
        static void Step(string name, System.Action a)
        {
            try { a(); }
            catch (System.Exception ex) { ReportError(name, ex); }
        }
        // error terakhir juga ditampilkan di layar Game (lihat Hud) supaya mudah difoto
        public static string LastError;
        public static void ReportError(string where, System.Exception ex)
        {
            Debug.LogError($"[Zona Terakhir] Gagal saat {where}: {ex}");
            LastError = ex is PhaseException ? $"Gagal saat {where}: {ex.Message}" : $"Gagal saat {where}: {ex.GetType().Name}: {ex.Message} @ {Where(ex)}";
        }
        int updateErrors;
        bool startRequested;
        public bool Starting => startRequested;
        // dipanggil tombol MAIN; permainan dimulai di Update (bukan di tengah OnGUI)
        public void RequestStart() { startRequested = true; LastError = null; }

        void SetupCameraAndLight()
        {
            cam = Camera.main;
            if (cam == null)
            {
                var cgo = new GameObject("Main Camera"); cgo.tag = "MainCamera";
                cam = cgo.AddComponent<Camera>(); cgo.AddComponent<AudioListener>();
            }
            cam.nearClipPlane = 0.08f; cam.farClipPlane = 1400; cam.fieldOfView = 70;
            cam.clearFlags = CameraClearFlags.Skybox;
            sun = FindObjectsByType<Light>(FindObjectsSortMode.None).FirstOrDefault(l => l.type == LightType.Directional);
            if (sun == null)
            {
                var lgo = new GameObject("Matahari");
                sun = lgo.AddComponent<Light>(); sun.type = LightType.Directional;
            }
            sun.color = new Color(1f, 0.94f, 0.85f); sun.intensity = 1.6f; sun.shadows = LightShadows.Soft;
            sun.transform.rotation = Quaternion.Euler(48, -125, 0);
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.72f, 0.82f, 0.95f);
            RenderSettings.ambientEquatorColor = new Color(0.62f, 0.68f, 0.62f);
            RenderSettings.ambientGroundColor = new Color(0.33f, 0.38f, 0.24f);
            RenderSettings.fog = true; RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(0.77f, 0.86f, 0.92f);
            RenderSettings.fogStartDistance = 160; RenderSettings.fogEndDistance = 620;
        }

        // ---------- alur permainan ----------
        void NewWorld()
        {
            if (worldRoot) Destroy(worldRoot.gameObject);
            if (dynRoot) Destroy(dynRoot.gameObject);
            foreach (var e in entities) if (e.model) Destroy(e.model.gameObject);
            entities.Clear(); cars.Clear(); loot.Clear(); bullets.Clear(); feed.Clear(); announces.Clear(); shotPings.Clear();
            player = null;
            worldRoot = new GameObject("Dunia").transform;
            dynRoot = new GameObject("Dinamis").transform;
            Phase("membuat peta", World.Generate);
            Phase("membangun pulau 3D", () => WorldBuilder.Build(worldRoot));
            Phase("memeriksa material", () => Mats.FixBroken(worldRoot));
            Phase("menaruh barang", () => World.SpawnLoot(this));
            Phase("menaruh mobil", SpawnCars);
            zone = new Zone { x = Data.WORLD / 2, y = Data.WORLD / 2, r = Data.WORLD * 0.72f, toX = Data.WORLD / 2, toY = Data.WORLD / 2, toR = Data.WORLD * 0.36f };
            Phase("efek", () => Fx.Init(dynRoot));
            Phase("dinding zona", () => ZoneVisual.Init(dynRoot));
        }
        public Transform DynRoot => dynRoot;

        public void StartGame()
        {
            diff = Data.DIFFS.TryGetValue(selectedDiff ?? "", out var dd) ? dd : Data.DIFFS["normal"];
            string name = Settings.PlayerName;
            Phase("menghentikan suara", Sfx.StopEngine);
            Phase("membuat pulau baru", NewWorld);
            lobbyModel = null; lobbyFighter = null;
            Phase("menaruh pemain & bot", () => SpawnAll(name));
            Phase("memeriksa material", () => Mats.FixBroken(dynRoot));
            Phase("menyiapkan zona", InitZone);
            Phase("menyiapkan kontrol", PlayerControl.ResetForMatch);
            gameTime = 0; spectate = null; hitMarker = 0; playerRank = 0; dmgFlash = 0; endTimer = -1;
            state = GameState.Play;
            Announce($"{entities.Count} pemain di pulau. Cari senjata!");
        }
        // jalankan satu tahap; jika gagal, pesan error menyebut tahapnya
        static void Phase(string name, System.Action a)
        {
            try { a(); }
            catch (PhaseException ex) { throw new PhaseException($"{name} -> {ex.Message}", ex); }
            catch (System.Exception ex) { throw new PhaseException($"{name} -> {ex.GetType().Name}: {ex.Message} @ {Where(ex)}", ex); }
        }
        class PhaseException : System.Exception { public PhaseException(string m, System.Exception inner) : base(m, inner) { } }
        // baris kode Zona Terakhir terdalam yang memicu error, mis. "WorldBuilder.cs:184"
        public static string Where(System.Exception ex)
        {
            var st = ex.StackTrace ?? "";
            foreach (var line in st.Split('\n'))
            {
                int i = line.IndexOf("ZonaTerakhir/Scripts/");
                if (i >= 0) { var w = line.Substring(i + 21).Trim().TrimEnd(')'); return w; }
            }
            foreach (var line in st.Split('\n')) if (line.Contains("ZonaTerakhir.")) return line.Trim();
            return "?";
        }

        public void ShowEndLater(bool win, float delay) { if (endTimer < 0) { endTimer = delay; endWin = win; } }
        void ShowEnd(bool win)
        {
            if (state != GameState.Play) return;
            state = win ? GameState.Won : GameState.Lost;
            lastXp = Settings.RecordMatch(win, win ? 1 : playerRank, player.kills);
            Sfx.StopEngine();
            PlayerControl.ReleaseCursor();
        }
        public void GoLobby()
        {
            state = GameState.Lobby;
            Sfx.StopEngine();
            NewWorld();
            lobbyModel = null; lobbyFighter = null;
        }

        void Update()
        {
            try { UpdateInner(); }
            catch (System.Exception ex)
            {
                // tampilkan beberapa error pertama saja agar Console tidak banjir
                if (updateErrors++ < 5) ReportError($"update ({state})", ex);
            }
        }
        void UpdateInner()
        {
            if (!cam) cam = Camera.main;
            float dt = Mathf.Min(0.05f, Time.deltaTime);
            if (startRequested)
            {
                startRequested = false;
                try { StartGame(); }
                catch (System.Exception ex) { ReportError("memulai permainan", ex); state = GameState.Lobby; lobbyModel = null; lobbyFighter = null; }
                return;
            }
            InputWrap.Tick();
            if (state == GameState.Play || state == GameState.Won || state == GameState.Lost)
            {
                if (endTimer >= 0) { endTimer -= dt; if (endTimer < 0) ShowEnd(endWin); }
                PlayerControl.HandleInput(dt);
                Tick(dt);
                PlayerControl.UpdateCamera(dt);
                PostFx.Tick(player);
                SyncScene(dt);
            }
            else if (state == GameState.Lobby) UpdateLobbyPreview(dt);
            else
            {
                // kamera berputar di atas pulau di belakang menu
                HideLobbyPreview();
                menuT += dt * 0.04f;
                if (!cam) return;
                cam.fieldOfView = 60;
                cam.transform.position = new Vector3(Data.WORLD / 2 + Mathf.Cos(menuT) * 190, 75, Data.WORLD / 2 + Mathf.Sin(menuT) * 190);
                cam.transform.LookAt(new Vector3(Data.WORLD / 2, 0, Data.WORLD / 2));
                SyncCars();
                ZoneVisual.Sync(zone, false);
            }
        }

        void Tick(float dt)
        {
            gameTime += dt;
            UpdateZone(dt);
            foreach (var l in loot) if (l.cool > 0) l.cool -= dt;
            if (player.alive && state == GameState.Play) PlayerControl.UpdatePlayer(dt);
            for (int i = 0; i < entities.Count; i++)
            {
                var e = entities[i];
                if (!e.alive) continue;
                if (!e.isPlayer) UpdateBot(e, dt);
                UpdateEntity(e, dt);
            }
            UpdateCars(dt);
            Sfx.UpdateEngine(dt);
            UpdateBullets(dt);
            Fx.Tick(dt);
            foreach (var f in feed) f.t -= dt;
            foreach (var p in shotPings) p.t -= dt;
            shotPings.RemoveAll(p => p.t <= 0);
            foreach (var a in announces) a.t -= dt;
            announces.RemoveAll(a => a.t <= 0);
            hitMarker -= dt; dmgFlash = Mathf.Max(0, dmgFlash - dt);
            PlayerControl.camShake *= 0.85f;
        }

        // ---------- karakter 3D di lobi ----------
        HumanModel lobbyModel; Fighter lobbyFighter; string lobbyKey; float lobbyYaw;
        void UpdateLobbyPreview(float dt)
        {
            if (lobbyModel) lobbyModel.gameObject.SetActive(true);
            string key = PlayerPrefs.GetInt("zt_shirt", 0) + "_" + PlayerPrefs.GetInt("zt_pants", 0) + "_" + PlayerPrefs.GetInt("zt_skin", 1) + "_" + PlayerPrefs.GetInt("zt_scarf", 0);
            float cx = Data.WORLD / 2, cy = Data.WORLD / 2;
            // cari tanah lapang di dekat tengah pulau
            if (lobbyFighter == null || key != lobbyKey || !lobbyModel)
            {
                if (lobbyModel) Destroy(lobbyModel.gameObject);
                for (int i = 0; i < 200 && World.Blocked3(cx, cy, World.HAt(cx, cy) + 1); i++) { cx += 3; cy += 2; }
                lobbyFighter = new Fighter(cx, cy, "lobi", true) { angle = -Mathf.PI / 2 };
                lobbyFighter.weapons[0] = new WeaponInst { id = "ar5", mag = 30 };
                lobbyFighter.weapons[1] = new WeaponInst { id = "rk7", mag = 30 };
                lobbyFighter.helmet = 0;
                lobbyModel = HumanModel.Build(Settings.PlayerLook(), DynRoot);
                Mats.FixBroken(dynRoot);
                lobbyKey = key;
            }
            var f = lobbyFighter;
            lobbyYaw += dt * 0.35f;
            f.angle = -Mathf.PI / 2 + Mathf.Sin(lobbyYaw) * 0.6f;
            f.slot = 1; f.pitch = -0.15f;
            lobbyModel.Sync(f, dt, false, false);
            // kamera di depan karakter (karakter menghadap -y logika = -z Unity)
            float g = World.HAt(f.x, f.y);
            var target = new Vector3(f.x, g + 1.05f, f.y);
            cam.fieldOfView = 34;
            cam.transform.position = target + new Vector3(0, 0.25f, -4.2f);
            cam.transform.LookAt(target);
            if (sun) sun.transform.position = target;
        }
        void HideLobbyPreview() { if (lobbyModel) lobbyModel.gameObject.SetActive(false); }

        public void Announce(string text)
        {
            announces.Add(new Announce { text = text, t = 2.6f });
            if (announces.Count > 3) announces.RemoveAt(0);
        }

        public Fighter FocusEntity()
        {
            if (player == null) return null;
            if (player.alive) return player;
            if (spectate != null && spectate.alive) return spectate;
            spectate = entities.FirstOrDefault(e => e.alive);
            return spectate ?? player;
        }

        // ---------- pemain & bot ----------
        Fighter MakeEntity(float x, float y, string name, Look look, bool isPlayer)
        {
            var e = new Fighter(x, y, name, isPlayer) { look = look };
            e.model = HumanModel.Build(look, dynRoot);
            return e;
        }
        void SpawnAll(string name)
        {
            entities.Clear();
            var pts = new List<Vector2>();
            int total = diff.bots + 1, tries = 0;
            while (pts.Count < total && tries++ < 10000)
            {
                float x = U.Rand(10, Data.WORLD - 10), y = U.Rand(10, Data.WORLD - 10);
                if (!World.CircleFree(x, y, 1)) continue;
                if (pts.Any(p => U.D2(p.x, p.y, x, y) < 26 * 26)) continue;
                pts.Add(new Vector2(x, y));
            }
            var names = Data.BOT_NAMES.OrderBy(_ => Random.value).ToArray();
            for (int i = 0; i < pts.Count; i++)
            {
                var p = pts[i];
                if (i == 0) entities.Add(player = MakeEntity(p.x, p.y, name, Settings.PlayerLook(), true));
                else entities.Add(MakeEntity(p.x, p.y, names[(i - 1) % names.Length] + U.Randi(1, 99), HumanModel.RandomLook(), false));
            }
        }

        // ---------- sinkron tampilan ----------
        void SyncScene(float dt)
        {
            Vector3 cp = cam.transform.position;
            foreach (var e in entities)
            {
                var m = e.model;
                if (!m) continue;
                bool far = U.D2(e.x, e.y, cp.x, cp.z) > 260 * 260;
                if (!e.alive) { e.deadT += dt; if (e.deadT > 12) { m.gameObject.SetActive(false); continue; } }
                if (m.gameObject.activeSelf == far) m.gameObject.SetActive(!far);
                if (far) continue;
                bool hideAll = e == player && PlayerControl.fpMode && player.ads && player.scope >= 2;
                m.Sync(e, dt, e == player && PlayerControl.fpMode, hideAll);
            }
            foreach (var l in loot) if (l.go)
                {
                    bool vis = U.D2(l.x, l.y, cp.x, cp.z) < 75 * 75;
                    if (l.go.activeSelf != vis) l.go.SetActive(vis);
                }
            SyncCars();
            ZoneVisual.Sync(zone, true);
            Fx.Sync();
        }
    }
}
