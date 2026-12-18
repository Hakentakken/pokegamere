// Keep the existing standalone handler tests isolated from Vite and live APIs.
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function moduleUrl(file, replacements = []) {
  let source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  for (const [from, to] of replacements) source = source.replace(from, to);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return 'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64');
}
const dataUrl = moduleUrl('src/data/catalogueDescriptions.ts');
export const contentModuleUrl = moduleUrl('src/lib/catalogueContent.ts', [['../data/catalogueDescriptions.js', dataUrl]]);
const imageUrlModuleUrl = moduleUrl('src/lib/imageUrl.ts');
const imageListModuleUrl = moduleUrl('src/lib/imageList.ts', [['"./imageUrl"', `'${imageUrlModuleUrl}'`]]);
const catalogueMediaModuleUrl = moduleUrl('src/lib/catalogueMedia.ts', [['"./imageList"', `'${imageListModuleUrl}'`]]);
const catalogue = JSON.parse(readFileSync(new URL('../../public/data/catalogue.json', import.meta.url), 'utf8'));
const catalogueDataUrl = 'data:text/javascript;base64,' + Buffer.from(`export default ${JSON.stringify(catalogue)};`).toString('base64');
export const catalogueModuleUrl = moduleUrl('server/catalogue.ts', [
  ["import catalogueJson from '../public/data/catalogue.json' assert { type: 'json' };", `import catalogueJson from '${catalogueDataUrl}';`],
  ['../src/lib/catalogueContent.js', contentModuleUrl],
  ['../src/lib/catalogueMedia.js', catalogueMediaModuleUrl],
]);
export const revisionModuleUrl = dataUrl;
