import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
	srcDir: "src",
	publicDir: "src/public",
	modules: ["@wxt-dev/module-svelte"],
	manifest: {
		name: "SakuMagang",
		description:
			"Simpan Favorite, Catatan, dan Status Lamar di MagangHub. Semuanya tersimpan lokal tanpa mengakses kredensial SiapKerja.",
		version: "0.4.1",
		minimum_chrome_version: "109",
		icons: {
			16: "icon/16.png",
			32: "icon/32.png",
			48: "icon/48.png",
			128: "icon/128.png",
		},
		permissions: ["storage", "offscreen"],
		host_permissions: ["https://maganghub.kemnaker.go.id/*"],
	},
	vite: () => ({
		plugins: [tailwindcss()],
	}),
	webExt: {
		chromiumArgs: ["https://maganghub.kemnaker.go.id/"],
		firefoxArgs: ["https://maganghub.kemnaker.go.id/"],
	},
});
