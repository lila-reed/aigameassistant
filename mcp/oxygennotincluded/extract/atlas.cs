// SPDX-License-Identifier: GPL-2.0-only
// Local, menu-only build of cnctemaR/OniExtract2024. No colony objects are spawned.
using System;
using System.IO;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;
using HarmonyLib;
using OniExtract2024.utils;
using UnityEngine;

namespace OniExtract2024.connection
{
    /// <summary>Klei applies the Harmony patches in the inherited OnLoad.</summary>
    public sealed class Mod : KMod.UserMod2 { }

    /// <summary>One-shot adaptation of ExportUISprite and ExportConnectionSprites for blueprint previews.</summary>
    [HarmonyPatch(typeof(LegacyModMain), "Load")]
    public static class ExportConnectionSprites
    {
        private static readonly string Root = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lila.OniMcp", "atlas");
        private static readonly Regex ValidId = new Regex(@"^[a-zA-Z0-9_-]+$");

        /// <summary>TileConnectionExtractor output, indexed by the native direction mask.</summary>
        public static string OutputDir(string prefabId) => Path.Combine(Root, prefabId);

        /// <summary>Only run on explicit request. A failed export never publishes a new manifest.</summary>
        private static void Postfix()
        {
            string trigger = Path.Combine(Root, "export.request");
            if (!File.Exists(trigger)) return;
            try
            {
                Debug.Log("OniExtract: starting blueprint atlas");
                var buildings = new JObject();
                var elements = new JObject();
                foreach (var def in Assets.BuildingDefs)
                {
                    string id = def.PrefabID;
                    if (!ValidId.IsMatch(id) || def.Deprecated) continue;
                    try
                    {
                        var sprite = Def.GetUISprite(new Tag(id))?.first ?? def.UISprite;
                        if (sprite != null && sprite != Assets.GetSprite("unknown"))
                            AnimTool.WriteUISpriteToFile(sprite, Root, id);
                        int masks = def.isKAnimTile ? TileConnectionExtractor.Export(def) : 0;
                        buildings[id] = new JObject {
                            ["name"] = STRINGS.UI.StripLinkFormatting(def.Name),
                            ["image"] = File.Exists(Path.Combine(Root, id + ".png")),
                            ["tiles"] = masks == 16
                        };
                    }
                    catch (Exception e) { Debug.LogWarning("OniExtract: " + id + " " + e.Message); }
                }
                foreach (var element in ElementLoader.elements)
                {
                    if (element == null || element.disabled) continue;
                    elements[element.id.ToString()] = new JObject {
                        ["name"] = STRINGS.UI.StripLinkFormatting(element.name),
                        ["color"] = "#" + ColorUtility.ToHtmlStringRGB(element.substance.colour),
                        ["state"] = element.state.ToString()
                    };
                }
                var manifest = new JObject { ["buildings"] = buildings, ["elements"] = elements };
                File.WriteAllText(Path.Combine(Root, "index.json"), manifest.ToString());
                File.Delete(trigger);
                Debug.Log("OniExtract: atlas complete " + buildings.Count + " / " + elements.Count);
            }
            catch (Exception e) { Debug.LogWarning("OniExtract: export failed " + e); }
        }
    }
}
