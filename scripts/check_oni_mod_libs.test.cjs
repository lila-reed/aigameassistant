const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { checkLibraries, requiredLibraries, printLibraryStatus } = require('./check_oni_mod_libs.cjs');

test('读取 MOD 项目中的 DLL 引用，并在缺文件时给出查找和复制指引', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'oni-libs-'));
  try {
    const project = path.join(temporary, 'oni.csproj');
    const library = path.join(temporary, 'lib');
    fs.mkdirSync(library);
    fs.writeFileSync(project, '<Project><Reference Include="A.dll;B.dll" /><Reference Include="C.dll" /></Project>');
    assert.deepEqual(requiredLibraries(project), ['A.dll', 'B.dll', 'C.dll']);

    fs.writeFileSync(path.join(library, 'A.dll'), '');
    const missing = checkLibraries(library, project);
    assert.deepEqual(missing.missing, ['B.dll', 'C.dll']);
    const messages = [];
    assert.equal(printLibraryStatus(missing, { log: text => messages.push(text), warn: text => messages.push(text) }), false);
    assert.ok(messages.some(text => text.includes('Steam')));
    assert.ok(messages.some(text => text.includes('B.dll, C.dll')));
    assert.ok(messages.some(text => text.includes(library)));

    for (const name of ['B.dll', 'C.dll']) fs.writeFileSync(path.join(library, name), '');
    assert.deepEqual(checkLibraries(library, project).missing, []);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});
