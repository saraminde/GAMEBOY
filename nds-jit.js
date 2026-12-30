// melonDS JIT(rebitplay/melonDS, GPL-3.0)를 기존 NDS 화면에 연결
(function () {
  var M, shadow = new Uint8Array(524288 + 2097152), input, last = '', size = 0;
  var SAVE = '/saves/game.sav', KEYS = [7, 6, 5, 4, 2, 3, 0, 8, 1, 9, 10, 11];
  function str(x) { var n = M.lengthBytesUTF8(x) + 1, p = M._malloc(n); M.stringToUTF8(x, p, n); return p; }
  function readSave() { try { M._recore_saves_flush(); return M.FS.readFile(SAVE); } catch (e) { return null; } }
  Module = {
    HEAPU8: shadow,
    load: function (rom, sav) {
      if (sav) M.FS.writeFile(SAVE, sav);
      M._recore_option_set(str('melonds_jit'), str('enabled'));
      M._recore_option_set(str('melonds_opengl_renderer'), str('disabled')); // 검은 점을 피하려고 소프트웨어 렌더러
      var p = M._recore_alloc(rom.length); if (!p) return false;
      M.HEAPU8.set(rom, p);
      if (M._recore_load_game(str('/content/game.nds'), p, rom.length) !== 0) return false;
      input = M._recore_input_block();
      return true;
    },
    _setSampleRate: function () {},
    _getSymbol: function (i) { return i === 4 ? 0 : 393216; },
    _runFrame: function (render, keys, touched, x, y) {
      var bits = 0, i; for (i = 0; i < 12; i++) if (keys & (1 << i)) bits |= 1 << KEYS[i];
      var v = new DataView(M.HEAPU8.buffer);
      v.setUint32(input + 4, bits, true);
      v.setInt16(input + 20, Math.min(32767, Math.floor(x / 256 * 65536) - 32768), true);
      v.setInt16(input + 22, Math.min(32767, Math.floor((192 + y) / 384 * 65536) - 32768), true);
      v.setUint16(input + 24, touched ? 1 : 0, true);
      M._recore_run_frame(render ? 7 : 6);
      if (!render) return;
      var f = M._recore_frame() >>> 2, U = new Uint32Array(M.HEAPU8.buffer), from = U[f + 1] >>> 2, row = U[f + 4] >>> 2;
      if (!U[f + 1]) return;
      var out = new Uint32Array(shadow.buffer, 0, 98304);
      for (var Y = 0, k = 0; Y < 384; Y++) for (var X = 0, s = from + Y * row; X < 256; X++, k++) {
        var c = U[s + X]; out[k] = 0xff000000 | (c & 0xff00) | ((c >>> 16) & 0xff) | ((c & 0xff) << 16);
      }
    },
    _fillAudioBuffer: function (max) {
      var n = M._recore_audio_read(max); if (!n) return 0;
      var p = M._recore_audio_buffer(); shadow.set(M.HEAPU8.subarray(p, p + n * 4), 393216); return n;
    },
    _savGetSize: function () { var s = readSave(); size = s ? s.length : 0; if (s) shadow.set(s, 524288); return size; },
    _savGetPointer: function () { return 524288; },
    _savUpdateChangeFlag: function () {
      var s = readSave(); if (!s) return 0;
      var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s[i], 16777619);
      var now = s.length + ':' + h, changed = last && last !== now; last = now; return changed ? 1 : 0;
    }
  };
  createRecoreModule({ locateFile: function () { return 'nds-jit-core.wasm'; }, print: function () {}, printErr: function (t) { console.log(t); } }).then(function (m) {
    M = m;
    ['/content', '/saves', '/system'].forEach(function (d) { try { M.FS.mkdir(d); } catch (e) {} });
    M._recore_init(); wasmReady();
  }).catch(function (e) { console.error(e); document.getElementById('msg').textContent = 'JIT 엔진을 켤 수 없어요'; });
})();
