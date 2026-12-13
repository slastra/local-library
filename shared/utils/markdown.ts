// Model output is untrusted: an answer may only draw plain formatting and link into the
// library. No images, frames, forms, styles, scripts or embedded components.
export const SAFE_TAGS = [
  'p', 'strong', 'em', 'del', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'code', 'pre', 'hr', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'sup', 'sub', 'span', 'input'
]

export const SAFE_LINK_PREFIXES = ['/read/', '/kiwix/', '/q/', '/search']

export const securityOptions = {
  allowedTags: SAFE_TAGS,
  allowedLinkPrefixes: SAFE_LINK_PREFIXES,
  allowedImagePrefixes: [] as string[]
}

// The reader shows the library's own pages: its pictures may load, and only from the
// library (the /kiwix proxy). Still no frames, forms, styles or scripts.
export const readerSecurity = {
  allowedTags: [...SAFE_TAGS, 'img'],
  allowedLinkPrefixes: SAFE_LINK_PREFIXES,
  allowedImagePrefixes: ['/kiwix/content/']
}

// Notes the household wrote on the House shelf: their own pictures may show, from the House
// shelf only, and links may go anywhere a family member pointed them.
export const houseSecurity = {
  allowedTags: [...SAFE_TAGS, 'img'],
  allowedLinkPrefixes: [...SAFE_LINK_PREFIXES, '/house', 'http://', 'https://', 'mailto:'],
  allowedImagePrefixes: ['/house-files/']
}
