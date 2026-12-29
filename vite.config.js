import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const installMarkup = readFileSync(new URL("./src/install-instructions.html", import.meta.url), "utf8");
const stockXmlPath = new URL("./TOMA DE INVENTARIO.xml", import.meta.url);
const stockXmlName = "TOMA DE INVENTARIO.xml";

function installInstructionsPlugin() {
  return {
    name: "cross-platform-install-instructions",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        let pathname;
        try {
          pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
        } catch {
          return next();
        }
        if (request.method !== "GET" || pathname !== `/${stockXmlName}`) return next();
        if (!existsSync(stockXmlPath)) {
          response.statusCode = 404;
          response.end("No se encontró el XML de existencias.");
          return;
        }
        response.setHeader("Content-Type", "application/xml; charset=utf-8");
        response.setHeader("Cache-Control", "no-store");
        response.end(readFileSync(stockXmlPath));
      });
    },
    closeBundle() {
      if (!existsSync(stockXmlPath)) return;
      const outputPath = resolve("dist", stockXmlName);
      mkdirSync(resolve("dist"), { recursive: true });
      copyFileSync(stockXmlPath, outputPath);
    },
    transformIndexHtml(html) {
      const appleMeta = [
        '<meta name="apple-mobile-web-app-capable" content="yes">',
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
        '<meta name="apple-mobile-web-app-title" content="Pedidos">',
        '<link rel="apple-touch-icon" href="./apple-touch-icon.svg">'
      ].join("\n    ");
      return html
        .replace("</head>", `    ${appleMeta}\n  </head>`)
        .replace("</body>", `    ${installMarkup}\n  </body>`);
    }
  };
}

export default defineConfig({
  base: "./",
  publicDir: "public",
  plugins: [installInstructionsPlugin()],
  build: {
    modulePreload: { polyfill: false },
    rollupOptions: { output: { format: "iife" } }
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true
  }
});
