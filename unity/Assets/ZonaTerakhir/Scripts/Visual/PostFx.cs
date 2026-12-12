// Tampilan sinematik tanpa aset: langit prosedural, efek kamera URP (bloom, tonemapping ACES,
// koreksi warna, vignette), anti-aliasing, dan bayangan. Mengikuti Opsi > Kualitas grafis.
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace ZonaTerakhir
{
    public static class PostFx
    {
        static Volume volume;
        static Bloom bloom;
        static Vignette vignette;

        public static void Init(Camera cam, Light sun)
        {
            // langit: material Skybox/Procedural (dibuat oleh menu Siapkan Scene, atau dibuat di sini)
            var sky = Resources.Load<Material>("ZT_Sky");
            if (!sky) { var sh = Shader.Find("Skybox/Procedural"); if (sh) { sky = new Material(sh); SetupSky(sky); } }
            if (sky && !Mats.IsBroken(sky)) RenderSettings.skybox = sky; else sky = null;
            RenderSettings.sun = sun;
            // jika langit tidak bisa digambar, pakai warna langit biasa (bukan biru tua bawaan Unity)
            cam.backgroundColor = new Color(0.62f, 0.76f, 0.9f);
            cam.clearFlags = sky ? CameraClearFlags.Skybox : CameraClearFlags.SolidColor;

            if (GraphicsSettings.currentRenderPipeline == null) return;   // efek URP hanya jika URP aktif
            var go = new GameObject("EfekKamera");
            go.transform.SetParent(GameManager.I.transform, false);
            volume = go.AddComponent<Volume>();
            volume.isGlobal = true; volume.priority = 50;
            var p = ScriptableObject.CreateInstance<VolumeProfile>();
            volume.sharedProfile = p;
            var tm = p.Add<Tonemapping>(true); tm.mode.Override(TonemappingMode.ACES);
            bloom = p.Add<Bloom>(true); bloom.intensity.Override(0.45f); bloom.threshold.Override(1.0f); bloom.scatter.Override(0.65f);
            var ca = p.Add<ColorAdjustments>(true); ca.postExposure.Override(0.25f); ca.contrast.Override(14); ca.saturation.Override(10);
            var wb = p.Add<WhiteBalance>(true); wb.temperature.Override(8);
            vignette = p.Add<Vignette>(true); vignette.intensity.Override(0.22f); vignette.smoothness.Override(0.45f);
            var lgg = p.Add<LiftGammaGain>(true); lgg.lift.Override(new Vector4(1f, 1f, 1.03f, 0)); lgg.gain.Override(new Vector4(1.02f, 1f, 0.97f, 0));
        }

        public static void SetupSky(Material sky)
        {
            sky.SetFloat("_SunSize", 0.035f);
            sky.SetFloat("_SunSizeConvergence", 6);
            sky.SetFloat("_AtmosphereThickness", 0.9f);
            sky.SetColor("_SkyTint", new Color(0.52f, 0.62f, 0.78f));
            sky.SetColor("_GroundColor", new Color(0.37f, 0.4f, 0.35f));
            sky.SetFloat("_Exposure", 1.25f);
        }

        // level: 0 rendah, 1 sedang, 2 tinggi
        public static void Apply(int level)
        {
            var cam = GameManager.I ? GameManager.I.cam : Camera.main;
            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)
            {
                urp.shadowDistance = level == 0 ? 0 : level == 1 ? 50 : 110;
                urp.shadowCascadeCount = level == 2 ? 4 : level == 1 ? 2 : 1;
                urp.msaaSampleCount = level == 2 && !Application.isMobilePlatform ? 4 : 1;
                urp.renderScale = level == 0 ? 0.8f : 1f;
            }
            if (cam)
            {
                var data = cam.GetUniversalAdditionalCameraData();
                if (data != null)
                {
                    data.renderPostProcessing = level > 0;
                    data.antialiasing = level == 0 ? AntialiasingMode.None : level == 1 ? AntialiasingMode.FastApproximateAntialiasing : AntialiasingMode.SubpixelMorphologicalAntiAliasing;
                    data.renderShadows = level > 0;
                }
            }
            if (bloom) bloom.active = level == 2;
            if (vignette) vignette.active = level > 0;
        }

        // vignette lebih gelap saat HP rendah, efek "terluka"
        public static void Tick(Fighter p)
        {
            if (!vignette || p == null) return;
            float hurt = p.alive ? Mathf.Clamp01((40 - p.hp) / 40f) : 0;
            vignette.intensity.Override(0.22f + hurt * 0.25f);
            vignette.color.Override(Color.Lerp(Color.black, new Color(0.5f, 0, 0), hurt));
        }
    }
}
