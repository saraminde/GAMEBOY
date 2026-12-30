// melonDS JIT(rebitplay/melonDS, GPL-3.0)를 기존 NDS 화면에 연결
(function () {
  var M, shadow = new Uint8Array(524288 + 2097152), input, last = '', size = 0;
  var SAVE = '/saves/game.sav', KEYS = [7, 6, 5, 4, 2, 3, 0, 8, 1, 9, 10, 11];
  function str(x) { var n = M.lengthBytesUTF8(x) + 1, p = M._malloc(n); M.stringToUTF8(x, p, n); return p; }
  var glc, reader;
  // 코어가 GPU에 그린 화면을 캔버스로 복사 (코어의 GL 상태는 되돌려 놓음)
  function present() {
    var gl = M.recoreWebGL, h = M._recore_hw() >>> 2, U = new Uint32Array(M.HEAPU8.buffer);
    var tex = M.recoreGlTexture(U[h + 6]), w = 256, ht = 384, blo = U[h + 9];
    if (!tex) return;
    var rf = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), df = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), sc = gl.isEnabled(gl.SCISSOR_TEST);
    if (!reader) reader = gl.createFramebuffer();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, reader);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, w, ht, 0, blo ? 0 : ht, w, blo ? ht : 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rf); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, df); if (sc) gl.enable(gl.SCISSOR_TEST);
    Module.gpu = glc;
  }
  function readSave() { try { M._recore_saves_flush(); return M.FS.readFile(SAVE); } catch (e) { return null; } }
  Module = {
    HEAPU8: shadow,
    load: function (rom, sav) {
      if (sav) M.FS.writeFile(SAVE, sav);
      M._recore_option_set(str('melonds_jit'), str('enabled'));
      var gl = null;
      try { if (localStorage.getItem('nds-gpu') === '1') { glc = document.createElement('canvas'); glc.width = 256; glc.height = 384;
        gl = glc.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true }); } } catch (e) {}
      if (gl) M.recoreWebGL = gl;
      M._recore_option_set(str('melonds_opengl_renderer'), str(gl ? 'enabled' : 'disabled'));
      if (gl) M._recore_option_set(str('melonds_opengl_better_polygons'), str('enabled')); // 3D 이음새의 점/선 줄이기 시도
      if (gl) M._recore_hw_attach(); // 게임을 불러오기 전에 GPU를 알려 줘야 함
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
      if (U[f + 7]) { present(); return; } // GPU가 그린 화면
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
