/* HSV controls and visualViewport handling adapted from the appearance workshop. */
(function (root, C) {
  'use strict';
  var H = C.hex,
    E = C.ui.el, D = C.data;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var pick = {},
    commit;
  var dialog = $('hex-dialog');

  function roleSource(role, label) {
    return {
      key: role, label: label || C.util.labelOf(D.colorRoles, role),
      read: function () {
        var p = C.state.outfit.palette;
        return { id: p[role], hex: p.hexColors && p.hexColors[role] };
      },
      setName: function (id) { C.state.set('palette.' + role, id); },
      setHex: function (value) {
        var colors = Object.assign({}, C.state.outfit.palette.hexColors);
        if (value) colors[role] = value;
        else delete colors[role];
        C.state.set('palette.hexColors', colors);
      }
    };
  }

  function hexControl(source, redraw) {
    var value = source.read();
    var name = C.util.byId(D.colors, value.id);
    var hex = value.hex;
    var button = E('button', {
      type: 'button',
      class: 'btn hex-open',
      'data-hex-open': source.key,
      onclick: function () {
        openPicker(source.label, name, hex, function (value) {
          source.setHex(value);
          redraw();
          document.querySelector('[data-hex-open="' + source.key + '"]').focus({ preventScroll: true });
        });
      }
    });
    if (hex) {
      var swatch = E('i', { class: 'hex-chip', 'aria-hidden': 'true' });
      swatch.style.background = hex;
      button.appendChild(swatch);
    }
    button.appendChild(document.createTextNode('自由に色を調整' + (hex ? ' · ' + hex : '')));
    return E('div', { class: 'hex-control' }, [
      button,
      name && H.mismatch(hex, name.hex)
        ? E('p', { class: 'field-note', text: '設定したHEXは色名の見本と大きく異なります。' })
        : null
    ]);
  }
  // A swatch-based quick picker; the selected value stays in the existing outfit schema.
  function swatchPicker(source) {
    var role = source.key, label = source.label;
    var holder = E('div', {class: 'quick-color', 'data-color-picker': role});
    var details = E('details', {class: 'quick-color-picker'});
    var summary = E('summary', {class: 'quick-color-summary'});
    var panel = E('div', {class: 'quick-color-panel'});
    var query = E('input', {type: 'search', class: 'quick-color-search',
      placeholder: '色名・英語名・HEXで検索', 'aria-label': label + 'の色を検索'});
    var family = E('select', {class: 'cf-select', 'aria-label': label + 'の色系統'});
    family.appendChild(E('option', {value: 'popular', text: 'よく使う色'}));
    family.appendChild(E('option', {value: 'all', text: 'すべての色'}));
    D.colorFamilies.forEach(function (f) {
      family.appendChild(E('option', {value: f.id, text: f.labelJa}));
    });
    var grid = E('div', {class: 'quick-color-grid', role: 'group', 'aria-label': label + 'の候補'});
    var popular = ['pure_white','warm_ivory','jet_black','charcoal_gray',
      'deep_crimson','rose_red','blush_pink','antique_gold',
      'forest_green','sage_green','teal','sky_blue','deep_navy',
      'royal_purple','dusty_lavender','warm_brown','sand_beige','polished_silver'];
    function current() { return C.util.byId(D.colors, source.read().id); }
    function updateSummary() {
      var color = current();
      custom.replaceChildren(hexControl(source, updateSummary));
      var dot = E('i', {class: 'quick-color-dot', 'aria-hidden': 'true'});
      if (color) {
        dot.style.backgroundColor = color.hex;
        dot.style.backgroundImage = 'none'; // Do not mask a selected swatch with the unset checkerboard.
      }
      summary.replaceChildren(dot, E('span', {text: color ? '色見本から選ぶ · ' + color.labelJa + ' (' + color.hex + ')' : '色見本から選ぶ'}));
    }
    function redraw() {
      var search = query.value.trim().toLowerCase(), active = current();
      grid.replaceChildren();
      var matches = D.colors.filter(function (c) {
        if (search) return [c.labelJa, c.promptEn, c.hex].some(function (v) {
          return String(v || '').toLowerCase().includes(search);
        });
        if (family.value === 'all') return true;
        if (family.value === 'popular') return popular.indexOf(c.id) >= 0 || !!active && active.id === c.id;
        return c.family === family.value;
      });
      if (!matches.length) grid.appendChild(E('p', {class: 'p p--note', text: '該当する色がありません'}));
      matches.forEach(function (c) {
        var tile = E('i', {class: 'quick-color-tile', 'aria-hidden': 'true'});
        tile.style.backgroundColor = c.hex;
        var on = !!active && active.id === c.id;
        var b = E('button', {type: 'button', class: 'quick-color-option' + (on ? ' is-selected' : ''),
          'data-color-option': role + ':' + c.id,
          'aria-label': c.labelJa + ' (' + c.hex + ')', 'aria-pressed': String(on)},
          [tile, E('span', {text: c.labelJa})]);
        b.addEventListener('click', function () {
          source.setName(c.id);
          updateSummary();
          details.open = false;
          summary.focus({preventScroll: true});
        });
        grid.appendChild(b);
      });
    }
    query.addEventListener('input', redraw);
    family.addEventListener('change', redraw);
    var clear = E('button', {type: 'button', class: 'btn btn--sm', text: '色見本の選択を解除'});
    clear.addEventListener('click', function () {
      source.setName(null);
      updateSummary();
      details.open = false;
      summary.focus({preventScroll: true});
    });
    details.addEventListener('toggle', function () { if (details.open) redraw(); });
    panel.appendChild(query);
    panel.appendChild(family);
    panel.appendChild(grid);
    panel.appendChild(clear);
    details.appendChild(summary);
    details.appendChild(panel);
    holder.appendChild(E('span', {class: 'quick-color-title', text: label}));
    holder.appendChild(details);
    var custom = E('div');
    holder.appendChild(custom);
    updateSummary();
    return holder;
  }

  function pickHex() {
    return H.fromHsv(pick);
  }
  function paint(source) {
    var hex = pickHex(),
      hue = 'hsl(' + Math.round(pick.h) + ',100%,50%)',
      thumb = $('hex-sv-thumb');
    $('hex-sv').style.background =
      'linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,' + hue + ')';
    thumb.style.left = 'calc(14px + (100% - 28px) * ' + pick.s + ')';
    thumb.style.top = 'calc(14px + (100% - 28px) * ' + (1 - pick.v) + ')';
    thumb.style.background = hex;
    $('hex-h').value = Math.round(pick.h);
    $('hex-s').value = Math.round(pick.s * 100);
    $('hex-v').value = Math.round(pick.v * 100);
    $('hex-h-val').textContent = Math.round(pick.h) + '°';
    $('hex-s-val').textContent = Math.round(pick.s * 100) + '%';
    $('hex-v-val').textContent = Math.round(pick.v * 100) + '%';
    $('hex-s').style.setProperty(
      '--track',
      'linear-gradient(to right,' +
        H.fromHsv({ h: pick.h, s: 0, v: pick.v }) +
        ',' +
        H.fromHsv({ h: pick.h, s: 1, v: pick.v }) +
        ')'
    );
    $('hex-v').style.setProperty(
      '--track',
      'linear-gradient(to right,#000,' + H.fromHsv({ h: pick.h, s: pick.s, v: 1 }) + ')'
    );
    if (source !== 'input') {
      $('hex-dialog-input').value = hex;
      dialogError(false);
    }
    $('hex-native').value = hex.toLowerCase();
    $('hex-preview-swatch').style.background = hex;
    $('hex-preview-code').textContent = hex;
  }
  // 入力途中や無彩色でつまみが飛ばないよう、色相・彩度は必要なときだけ更新する。
  function loadHex(hex, source) {
    var c = H.toHsv(hex);
    if (!c) return;
    if (c.s > 0 && c.v > 0) pick.h = c.h;
    if (c.v > 0) pick.s = c.s;
    pick.v = c.v;
    paint(source);
  }
  function dialogError(on) {
    var el = $('hex-dialog-message');
    el.hidden = !on;
    el.textContent = on ? '#RRGGBB（例：#C8CCD6）の形で入力してください。' : '';
    $('hex-dialog-input').setAttribute('aria-invalid', String(on));
  }

  function openPicker(label, color, hex, onCommit) {
    var reference = color && color.hex;
    commit = onCommit;
    pick = { h: 0, s: 0, v: 0.5 };
    $('hex-dialog-title').textContent = label + 'の色を調整';
    $('hex-preview-name').textContent = color ? '色名：' + color.labelJa : '色名：未指定';
    $('hex-reference').hidden = !reference;
    $('hex-reference').onclick = function () {
      loadHex(reference);
    };
    $('hex-reference-swatch').style.background = reference || 'transparent';
    $('hex-unset').hidden = !hex;
    loadHex(hex || reference || '#808080');
    dialog.showModal();
    $('hex-dialog-body').scrollTop = 0;
    document.body.classList.add('hex-modal-open');
    watchViewport(true);
    fitPicker();
  }
  // iPhone Safari では vh／dvh がツールバーやキーボードを差し引いた「見えている範囲」と一致しないことがある。
  // 開いている間は visualViewport（実際に見えている範囲）に合わせて、ダイアログの高さと位置を決める。
  // 中身（.hex-dialog-body）だけがスクロールし、ヘッダーと下部ボタンは常にこの範囲内に残る。
  var PAD = 10,
    fitting = false;
  function fitPicker() {
    var dlg = $('hex-dialog');
    if (!dlg.open) return;
    var vv = root.visualViewport,
      h = vv ? vv.height : root.innerHeight,
      top = vv ? vv.offsetTop : 0;
    dlg.style.setProperty('--hex-vv-h', Math.max(0, Math.floor(h - PAD * 2)) + 'px');
    dlg.classList.add('vv-fit');
    dlg.style.setProperty('--hex-vv-top', top + 'px');
    dlg.style.setProperty('--hex-vv-center', h / 2 + 'px');
    // キーボード表示中は、入力中の欄がスクロール領域内で見えるようにする（ページ全体は動かさない）。
    var el = document.activeElement,
      body = $('hex-dialog-body');
    if (el && body.contains(el) && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.type !== 'range') {
      var r = el.getBoundingClientRect(),
        b = body.getBoundingClientRect();
      if (r.bottom > b.bottom - 4) body.scrollTop += r.bottom - b.bottom + 12;
      else if (r.top < b.top + 4) body.scrollTop -= b.top - r.top + 12;
    }
  }
  function scheduleFit() {
    if (fitting) return;
    fitting = true;
    root.requestAnimationFrame(function () {
      fitting = false;
      fitPicker();
    });
  }
  function watchViewport(on) {
    var vv = root.visualViewport,
      m = on ? 'addEventListener' : 'removeEventListener';
    if (vv) {
      vv[m]('resize', scheduleFit);
      vv[m]('scroll', scheduleFit);
    }
    root[m]('resize', scheduleFit);
    root[m]('orientationchange', scheduleFit);
  }
  function initArea() {
    var area = $('hex-sv');
    function at(e) {
      var r = area.getBoundingClientRect(),
        w = r.width - 28,
        h = r.height - 28;
      pick.s = Math.min(1, Math.max(0, w > 0 ? (e.clientX - r.left - 14) / w : 0));
      pick.v = 1 - Math.min(1, Math.max(0, h > 0 ? (e.clientY - r.top - 14) / h : 0));
      paint();
    }
    area.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      pick.dragging = true;
      try {
        area.setPointerCapture(e.pointerId);
      } catch (err) {}
      area.focus({ preventScroll: true });
      at(e);
    });
    area.addEventListener('pointermove', function (e) {
      if (pick.dragging) at(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) {
      area.addEventListener(n, function () {
        pick.dragging = false;
      });
    });
    area.addEventListener('keydown', function (e) {
      var d = {
        ArrowLeft: [-0.02, 0],
        ArrowRight: [0.02, 0],
        ArrowUp: [0, 0.02],
        ArrowDown: [0, -0.02]
      }[e.key];
      if (!d) return;
      e.preventDefault();
      pick.s = Math.min(1, Math.max(0, pick.s + d[0]));
      pick.v = Math.min(1, Math.max(0, pick.v + d[1]));
      paint();
    });
  }

  initArea();
  ['h', 's', 'v'].forEach(function (axis) {
    var slider = $('hex-' + axis);
    slider.oninput = function () {
      pick[axis] = Number(slider.value) / (axis === 'h' ? 1 : 100);
      paint();
    };
  });
  var input = $('hex-dialog-input');
  input.oninput = function () {
    var hex = H.normalize(input.value);
    dialogError(false);
    if (hex) loadHex(hex, 'input');
  };
  input.onkeydown = function (event) {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      var hex = H.normalize(input.value);
      if (hex) {
        loadHex(hex);
        input.blur();
      } else dialogError(true);
    }
  };
  input.onfocus = scheduleFit;
  $('hex-native').oninput = function () {
    loadHex(this.value);
  };
  dialog.querySelector('[data-hex-cancel]').onclick = function () {
    dialog.close();
  };
  $('hex-unset').onclick = function () {
    dialog.close();
    commit(null);
  };
  $('hex-apply').onclick = function () {
    var hex = H.normalize(input.value);
    if (!hex) {
      dialogError(true);
      input.focus();
      return;
    }
    dialog.close();
    commit(hex);
  };
  dialog.addEventListener('close', function () {
    document.body.classList.remove('hex-modal-open');
    watchViewport(false);
  });
  C.palettePicker = {
    roleSource: roleSource,
    swatches: swatchPicker,
    control: function (role, redraw) { return hexControl(roleSource(role), redraw); }
  };
})(window, window.CPW);
