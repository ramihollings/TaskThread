/**
 * Lane B phone agent screen (SIDELOAD-ONLY). The screen itself gates on
 * `__PHONE_AGENT__` and renders a stub in builds without the agent. The
 * coordinator wires this into the sideload-only navigation; it must never
 * be referenced from the prod navigator.
 */
export * from './PhoneAgentScreen';
