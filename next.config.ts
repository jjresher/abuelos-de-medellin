import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // Que `next dev` no escriba AGENTS.md en la raíz: las reglas del proyecto viven en CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // /api/chat lee la plantilla del prompt con fs: hay que incluirla en el despliegue.
  outputFileTracingIncludes: { "/api/chat": ["./prompts/chat-personaje.md"] },
};

export default config;
