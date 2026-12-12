// Build otomatis (dipakai GitHub Actions, lihat .github/workflows/build-game.yml).
// Menyiapkan semua yang biasanya diklik manual di Unity: URP, material, scene, pengaturan HP,
// lalu membuat file game untuk Android (APK), Web (WebGL) atau Windows.
// Bisa juga dipanggil dari menu Zona Terakhir > Build ... di Unity.
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace ZonaTerakhir.EditorTools
{
    public static class ZonaBuild
    {
        const string SettingsDir = "Assets/ZonaTerakhir/Settings";

        [MenuItem("Zona Terakhir/Build Android (APK)", priority = 20)]
        public static void BuildAndroid() => Build(BuildTarget.Android, "build/Android/ZonaTerakhir.apk");

        [MenuItem("Zona Terakhir/Build Web (WebGL)", priority = 21)]
        public static void BuildWebGL() => Build(BuildTarget.WebGL, "build/WebGL/ZonaTerakhir");

        [MenuItem("Zona Terakhir/Build Windows", priority = 22)]
        public static void BuildWindows() => Build(BuildTarget.StandaloneWindows64, "build/StandaloneWindows64/ZonaTerakhir.exe");

        static void Build(BuildTarget target, string defaultPath)
        {
            Prepare(target);
            string path = Arg("-customBuildPath") ?? defaultPath;
            // untuk Windows, GameCI memberi folder; pastikan berakhiran .exe
            if (target == BuildTarget.StandaloneWindows64 && !path.EndsWith(".exe")) path = Path.Combine(path, "ZonaTerakhir.exe");
            Directory.CreateDirectory(target == BuildTarget.WebGL ? path : Path.GetDirectoryName(Path.GetFullPath(path)));
            var opts = new BuildPlayerOptions
            {
                scenes = new[] { ZonaSetup.Scene },
                locationPathName = path,
                target = target,
                options = BuildOptions.None,
            };
            Debug.Log($"[Zona Terakhir] Build {target} -> {path}");
            var report = BuildPipeline.BuildPlayer(opts);
            var sum = report.summary;
            Debug.Log($"[Zona Terakhir] Hasil build: {sum.result}, ukuran {sum.totalSize / (1024 * 1024)} MB, error {sum.totalErrors}");
            if (sum.result != BuildResult.Succeeded) throw new Exception($"Build {target} gagal ({sum.result}). Lihat log di atas.");
        }

        static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length - 1; i++) if (a[i] == name) return a[i + 1];
            return null;
        }

        // ---------- persiapan proyek ----------
        public static void Prepare(BuildTarget target)
        {
            Directory.CreateDirectory(SettingsDir);
            AssetDatabase.Refresh();
            SetupUrp();
            if (!ZonaSetup.Run(false)) throw new Exception("Gagal menyiapkan material/scene (URP tidak aktif?)");

            PlayerSettings.productName = "Zona Terakhir";
            PlayerSettings.companyName = "ZonaTerakhir";
            PlayerSettings.bundleVersion = "1.0";

            // Android: 64-bit (wajib untuk Play Store dan HP baru), APK biasa
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "com.zonaterakhir.game");
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            EditorUserBuildSettings.buildAppBundle = false;

            // Web: file gzip yang bisa dibuka di hosting apa pun (termasuk GitHub Pages)
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Gzip;
            PlayerSettings.WebGL.decompressionFallback = true;

            // laptop: jendela penuh, bisa diubah ukurannya
            PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
            PlayerSettings.resizableWindow = true;

            AssetDatabase.SaveAssets();
        }

        // Membuat aset URP (pipeline + renderer) jika proyek belum punya, lalu mengaktifkannya
        static void SetupUrp()
        {
            if (GraphicsSettings.defaultRenderPipeline is UniversalRenderPipelineAsset existing)
            {
                SetQualityPipelines(existing);
                return;
            }
            string rdPath = SettingsDir + "/ZT_Renderer.asset", apPath = SettingsDir + "/ZT_URP.asset";
            var asset = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(apPath);
            if (!asset)
            {
                var rd = AssetDatabase.LoadAssetAtPath<UniversalRendererData>(rdPath);
                if (!rd)
                {
                    rd = ScriptableObject.CreateInstance<UniversalRendererData>();
                    AssetDatabase.CreateAsset(rd, rdPath);
                }
                asset = UniversalRenderPipelineAsset.Create(rd);
                asset.supportsHDR = true;
                asset.shadowDistance = 80;
                asset.supportsCameraDepthTexture = false;
                AssetDatabase.CreateAsset(asset, apPath);
            }
            GraphicsSettings.defaultRenderPipeline = asset;
            SetQualityPipelines(asset);
            AssetDatabase.SaveAssets();
            Debug.Log("[Zona Terakhir] URP diaktifkan: " + apPath);
        }

        // semua level kualitas memakai pipeline yang sama
        static void SetQualityPipelines(RenderPipelineAsset asset)
        {
            int cur = QualitySettings.GetQualityLevel();
            for (int i = 0; i < QualitySettings.names.Length; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                QualitySettings.renderPipeline = asset;
            }
            QualitySettings.SetQualityLevel(cur, false);
        }
    }
}
