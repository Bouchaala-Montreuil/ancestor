/* The standalone smoke gate must fail when either its timer or save is broken.
   The fixtures are temporary copies; the shipped bundle is never modified. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const root = path.resolve(__dirname, '..');
const original = fs.readFileSync(path.join(root, 'dist/ancestor.html'), 'utf8');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ancestor-smoke-gate-'));
let passed = 0, failed = 0;
function check(name, ok, detail){
  if(ok){ passed++; console.log('  PASS  ' + name); }
  else { failed++; console.error('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}
try {
  for(const test of [
    {name:'a broken timer exits nonzero without reporting bundle success', marker:'function logSet(ei,si){',
      expected:/rest timer\s*:\s*false/},
    {name:'a broken save exits nonzero without reporting bundle success', marker:'function finishSession(){',
      expected:/session saved\s*:\s*false/}
  ]){
    const count = original.split(test.marker).length - 1;
    check(test.name + ' has exactly one mutation point', count === 1, String(count));
    if(count !== 1) continue;
    const fixture = path.join(dir, 'broken.html');
    fs.writeFileSync(fixture, original.replace(test.marker, test.marker + 'return;'));
    const run = spawnSync(process.execPath, [path.join(root,'tools/smoke_dist.js')], {
      cwd:root, env:Object.assign({},process.env,{ANCESTOR_SMOKE_HTML:fixture}),
      encoding:'utf8', timeout:30000
    });
    const text = (run.stdout || '') + (run.stderr || '');
    check(test.name, run.status !== null && run.status !== 0 && test.expected.test(text) && !text.includes('BUNDLE OK'),
      `status=${run.status}; ${text.slice(-1000)}`);
  }
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
console.log(`\n${passed} passed, ${failed} failed`);
if(failed) process.exitCode = 1;
