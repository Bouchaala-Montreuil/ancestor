/* Rebuild the synchronous gzip inflater used only by the standalone release.
   Run with --check to compare the locked source and complete MIT notice. */
const {buildSync} = require('esbuild');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'js/vendor/fflate-inflate.js');
const license = fs.readFileSync(path.join(root, 'assets/FFLATE-LICENSE.txt'), 'utf8').trim();
if(license.includes('*/')) throw new Error('Licence cannot contain a comment terminator');
const result = buildSync({
  stdin:{contents:"export { gunzipSync } from 'fflate'",resolveDir:root},
  bundle:true,write:false,minify:true,format:'iife',globalName:'ANCESTOR_INFLATE',
  target:'es2020',legalComments:'none',banner:{js:'/*!\n'+license+'\n*/'}
}).outputFiles[0].text;
if(process.argv.includes('--check')){
  if(!fs.existsSync(out) || fs.readFileSync(out,'utf8') !== result){
    console.error('Standalone inflater is stale; run node tools/vendor_fflate.js');
    process.exitCode = 1;
  } else console.log('Standalone inflater matches the locked source and MIT notice.');
} else {
  fs.writeFileSync(out,result);
  console.log('Wrote ' + path.relative(root,out));
}
