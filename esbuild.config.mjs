import console from "console";
import esbuild from "esbuild";
import fs from "fs";
import { builtinModules } from "node:module";
import path from "path";
import prettier from "prettier";
import process from "process";

const prod = process.argv[2] === "production";

// Keep build/ self-contained (main.js, styles.css, manifest.json) for direct
// vault symlinking, while also writing Prettier-formatted styles.css at the repo root.
const syncBuildAssetsPlugin = {
    name: "sync-build-assets",
    setup(build) {
        build.onEnd(async (result) => {
            if (result.errors.length > 0) return;

            const cssFile = path.join("build", "main.css");
            const rootStylesFile = "styles.css";
            const buildStylesFile = path.join("build", "styles.css");

            if (fs.existsSync(cssFile)) {
                let contents = fs.readFileSync(cssFile, "utf8");
                // Remove source map comment
                contents = contents.replace(/\/\*#\s*sourceMappingURL=.*?\*\/\s*$/s, "");
                contents = await prettier.format(contents, { filepath: rootStylesFile });
                fs.writeFileSync(rootStylesFile, contents);
                fs.writeFileSync(buildStylesFile, contents);
                fs.rmSync(cssFile);

                console.log(`✓ CSS bundled to ${rootStylesFile} and ${buildStylesFile}`);
            }

            const buildManifestFile = path.join("build", "manifest.json");
            fs.copyFileSync("manifest.json", buildManifestFile);
            console.log(`✓ Manifest copied to ${buildManifestFile}`);
        });
    },
};

const context = await esbuild.context({
    entryPoints: ["src/main.ts"],
    bundle: true,
    external: ["obsidian", "electron", ...builtinModules],
    format: "cjs",
    target: "es2018",
    logLevel: "info",
    sourcemap: "inline",
    sourcesContent: !prod,
    treeShaking: true,
    outfile: "build/main.js",
    loader: {
        ".css": "css",
    },
    plugins: [syncBuildAssetsPlugin],
});

if (prod) {
    try {
        // Production mode must await rebuild/dispose so async post-processing of
        // styles.css has finished before the process exits.
        await context.rebuild();
    } catch {
        process.exit(1);
    } finally {
        await context.dispose();
    }
} else {
    context.watch().catch(() => process.exit(1));
}
