import { defineManifest } from "@crxjs/vite-plugin";

export default defineManifest({
    manifest_version: 3,

    name: "IT1108 auto solve",
    version: "1.0.0",

    description: "My first tool, used to solve problems from HUSTACK",

    permissions: [
        "activeTab",
        "scripting",
        "storage",
        "sidePanel"
    ],

    host_permissions: [
        "https://hustack.soict.ai/*",
        "https://generativelanguage.googleapis.com/*"
    ],

    action: {
        default_title: "Open Extension"
    },

    side_panel: {
        default_path: "sidepanel.html"
    },

    background: {
        service_worker: "src/background/service-worker.js",
        type: "module"
    }
});
