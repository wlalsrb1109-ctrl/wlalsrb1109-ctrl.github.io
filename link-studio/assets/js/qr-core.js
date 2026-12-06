/*!
 * qr-core.js — a QR Code encoder written for this page, in plain JavaScript.
 *
 * Byte mode only (ISO/IEC 18004 model 2), versions 1–40, error correction
 * levels L/M/Q/H, with the eight data masks scored by the standard penalty
 * rules. No network, no library: the whole encoder is these functions, which is
 * why the tests can compare its matrices against an independent implementation
 * module for module.
 *
 * Everything here is pure: a string goes in, a matrix of 0/1 comes out.
 */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- *
   * Specification tables
   * ---------------------------------------------------------------- */

  /* RS blocks, by version then error-correction level (L, M, Q, H).
     Each level is a list of groups: [block count, codewords per block,
     data codewords per block]. Generated from the ISO/IEC 18004 table and
     checked block by block against an independent encoder in tools/. */
  var RS_BLOCKS = [
    /*  1 */ [[[1, 26, 19]], [[1, 26, 16]], [[1, 26, 13]], [[1, 26, 9]]],
    /*  2 */ [[[1, 44, 34]], [[1, 44, 28]], [[1, 44, 22]], [[1, 44, 16]]],
    /*  3 */ [[[1, 70, 55]], [[1, 70, 44]], [[2, 35, 17]], [[2, 35, 13]]],
    /*  4 */ [[[1, 100, 80]], [[2, 50, 32]], [[2, 50, 24]], [[4, 25, 9]]],
    /*  5 */ [[[1, 134, 108]], [[2, 67, 43]], [[2, 33, 15], [2, 34, 16]], [[2, 33, 11], [2, 34, 12]]],
    /*  6 */ [[[2, 86, 68]], [[4, 43, 27]], [[4, 43, 19]], [[4, 43, 15]]],
    /*  7 */ [[[2, 98, 78]], [[4, 49, 31]], [[2, 32, 14], [4, 33, 15]], [[4, 39, 13], [1, 40, 14]]],
    /*  8 */ [[[2, 121, 97]], [[2, 60, 38], [2, 61, 39]], [[4, 40, 18], [2, 41, 19]], [[4, 40, 14], [2, 41, 15]]],
    /*  9 */ [[[2, 146, 116]], [[3, 58, 36], [2, 59, 37]], [[4, 36, 16], [4, 37, 17]], [[4, 36, 12], [4, 37, 13]]],
    /* 10 */ [[[2, 86, 68], [2, 87, 69]], [[4, 69, 43], [1, 70, 44]], [[6, 43, 19], [2, 44, 20]], [[6, 43, 15], [2, 44, 16]]],
    /* 11 */ [[[4, 101, 81]], [[1, 80, 50], [4, 81, 51]], [[4, 50, 22], [4, 51, 23]], [[3, 36, 12], [8, 37, 13]]],
    /* 12 */ [[[2, 116, 92], [2, 117, 93]], [[6, 58, 36], [2, 59, 37]], [[4, 46, 20], [6, 47, 21]], [[7, 42, 14], [4, 43, 15]]],
    /* 13 */ [[[4, 133, 107]], [[8, 59, 37], [1, 60, 38]], [[8, 44, 20], [4, 45, 21]], [[12, 33, 11], [4, 34, 12]]],
    /* 14 */ [[[3, 145, 115], [1, 146, 116]], [[4, 64, 40], [5, 65, 41]], [[11, 36, 16], [5, 37, 17]], [[11, 36, 12], [5, 37, 13]]],
    /* 15 */ [[[5, 109, 87], [1, 110, 88]], [[5, 65, 41], [5, 66, 42]], [[5, 54, 24], [7, 55, 25]], [[11, 36, 12], [7, 37, 13]]],
    /* 16 */ [[[5, 122, 98], [1, 123, 99]], [[7, 73, 45], [3, 74, 46]], [[15, 43, 19], [2, 44, 20]], [[3, 45, 15], [13, 46, 16]]],
    /* 17 */ [[[1, 135, 107], [5, 136, 108]], [[10, 74, 46], [1, 75, 47]], [[1, 50, 22], [15, 51, 23]], [[2, 42, 14], [17, 43, 15]]],
    /* 18 */ [[[5, 150, 120], [1, 151, 121]], [[9, 69, 43], [4, 70, 44]], [[17, 50, 22], [1, 51, 23]], [[2, 42, 14], [19, 43, 15]]],
    /* 19 */ [[[3, 141, 113], [4, 142, 114]], [[3, 70, 44], [11, 71, 45]], [[17, 47, 21], [4, 48, 22]], [[9, 39, 13], [16, 40, 14]]],
    /* 20 */ [[[3, 135, 107], [5, 136, 108]], [[3, 67, 41], [13, 68, 42]], [[15, 54, 24], [5, 55, 25]], [[15, 43, 15], [10, 44, 16]]],
    /* 21 */ [[[4, 144, 116], [4, 145, 117]], [[17, 68, 42]], [[17, 50, 22], [6, 51, 23]], [[19, 46, 16], [6, 47, 17]]],
    /* 22 */ [[[2, 139, 111], [7, 140, 112]], [[17, 74, 46]], [[7, 54, 24], [16, 55, 25]], [[34, 37, 13]]],
    /* 23 */ [[[4, 151, 121], [5, 152, 122]], [[4, 75, 47], [14, 76, 48]], [[11, 54, 24], [14, 55, 25]], [[16, 45, 15], [14, 46, 16]]],
    /* 24 */ [[[6, 147, 117], [4, 148, 118]], [[6, 73, 45], [14, 74, 46]], [[11, 54, 24], [16, 55, 25]], [[30, 46, 16], [2, 47, 17]]],
    /* 25 */ [[[8, 132, 106], [4, 133, 107]], [[8, 75, 47], [13, 76, 48]], [[7, 54, 24], [22, 55, 25]], [[22, 45, 15], [13, 46, 16]]],
    /* 26 */ [[[10, 142, 114], [2, 143, 115]], [[19, 74, 46], [4, 75, 47]], [[28, 50, 22], [6, 51, 23]], [[33, 46, 16], [4, 47, 17]]],
    /* 27 */ [[[8, 152, 122], [4, 153, 123]], [[22, 73, 45], [3, 74, 46]], [[8, 53, 23], [26, 54, 24]], [[12, 45, 15], [28, 46, 16]]],
    /* 28 */ [[[3, 147, 117], [10, 148, 118]], [[3, 73, 45], [23, 74, 46]], [[4, 54, 24], [31, 55, 25]], [[11, 45, 15], [31, 46, 16]]],
    /* 29 */ [[[7, 146, 116], [7, 147, 117]], [[21, 73, 45], [7, 74, 46]], [[1, 53, 23], [37, 54, 24]], [[19, 45, 15], [26, 46, 16]]],
    /* 30 */ [[[5, 145, 115], [10, 146, 116]], [[19, 75, 47], [10, 76, 48]], [[15, 54, 24], [25, 55, 25]], [[23, 45, 15], [25, 46, 16]]],
    /* 31 */ [[[13, 145, 115], [3, 146, 116]], [[2, 74, 46], [29, 75, 47]], [[42, 54, 24], [1, 55, 25]], [[23, 45, 15], [28, 46, 16]]],
    /* 32 */ [[[17, 145, 115]], [[10, 74, 46], [23, 75, 47]], [[10, 54, 24], [35, 55, 25]], [[19, 45, 15], [35, 46, 16]]],
    /* 33 */ [[[17, 145, 115], [1, 146, 116]], [[14, 74, 46], [21, 75, 47]], [[29, 54, 24], [19, 55, 25]], [[11, 45, 15], [46, 46, 16]]],
    /* 34 */ [[[13, 145, 115], [6, 146, 116]], [[14, 74, 46], [23, 75, 47]], [[44, 54, 24], [7, 55, 25]], [[59, 46, 16], [1, 47, 17]]],
    /* 35 */ [[[12, 151, 121], [7, 152, 122]], [[12, 75, 47], [26, 76, 48]], [[39, 54, 24], [14, 55, 25]], [[22, 45, 15], [41, 46, 16]]],
    /* 36 */ [[[6, 151, 121], [14, 152, 122]], [[6, 75, 47], [34, 76, 48]], [[46, 54, 24], [10, 55, 25]], [[2, 45, 15], [64, 46, 16]]],
    /* 37 */ [[[17, 152, 122], [4, 153, 123]], [[29, 74, 46], [14, 75, 47]], [[49, 54, 24], [10, 55, 25]], [[24, 45, 15], [46, 46, 16]]],
    /* 38 */ [[[4, 152, 122], [18, 153, 123]], [[13, 74, 46], [32, 75, 47]], [[48, 54, 24], [14, 55, 25]], [[42, 45, 15], [32, 46, 16]]],
    /* 39 */ [[[20, 147, 117], [4, 148, 118]], [[40, 75, 47], [7, 76, 48]], [[43, 54, 24], [22, 55, 25]], [[10, 45, 15], [67, 46, 16]]],
    /* 40 */ [[[19, 148, 118], [6, 149, 119]], [[18, 75, 47], [31, 76, 48]], [[34, 54, 24], [34, 55, 25]], [[20, 45, 15], [61, 46, 16]]]
  ];

  /* Alignment pattern centres per version (the finder corners are implied). */
  var ALIGN = [
    [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42],
    [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62],
    [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78],
    [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];

  var ECC_ORDER = ['L', 'M', 'Q', 'H'];
  var ECC_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  /* ---------------------------------------------------------------- *
   * Galois field arithmetic, for Reed–Solomon
   * ---------------------------------------------------------------- */

  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  /* Generator polynomial for `degree` error-correction codewords,
     as coefficients from the highest power down (leading 1 omitted). */
  function generatorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly.slice(1);
  }

  function rsRemainder(data, degree) {
    var gen = generatorPoly(degree);
    var rem = new Array(degree);
    for (var i = 0; i < degree; i++) rem[i] = 0;
    for (var d = 0; d < data.length; d++) {
      var factor = data[d] ^ rem[0];
      rem.shift();
      rem.push(0);
      if (factor !== 0) {
        for (var j = 0; j < degree; j++) rem[j] ^= gfMul(gen[j], factor);
      }
    }
    return rem;
  }

  /* ---------------------------------------------------------------- *
   * Capacity
   * ---------------------------------------------------------------- */

  function blocksFor(version, ecc) {
    var level = RS_BLOCKS[version - 1][ECC_ORDER.indexOf(ecc)];
    var out = [];
    for (var i = 0; i < level.length; i++) {
      for (var c = 0; c < level[i][0]; c++) {
        out.push({ total: level[i][1], data: level[i][2] });
      }
    }
    return out;
  }

  function dataCodewords(version, ecc) {
    var blocks = blocksFor(version, ecc);
    var sum = 0;
    for (var i = 0; i < blocks.length; i++) sum += blocks[i].data;
    return sum;
  }

  function countBits(version) {
    return version <= 9 ? 8 : 16;
  }

  /* How many UTF-8 bytes of text fit in this version and level. */
  function capacityBytes(version, ecc) {
    var bits = dataCodewords(version, ecc) * 8 - 4 - countBits(version);
    return Math.max(0, Math.floor(bits / 8));
  }

  /* The largest text, in bytes, that any version holds at this level. */
  function maxBytes(ecc) {
    return capacityBytes(40, ecc);
  }

  /* ---------------------------------------------------------------- *
   * Encoding
   * ---------------------------------------------------------------- */

  function utf8Bytes(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
        var low = text.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i++;
        }
      }
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code < 0x10000) {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return out;
  }

  function chooseVersion(byteLength, ecc, wanted) {
    if (wanted && wanted !== 'auto') {
      var v = parseInt(wanted, 10);
      if (!(v >= 1 && v <= 40)) return null;
      return byteLength <= capacityBytes(v, ecc) ? v : null;
    }
    for (var i = 1; i <= 40; i++) {
      if (byteLength <= capacityBytes(i, ecc)) return i;
    }
    return null;
  }

  /* Mode indicator, character count, the bytes, terminator and padding. */
  function dataBitStream(bytes, version, ecc) {
    var bits = [];
    function put(value, length) {
      for (var i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    }
    put(0x4, 4);                                   /* byte mode */
    put(bytes.length, countBits(version));         /* character count */
    for (var i = 0; i < bytes.length; i++) put(bytes[i], 8);

    var capacity = dataCodewords(version, ecc) * 8;
    var terminator = Math.min(4, capacity - bits.length);
    for (var t = 0; t < terminator; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var codewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var k = 0; k < 8; k++) byte = (byte << 1) | bits[b + k];
      codewords.push(byte);
    }
    var pad = [0xec, 0x11];
    var n = 0;
    while (codewords.length < capacity / 8) {
      codewords.push(pad[n % 2]);
      n++;
    }
    return codewords;
  }

  /* Split into blocks, add Reed–Solomon codewords, interleave. */
  function interleave(codewords, version, ecc) {
    var blocks = blocksFor(version, ecc);
    var dataBlocks = [];
    var eccBlocks = [];
    var offset = 0;
    var maxData = 0;
    var maxEcc = 0;

    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      var chunk = codewords.slice(offset, offset + block.data);
      offset += block.data;
      var ecCount = block.total - block.data;
      eccBlocks.push(rsRemainder(chunk, ecCount));
      dataBlocks.push(chunk);
      if (block.data > maxData) maxData = block.data;
      if (ecCount > maxEcc) maxEcc = ecCount;
    }

    var out = [];
    for (var d = 0; d < maxData; d++) {
      for (var b = 0; b < dataBlocks.length; b++) {
        if (d < dataBlocks[b].length) out.push(dataBlocks[b][d]);
      }
    }
    for (var e = 0; e < maxEcc; e++) {
      for (var c = 0; c < eccBlocks.length; c++) {
        if (e < eccBlocks[c].length) out.push(eccBlocks[c][e]);
      }
    }
    return out;
  }

  /* 15 bits: level, mask, BCH check, XOR mask 0x5412. */
  function formatBits(ecc, mask) {
    var data = (ECC_BITS[ecc] << 3) | mask;
    var value = data << 10;
    for (var i = 4; i >= 0; i--) {
      if ((value >>> (i + 10)) & 1) value ^= 0x537 << i;
    }
    return ((data << 10) | value) ^ 0x5412;
  }

  /* 18 bits: version, BCH check. Only used from version 7. */
  function versionBits(version) {
    var value = version << 12;
    for (var i = 5; i >= 0; i--) {
      if ((value >>> (i + 12)) & 1) value ^= 0x1f25 << i;
    }
    return (version << 12) | value;
  }

  function emptyMatrix(size) {
    var m = new Array(size);
    for (var r = 0; r < size; r++) {
      m[r] = new Uint8Array(size);
    }
    return m;
  }

  function newMatrix(size) {
    var modules = emptyMatrix(size);
    var reserved = emptyMatrix(size);
    return { modules: modules, reserved: reserved };
  }

  function setDark(board, row, col) {
    board.modules[row][col] = 1;
    board.reserved[row][col] = 1;
  }

  function setLight(board, row, col) {
    board.modules[row][col] = 0;
    board.reserved[row][col] = 1;
  }

  function drawFinder(board, row, col) {
    for (var r = -1; r <= 7; r++) {
      for (var c = -1; c <= 7; c++) {
        var rr = row + r;
        var cc = col + c;
        if (rr < 0 || cc < 0 || rr >= board.modules.length || cc >= board.modules.length) continue;
        var inRing = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6));
        var inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (inRing || inCore) setDark(board, rr, cc);
        else setLight(board, rr, cc);
      }
    }
  }

  function drawAlignment(board, row, col) {
    for (var r = -2; r <= 2; r++) {
      for (var c = -2; c <= 2; c++) {
        var edge = Math.max(Math.abs(r), Math.abs(c));
        if (edge === 2 || edge === 0) setDark(board, row + r, col + c);
        else setLight(board, row + r, col + c);
      }
    }
  }

  function drawFunctionPatterns(version) {
    var size = version * 4 + 17;
    var board = newMatrix(size);

    drawFinder(board, 0, 0);
    drawFinder(board, 0, size - 7);
    drawFinder(board, size - 7, 0);

    /* timing patterns */
    for (var i = 8; i < size - 8; i++) {
      if (i % 2 === 0) {
        setDark(board, 6, i);
        setDark(board, i, 6);
      } else {
        setLight(board, 6, i);
        setLight(board, i, 6);
      }
    }

    /* alignment patterns, skipping the three finder corners */
    var centres = ALIGN[version - 1];
    for (var a = 0; a < centres.length; a++) {
      for (var b = 0; b < centres.length; b++) {
        var corner = (a === 0 && b === 0) ||
          (a === 0 && b === centres.length - 1) ||
          (a === centres.length - 1 && b === 0);
        if (corner) continue;
        drawAlignment(board, centres[a], centres[b]);
      }
    }

    /* reserve the format information, both copies, and the dark module */
    for (var c = 0; c <= 8; c++) {
      if (c !== 6) {
        board.reserved[8][c] = 1;
        board.reserved[c][8] = 1;
      }
    }
    for (var d = 0; d < 8; d++) {
      board.reserved[8][size - 1 - d] = 1;
      board.reserved[size - 1 - d][8] = 1;
    }
    board.reserved[size - 8][8] = 1;

    /* version information, from version 7 */
    if (version >= 7) {
      for (var v = 0; v < 18; v++) {
        var vr = Math.floor(v / 3);
        var vc = v % 3;
        board.reserved[vr][size - 11 + vc] = 1;
        board.reserved[size - 11 + vc][vr] = 1;
      }
    }
    return board;
  }

  function maskBit(pattern, row, col) {
    switch (pattern) {
      case 0: return (row + col) % 2 === 0;
      case 1: return row % 2 === 0;
      case 2: return col % 3 === 0;
      case 3: return (row + col) % 3 === 0;
      case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
      case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
      case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
      case 7: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function placeData(board, codewords, mask) {
    var size = board.modules.length;
    var modules = board.modules;
    var reserved = board.reserved;
    var bitIndex = 0;
    var byteIndex = 0;
    var upward = true;

    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < size; step++) {
        var row = upward ? size - 1 - step : step;
        for (var c = 0; c < 2; c++) {
          var cc = col - c;
          if (reserved[row][cc]) continue;
          var dark = 0;
          if (byteIndex < codewords.length) {
            dark = (codewords[byteIndex] >>> (7 - bitIndex)) & 1;
          }
          if (maskBit(mask, row, cc)) dark ^= 1;
          modules[row][cc] = dark;
          bitIndex++;
          if (bitIndex === 8) {
            bitIndex = 0;
            byteIndex++;
          }
        }
      }
      upward = !upward;
    }
  }

  function writeFormat(board, ecc, mask) {
    var size = board.modules.length;
    var bits = formatBits(ecc, mask);
    for (var i = 0; i < 15; i++) {
      var bit = (bits >>> i) & 1;
      /* vertical strip, top left then bottom left */
      if (i < 6) board.modules[i][8] = bit;
      else if (i < 8) board.modules[i + 1][8] = bit;
      else board.modules[size - 15 + i][8] = bit;
      /* horizontal strip, top right then top left */
      if (i < 8) board.modules[8][size - 1 - i] = bit;
      else if (i === 8) board.modules[8][7] = bit;
      else board.modules[8][14 - i] = bit;
    }
    board.modules[size - 8][8] = 1;
  }

  function writeVersion(board, version) {
    if (version < 7) return;
    var size = board.modules.length;
    var bits = versionBits(version);
    for (var i = 0; i < 18; i++) {
      var bit = (bits >>> i) & 1;
      var r = Math.floor(i / 3);
      var c = i % 3;
      board.modules[r][size - 11 + c] = bit;
      board.modules[size - 11 + c][r] = bit;
    }
  }

  /* ---------------------------------------------------------------- *
   * Mask scoring (ISO/IEC 18004 §8.8.2)
   * ---------------------------------------------------------------- */

  function penalty(matrix) {
    var size = matrix.length;
    var score = 0;
    var r, c, run, dark;

    /* Rule 1: runs of five or more of the same colour. */
    for (r = 0; r < size; r++) {
      run = 1;
      for (c = 1; c < size; c++) {
        if (matrix[r][c] === matrix[r][c - 1]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (c = 0; c < size; c++) {
      run = 1;
      for (r = 1; r < size; r++) {
        if (matrix[r][c] === matrix[r - 1][c]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }

    /* Rule 2: 2×2 blocks of one colour. */
    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = matrix[r][c];
        if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
          score += 3;
        }
      }
    }

    /* Rule 3: finder-like 1:1:3:1:1 with four light modules on one side. */
    var patternA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    var patternB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function matches(get, start, pattern) {
      for (var k = 0; k < 11; k++) {
        if (get(start + k) !== pattern[k]) return false;
      }
      return true;
    }
    for (r = 0; r < size; r++) {
      for (c = 0; c <= size - 11; c++) {
        var getRow = (function (row) {
          return function (i) { return matrix[row][i]; };
        })(r);
        if (matches(getRow, c, patternA) || matches(getRow, c, patternB)) score += 40;
      }
    }
    for (c = 0; c < size; c++) {
      for (r = 0; r <= size - 11; r++) {
        var getCol = (function (col) {
          return function (i) { return matrix[i][col]; };
        })(c);
        if (matches(getCol, r, patternA) || matches(getCol, r, patternB)) score += 40;
      }
    }

    /* Rule 4: deviation from half dark. */
    dark = 0;
    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) dark += matrix[r][c];
    }
    var percent = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;

    return score;
  }

  /* Build one complete symbol for a given mask, so it can be scored. */
  function build(version, ecc, codewords, mask) {
    var board = drawFunctionPatterns(version);
    placeData(board, codewords, mask);
    writeFormat(board, ecc, mask);
    writeVersion(board, version);
    return board.modules;
  }

  /* ---------------------------------------------------------------- *
   * Public encoder
   * ---------------------------------------------------------------- */

  function encode(text, options) {
    var opts = options || {};
    var ecc = String(opts.ecc || 'M').toUpperCase();
    if (ECC_ORDER.indexOf(ecc) === -1) ecc = 'M';

    if (text == null || text === '') {
      return { ok: false, code: 'empty', message: 'There is nothing to encode yet.' };
    }

    var bytes = utf8Bytes(String(text));
    var version = chooseVersion(bytes.length, ecc, opts.version);
    if (!version) {
      var wanted = opts.version && opts.version !== 'auto' ? parseInt(opts.version, 10) : null;
      return {
        ok: false,
        code: wanted ? 'too-long-for-version' : 'too-long',
        message: wanted
          ? 'Version ' + wanted + ' holds ' + capacityBytes(wanted, ecc) + ' bytes at level ' + ecc + ', and this is ' + bytes.length + '.'
          : 'Level ' + ecc + ' holds at most ' + maxBytes(ecc) + ' bytes, and this is ' + bytes.length + '.',
        bytes: bytes.length,
        capacity: wanted ? capacityBytes(wanted, ecc) : maxBytes(ecc),
        maxBytes: maxBytes(ecc)
      };
    }

    var codewords = interleave(dataBitStream(bytes, version, ecc), version, ecc);
    var wantedMask = opts.mask != null && opts.mask !== 'auto' ? parseInt(opts.mask, 10) : null;
    var mask;
    var modules;

    if (wantedMask != null && wantedMask >= 0 && wantedMask <= 7) {
      mask = wantedMask;
      modules = build(version, ecc, codewords, mask);
    } else {
      var best = null;
      for (var m = 0; m < 8; m++) {
        var candidate = build(version, ecc, codewords, m);
        var s = penalty(candidate);
        if (!best || s < best.score) best = { mask: m, score: s, modules: candidate };
      }
      mask = best.mask;
      modules = best.modules;
      var eight = [];
      for (var k = 0; k < 8; k++) eight.push(penalty(build(version, ecc, codewords, k)));
      var withScore = { mask: mask, score: best.score, scores: eight };
      return finish(modules, version, ecc, mask, bytes, codewords, withScore);
    }

    return finish(modules, version, ecc, mask, bytes, codewords, {
      mask: mask, score: penalty(modules), scores: null
    });
  }

  function finish(modules, version, ecc, mask, bytes, codewords, extra) {
    return {
      ok: true,
      version: version,
      ecc: ecc,
      mask: mask,
      size: modules.length,
      modules: modules,
      bytes: bytes.length,
      capacity: capacityBytes(version, ecc),
      codewords: codewords.length,
      penalty: extra.score,
      maskScores: extra.scores
    };
  }

  /* ---------------------------------------------------------------- *
   * Drawing as SVG
   * ---------------------------------------------------------------- */

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function pathFor(modules) {
    var size = modules.length;
    var parts = [];
    for (var r = 0; r < size; r++) {
      var c = 0;
      while (c < size) {
        if (!modules[r][c]) { c++; continue; }
        var start = c;
        while (c < size && modules[r][c]) c++;
        var width = c - start;
        parts.push('M' + start + ' ' + r + 'h' + width + 'v1h-' + width + 'z');
      }
    }
    return parts.join('');
  }

  /**
   * An SVG for the matrix. `size` is the printed width in millimetres when
   * `unit` is 'mm'; otherwise it is the pixel width and the viewBox keeps the
   * modules square.
   */
  function toSvg(modules, options) {
    var opts = options || {};
    var size = modules.length;
    var margin = opts.margin == null ? 4 : Math.max(0, parseInt(opts.margin, 10) || 0);
    var dark = opts.dark || '#111827';
    var light = opts.light || '#ffffff';
    var total = size + margin * 2;
    var dim = opts.size || 512;
    var unit = opts.unit === 'mm' ? 'mm' : '';
    var label = opts.label ? esc(opts.label) : '';

    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + dim + unit + '" height="' + dim + unit +
      '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges" role="img"' +
      (label ? ' aria-label="' + label + '"' : '') + '>' +
      '<rect width="' + total + '" height="' + total + '" fill="' + esc(light) + '"/>' +
      '<g transform="translate(' + margin + ' ' + margin + ')" fill="' + esc(dark) + '">' +
      '<path d="' + pathFor(modules) + '"/></g></svg>';
  }

  /* ---------------------------------------------------------------- *
   * Colour helpers, used by the panel's warnings
   * ---------------------------------------------------------------- */

  function parseHex(value) {
    var hex = String(value || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(hex)) {
      hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    }
    if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16)
    };
  }

  function luminance(hex) {
    var rgb = parseHex(hex);
    if (!rgb) return null;
    var channels = [rgb.r, rgb.g, rgb.b].map(function (v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function contrastRatio(a, b) {
    var la = luminance(a);
    var lb = luminance(b);
    if (la == null || lb == null) return null;
    var hi = Math.max(la, lb);
    var lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  function isDark(hex) {
    var l = luminance(hex);
    return l != null && l < 0.5;
  }

  root.QRCore = {
    encode: encode,
    capacityBytes: capacityBytes,
    maxBytes: maxBytes,
    dataCodewords: dataCodewords,
    blocksFor: blocksFor,
    penalty: penalty,
    toSvg: toSvg,
    pathFor: pathFor,
    contrastRatio: contrastRatio,
    isDark: isDark,
    parseHex: parseHex,
    utf8Bytes: utf8Bytes,
    formatBits: formatBits,
    versionBits: versionBits,
    ECC_LEVELS: ECC_ORDER.slice()
  };
})(window);
