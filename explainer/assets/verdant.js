/* Verdant Glass — shared organic background layer.
   Injects soft colour blobs (so the frosted panels have something to blur),
   plus scattered leaves and stones, behind every explainer page. */
(function () {
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var host = document.createElement('div');
  host.className = 'organics';
  host.setAttribute('aria-hidden', 'true');

  // --- large soft colour blobs: the "something behind the glass" ---
  var blobs = [
    { c: 'rgba(154,200,90,.55)', x: '4%',  y: '12%', s: 34 },
    { c: 'rgba(76,165,140,.50)', x: '68%', y: '48%', s: 40 },
    { c: 'rgba(242,177,94,.45)', x: '18%', y: '70%', s: 30 },
    { c: 'rgba(46,134,89,.40)',  x: '82%', y: '4%',  s: 26 },
    { c: 'rgba(217,110,67,.28)', x: '45%', y: '30%', s: 24 }
  ];
  blobs.forEach(function (b, i) {
    var d = document.createElement('div');
    d.className = 'o-blob';
    d.style.cssText = 'left:' + b.x + ';top:' + b.y + ';width:' + b.s + 'vw;height:' + b.s + 'vw;' +
      'background:radial-gradient(circle,' + b.c + ',transparent 70%);' +
      (reduced ? '' : 'animation:o-drift ' + (26 + i * 5) + 's ease-in-out ' + (-i * 7) + 's infinite alternate;');
    host.appendChild(d);
  });

  // --- stones ---
  [{ x: '6%', y: '82%', s: 84 }, { x: '90%', y: '64%', s: 56 }].forEach(function (s, i) {
    var d = document.createElement('div');
    d.className = 'o-stone';
    d.style.cssText = 'left:' + s.x + ';top:' + s.y + ';width:' + s.s + 'px;height:' + s.s + 'px;' +
      (reduced ? '' : 'animation:o-float ' + (18 + i * 6) + 's ease-in-out ' + (-i * 4) + 's infinite alternate;');
    host.appendChild(d);
  });

  // --- random leaves (the design-directions-3 shape) ---
  var greens = ['#2E8659', '#5B9E5A', '#9AC85A', '#4CA58C', '#20603E'];
  var COUNT = 12;
  for (var i = 0; i < COUNT; i++) {
    var wrap = document.createElement('div');      // wrapper floats vertically…
    wrap.className = 'o-leafwrap';
    var leaf = document.createElement('div');      // …inner holds the rotation
    leaf.className = 'o-leaf';
    var size = 18 + Math.random() * 38;
    var rot = Math.floor(Math.random() * 360);
    wrap.style.cssText = 'left:' + (Math.random() * 96) + '%;top:' + (Math.random() * 92) + '%;' +
      (reduced ? '' : 'animation:o-float ' + (14 + Math.random() * 14) + 's ease-in-out ' + (-Math.random() * 12) + 's infinite alternate;');
    leaf.style.cssText = 'width:' + size + 'px;height:' + size + 'px;' +
      'background:' + greens[i % greens.length] + ';opacity:' + (0.18 + Math.random() * 0.3).toFixed(2) + ';' +
      'transform:rotate(' + rot + 'deg);';
    wrap.appendChild(leaf);
    host.appendChild(wrap);
  }

  document.body.prepend(host);
})();
