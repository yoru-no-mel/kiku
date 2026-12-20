import { build } from 'esbuild'

await build({
  entryPoints: ['server/workers/scanner.mjs'],
  outfile: '.kiku-workers/scanner.cjs',
  bundle: true,
  platform: 'node',
  target: 'node24',
  tsconfigRaw: {},
  format: 'cjs',
})
