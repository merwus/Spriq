// Runtime assets have already been fetched and integrity-checked by the
// trusted host. The worker's CSP has NEVER allowed network access.
async function executePython(payload, ready) {
  const assets = new Map(Object.entries(payload.assets));
  const indexURL = payload.indexURL;
  let bootstrapping = true;
  const exactName = value => {
    const url = typeof value === 'string' ? value : value.url || value.href;
    if (!bootstrapping || !url || !url.startsWith(indexURL)) throw Error('Сеть недоступна в учебной песочнице.');
    const name = url.slice(indexURL.length);
    if (!assets.has(name)) throw Error('Дополнительные пакеты недоступны: ' + name);
    return name;
  };
  self.fetch = async value => {
    const name = exactName(value);
    const mime = name.endsWith('.wasm') ? 'application/wasm' : name.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    return new Response(assets.get(name), { headers: { 'Content-Type': mime } });
  };
  self.importScripts = (...urls) => {
    for (const url of urls) {
      const name = exactName(url);
      if (name !== 'pyodide.js' && name !== 'pyodide.asm.js') throw Error('Неподдерживаемый скрипт среды.');
      const blob = URL.createObjectURL(new Blob([assets.get(name)], { type: 'application/javascript' }));
      try { nativeImportScripts(blob); } finally { URL.revokeObjectURL(blob); }
    }
  };
  self.importScripts(indexURL + 'pyodide.js');
  const py = await self.loadPyodide({ indexURL, lockFileURL: indexURL + 'pyodide-lock.json' });
  bootstrapping = false;
  assets.clear();
  muteNetwork();
  ready();
  try {
    const root = '/tmp/spriq-project';
    py.FS.mkdirTree(root);
    for (const file of payload.files) {
      const full = root + '/' + file.path;
      const dir = full.slice(0, full.lastIndexOf('/'));
      py.FS.mkdirTree(dir);
      py.FS.writeFile(full, file.code, { encoding: 'utf8' });
    }
    py.globals.set('_spriq_root', root);
    py.globals.set('_spriq_entry', root + '/' + payload.entry);
    py.globals.set('_spriq_files_json', nativeJSON(payload.files.map(file => file.path)));
    py.globals.set('_spriq_test_code', payload.testCode || '');
    py.globals.set('_spriq_stdin', payload.input || '');
    const response = await py.runPythonAsync(payload.harness);
    return JSON.parse(nativeString(response));
  } catch (error) {
    return { stdout:'', stderr:errorText(error), exitCode:1, testResults:[] };
  }
}
startTask(executePython);
