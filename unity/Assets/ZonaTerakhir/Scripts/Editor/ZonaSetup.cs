// Menu editor: Zona Terakhir > Siapkan Scene
// Membuat material URP (di folder Resources agar ikut ter-build), scene permainan,
// menambahkannya ke Build Settings, dan mengatur orientasi landscape untuk Android/iOS.
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace ZonaTerakhir.EditorTools
{
    public static class ZonaSetup
    {
        const string Root = "Assets/ZonaTerakhir";
        const string ResDir = Root + "/Resources";
        const string ScenePath = Root + "/Scenes/ZonaTerakhir.unity";

        [MenuItem("Zona Terakhir/Siapkan Scene", priority = 0)]
        public static void Setup()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode)
            {
                EditorUtility.DisplayDialog("Zona Terakhir", "Hentikan Play dulu (tekan tombol Play lagi), lalu jalankan menu ini.", "OK");
                return;
            }
            if (Run(true)) EditorUtility.DisplayDialog("Zona Terakhir", "Scene siap: " + ScenePath + "\n\nTekan tombol Play untuk mencoba.", "OK");
        }

        // interactive = false dipakai build otomatis di GitHub (tanpa dialog)
        public static bool Run(bool interactive)
        {
            Directory.CreateDirectory(ResDir);
            Directory.CreateDirectory(Root + "/Scenes");
            AssetDatabase.Refresh();

            var lit = MakeMat("ZT_Lit", "Universal Render Pipeline/Lit", null);
            MakeMat("ZT_LitEmissive", "Universal Render Pipeline/Lit", m => { m.EnableKeyword("_EMISSION"); m.SetColor("_EmissionColor", Color.white); });
            var unlit = MakeMat("ZT_UnlitTransparent", "Universal Render Pipeline/Unlit", Mats.MakeTransparent);
            MakeMat("ZT_Particle", "Universal Render Pipeline/Particles/Unlit", null);
            MakeMat("ZT_Sky", "Skybox/Procedural", PostFx.SetupSky);
            if (lit == null)
            {
                const string msg = "Shader URP tidak ditemukan. Pastikan proyek dibuat dengan template \"Universal 3D\" (URP).";
                if (interactive) EditorUtility.DisplayDialog("Zona Terakhir", msg, "OK"); else Debug.LogError(msg);
                return false;
            }

            if (interactive && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return false;
            var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
            // kabut disimpan di scene supaya varian shader kabut ikut ter-build
            RenderSettings.fog = true; RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(0.77f, 0.86f, 0.92f);
            RenderSettings.fogStartDistance = 160; RenderSettings.fogEndDistance = 620;
            var sky = AssetDatabase.LoadAssetAtPath<Material>($"{ResDir}/ZT_Sky.mat");
            if (sky) RenderSettings.skybox = sky;
            var go = new GameObject("GameManager");
            var gm = go.AddComponent<GameManager>();
            gm.litMaterial = lit;
            gm.unlitTransparentMaterial = unlit;
            EditorSceneManager.SaveScene(scene, ScenePath);

            // scene ini jadi scene pertama di Build Settings
            var list = new System.Collections.Generic.List<EditorBuildSettingsScene> { new EditorBuildSettingsScene(ScenePath, true) };
            foreach (var s in EditorBuildSettings.scenes) if (s.path != ScenePath) list.Add(s);
            EditorBuildSettings.scenes = list.ToArray();

            // HP: landscape saja
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            if (PlayerSettings.productName == "My project" || string.IsNullOrEmpty(PlayerSettings.productName)) PlayerSettings.productName = "Zona Terakhir";

            AssetDatabase.SaveAssets();
            return true;
        }
        public const string Scene = ScenePath;

        static Material MakeMat(string name, string shader, System.Action<Material> setup)
        {
            string path = $"{ResDir}/{name}.mat";
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (m) return m;
            var sh = Shader.Find(shader);
            if (!sh) { Debug.LogError($"[Zona Terakhir] Shader '{shader}' tidak ada. Apakah proyek memakai URP?"); return null; }
            m = new Material(sh) { name = name };
            setup?.Invoke(m);
            AssetDatabase.CreateAsset(m, path);
            return m;
        }
    }
}
