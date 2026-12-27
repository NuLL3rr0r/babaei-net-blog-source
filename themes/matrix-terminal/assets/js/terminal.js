(() => {
  const shell = byId('shell'), input = byId('command'), log = byId('log');
  if (!shell.showModal) return;
  const manual = new Map(labels.manual.split(';').map(line => line.split('=')));
  const args = {ls:'[path]', cd:'[path]', cat:'path', open:'path', tree:'[path]',
    find:'pattern', grep:'text', search:'text', echo:'[text]', man:'command',
    theme:options.theme.join('|'), quality:options.quality.join('|')};
  const history = [];
  let cwd = '/', cursor = 0, files;
  function print(text) {
    const row = document.createElement('div');
    row.dir = 'auto';
    row.textContent = text;
    log.append(row);
    log.scrollTop = log.scrollHeight;
  }
  async function mount() {
    if (files) return;
    const data = await catalog();
    files = new Map([
      ['/', {dir:true,url:data.home}], ['/blog',{dir:true,url:data.home}],
      ['/tags',{dir:true,url:data.tags}], ['/README',{text:data.intro,url:data.home}]
    ]);
    for (const f of data.files) {
      const path = '/' + f.path;
      const dir = !f.path.includes('/');
      files.set(path, {...f,dir});
      if (dir) files.set(path+'/README', f);
    }
  }
  function resolve(name) {
    const parts = name.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
    for (const part of name.split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    return '/' + parts.join('/');
  }
  // Literal segments separated by stars, without compiling user input as a regex.
  function matches(value,pattern) {
    const segments = pattern.toLowerCase().split('*');
    let rest = value.toLowerCase();
    if (segments.length === 1) return rest === segments[0];
    const start = segments.shift(), end = segments.pop();
    if (!rest.startsWith(start)) return false;
    rest = rest.slice(start.length);
    for (const part of segments) {
      const at = rest.indexOf(part);
      if (at < 0) return false;
      rest = rest.slice(at + part.length);
    }
    return rest.endsWith(end);
  }
  function children(path, recursive=false) {
    const prefix = path === '/' ? '/' : path+'/';
    return [...files.keys()].filter(p => p !== path && p.startsWith(prefix)
      && (recursive || !p.slice(prefix.length).includes('/'))).sort();
  }
  function list(path,depth=0,tree=false) {
    return children(path).map(p => {
      const dir = files.get(p).dir;
      return '  '.repeat(depth)+p.split('/').pop()+(dir?'/':'')+
        (tree && dir ? '\n'+list(p,depth+1,true) : '');
    }).join('\n');
  }
  function usage(cmd) {
    return manual.has(cmd) ? labels.usage+' '+cmd+' '+(args[cmd]||'')+' — '+manual.get(cmd) : labels.unknown;
  }
  async function execute(line) {
    const tokens = line.match(/"[^"]*"|'[^']*'|[^\s'"]+/g) || [];
    if (tokens.join('').replace(/\s/g,'') !== line.replace(/\s/g,'')) return labels.invalid;
    const [cmd,...values] = tokens.map(s => /^['"]/.test(s) ? s.slice(1,-1) : s);
    const arg = values.join(' ');
    if (!manual.has(cmd)) return labels.unknown;
    switch (cmd) {
      case 'help': return [...manual.keys()].join('  ')+'\n'+usage('man');
      case 'man': return usage(arg || 'man');
      case 'pwd': return cwd;
      case 'date': return new Date().toLocaleString();
      case 'whoami': return labels.visitor+' '+document.body.dataset.author;
      case 'uname': return 'Matrix Terminal · '+labels.simulation;
      case 'echo': return arg;
      case 'history': return history.join('\n');
      case 'clear': log.replaceChildren(); return;
      case 'exit': shell.close(); return;
      case 'theme': case 'quality':
        if (arg && !change(cmd,arg)) return usage(cmd);
        return state[cmd];
      case 'search': case 'grep':
        if (!arg) return usage(cmd);
        const query = cmd === 'grep' ? arg : line.slice(cmd.length).trim().replace(/'([^']*)'/g, '"$1"');
        return (await ranked(query,cmd==='grep')).map(f => '/'+f.path+' — '+f.title).join('\n') || labels.empty;
    }
    await mount();
    const path = resolve(arg || (cmd==='cd'?'/':'.'));
    const file = files.get(path);
    if (cmd==='find') {
      const pattern = arg.includes('*') ? arg : '*'+arg+'*';
      const paths = new Set(children(cwd,true));
      const found = [...paths].filter(p => symbol.test(arg)
        ? containsTerm(fold(p),fold(arg)) || containsTerm(fold(files.get(p).title||''),fold(arg))
        : matches(p,pattern) || matches(files.get(p).title||'',pattern));
      // Preserve path globs; plain queries also find articles by their indexed content.
      if (arg && !arg.includes('*')) {
        for (const hit of await ranked(arg)) {
          const path = '/' + hit.path;
          if (paths.has(path) && !found.includes(path)) found.push(path);
        }
      }
      return found.join('\n') || labels.empty;
    }
    if (cmd==='ls' && path.includes('*'))
      return [...files.keys()].filter(p => matches(p,path)).join('\n') || labels.empty;
    if (!file) return labels.missing+' '+path;
    switch (cmd) {
      case 'ls': case 'tree': return file.dir ? list(path,0,cmd==='tree') : path;
      case 'cd': if (!file.dir) return labels.missing; cwd = path; return cwd;
      case 'cat': return [file.title,file.path?.startsWith('blog/') && file.date,
        file.tags?.join(', '),file.summary || file.text || file.url].filter(Boolean).join('\n');
      case 'open': location.assign(file.url); return;
    }
  }
  byId('launch').hidden = false;
  byId('launch').onclick = () => shell.showModal();
  byId('prompt').onsubmit = async event => {
    event.preventDefault();
    const line = input.value.trim();
    if (!line || input.readOnly) return;
    history.push(line);
    cursor = history.length;
    print('visitor@babaei:'+cwd+'$ '+line);
    input.value = '';
    input.readOnly = true;
    try {
      const result = await execute(line);
      if (result) print(result);
    } catch { print(labels.failed); }
    input.readOnly = false;
    if (shell.open) input.focus();
  };
  input.onkeydown = async event => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      cursor = Math.max(0,Math.min(history.length,cursor+(event.key==='ArrowUp'?-1:1)));
      input.value = history[cursor] || '';
    }
    if (event.key !== 'Tab' || event.shiftKey || !input.value || input.readOnly) return;
    // A second Tab always resumes normal focus traversal.
    if (input.dataset.completed === input.value) {
      delete input.dataset.completed;
      return;
    }
    const line = input.value, split = line.indexOf(' '), value = line.slice(split+1);
    let choices;
    if (split < 0) choices = [...manual.keys()].filter(c => c.startsWith(value));
    else {
      event.preventDefault();
      input.dataset.completed = line;
      try { await mount(); } catch { print(labels.failed); return; }
      const prefix = value.slice(0,value.lastIndexOf('/')+1);
      choices = children(resolve(prefix)).map(p => prefix+p.split('/').pop()+(files.get(p).dir?'/':''))
        .filter(p => p.startsWith(value));
    }
    if (!choices.length || line !== input.value) return;
    event.preventDefault();
    if (choices.length === 1) input.value = line.slice(0,split+1)+choices[0]+(split<0?' ':'');
    else print(choices.join('  '));
    input.dataset.completed = input.value;
  };
})();
