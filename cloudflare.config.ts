import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "bolseva",
		compatibilityDate: "2026-12-17",
		entrypoint,
		observability: { enabled: true, logs: { enabled: true } },
		env: {
			AI: bindings.ai(),
			VISITOR_LIMIT: bindings.rateLimit({ namespace: "7701", simple: { limit: 60, period: 60 } }),
		},
		exports: { Salon: exports.durableObject({ storage: "sqlite" }) },
	},
});
