/**
 * Public API of the Torob module (docs/architecture/modules.md): nothing else imports it yet. The product API itself is an HTTP route
 * (interface/torob.controller.ts); TorobFeedService is exported for scripts and tests that want the same answers.
 */
export { TorobFeedService } from "./application/torob.service.js";
export { createTorobFeedService } from "./infrastructure/compose.js";
