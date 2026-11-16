/** Live ephemeral pattern attachments must not be swept by the library's crash recovery. */
export const activeDocumentStages = new Set<string>();
