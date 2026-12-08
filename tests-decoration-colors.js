(function (C) {
  'use strict';
  function test(name, fn) { C.tests.push({name: 'Decoration colors: ' + name, fn: fn}); }
  function check(ok, message) { if (!ok) throw Error(message); }
  function sample() {
    return C.schema.normalize({garment: {category: 'dress'}, decorations: {focalMotif: 'ribbon_bow', items: [
      {type: 'lace_trim', placements: ['cuffs'], color: {mode: 'custom', id: 'warm_ivory', hex: '#fec'}},
      {type: 'ribbon_bow', placements: ['chest'], quantity: 'single', color: {mode: 'linked', role: 'accent'}}
    ]}});
  }
  function outputs(o, hex) {
    return [C.generator.short(o, hex), C.generator.detailed(o, hex), C.generator.markdown(o, hex),
      JSON.stringify(C.structureLines(o, hex))];
  }

  test('Names and explicit HEX stay with their items in four formats', function () {
    var o = sample();
    o.palette.accent = 'deep_crimson';
    o.palette.hexColors = {accent: '#771122'};
    [false, true].forEach(function (hex) {
      var text = outputs(o, hex);
      text.slice(0, 3).forEach(function (s) {
        check(s.includes('warm ivory' + (hex ? ' (#FFEECC)' : '') + ' lace trim around the cuffs'), s);
        check(s.includes('deep crimson' + (hex ? ' (#771122)' : '') + ' ribbon bow'), s);
        check(/ribbon bows? at the chest/.test(s), s);
        check((s.match(/ribbon bows?/g) || []).length === 1, 'Duplicate focal motif');
      });
      check(!text[2].split('## Decorations')[0].includes('warm ivory'), 'Leaked into palette');
      var rows = C.structureLines(o, hex).filter(function (r) { return /^装飾 [12]$/.test(r.label); });
      check(/生成り.*袖口/.test(rows[0].value) && /深紅.*胸元/.test(rows[1].value), text[3]);
      text.forEach(function (s) { check(s.includes('#FFEECC') === hex && s.includes('#771122') === hex, s); });
    });
  });

  C.data.colorRoles.forEach(function (role) {
    test('Live ' + role.id + ' link and independent custom color', function () {
      var o = sample(), bows = o.decorations.items[1];
      bows.color.role = role.id;
      o.palette[role.id] = 'deep_crimson';
      var before = C.generator.markdown(o, true);
      check(before.includes('a single deep crimson ribbon bow at the chest') && !before.includes('#8B1E2D'), before);
      o.palette[role.id] = 'sky_blue';
      check(C.generator.markdown(o).includes('a single sky blue ribbon bow at the chest'), role.id);
      check(C.generator.markdown(o).includes('warm ivory lace trim around the cuffs'), role.id);
      delete o.palette[role.id];
      o.palette.hexColors = {};
      o.palette.hexColors[role.id] = '#123456';
      check(C.generator.short(o, true).includes('(#123456) ribbon bows at the chest'), role.id);
      delete o.palette.hexColors;
      var absent = C.util.clone(o);
      delete absent.decorations.items[1].color;
      [true, false].forEach(function (hex) {
        check(JSON.stringify(outputs(o, hex)) === JSON.stringify(outputs(absent, hex)), 'Empty link supplied a color');
      });
    });
  });

  test('Repeated types with overlapping phrases survive short output', function () {
    var o = sample(), first = o.decorations.items[0];
    o.decorations.items.push({type: first.type, placements: first.placements.slice()});
    var result = C.generator.short(o).split(', ');
    check(result.includes('lace trim around the cuffs') && result.includes('warm ivory lace trim around the cuffs'), result);
    first.color = {mode: 'custom', hex: '#123456'};
    check(C.generator.markdown(o, true).includes('(#123456) lace trim around the cuffs'), 'HEX only');
    check(!C.generator.markdown(o).includes('custom color'), 'No invented color in name-only output');
  });

  test('JSON migration keeps references, normalizes valid HEX and omits invalid settings', function () {
    var o = sample();
    o.decorations.items.push({type: 'piping', color: {mode: 'linked', role: 'missing'}});
    o.decorations.items[0].color.hex = '＃ａｂｃ';
    var saved = JSON.parse(C.store.exportOutfit(o)).outfit;
    var restored = C.schema.migrate(saved).outfit;
    check(restored.decorations.items[0].color.hex === '#AABBCC', 'Normalize explicit HEX');
    check(JSON.stringify(restored.decorations.items[1].color) === '{"mode":"linked","role":"accent"}', 'Keep role, not resolved color');
    check(!('color' in restored.decorations.items[2]), 'Invalid role');
    check(!o.palette.hexColors, 'Decoration HEX leaked to palette');
  });
})(window.CPW);
