/* Both workshop views edit the same decoration items. Only the open row is UI state. */
(function (C) {
  'use strict';
  var E = C.ui.el, D = C.data;
  function items() { return C.state.outfit.decorations.items; }

  function select(label, value, options, change) {
    var field = E('select', {class: 'cf-select'});
    var group = field;
    options.forEach(function (opt) {
      if (opt.groupJa && group.label !== opt.groupJa) {
        group = E('optgroup', {label: opt.groupJa});
        field.appendChild(group);
      }
      group.appendChild(E('option', {value: opt.id, text: opt.labelJa}));
    });
    field.value = value || '';
    field.onchange = function () { change(field.value); };
    return E('label', {class: 'quick-label'}, [document.createTextNode(label), field]);
  }

  function refreshSummary(summary, item) {
    var color = C.hex.decorationColor(item, C.state.outfit.palette);
    var source = item.color;
    var label = source && source.mode === 'linked'
      ? C.util.labelOf(D.colorRoles, source.role) + 'と連動 · ' : '';
    label += color ? [color.name && color.name.labelJa, color.hex].filter(Boolean).join(' ')
      : source ? '未設定' : '指定なし';
    var chip;
    if (color) {
      chip = E('i', {class: 'hex-chip', 'aria-hidden': 'true'});
      chip.style.backgroundColor = color.hex || color.name.hex;
    }
    var places = (item.placements || []).map(function (p) { return C.util.labelOf(D.decorationPlacements, p); });
    summary.replaceChildren(
      E('strong', {text: C.util.labelOf(D.decorations, item.type, '種類未選択')}),
      E('span', {text: places.join('・') || '位置未設定'}),
      E('span', {class: 'deco-color'}, [chip, document.createTextNode(label)])
    );
  }

  // Palette and garment changes can come from outside this editor.
  function refresh() {
    document.querySelectorAll('[data-decoration-row]').forEach(function (row) {
      var item = items()[Number(row.dataset.decorationRow)];
      if (!item) return;
      refreshSummary(row.querySelector('.deco-description'), item);
      row.querySelectorAll('[data-placement]').forEach(function (button) {
        button.hidden = !C.decorationPlacementAllowed(C.state.outfit, button.dataset.placement);
      });
    });
  }

  function editor(idx, changed, remove) {
    function item() { return items()[idx]; }
    function patch(key, value) {
      if (key === 'color' && !value) delete item().color;
      else item()[key] = value;
      C.state.touch();
      changed();
    }
    var body = E('div', {class: 'deco-fields'});
    body.appendChild(select('種類', item().type, [{id: '', labelJa: '選んでください'}].concat(D.decorations),
      function (id) { patch('type', id || null); }));
    var places = E('div', {class: 'chips', role: 'group', 'aria-label': '位置（複数可）'});
    body.appendChild(E('p', {class: 'field-sub', text: '位置（複数可）'}));
    D.decorationPlacements.forEach(function (p) {
      var button = E('button', {type: 'button', class: 'chip', text: p.labelJa, 'data-placement': p.id});
      function paint() {
        var on = (item().placements || []).includes(p.id);
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('is-selected', on);
        button.hidden = !C.decorationPlacementAllowed(C.state.outfit, p.id);
      }
      button.onclick = function () {
        var current = item().placements || [];
        patch('placements', current.includes(p.id) ? current.filter(function (v) { return v !== p.id; }) : current.concat(p.id));
        paint();
      };
      paint();
      places.appendChild(button);
    });
    body.appendChild(places);

    var controls = E('div');
    function colorFields() {
      var color = item().color || {};
      controls.replaceChildren();
      if (color.mode === 'linked') {
        controls.appendChild(select('連動先', color.role, D.colorRoles, function (role) {
          patch('color', {mode: 'linked', role: role});
        }));
      } else if (color.mode === 'custom') {
        function setCustom(key, value) {
          var next = Object.assign({}, item().color);
          if (value) next[key] = value;
          else delete next[key];
          patch('color', next);
        }
        controls.appendChild(C.palettePicker.swatches({
          key: 'decoration-' + idx, label: '装飾 ' + (idx + 1) + ' の個別色',
          read: function () { return item().color; },
          setName: function (id) { setCustom('id', id); },
          setHex: function (hex) { setCustom('hex', hex); }
        }));
      }
    }
    body.appendChild(select('色', item().color && item().color.mode, [
      {id: '', labelJa: '指定なし（従来どおり）'},
      {id: 'linked', labelJa: '衣装の配色と連動'},
      {id: 'custom', labelJa: '個別色'}
    ], function (mode) {
      var color = mode ? {mode: mode} : null;
      if (mode === 'linked') color.role = 'primary';
      patch('color', color);
      colorFields();
    }));
    body.appendChild(controls);
    colorFields();
    var details = E('div', {class: 'deco-attributes'});
    [['role', '役割', D.decorationRoles], ['size', '大きさ', D.decorationSizes],
      ['quantity', '数量', D.decorationQuantities]].forEach(function (attr) {
      details.appendChild(select(attr[1], item()[attr[0]], attr[2], function (id) { patch(attr[0], id); }));
    });
    body.appendChild(details);
    body.appendChild(E('button', {type: 'button', class: 'btn btn--sm btn--danger', text: 'この装飾を外す', onclick: remove}));
    return body;
  }

  function list(changed) {
    changed = changed || function () {};
    var host = E('div', {class: 'decoration-list'});
    var add = E('button', {type: 'button', class: 'btn', text: '＋ 装飾を足す', onclick: function () {
      C.state.set('decorations.items', items().concat([{type: null, placements: [], role: 'support', size: 'medium', quantity: 'few'}]));
      draw(items().length - 1);
      changed();
      host.querySelector('.deco-fields select').focus();
    }});
    function draw(openIndex) {
      host.replaceChildren();
      items().forEach(function (item, idx) {
        var row = E('details', {class: 'deco-item', 'data-decoration-row': idx, open: idx === openIndex});
        var description = E('span', {class: 'deco-description'});
        var summary = E('summary', {class: 'deco-summary'}, [description, E('span', {class: 'deco-action', text: '編集'})]);
        row.appendChild(summary);
        refreshSummary(description, item);
        function edit() {
          if (row.open && !row.querySelector('.deco-fields')) row.appendChild(editor(idx, changed, function () {
            C.state.set('decorations.items', items().filter(function (_, i) { return i !== idx; }));
            draw();
            changed();
            (host.querySelector('[data-decoration-row="' + Math.min(idx, items().length - 1) + '"] summary') || add).focus();
          }));
        }
        row.addEventListener('toggle', edit);
        edit();
        host.appendChild(row);
      });
      host.appendChild(add);
    }
    draw();
    return host;
  }

  C.decorationEditor = {list: list, refresh: refresh};
})(window.CPW);
