// Plain environment settings (no Nuxt runtime config), so the server core runs in tests.
export const settings = {
  get dbPath() { return process.env.LIBRARY_DB || '.data/library.db' },
  /** Where the House shelf keeps its files: beside the database unless set. */
  get houseDir() { return process.env.LIBRARY_HOUSE_DIR || `${this.dbPath.replace(/[^/]*$/, '') || './'}house` },
  get llamaUrl() { return process.env.LIBRARY_LLAMA_URL || 'http://127.0.0.1:8080' },
  // kiwix-mcp only accepts a loopback Host, so this must stay an IP literal.
  get mcpUrl() { return process.env.LIBRARY_MCP_URL || 'http://127.0.0.1:8091/mcp' },
  /** The same server's plain endpoint for the reader page (articles with pictures). */
  get readUrl() { return this.mcpUrl.replace(/\/mcp\/?$/, '') + '/api/read' },
  get kiwixUrl() { return process.env.LIBRARY_KIWIX_URL || 'http://127.0.0.1:8090' },
  /**
   * The model's systemd unit. When set, a sleeping model is started fresh for a question
   * instead of being woken in place (see restartModel).
   */
  get llamaUnit() {
    const unit = process.env.LIBRARY_LLAMA_UNIT ?? ''
    return /^[\w@.-]+\.service$/.test(unit) ? unit : ''
  },
  /**
   * The address people use, as printed on the card and shown on the Wi-Fi's welcome page
   * (http://library.local). Empty when unset; pages then use the address they were opened at.
   */
  get address() {
    const a = process.env.LIBRARY_ADDRESS ?? ''
    return /^https?:\/\/[\w.-]+(?::\d+)?\/?$/.test(a) ? a.replace(/\/$/, '') : ''
  },
  /**
   * The app's address on an open Wi-Fi network with a captive portal (deploy/portal). A
   * request that reaches that address under any other name is a phone checking for internet;
   * it is sent to the library, which makes the phone show it as the network's sign-in page.
   */
  get portalAddress() {
    const ip = process.env.LIBRARY_PORTAL_ADDRESS ?? ''
    return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip) ? ip : ''
  },
  /** Scripted model and tools, for tests and for working on the pages without the GPU. */
  get mock() { return process.env.LIBRARY_MOCK === '1' }
}

export const limits = {
  questionChars: 2000,
  queue: 20,
  steps: 12,
  outputTokens: 6000,
  /** A cold model load takes about 15 s; allow a slow disk. */
  firstChunkMs: 120_000,
  chunkMs: 90_000,
  totalMs: 10 * 60_000,
  unlistedTtlMs: 24 * 3600_000
}
