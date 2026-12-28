import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { maxBuiltinFileSize } from "./src/library/images/builtins.generated";
export default defineConfig({
  base: "/jigsaw-puzzle/",
  plugins: [
    VitePWA({
      injectRegister: null,
      registerType: "prompt",
      manifest: {
        name: "Пазлы",
        short_name: "Пазлы",
        theme_color: "#303b3d",
        background_color: "#eeefed",
        share_target: {
          action: "share",
          method: "POST",
          enctype: "multipart/form-data",
          params: { files: [{ name: "images", accept: ["image/*"] }] },
        },
        icons: [192, 512].map((n) => ({
          src: "icon-" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,png,webp,jpg,jpeg,avif}"],
        maximumFileSizeToCacheInBytes: Math.max(
          2 * 1024 * 1024,
          maxBuiltinFileSize,
        ),
        importScripts: ["share-target.js", "update-bridge.js"],
        skipWaiting: false,
        clientsClaim: true,
      },
    }),
  ],
});
