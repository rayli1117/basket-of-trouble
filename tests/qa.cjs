// Run from a Linux checkout. Each suite gets its own process and log.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
process.chdir(path.join(__dirname, '..'));
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
const flags = process.argv.slice(2);
if (flags.some(f => !['--packages','--smoke','--pilot'].includes(f))) throw Error('Expected --smoke, --packages or --pilot');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'basket-qa-'));
const report = {head:git('rev-parse','HEAD'), dirty:!!git('status','--porcelain'),
  node:process.version, platform:process.platform, flags, started:new Date(), results:[]};
console.log(out, report);
const env = {...process.env, PYTHONDONTWRITEBYTECODE:'1'};
for (const key of ['PEER_PORT','SHOTS','PYTHONOPTIMIZE']) delete env[key];

function record(name, status, detail, ms) {
  report.results.push({name, status, detail, ms});
  fs.writeFileSync(path.join(out,'report.json'), JSON.stringify(report,null,2));
  console.log(status, name, detail, ms ?? '');
}
async function run(name, cmd, extra = {}, verify = () => true) {
  const start = Date.now();
  const child = spawn(cmd[0], cmd.slice(1), {env:{...env,...extra}, detached:true, stdio:['ignore','pipe','pipe']});
  let log = '', expired = false;
  const timer = setTimeout(() => {
    expired = true;
    if (child.pid) process.kill(-child.pid, 'SIGKILL');
  }, 180000);
  for (const stream of [child.stdout,child.stderr]) stream.on('data', data => log += data);
  child.on('error', e => log += String(e));
  const [code, signal] = await new Promise(resolve => child.on('close', (...args) => resolve(args)));
  clearTimeout(timer);
  fs.writeFileSync(path.join(out,name+'.log'), log);
  const ok = code === 0 && !expired && verify(log);
  const detail = expired ? 'timeout' : signal || code || 'missing evidence or skipped tests';
  record(name, ok ? 'PASS' : 'FAIL', ok ? 'ok' : detail, Date.now()-start);
  if (!ok) console.error(log.slice(-1000));
  return ok;
}

async function browsers() {
  const host = '127.0.0.1';
  const server = http.createServer((req,res) => {
    const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    if (!/^(index\.html|(?:vendor\/)?[\w.-]+\.js)$/.test(file) || !fs.existsSync(file)) {
      res.writeHead(404).end(); return;
    }
    // Keep optional Google Fonts off the network. Preserve the production HTML.
    res.setHeader('Content-Security-Policy', "style-src 'self' 'unsafe-inline'; font-src 'self'");
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8');
    fs.createReadStream(file).pipe(res);
  });
  server.listen(0,host);
  await once(server,'listening');
  env.GAME_URL = 'http://' + host + ':' + server.address().port + '/';
  const browser = name => ['node','tests/'+name+'.browser.cjs'];
  await run('chromium',['node','-e',`
    const {chromium} = require('playwright');
    chromium.launch({executablePath:process.env.CHROMIUM_PATH}).then(async b => {
      console.log(require('playwright/package.json').version, b.version()); await b.close();
    });`]);
  const names = fs.readdirSync('tests').filter(f => f.endsWith('.browser.cjs')).map(f => f.slice(0,-'.browser.cjs'.length));
  for (const name of new Set(['settings','input','seats','flight-ui','migration','rescue', ...names])) {
    await run(name, browser(name));
  }
  let peer;
  try {
    peer = await new Promise(resolve => require('peer').PeerServer({host,port:0,path:'/basket'},resolve));
  } catch (e) {
    record('PeerServer','FAIL',String(e));
    for (const name of ['migration','rescue','node']) record('rtc-'+name,'BLOCKED','PeerServer unavailable');
    return;
  }
  const port = {PEER_PORT:String(peer.address().port)};
  for (const name of ['migration','rescue']) {
    await run('rtc-'+name, browser(name), port, log => log.includes('ICE data sent'));
  }
  await run('rtc-node',['node','tests/peer.integration.cjs'],port,log => log.includes('Real WebRTC passed'));
  peer.close();
  server.close();
}

async function desktop() {
  await run('desktop-contract',['python3','-B','-m','unittest','discover','-s','desktop','-v'],{},
    log => /Ran [1-9]\d* tests? /.test(log) && !log.includes('skipped='));
  for (const target of ['linux','win32']) {
    const name = 'package-'+target;
    if (!flags.includes('--packages')) {
      record(name,'SKIP','request --packages with cached archives'); continue;
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(),'basket-build-'));
    try {
      for (const file of git('ls-files','-z').split('\0').filter(Boolean)) {
        fs.cpSync(file,path.join(dir,file));
      }
      fs.symlinkSync(path.resolve('desktop/.cache'), path.join(dir,'desktop/.cache'));
      if (!await run(name,['python3','-B',path.join(dir,'desktop/build.py'),target,'--offline'])) continue;
      const root = path.join(dir,'desktop/dist/BasketOfTrouble-'+target+'-x64');
      const files = JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))).files;
      const expected = Object.keys(files).sort();
      const actual = fs.readdirSync(root,{recursive:true,withFileTypes:true})
        .filter(f => f.isFile()).map(f => path.relative(root,path.join(f.parentPath,f.name)))
        .filter(f => f !== 'manifest.json').sort();
      const valid = expected.length && JSON.stringify(actual) === JSON.stringify(expected) &&
        expected.every(f => require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex') === files[f]);
      record(name+'-manifest',valid ? 'PASS' : 'FAIL',expected.length+' files');
    } catch (e) { record(name+'-integrity','FAIL',String(e)); }
    finally { fs.rmSync(dir,{recursive:true,force:true}); }
  }
  record('native-linux','SKIP','desktop/smoke.py requires a Linux desktop');
  record('native-windows','SKIP','requires Windows');
}

async function main() {
  await run('unit',['node','--test','--test-reporter=tap'],{},log =>
    /^# pass [1-9]/m.test(log) && !/^# (skipped|todo) [1-9]/m.test(log));
  const seeds = flags.includes('--smoke') ? '1' : '100';
  for (const bots of [1,2,3]) {
    await run('crew-'+bots,['node','tests/crew-benchmark.cjs',seeds,String(bots),'0'],{},
      log => (log.match(/timeouts: 0\b/g)||[]).length === 3);
  }
  // Older versions ignore the pilot argument. Require explicit output.
  if (flags.includes('--pilot')) {
    for (const level of [1,2,3,4]) {
      await run('pilot-'+level,['node','tests/crew-benchmark.cjs',seeds,'1',String(level),'pilot','1'],
        {}, log => log.includes("policy: 'pilot'") && /timeouts: 0\b/.test(log));
    }
  } else record('pilot','SKIP','--pilot requires extended crew-benchmark');
  await desktop();
  await browsers();
  if (git('rev-parse','HEAD') !== report.head || (!report.dirty && git('status','--porcelain'))) {
    record('checkout','FAIL','changed during test run');
  }
  const failed = report.results.some(r => ['FAIL','BLOCKED'].includes(r.status));
  record('requested',failed ? 'FAIL' : 'PASS','See SKIP rows for untested coverage');
  console.log('Evidence:', out);
  process.exit(failed ? 1 : 0); // PeerServer keeps internal timers alive.
}
main().catch(e => { console.error(e); process.exit(1); });
