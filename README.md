Parser prototype for the "Yes, FF lenses on GFX" HTML table.

- Entry: `parseHtml(html: string): ParsedLens[]`
- Converts legend colors → coverage semantics, sanitises lens titles, and computes image-circle estimates.

Run tests:

  npm install
  npm test
