import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SettingsThemeTab from "../../app/components/feature/settings/SettingsThemeTab.vue";
import SettingsKeysTab from "../../app/components/feature/settings/SettingsKeysTab.vue";
import SettingsDataTab from "../../app/components/feature/settings/SettingsDataTab.vue";
import { BUILT_IN_THEME_PRESETS, DEFAULT_DARK_SYNTAX, DEFAULT_LIGHT_SYNTAX } from "../../app/lib/core/settings";

describe("SettingsThemeTab", () => {
    it("warns on low contrast accent and emits save preset", async () => {
        const wrapper = mount(SettingsThemeTab, {
            props: {
                mode: "light",
                resolvedBase: "light",
                accentLight: "#cccccc",
                accentDark: "#cccccc",
                activePresetId: null,
                effectiveSyntaxLight: DEFAULT_LIGHT_SYNTAX,
                effectiveSyntaxDark: DEFAULT_DARK_SYNTAX,
                presets: BUILT_IN_THEME_PRESETS,
            },
        });

        expect(wrapper.text()).toContain("Low contrast ratio");
        const input = wrapper.find('input[placeholder="New preset name"]');
        await input.setValue("Quiet Blue");
        await wrapper.find("form").trigger("submit");
        expect(wrapper.emitted("save-preset")?.[0]).toEqual(["Quiet Blue"]);
    });
});

describe("SettingsKeysTab", () => {
    it("shows conflict alert when two actions share one shortcut", () => {
        const wrapper = mount(SettingsKeysTab, {
            props: {
                preset: "default",
                overrides: {
                    find: "Ctrl+KeyK",
                    replace: "Ctrl+KeyK",
                },
            },
        });

        expect(wrapper.find('[role="alert"]').text()).toContain("Ctrl+K");
    });
});

describe("SettingsDataTab", () => {
    it("validates pasted JSON import and reports errors cleanly", async () => {
        const wrapper = mount(SettingsDataTab, {
            props: {
                exportJson: () => "{}",
                importJson: (text: string) => (text === "bad" ? { ok: false, error: "Invalid JSON syntax." } : { ok: true, warnings: [] }),
            },
        });

        const textarea = wrapper.find("textarea");
        await textarea.setValue("bad");
        const importBtn = wrapper.findAll("button").find((b) => b.text().includes("Import Pasted JSON"))!;
        await importBtn.trigger("click");
        expect(wrapper.find('[role="status"]').text()).toContain("Invalid JSON syntax.");

        await textarea.setValue("{}");
        await importBtn.trigger("click");
        expect(wrapper.find('[role="status"]').text()).toContain("Settings imported.");
    });
});
