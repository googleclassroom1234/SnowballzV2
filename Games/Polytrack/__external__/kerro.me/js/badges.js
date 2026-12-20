/* Kerro Track of the Week badges: the one each week's winner and top 3
   take home, and the row of them drawn beside a player's name.
   Every week has its own badge. Its design comes from the week itself, so
   nothing is drawn by hand when a new week starts and no two weeks in a row
   look alike. First place gets it with a gold rim, second with silver and
   third with bronze (challenge/challenge.sql hands them out).
   Used by chat (js/chat.js), the PolyTrack leaderboard
   (games/polytrack/leaderboard.js) and /challenge/.
   Public surface: window.GV.badges. */
(function () {
  'use strict';

  var SUPA_URL = 'https://dxwjxzmlezfyursysays.supabase.co';
  var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR4d2p4em1sZXpmeXVyc3lzYXlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg3MTM1MzAsImV4cCI6MjA5NDI4OTUzMH0.BQZdvlRD1ykfSV0bhlxt77Nb90DzvcX4NI2LrMK4n_0';
  // Badges only change when the owner closes a week.
  var CACHE_MS = 5 * 60 * 1000;
  // gv_badges_for takes at most this many players at once.
  var BATCH = 200;
  // The first weekly challenge. Each week after it is one design further on.
  var FIRST_WEEK = Date.UTC(2026, 8, 28);
  var WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  // Beside a name. More than this and the row says how many more.
  var MAX_SHOWN = 4;

  // The rim for first, second and third.
  var RIMS = ['#f5c84c', '#d4dbe5', '#cd7f45'];
  // What a week's badge can be filled with.
  var COLORS = {
    red: '#e5484d',
    blue: '#0090ff',
    green: '#30a46c',
    purple: '#8e4ec6',
    orange: '#f76b15',
    teal: '#12a594',
    pink: '#d6409f'
  };

  // ── Shapes ────────────────────────────────────────────────────────────
  // Drawn on a 32 by 32 grid. A regular polygon or star, as a path.
  function polygon(points, outer, inner, cy, turn, cx) {
    var d = '';
    var count = inner ? points * 2 : points;
    for (var i = 0; i < count; i++) {
      var r = inner && i % 2 ? inner : outer;
      var a = (turn || 0) + (i / count) * Math.PI * 2 - Math.PI / 2;
      d += (i ? 'L' : 'M') + ((cx || 16) + r * Math.cos(a)).toFixed(2) + ' ' + ((cy || 16) + r * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  }

  // The point r out from (cx, cy) at angle a, as 'x y'.
  function at(cx, cy, r, a) {
    return (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2);
  }

  // A gear's outline: square teeth standing out from a round body.
  function cog(teeth, outer, inner) {
    var d = '';
    var step = Math.PI * 2 / teeth;
    for (var i = 0; i < teeth; i++) {
      var a = i * step - Math.PI / 2;
      d += (i ? 'L' : 'M') + at(16, 16, inner, a - step * 0.3)
        + 'L' + at(16, 16, outer, a - step * 0.17)
        + 'L' + at(16, 16, outer, a + step * 0.17)
        + 'L' + at(16, 16, inner, a + step * 0.3);
    }
    return d + 'Z';
  }

  // A circle with a rounded bump between each pair of points.
  function scallop(bumps, r, bulge) {
    var d = 'M' + at(16, 16, r, -Math.PI / 2);
    for (var i = 1; i <= bumps; i++) {
      d += 'A' + bulge + ' ' + bulge + ' 0 0 1 ' + at(16, 16, r, i / bumps * Math.PI * 2 - Math.PI / 2);
    }
    return d + 'Z';
  }

  var SHAPES = {
    shield: 'M16 2.5 27.5 6.5V15c0 7-4.8 12.2-11.5 14.5C9.3 27.2 4.5 22 4.5 15V6.5Z',
    hexagon: polygon(6, 14),
    circle: 'M16 2.5a13.5 13.5 0 1 1 0 27 13.5 13.5 0 0 1 0-27Z',
    diamond: 'M16 1.8 30.2 16 16 30.2 1.8 16Z',
    octagon: polygon(8, 14.2, 0, 16, Math.PI / 8),
    rosette: polygon(12, 14.6, 12.4),
    square: 'M9 3.5h14a5.5 5.5 0 0 1 5.5 5.5v14a5.5 5.5 0 0 1-5.5 5.5H9A5.5 5.5 0 0 1 3.5 23V9A5.5 5.5 0 0 1 9 3.5Z',
    pentagon: polygon(5, 14.6, 0, 17),
    banner: 'M4.5 3.5h23v17L16 29 4.5 20.5Z',
    star: polygon(8, 14.8, 10.8),
    flathex: polygon(6, 14, 0, 16, Math.PI / 6),
    crest: 'M5 4.5Q16 9 27 4.5V16c0 7-4.8 11.4-11 13.5C9.8 27.4 5 23 5 16Z',
    cog: cog(10, 14.8, 12.6),
    scallop: scallop(9, 11.8, 4.6),
    heptagon: polygon(7, 14.3, 0, 16.8),
    arch: 'M5 28V14.5a11 11 0 0 1 22 0V28Z'
  };

  // ── Emblems ───────────────────────────────────────────────────────────
  // White on the badge's colour. Each is a function of that colour, for the
  // few that cut lines back into themselves.
  var W = 'fill="#fff"';
  var LINE = 'fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"';

  // Cut back into the white in the badge's colour, filled or as a line.
  function cut(color) {
    return 'fill="' + color + '"';
  }
  function cutLine(color, width) {
    return 'fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round"';
  }
  // White, with a thin edge of the badge's colour where it overlaps
  // something else white.
  function outlined(color, width) {
    return W + ' stroke="' + color + '" stroke-width="' + width + '"';
  }

  // Lines running out from the middle, like a sun's rays.
  function spokes(count, from, to, turn) {
    var d = '';
    for (var i = 0; i < count; i++) {
      var a = (turn || 0) + (i / count) * Math.PI * 2 - Math.PI / 2;
      d += 'M' + at(16, 16, from, a) + 'L' + at(16, 16, to, a);
    }
    return d;
  }

  var EMBLEMS = {
    flag: function () {
      return '<path ' + W + ' d="M10 8h1.8v16H10z"/>'
        + '<path ' + LINE + ' stroke-width="1.2" d="M11.8 8.6h10v7.2h-10"/>'
        + '<path ' + W + ' d="M11.8 8.6h2.5v3.6h-2.5zM16.8 8.6h2.5v3.6h-2.5zM14.3 12.2h2.5v3.6h-2.5zM19.3 12.2h2.5v3.6h-2.5z"/>';
    },
    bolt: function () {
      return '<path ' + W + ' d="M18.5 6 10 18h5.5L13.5 26 22 14h-5.5Z"/>';
    },
    star: function () {
      return '<path ' + W + ' d="' + polygon(5, 8, 3.5, 16.6) + '"/>';
    },
    flame: function () {
      return '<path ' + W + ' d="M16 6c1 4 6 6 6 11.5a6 6 0 0 1-12 0c0-3 1.6-4.8 3-6 .2 2 1 3 2 3.5C14.5 12 15 9 16 6Z"/>';
    },
    crown: function () {
      return '<path ' + W + ' d="M8.5 20.5 7.5 11.5l4.8 4L16 9l3.7 6.5 4.8-4-1 9ZM9 22h14v2.4H9Z"/>';
    },
    wheel: function () {
      return '<circle ' + LINE + ' stroke-width="2.4" cx="16" cy="16" r="7.4"/>'
        + '<circle ' + W + ' cx="16" cy="16" r="2.2"/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M16 13.8V9M14.1 17.1 9.9 19.5M17.9 17.1l4.2 2.4"/>';
    },
    chevrons: function () {
      return '<path ' + LINE + ' stroke-width="3" d="M9 9.5l6 6.5-6 6.5M16.5 9.5l6 6.5-6 6.5"/>';
    },
    trophy: function () {
      return '<path ' + W + ' d="M11 8h10v4.5a5 5 0 0 1-10 0ZM15 17.2h2v3.6h-2ZM11.5 21h9v2.6h-9Z"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M11 9.6H8.6v1.2a3 3 0 0 0 3 3M21 9.6h2.4v1.2a3 3 0 0 1-3 3"/>';
    },
    comet: function () {
      return '<circle ' + W + ' cx="19.5" cy="12.5" r="4"/>'
        + '<path ' + LINE + ' stroke-width="2" d="M16.2 15.8 8.5 23.5M14.6 12.6 10 17.2M19.4 17.4 14.8 22"/>';
    },
    peak: function () {
      return '<path ' + W + ' d="M6 23 13 10.5l4.2 6.4 2.4-3.4L26 23Z"/>';
    },
    gem: function (color) {
      return '<path ' + W + ' d="M11 9h10l4 5-9 10.5L7 14Z"/>'
        + '<path fill="none" stroke="' + color + '" stroke-width="1.1" stroke-linejoin="round" d="M7.4 14h17.2M13 9l-1.6 5L16 24l4.6-10L19 9"/>';
    },
    stopwatch: function () {
      return '<circle ' + LINE + ' stroke-width="2.4" cx="16" cy="17.6" r="7"/>'
        + '<path ' + W + ' d="M14.4 6.6h3.2v2.6h-3.2z"/>'
        + '<path ' + LINE + ' stroke-width="2.2" d="M16 17.6v-4.2"/>';
    },
    gift: function (color) {
      return '<path ' + W + ' d="M8 11h16v3.2H8ZM9 15.2h14V24H9Z"/>'
        + '<path ' + W + ' d="M16 11c-1.2-2.8-5.2-3.6-5.2-1.4 0 1.5 2.6 1.4 5.2 1.4Zm0 0c1.2-2.8 5.2-3.6 5.2-1.4 0 1.5-2.6 1.4-5.2 1.4Z"/>'
        + '<path ' + cut(color) + ' d="M15 11h2v13h-2Z"/>';
    },
    fireworks: function () {
      return '<path ' + LINE + ' stroke-width="2" d="' + spokes(8, 3.6, 8.6) + '"/>'
        + '<path ' + LINE + ' stroke-width="1.4" d="' + spokes(8, 6, 7.6, Math.PI / 8) + '"/>'
        + '<circle ' + W + ' cx="16" cy="16" r="1.8"/>';
    },
    snowflake: function () {
      var d = '';
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 - Math.PI / 2;
        var x = 16 + 5 * Math.cos(a);
        var y = 16 + 5 * Math.sin(a);
        d += 'M16 16L' + at(16, 16, 8.8, a)
          + 'M' + at(x, y, 2.8, a - 0.8) + 'L' + at(x, y, 0, 0) + 'L' + at(x, y, 2.8, a + 0.8);
      }
      return '<path ' + LINE + ' stroke-width="1.8" d="' + d + '"/>';
    },
    car: function (color) {
      return '<path ' + W + ' d="M7 19v-2.4c0-.7.5-1.2 1.2-1.4l3.8-1 2.6-2.6c.4-.4 1-.6 1.6-.6h3.4c.6 0 1.1.2 1.4.6l2.2 2.6 1.2.3c.7.2 1.2.9 1.2 1.7V19Z"/>'
        + '<path ' + cut(color) + ' d="M15.6 12.2h4.4l1.5 1.8h-7.7Z"/>'
        + '<circle ' + outlined(color, 1.4) + ' cx="11.2" cy="19" r="2.6"/>'
        + '<circle ' + outlined(color, 1.4) + ' cx="21.4" cy="19" r="2.6"/>'
        + '<circle ' + cut(color) + ' cx="11.2" cy="19" r=".9"/>'
        + '<circle ' + cut(color) + ' cx="21.4" cy="19" r=".9"/>';
    },
    planet: function (color) {
      var tilt = ' transform="rotate(-20 16 16)"';
      return '<path ' + LINE + ' stroke-width="1.8" d="M6 16a10 3.4 0 0 1 20 0"' + tilt + '/>'
        + '<circle ' + W + ' cx="16" cy="16" r="5.6"/>'
        + '<path ' + cutLine(color, 3.6) + ' d="M10.4 18.82a10 3.4 0 0 0 11.2 0"' + tilt + '/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M6 16a10 3.4 0 0 0 20 0"' + tilt + '/>';
    },
    target: function () {
      return '<circle ' + LINE + ' stroke-width="2" cx="16" cy="16" r="8.2"/>'
        + '<circle ' + LINE + ' stroke-width="2" cx="16" cy="16" r="4.6"/>'
        + '<circle ' + W + ' cx="16" cy="16" r="1.9"/>';
    },
    gear: function (color) {
      return '<path ' + W + ' d="' + cog(8, 9, 6.6) + '"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="16" r="2.8"/>';
    },
    heart: function () {
      return '<path ' + W + ' d="M16 24.5c-4.8-3.6-8.6-6.6-8.6-10.6a4.4 4.4 0 0 1 8.6-1.3 4.4 4.4 0 0 1 8.6 1.3c0 4-3.8 7-8.6 10.6Z" transform="translate(16 16) scale(.9) translate(-16 -16)"/>';
    },
    gamepad: function (color) {
      return '<path ' + W + ' d="M11 11h10c2.6 0 4 2.2 4.5 5.4l.5 3.4c.3 1.8-1.6 2.8-2.9 1.6l-2.2-2h-9.8l-2.2 2c-1.3 1.2-3.2.2-2.9-1.6l.5-3.4C7 13.2 8.4 11 11 11Z"/>'
        + '<path ' + cut(color) + ' d="M10.3 13.1h1.6v1.6h1.6v1.6h-1.6v1.6h-1.6v-1.6H8.7v-1.6h1.6Z"/>'
        + '<circle ' + cut(color) + ' cx="20" cy="14.3" r="1.1"/>'
        + '<circle ' + cut(color) + ' cx="22.2" cy="16.3" r="1.1"/>';
    },
    anchor: function () {
      return '<circle ' + LINE + ' stroke-width="1.8" cx="16" cy="8.8" r="1.8"/>'
        + '<path ' + LINE + ' stroke-width="2" d="M16 10.6V24M12.4 13.6h7.2M8.8 18.6c.5 3.4 3.4 5.4 7.2 5.4s6.7-2 7.2-5.4"/>'
        + '<path ' + W + ' d="M7 20.2l1.6-3 2.6 2.2ZM25 20.2l-1.6-3-2.6 2.2Z"/>';
    },
    wrench: function (color) {
      return '<path ' + LINE + ' stroke-width="3.4" d="M9.6 22.4l8.6-8.6"/>'
        + '<circle ' + W + ' cx="20" cy="12" r="4.6"/>'
        + '<rect ' + cut(color) + ' x="18.7" y="7.2" width="2.6" height="4.8" transform="rotate(45 20 12)"/>';
    },
    moon: function (color) {
      return '<circle ' + W + ' cx="15" cy="16.6" r="7.6"/>'
        + '<circle ' + cut(color) + ' cx="18.6" cy="13.4" r="6"/>'
        + '<path ' + W + ' d="' + polygon(4, 2.6, 0.9, 11.4, 0, 20.6) + '"/>';
    },
    clover: function (color) {
      var leaf = 'M16 16c-2.6-1.6-4.6-3.4-4.6-5.6a2.4 2.4 0 0 1 4.6-1 2.4 2.4 0 0 1 4.6 1c0 2.2-2 4-4.6 5.6Z';
      var leaves = '';
      for (var i = 0; i < 4; i++) {
        leaves += '<path ' + outlined(color, 1) + ' d="' + leaf + '" transform="rotate(' + i * 90 + ' 16 16)"/>';
      }
      return '<path ' + LINE + ' stroke-width="1.8" d="M16 16c.6 3.2 1.8 5.8 4 8"/>' + leaves;
    },
    paperplane: function (color) {
      return '<path ' + W + ' d="M6.6 15.6 25.4 7.6 20 24.4Z"/>'
        + '<path ' + cutLine(color, 1.2) + ' d="M25.4 7.6 14.4 18.4"/>'
        + '<path ' + W + ' d="M14.4 18.4v5.4l3-3Z"/>';
    },
    gauge: function () {
      return '<path ' + LINE + ' stroke-width="2.2" d="M10.34 23.06A8 8 0 1 1 21.66 23.06"/>'
        + '<path ' + LINE + ' stroke-width="2.2" d="M16 17.4l4.2-4.4"/>'
        + '<circle ' + W + ' cx="16" cy="17.4" r="2"/>';
    },
    umbrella: function () {
      return '<path ' + W + ' d="M7 17a9 9 0 0 1 18 0q-3-2.4-6 0q-3-2.4-6 0q-3-2.4-6 0Z"/>'
        + '<path ' + LINE + ' stroke-width="2" d="M16 17v5a1.8 1.8 0 0 1-3.6 0"/>';
    },
    dice: function (color) {
      var pips = [[12.6, 12.6], [19.4, 12.6], [16, 16], [12.6, 19.4], [19.4, 19.4]].map(function (p) {
        return '<circle ' + cut(color) + ' cx="' + p[0] + '" cy="' + p[1] + '" r="1.4"/>';
      }).join('');
      return '<g transform="rotate(-12 16 16)"><rect ' + W + ' x="8.8" y="8.8" width="14.4" height="14.4" rx="3"/>' + pips + '</g>';
    },
    fuel: function (color) {
      return '<path ' + W + ' d="M9.6 8h7.6a1.2 1.2 0 0 1 1.2 1.2V24H8.4V9.2A1.2 1.2 0 0 1 9.6 8Z"/>'
        + '<path ' + cut(color) + ' d="M10.4 10.2h6v4h-6Z"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M18.4 12.6h1.4c.8 0 1.4.6 1.4 1.4v5.4a1.3 1.3 0 0 0 2.6 0v-7.2l-2-2.4"/>'
        + '<path ' + W + ' d="M7.4 23.4h12v1.8h-12Z"/>';
    },
    compass: function (color) {
      return '<circle ' + LINE + ' stroke-width="2" cx="16" cy="16" r="8.4"/>'
        + '<path ' + W + ' d="M16 9.4l2.4 6.6-2.4 6.6-2.4-6.6Z" transform="rotate(40 16 16)"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="16" r="1.1"/>';
    },
    flower: function (color) {
      var petals = '';
      for (var i = 0; i < 5; i++) {
        petals += '<ellipse ' + outlined(color, 0.9) + ' cx="16" cy="11.4" rx="3" ry="4" transform="rotate(' + i * 72 + ' 16 16)"/>';
      }
      return petals + '<circle ' + cut(color) + ' cx="16" cy="16" r="3"/>'
        + '<circle ' + W + ' cx="16" cy="16" r="1.8"/>';
    },
    stoplight: function (color) {
      return '<rect ' + W + ' x="11.8" y="6.8" width="8.4" height="18.4" rx="2.6"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="11" r="2.2"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="16" r="2.2"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="21" r="2.2"/>'
        + '<circle ' + W + ' cx="16" cy="21" r="1.2"/>';
    },
    hourglass: function () {
      return '<path ' + LINE + ' stroke-width="2" d="M10 7.6h12M10 24.4h12"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M11.4 8.4c0 4.4 3 5.6 3.8 7.6-.8 2-3.8 3.2-3.8 7.6h9.2c0-4.4-3-5.6-3.8-7.6.8-2 3.8-3.2 3.8-7.6Z"/>'
        + '<path ' + W + ' d="M13 11h6c-.6 1.6-2 2.6-3 3.2-1-.6-2.4-1.6-3-3.2ZM12.6 22.8c.4-2 1.8-3 3.4-3.4 1.6.4 3 1.4 3.4 3.4Z"/>';
    },
    laurel: function () {
      var leaf = 'c1.1-.8 1.1-2.7 0-3.6-1.1.9-1.1 2.8 0 3.6Z';
      var branch = '<path ' + LINE + ' stroke-width="1.3" d="M' + at(18.6, 15.6, 8, 112 * Math.PI / 180)
        + 'A8 8 0 0 1 ' + at(18.6, 15.6, 8, 222 * Math.PI / 180) + '"/>';
      [130, 156, 182, 208].forEach(function (deg) {
        var p = at(18.6, 15.6, 8, deg * Math.PI / 180);
        branch += '<path ' + W + ' d="M' + p + leaf + '" transform="rotate(' + (deg + 140) + ' ' + p + ')"/>'
          + '<path ' + W + ' d="M' + p + leaf + '" transform="rotate(' + (deg + 220) + ' ' + p + ')"/>';
      });
      var top = at(18.6, 15.6, 8, 222 * Math.PI / 180);
      branch += '<path ' + W + ' d="M' + top + leaf + '" transform="rotate(' + (222 + 180) + ' ' + top + ')"/>';
      return branch + '<g transform="matrix(-1 0 0 1 32 0)">' + branch + '</g>';
    },
    key: function (color) {
      return '<circle ' + W + ' cx="12" cy="12.2" r="4.2"/>'
        + '<circle ' + cut(color) + ' cx="11" cy="11.2" r="1.4"/>'
        + '<path ' + LINE + ' stroke-width="2.6" d="M14.8 15 22 22.2"/>'
        + '<path ' + LINE + ' stroke-width="2" d="M18.6 18.8l1.9-1.9M20.6 20.8l1.6-1.6"/>';
    },
    plane: function () {
      return '<path ' + W + ' transform="rotate(45 16 16)" d="M16 6.5c.9 0 1.6 1.2 1.6 2.6v4.6l7 4.2v2l-7-2v4.2l2.2 1.8V25L16 23.9 12.2 25v-1.1l2.2-1.8v-4.2l-7 2v-2l7-4.2V9.1c0-1.4.7-2.6 1.6-2.6Z"/>';
    },
    wave: function () {
      return '<path ' + W + ' d="M6.5 23c4-1 5.6-4 5.9-7.8C12.8 11 15.6 8.4 19.4 8.4c3 0 5.4 2 5.8 4.8-1.2-1.2-3-1.6-4.4-.8-1.8 1-2.2 3.4-1 5.2 1.2 1.8 3.4 2.2 5.4 1.4-.6 2.2-2.4 4-5 4Z"/>';
    },
    pin: function (color) {
      return '<path ' + W + ' d="M16 25s-7-6.6-7-12a7 7 0 0 1 14 0c0 5.4-7 12-7 12Z"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="13" r="2.6"/>';
    },
    rocket: function (color) {
      return '<g transform="rotate(45 16 16)">'
        + '<path ' + W + ' d="M16 5.6c3 2.2 4.4 5.6 4.4 9.6v4.6h-8.8v-4.6c0-4 1.4-7.4 4.4-9.6Z"/>'
        + '<path ' + W + ' d="M11.6 15.6 8.6 19v3.6l3-1.8ZM20.4 15.6l3 3.4v3.6l-3-1.8Z"/>'
        + '<path ' + W + ' d="M14 21h4l-.6 2.4L16 26l-1.4-2.6Z"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="12.6" r="1.8"/></g>';
    },
    shark: function () {
      return '<path ' + W + ' d="M8.4 20.4c3.6-.6 6.4-2.4 8-5.6 1.6-3.2 2.6-5.6 4.8-7.4.2 4.6.4 9 2.6 13Z"/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M8.4 22.6c1.3-.9 2.6-.9 3.9 0s2.6.9 3.9 0 2.6-.9 3.9 0 2.6.9 3.9 0"/>';
    },
    hairpin: function () {
      return '<path ' + LINE + ' stroke-width="2.6" d="M11 24V14a5 5 0 0 1 10 0v5"/>'
        + '<path ' + W + ' d="M16.8 18.4h8.4L21 24Z"/>';
    },
    rook: function (color) {
      return '<path ' + W + ' d="M9.5 8h2.6v2.4h2.6V8h2.6v2.4h2.6V8h2.6v5l-2.4 2v5.4l2.4 1.6V25h-13v-3l2.4-1.6V15l-2.4-2Z"/>'
        + '<path ' + cut(color) + ' d="M14.6 25v-3a1.4 1.4 0 0 1 2.8 0v3Z"/>';
    },
    sun: function () {
      return '<circle ' + W + ' cx="16" cy="16" r="4.4"/>'
        + '<path ' + LINE + ' stroke-width="2" d="' + spokes(8, 6.6, 9.2) + '"/>';
    },
    swords: function (color) {
      var sword = '<path ' + LINE + ' stroke-width="2.2" d="M12.4 19.6 22.6 9.4M10.6 21.4 8.4 23.6"/>'
        + '<path ' + LINE + ' stroke-width="2" d="M10 17.2l4.8 4.8"/>';
      return '<g transform="matrix(-1 0 0 1 32 0)">' + sword + '</g>'
        + '<path ' + cutLine(color, 4.4) + ' d="M12.4 19.6 22.6 9.4"/>' + sword;
    },
    palm: function () {
      return '<path ' + LINE + ' stroke-width="2.2" d="M15.4 22.6c-.2-4 .6-7.6 2.2-10.4"/>'
        + '<path ' + W + ' d="M17.6 12.2c-1.8-3.2-5.4-4.4-8.6-3 2.6.4 4.6 1.6 6 3.6ZM17.6 12.2c1.2-3.6 4.6-5 8-4-2.4.8-4.2 2.2-5.2 4.4ZM17.6 12.2c-3.4-.6-6.4 1.2-7.6 4.4 2-1.6 4.4-2.4 7.2-2.2ZM17.6 12.2c3.2-1.2 6.4 0 7.8 3-2.2-1.2-4.6-1.6-7.2-1Z"/>'
        + '<path ' + W + ' d="M10 24c1.8-1.6 3.8-2.4 6-2.4s4.2.8 6 2.4Z"/>';
    },
    battery: function () {
      return '<rect ' + LINE + ' stroke-width="2" x="7.2" y="11.2" width="15" height="9.6" rx="1.8"/>'
        + '<path ' + W + ' d="M23.4 14.2h1.8v3.6h-1.8ZM9.6 13.6h2.8v4.8H9.6ZM13.5 13.6h2.8v4.8h-2.8ZM17.4 13.6h2.8v4.8h-2.8Z"/>';
    },
    icecream: function (color) {
      return '<path ' + W + ' d="M11.4 15.4h9.2L16 25Z"/>'
        + '<path ' + cutLine(color, 0.9) + ' d="M12.6 17l4.6 4.4M15 15.8l4.6 4.4M19.4 17l-4.6 4.4M17 15.8l-4.6 4.4"/>'
        + '<circle ' + outlined(color, 1.2) + ' cx="16" cy="12" r="4.8"/>';
    },
    ramp: function () {
      return '<path ' + W + ' d="M8.6 22.6h7.8V17Z"/>'
        + '<path ' + LINE + ' stroke-width="2" d="M16.6 15.2c1.4-6 5-6 6.4-.2"/>'
        + '<path ' + W + ' d="M21.2 15h3.6l-1.8 2.8Z"/>';
    },
    note: function () {
      return '<path ' + LINE + ' stroke-width="1.8" d="M13.6 21.4V10l9-2.2v11.6"/>'
        + '<path ' + W + ' d="M13.6 10l9-2.2v3l-9 2.2Z"/>'
        + '<ellipse ' + W + ' cx="11.4" cy="21.4" rx="2.8" ry="2.1" transform="rotate(-20 11.4 21.4)"/>'
        + '<ellipse ' + W + ' cx="20.4" cy="19.4" rx="2.8" ry="2.1" transform="rotate(-20 20.4 19.4)"/>';
    },
    atom: function () {
      var orbits = '';
      for (var i = 0; i < 3; i++) {
        orbits += '<ellipse ' + LINE + ' stroke-width="1.5" cx="16" cy="16" rx="9" ry="3.4" transform="rotate(' + i * 60 + ' 16 16)"/>';
      }
      return orbits + '<circle ' + W + ' cx="16" cy="16" r="2.2"/>';
    },
    paw: function () {
      return '<path ' + W + ' d="M16 16.6c2.8 0 5.6 3 5.6 5.4 0 1.8-1.4 2.6-2.8 2.6-1 0-1.8-.6-2.8-.6s-1.8.6-2.8.6c-1.4 0-2.8-.8-2.8-2.6 0-2.4 2.8-5.4 5.6-5.4Z"/>'
        + '<ellipse ' + W + ' cx="10.6" cy="14.2" rx="1.8" ry="2.3" transform="rotate(-20 10.6 14.2)"/>'
        + '<ellipse ' + W + ' cx="14" cy="10.2" rx="1.9" ry="2.5" transform="rotate(-8 14 10.2)"/>'
        + '<ellipse ' + W + ' cx="18" cy="10.2" rx="1.9" ry="2.5" transform="rotate(8 18 10.2)"/>'
        + '<ellipse ' + W + ' cx="21.4" cy="14.2" rx="1.8" ry="2.3" transform="rotate(20 21.4 14.2)"/>';
    },
    cake: function (color) {
      return '<rect ' + W + ' x="8.4" y="16.4" width="15.2" height="8" rx="1.6"/>'
        + '<path ' + cutLine(color, 1.2) + ' d="M8.4 19.4q1.27 1.6 2.53 0t2.53 0 2.53 0 2.53 0 2.53 0 2.53 0"/>'
        + '<path ' + W + ' d="M15 12.6h2v3.8h-2Z"/>'
        + '<path ' + W + ' d="M16 7.2c1.1 1.3 1.7 2.2 1.7 3a1.7 1.7 0 0 1-3.4 0c0-.8.6-1.7 1.7-3Z"/>';
    },
    joystick: function (color) {
      return '<path ' + W + ' d="M8.4 21.6c0-1.4 1-2.4 2.4-2.4h10.4c1.4 0 2.4 1 2.4 2.4V24H8.4Z"/>'
        + '<path ' + LINE + ' stroke-width="2.2" d="M16 19.2V12"/>'
        + '<circle ' + W + ' cx="16" cy="10.6" r="3.4"/>'
        + '<circle ' + cut(color) + ' cx="20.4" cy="21.8" r="1"/>';
    },
    tornado: function () {
      return '<path ' + LINE + ' stroke-width="2.2" d="M7.5 9h17M9 12.6h13.4M11 16.2h10M13 19.8h6.4M15.6 23.4h2.4"/>';
    },
    ghost: function (color) {
      return '<path ' + W + ' d="M9.5 24.4v-10a6.5 6.5 0 0 1 13 0v10l-2.2-1.8-2.1 1.8-2.2-1.8-2.2 1.8-2.1-1.8Z"/>'
        + '<ellipse ' + cut(color) + ' cx="13.6" cy="14.6" rx="1.2" ry="1.6"/>'
        + '<ellipse ' + cut(color) + ' cx="18.4" cy="14.6" rx="1.2" ry="1.6"/>'
        + '<ellipse ' + cut(color) + ' cx="16" cy="18.6" rx="1" ry="1.3"/>';
    },
    pumpkin: function (color) {
      return '<ellipse ' + outlined(color, 1) + ' cx="11.8" cy="17.6" rx="4.6" ry="6"/>'
        + '<ellipse ' + outlined(color, 1) + ' cx="20.2" cy="17.6" rx="4.6" ry="6"/>'
        + '<ellipse ' + outlined(color, 1) + ' cx="16" cy="17.6" rx="4.8" ry="6.6"/>'
        + '<path ' + W + ' d="M15 11.4c0-1.8.6-3 1.8-4l1.2 1c-.8.6-1.2 1.6-1.2 3Z"/>'
        + '<path ' + cut(color) + ' d="M12.2 16.6l1.8-2.6 1.8 2.6ZM16.2 16.6l1.8-2.6 1.8 2.6ZM11.8 19.4l1.6 1 1.3-.9 1.3.9 1.3-.9 1.3.9 1.6-1c-.4 2-2 3.2-4.2 3.2s-3.8-1.2-4.2-3.2Z"/>';
    },
    flask: function (color) {
      return '<path ' + LINE + ' stroke-width="1.8" d="M13.2 7.6h5.6"/>'
        + '<path ' + W + ' d="M14.4 8.4h3.2v3.8a6.4 6.4 0 1 1-3.2 0Z"/>'
        + '<circle ' + cut(color) + ' cx="14" cy="18.6" r="1.5"/>'
        + '<circle ' + cut(color) + ' cx="18.2" cy="20.4" r="1.1"/>'
        + '<circle ' + cut(color) + ' cx="17.4" cy="16.4" r=".8"/>';
    },
    leaf: function (color) {
      return '<path ' + W + ' d="M9.4 22.6c0-8 4.6-13.6 13.6-13.6.4 9.6-5.2 13.6-13.6 13.6Z"/>'
        + '<path ' + cutLine(color, 1.1) + ' d="M10.6 21.4 19.4 12.6M14 18v-3.6M16.8 15.2h3.4M14 18h3.4"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M9.4 22.6l-1.6 1.6"/>';
    },
    chili: function () {
      return '<path ' + W + ' d="M8.4 22.4c6.2.6 11.8-3.4 13-9.4.3-1.4-.6-2.4-1.8-2.4-1.1 0-1.9.7-2.2 1.8-1 3.6-3.6 6.6-8.8 8.2-.8.3-.9 1.8-.2 1.8Z"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M19.8 10.6c.2-1.2.8-2 1.8-2.6"/>';
    },
    acorn: function () {
      return '<path ' + W + ' d="M9 14.4c0-3.4 3-5.6 7-5.6s7 2.2 7 5.6Z"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M16 8.8c.2-1 .8-1.8 1.6-2.2"/>'
        + '<path ' + W + ' d="M10.2 15.4h11.6c0 4.8-2.6 8.2-5.8 9.6-3.2-1.4-5.8-4.8-5.8-9.6Z"/>';
    },
    headphones: function () {
      return '<path ' + LINE + ' stroke-width="2.2" d="M9.2 19v-3a6.8 6.8 0 0 1 13.6 0v3"/>'
        + '<rect ' + W + ' x="7.2" y="16.8" width="4.6" height="7.6" rx="1.8"/>'
        + '<rect ' + W + ' x="20.2" y="16.8" width="4.6" height="7.6" rx="1.8"/>';
    },
    horseshoe: function (color) {
      var holes = [[10.2, 13], [10.6, 18.6], [21.8, 13], [21.4, 18.6]].map(function (p) {
        return '<circle ' + cut(color) + ' cx="' + p[0] + '" cy="' + p[1] + '" r=".7"/>';
      }).join('');
      return '<path ' + LINE + ' stroke-width="3.6" d="M10.6 9.4 9.8 16a6.2 6.2 0 0 0 12.4 0l-.8-6.6"/>' + holes;
    },
    camera: function (color) {
      return '<path ' + W + ' d="M7.5 12.5a1.6 1.6 0 0 1 1.6-1.6h3l1.4-2.2h5l1.4 2.2h3a1.6 1.6 0 0 1 1.6 1.6v9.4a1.6 1.6 0 0 1-1.6 1.6H9.1a1.6 1.6 0 0 1-1.6-1.6Z"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="16.6" r="4.2"/>'
        + '<circle ' + W + ' cx="16" cy="16.6" r="2.4"/>';
    },
    pine: function () {
      return '<path ' + W + ' d="M16 7l4.4 5.4h-2.3l4.2 5.2h-2.5l4.6 5.4H7.6l4.6-5.4H9.7l4.2-5.2h-2.3Z"/>'
        + '<path ' + W + ' d="M14.7 23h2.6v2.4h-2.6Z"/>';
    },
    popper: function () {
      return '<path ' + W + ' d="M9 23 12.2 13.2l6.6 6.6Z"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M17.2 14.8l3.6-3.6M14.6 12c-.4-1.4.2-2.6 1.4-3M20 17.4c1.4-.4 2.6.2 3 1.4"/>'
        + '<circle ' + W + ' cx="19.6" cy="9.6" r="1.2"/>'
        + '<circle ' + W + ' cx="22.4" cy="13.4" r="1.1"/>';
    },
    snowman: function (color) {
      return '<circle ' + W + ' cx="16" cy="20.4" r="4.8"/>'
        + '<circle ' + outlined(color, 1) + ' cx="16" cy="13.2" r="3.6"/>'
        + '<path ' + W + ' d="M12.4 9.8h7.2v1.4h-7.2ZM13.8 6.8h4.4v3h-4.4Z"/>'
        + '<circle ' + cut(color) + ' cx="14.8" cy="12.8" r=".6"/>'
        + '<circle ' + cut(color) + ' cx="17.2" cy="12.8" r=".6"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="18.6" r=".7"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="21.4" r=".7"/>';
    },
    bulb: function (color) {
      return '<path ' + W + ' d="M16 6.6a6.2 6.2 0 0 1 3.6 11.2c-.6.5-1 1.3-1 2.1v.7h-5.2v-.7c0-.8-.4-1.6-1-2.1A6.2 6.2 0 0 1 16 6.6Z"/>'
        + '<path ' + W + ' d="M13.4 21.6h5.2V23h-5.2ZM14.2 23.8h3.6v1.4h-3.6Z"/>'
        + '<path ' + cutLine(color, 1) + ' d="M14.2 15.4l1.8 1.8 1.8-1.8"/>';
    },
    helmet: function (color) {
      return '<path ' + W + ' d="M7 18.6C7 12.6 11 8.4 16.8 8.4c4.8 0 8.2 3.4 8.2 8.4v3.8c0 1.4-1 2.4-2.4 2.4H9.6C8 23 7 22 7 20.4Z"/>'
        + '<path ' + cut(color) + ' d="M15 13.4h10v4.4h-8.2c-1 0-1.8-.8-1.8-1.8Z"/>';
    },
    puzzle: function () {
      return '<path ' + W + ' d="M8.4 10.6h4.2a2.2 2.2 0 1 1 4.4 0h4.4V15a2.2 2.2 0 1 1 0 4.4v4.2H17a2.2 2.2 0 1 0-4.4 0H8.4v-4.2a2.2 2.2 0 1 0 0-4.4Z"/>';
    },
    spade: function () {
      return '<path ' + W + ' d="M16 7c-3 4-8 6.4-8 10.4a3.8 3.8 0 0 0 6.6 2.6c-.2 1.8-.8 3.2-2 4.4h6.8c-1.2-1.2-1.8-2.6-2-4.4a3.8 3.8 0 0 0 6.6-2.6C24 13.4 19 11 16 7Z"/>';
    },
    storm: function () {
      return '<circle ' + W + ' cx="11.6" cy="14.4" r="3.4"/>'
        + '<circle ' + W + ' cx="16.6" cy="12" r="4.6"/>'
        + '<circle ' + W + ' cx="21" cy="14.8" r="3.2"/>'
        + '<path ' + W + ' d="M11.6 14.4H21V18h-9.4Z"/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M12.2 21l-1 2.4M16.2 21l-1 2.4M20.2 21l-1 2.4"/>';
    },
    cupid: function (color) {
      return '<path ' + W + ' d="M16 22.6c-4-3-7-5.4-7-8.6a3.6 3.6 0 0 1 7-1.1 3.6 3.6 0 0 1 7 1.1c0 3.2-3 5.6-7 8.6Z"/>'
        + '<path ' + cutLine(color, 3.2) + ' d="M10.6 21.4 20.6 11.4"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M9 23 21.6 10.4M10.4 21.6 8 21.4M10.4 21.6l.2 2.4"/>'
        + '<path ' + W + ' d="M22.6 9.4l-.92 3.04-2.12-2.12Z"/>';
    },
    eye: function (color) {
      return '<path ' + W + ' d="M6.6 16C9 11.8 12.4 9.8 16 9.8s7 2 9.4 6.2c-2.4 4.2-5.8 6.2-9.4 6.2S9 20.2 6.6 16Z"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="16" r="4"/>'
        + '<circle ' + W + ' cx="16" cy="16" r="1.8"/>';
    },
    wizard: function (color) {
      return '<path ' + W + ' d="M17.6 6.6c-2.8 2.4-4.6 7.4-5.6 13.6h9.6c-.6-4.4-1.4-8.6-2.2-11 .8-.6 1.8-.8 2.8-.6-1.2-1.4-2.8-2.2-4.6-2Z"/>'
        + '<ellipse ' + outlined(color, 1) + ' cx="16" cy="21.4" rx="8.6" ry="2.4"/>'
        + '<path ' + cut(color) + ' d="' + polygon(5, 2.2, 0.9, 15.6, 0, 16.6) + '"/>';
    },
    torch: function (color) {
      return '<path ' + W + ' d="M16 6.6c1.2 2.4 4 3.8 4 6.4a4 4 0 0 1-8 0c0-1.6.8-2.6 1.8-3.4.2 1.2.7 1.8 1.4 2.2-.4-2.2.2-3.6.8-5.2Z"/>'
        + '<path ' + outlined(color, 1) + ' d="M11.8 14.6h8.4l-1.4 2.6h-5.6Z"/>'
        + '<path ' + W + ' d="M14.2 17.6h3.6l-.9 7.4h-1.8Z"/>';
    },
    rainbow: function () {
      return '<path ' + LINE + ' stroke-width="2" d="M8.4 19.6a7.6 7.6 0 0 1 15.2 0M11 19.6a5 5 0 0 1 10 0M13.6 19.6a2.4 2.4 0 0 1 4.8 0"/>'
        + '<circle ' + W + ' cx="8.6" cy="20.2" r="1.9"/>'
        + '<circle ' + W + ' cx="10.8" cy="20.8" r="1.5"/>'
        + '<circle ' + W + ' cx="23.4" cy="20.2" r="1.9"/>'
        + '<circle ' + W + ' cx="21.2" cy="20.8" r="1.5"/>';
    },
    volcano: function (color) {
      return '<path ' + W + ' d="M8.6 23l5-8.6h4.8l5 8.6Z"/>'
        + '<path ' + cutLine(color, 1.4) + ' d="M14.8 14.4v3M17.2 14.4v2"/>'
        + '<circle ' + W + ' cx="16" cy="11.2" r="1.9"/>'
        + '<circle ' + W + ' cx="13.6" cy="10" r="1.5"/>'
        + '<circle ' + W + ' cx="18.6" cy="9.4" r="1.7"/>';
    },
    cone: function (color) {
      return '<path ' + W + ' d="M14.6 8h2.8l4.4 13.6H10.2Z"/>'
        + '<path ' + cut(color) + ' d="M10 12.4h12v2.2H10ZM10 16.8h12V19H10Z"/>'
        + '<path ' + W + ' d="M9.6 21.6h12.8v2H9.6Z"/>';
    },
    butterfly: function (color) {
      return '<ellipse ' + W + ' cx="11.6" cy="12.6" rx="4.4" ry="3.4" transform="rotate(-35 11.6 12.6)"/>'
        + '<ellipse ' + W + ' cx="20.4" cy="12.6" rx="4.4" ry="3.4" transform="rotate(35 20.4 12.6)"/>'
        + '<ellipse ' + W + ' cx="12.4" cy="19.4" rx="3.2" ry="2.8" transform="rotate(30 12.4 19.4)"/>'
        + '<ellipse ' + W + ' cx="19.6" cy="19.4" rx="3.2" ry="2.8" transform="rotate(-30 19.6 19.4)"/>'
        + '<path ' + cutLine(color, 3.4) + ' d="M16 10.6v10.8"/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M16 10.6v10.8"/>'
        + '<path ' + LINE + ' stroke-width="1.2" d="M16 10.6 14 7.4M16 10.6l2-3.2"/>';
    },
    sprout: function () {
      return '<path ' + LINE + ' stroke-width="2" d="M16 24v-7.4M11 24.6h10"/>'
        + '<path ' + W + ' d="M16 17.4c-4.8.4-7.6-2-8-6.4 4.4-.4 7.4 2 8 6.4ZM16 15.6c.4-4 3-6.8 7.2-6.8-.2 4.2-2.8 6.6-7.2 6.8Z"/>';
    },
    ufo: function (color) {
      return '<path ' + W + ' fill-opacity=".5" d="M13.4 19.4h5.2l2.6 5.6H10.8Z"/>'
        + '<path ' + W + ' d="M11.4 14a4.6 4.6 0 0 1 9.2 0Z"/>'
        + '<ellipse ' + outlined(color, 1) + ' cx="16" cy="16.4" rx="9.2" ry="3.2"/>'
        + '<circle ' + cut(color) + ' cx="11.6" cy="16.6" r=".9"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="17.2" r=".9"/>'
        + '<circle ' + cut(color) + ' cx="20.4" cy="16.6" r=".9"/>';
    },
    lap: function () {
      return '<path ' + LINE + ' stroke-width="2.4" d="M22.95 18.53A7.4 7.4 0 1 1 22.41 12.3"/>'
        + '<path ' + W + ' d="M24.01 15.07 24.66 11 20.16 13.6Z"/>';
    },
    mushroom: function (color) {
      return '<path ' + W + ' d="M7 16a9 8 0 0 1 18 0c0 .9-.7 1.4-1.6 1.4H8.6C7.7 17.4 7 16.9 7 16Z"/>'
        + '<circle ' + cut(color) + ' cx="12" cy="12.6" r="1.6"/>'
        + '<circle ' + cut(color) + ' cx="18.4" cy="11" r="1.4"/>'
        + '<circle ' + cut(color) + ' cx="21.2" cy="14.4" r="1.1"/>'
        + '<path ' + W + ' d="M12.8 18.6h6.4l.8 4.8c.1.7-.4 1.2-1 1.2h-6c-.6 0-1.1-.5-1-1.2Z"/>';
    },
    cactus: function () {
      return '<path ' + LINE + ' stroke-width="3.2" d="M16 23.6V9M16 19h-2.8a1.8 1.8 0 0 1-1.8-1.8v-3.6M16 16.4h2.8a1.8 1.8 0 0 0 1.8-1.8v-3.4"/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M10.6 24.2h10.8"/>';
    },
    skull: function (color) {
      return '<path ' + W + ' d="M16 7.5c-4.6 0-7.6 3-7.6 7.4 0 2.6 1.2 4.4 2.8 5.4v2.4c0 .8.6 1.3 1.3 1.3h7c.7 0 1.3-.5 1.3-1.3v-2.4c1.6-1 2.8-2.8 2.8-5.4 0-4.4-3-7.4-7.6-7.4Z"/>'
        + '<circle ' + cut(color) + ' cx="12.8" cy="15.2" r="2.1"/>'
        + '<circle ' + cut(color) + ' cx="19.2" cy="15.2" r="2.1"/>'
        + '<path ' + cut(color) + ' d="M16 17.6l-1 1.8h2Z"/>'
        + '<path ' + cutLine(color, 0.9) + ' d="M14.4 21.2v2.4M16 21.2v2.4M17.6 21.2v2.4"/>';
    },
    feather: function (color) {
      return '<path ' + W + ' d="M23.4 8.6c-6.2.2-11.6 4.2-12.6 11.2l-.4 2.8 2.8-.6c7-1.4 10-7.2 10.2-13.4Z"/>'
        + '<path ' + cutLine(color, 1) + ' d="M11.6 21 21.6 10.8"/>'
        + '<path ' + LINE + ' stroke-width="1.6" d="M9 23.6l2.2-2.2"/>';
    },
    basketball: function (color) {
      return '<circle ' + W + ' cx="16" cy="16" r="8.6"/>'
        + '<path ' + cutLine(color, 1.1) + ' d="M16 7.4v17.2M7.4 16h17.2M10.2 9.6c2.6 3.6 2.6 9.2 0 12.8M21.8 9.6c-2.6 3.6-2.6 9.2 0 12.8"/>';
    },
    bell: function () {
      return '<path ' + W + ' d="M16 6.4c-.9 0-1.6.7-1.6 1.6v.3c-3 .8-4.8 3.4-4.8 6.6v3.6l-1.8 2.4v1h16.4v-1l-1.8-2.4v-3.6c0-3.2-1.8-5.8-4.8-6.6V8c0-.9-.7-1.6-1.6-1.6Z"/>'
        + '<circle ' + W + ' cx="16" cy="23.4" r="1.6"/>';
    },
    balloon: function (color) {
      return '<path ' + W + ' d="M16 7c4.2 0 7.4 3.2 7.4 7.2 0 3.4-2.8 5.8-4.6 7.2h-5.6c-1.8-1.4-4.6-3.8-4.6-7.2C8.6 10.2 11.8 7 16 7Z"/>'
        + '<path ' + cutLine(color, 1) + ' d="M16 7v14.4M12.8 7.8c-1.4 4-1 9.2.4 13.6M19.2 7.8c1.4 4 1 9.2-.4 13.6"/>'
        + '<path ' + LINE + ' stroke-width="1" d="M13.4 21.4l.6 1.4M18.6 21.4l-.6 1.4"/>'
        + '<path ' + W + ' d="M13.8 22.8h4.4V25h-4.4Z"/>';
    },
    infinity: function () {
      return '<path ' + LINE + ' stroke-width="2.6" d="M16 16c-1.8-2.4-3.4-3.8-5.4-3.8a3.8 3.8 0 0 0 0 7.6c2 0 3.6-1.4 5.4-3.8s3.4-3.8 5.4-3.8a3.8 3.8 0 0 1 0 7.6c-2 0-3.6-1.4-5.4-3.8Z"/>';
    },
    lighthouse: function (color) {
      return '<path ' + W + ' d="M13.8 12.6h4.4l1.6 11.2h-7.6Z"/>'
        + '<path ' + cut(color) + ' d="M12 17.4h8v1.8h-8Z"/>'
        + '<path ' + W + ' d="M13.4 9.8h5.2v2h-5.2ZM12.8 9.4 16 6.6l3.2 2.8Z"/>'
        + '<path ' + LINE + ' stroke-width="1.4" d="M20.4 10l3.8-1.4M20.4 11.6l3.8 1.4M11.6 10l-3.8-1.4M11.6 11.6l-3.8 1.4"/>'
        + '<path ' + LINE + ' stroke-width="1.8" d="M10 24.4h12"/>';
    },
    sparkle: function () {
      return '<path ' + W + ' d="' + polygon(4, 7.6, 2.2, 17, 0, 14.6) + polygon(4, 3.2, 1, 10.6, 0, 21.4) + polygon(4, 2, 0.7, 20.4, 0, 22.6) + '"/>';
    },
    fox: function (color) {
      return '<path ' + W + ' d="M7.5 8.5l5.2 3.6h6.6l5.2-3.6-.8 7.8c-.8 4.4-3.8 7.4-7.7 8.6-3.9-1.2-6.9-4.2-7.7-8.6Z"/>'
        + '<path ' + cut(color) + ' d="M9.4 11.2l2.2 1.4-1.8 1.4ZM22.6 11.2l-2.2 1.4 1.8 1.4ZM11.6 15.6l3 .6-.6 1.6ZM20.4 15.6l-3 .6.6 1.6Z"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="21.6" r="1.1"/>';
    },
    sailboat: function () {
      return '<path ' + W + ' d="M15.4 7.4v12.4H8.8ZM17.2 9.8l5.6 10h-5.6ZM8 21h16l-2.4 3.2H10.4Z"/>';
    },
    kite: function (color) {
      return '<path ' + W + ' d="M18 7l4.6 6-4.6 8-4.6-8Z"/>'
        + '<path ' + cutLine(color, 0.9) + ' d="M13.4 13h9.2M18 7v14"/>'
        + '<path ' + LINE + ' stroke-width="1.3" d="M18 21c-.6 1.4-2 1.2-3 2s-2 1-3 1"/>';
    },
    donut: function (color) {
      var sprinkles = '';
      [-120, -50, 15, 80, 150, 210].forEach(function (deg, i) {
        var a = deg * Math.PI / 180;
        var turn = a + (i % 2 ? 0.9 : -0.5);
        var p = at(16, 16, 5.5, a).split(' ');
        sprinkles += 'M' + at(+p[0], +p[1], 0.9, turn) + 'L' + at(+p[0], +p[1], 0.9, turn + Math.PI);
      });
      return '<circle ' + W + ' cx="16" cy="16" r="8.2"/>'
        + '<circle ' + cut(color) + ' cx="16" cy="16" r="2.8"/>'
        + '<path ' + cutLine(color, 1.2) + ' d="' + sprinkles + '"/>';
    },
    pizza: function (color) {
      return '<path ' + W + ' d="M16 24.6 8.4 9.8c4.6-2.4 10.6-2.4 15.2 0Z"/>'
        + '<path ' + cutLine(color, 1.1) + ' d="M9.4 11.6c4.2-1.9 9-1.9 13.2 0"/>'
        + '<circle ' + cut(color) + ' cx="14" cy="14.2" r="1.5"/>'
        + '<circle ' + cut(color) + ' cx="18.2" cy="15.4" r="1.3"/>'
        + '<circle ' + cut(color) + ' cx="15.8" cy="19.2" r="1.1"/>';
    },
    cherries: function () {
      return '<path ' + LINE + ' stroke-width="1.4" d="M11.6 18.6c.6-4 2.6-7.4 6.4-10.2M20.4 19.6c-.4-3.8-1.2-7.4-2.4-10.8"/>'
        + '<path ' + W + ' d="M18 8.4c1.6-1.8 4-2 5.8-1-1.4 1.8-3.8 2.2-5.8 1Z"/>'
        + '<circle ' + W + ' cx="11.4" cy="20.4" r="3.6"/>'
        + '<circle ' + W + ' cx="20.6" cy="21" r="3.6"/>';
    },
    fish: function (color) {
      return '<path ' + W + ' d="M6.6 16c2-3.6 5-5.6 8.4-5.6 3 0 5 1.4 6.6 3.4l3.2-2.4v9.2l-3.2-2.4c-1.6 2-3.6 3.4-6.6 3.4-3.4 0-6.4-2-8.4-5.6Z"/>'
        + '<circle ' + cut(color) + ' cx="10.8" cy="15" r="1.1"/>'
        + '<path ' + cutLine(color, 1) + ' d="M14.2 12.6c1 2 1 4.8 0 6.8"/>';
    },
    turbine: function (color) {
      var blades = '';
      for (var i = 0; i < 5; i++) {
        blades += '<path ' + W + ' d="M16 16c-.6-3.4.6-6.4 3.2-8 1.6 2.6 1 5.6-3.2 8Z" transform="rotate(' + i * 72 + ' 16 16)"/>';
      }
      return '<circle ' + LINE + ' stroke-width="1.6" cx="16" cy="16" r="9"/>' + blades
        + '<circle ' + cut(color) + ' cx="16" cy="16" r="2.2"/>'
        + '<circle ' + W + ' cx="16" cy="16" r="1.2"/>';
    },
    one: function () {
      return '<path ' + W + ' d="M15.4 7.2h3v14.5H21v3h-8.6v-3H15v-10l-2.8 1.4V9.9Z"/>';
    },
    map: function (color) {
      return '<path ' + W + ' d="M8.2 10.6l4.8-1.8 6 2.2 4.8-1.8v12.2l-4.8 1.8-6-2.2-4.8 1.8Z"/>'
        + '<path ' + cutLine(color, 1) + ' d="M13 8.8V21M19 11v12.2"/>'
        + '<path ' + cutLine(color, 1.1) + ' stroke-dasharray=".8 2" d="M10 18.6c1.8-2.4 4-1 5.8-3.2s3.4-2.4 5.8-1.4"/>';
    },
    chest: function (color) {
      return '<path ' + W + ' d="M9 14.2c0-2.4 1.8-4.2 4.2-4.2h5.6c2.4 0 4.2 1.8 4.2 4.2v1H9ZM9 16.4h14v6.8H9Z"/>'
        + '<path ' + cutLine(color, 1) + ' d="M12 10.6v12.6M20 10.6v12.6"/>'
        + '<path ' + cut(color) + ' d="M14.6 14.4h2.8V18h-2.8Z"/>'
        + '<circle ' + W + ' cx="16" cy="15.8" r=".6"/>';
    }
  };

  // Each week's design, in order. The names are what a badge is called when
  // someone points at it. No two weeks share an emblem, so a badge is never
  // just an earlier one in a new colour. Some weeks wear the season they
  // land in (a gift at Christmas, a pumpkin at Halloween). After the last
  // one, the list starts over from the top.
  var TYPES = [
    { name: 'Checkered Shield', shape: 'shield', emblem: 'flag', color: 'red' },
    { name: 'Volt', shape: 'hexagon', emblem: 'bolt', color: 'blue' },
    { name: 'Star Medal', shape: 'circle', emblem: 'star', color: 'green' },
    { name: 'Blaze', shape: 'diamond', emblem: 'flame', color: 'purple' },
    { name: 'Crown', shape: 'octagon', emblem: 'crown', color: 'orange' },
    { name: 'Wheelspin', shape: 'rosette', emblem: 'wheel', color: 'teal' },
    { name: 'Turbo', shape: 'square', emblem: 'chevrons', color: 'pink' },
    { name: 'Podium', shape: 'pentagon', emblem: 'trophy', color: 'red' },
    { name: 'Comet', shape: 'banner', emblem: 'comet', color: 'blue' },
    { name: 'Summit', shape: 'star', emblem: 'peak', color: 'green' },
    { name: 'Gem', shape: 'flathex', emblem: 'gem', color: 'purple' },
    { name: 'Lap Record', shape: 'crest', emblem: 'stopwatch', color: 'orange' },
    { name: 'Wrapped', shape: 'cog', emblem: 'gift', color: 'red' },
    { name: 'Fireworks', shape: 'scallop', emblem: 'fireworks', color: 'pink' },
    { name: 'Snowflake', shape: 'heptagon', emblem: 'snowflake', color: 'blue' },
    { name: 'Grand Prix', shape: 'arch', emblem: 'car', color: 'red' },
    { name: 'Ringed Planet', shape: 'shield', emblem: 'planet', color: 'green' },
    { name: 'Bullseye', shape: 'hexagon', emblem: 'target', color: 'purple' },
    { name: 'Gearhead', shape: 'circle', emblem: 'gear', color: 'orange' },
    { name: 'Sweetheart', shape: 'diamond', emblem: 'heart', color: 'red' },
    { name: 'Player One', shape: 'octagon', emblem: 'gamepad', color: 'pink' },
    { name: 'Anchor', shape: 'rosette', emblem: 'anchor', color: 'red' },
    { name: 'Pit Crew', shape: 'square', emblem: 'wrench', color: 'blue' },
    { name: 'Night Race', shape: 'pentagon', emblem: 'moon', color: 'purple' },
    { name: 'Four Leaf', shape: 'banner', emblem: 'clover', color: 'green' },
    { name: 'Paper Plane', shape: 'star', emblem: 'paperplane', color: 'orange' },
    { name: 'Redline', shape: 'flathex', emblem: 'gauge', color: 'teal' },
    { name: 'Rain Check', shape: 'crest', emblem: 'umbrella', color: 'pink' },
    { name: 'Lucky Roll', shape: 'cog', emblem: 'dice', color: 'red' },
    { name: 'Full Tank', shape: 'scallop', emblem: 'fuel', color: 'blue' },
    { name: 'Compass', shape: 'heptagon', emblem: 'compass', color: 'green' },
    { name: 'Bloom', shape: 'arch', emblem: 'flower', color: 'purple' },
    { name: 'Green Light', shape: 'shield', emblem: 'stoplight', color: 'orange' },
    { name: 'Hourglass', shape: 'hexagon', emblem: 'hourglass', color: 'teal' },
    { name: 'Laurels', shape: 'circle', emblem: 'laurel', color: 'pink' },
    { name: 'Ignition', shape: 'diamond', emblem: 'key', color: 'red' },
    { name: 'Jetstream', shape: 'octagon', emblem: 'plane', color: 'blue' },
    { name: 'Wave Rider', shape: 'rosette', emblem: 'wave', color: 'teal' },
    { name: 'Checkpoint', shape: 'square', emblem: 'pin', color: 'purple' },
    { name: 'Liftoff', shape: 'pentagon', emblem: 'rocket', color: 'orange' },
    { name: 'Shark Fin', shape: 'banner', emblem: 'shark', color: 'teal' },
    { name: 'Hairpin', shape: 'star', emblem: 'hairpin', color: 'pink' },
    { name: 'Castle', shape: 'flathex', emblem: 'rook', color: 'red' },
    { name: 'Heatwave', shape: 'crest', emblem: 'sun', color: 'orange' },
    { name: 'Duel', shape: 'cog', emblem: 'swords', color: 'green' },
    { name: 'Island', shape: 'scallop', emblem: 'palm', color: 'teal' },
    { name: 'Full Charge', shape: 'heptagon', emblem: 'battery', color: 'orange' },
    { name: 'Brain Freeze', shape: 'arch', emblem: 'icecream', color: 'pink' },
    { name: 'Big Air', shape: 'shield', emblem: 'ramp', color: 'teal' },
    { name: 'Encore', shape: 'hexagon', emblem: 'note', color: 'red' },
    { name: 'Atom', shape: 'circle', emblem: 'atom', color: 'blue' },
    { name: 'Paw Print', shape: 'diamond', emblem: 'paw', color: 'green' },
    { name: 'One Year', shape: 'octagon', emblem: 'cake', color: 'purple' },
    { name: 'Arcade', shape: 'rosette', emblem: 'joystick', color: 'orange' },
    { name: 'Twister', shape: 'square', emblem: 'tornado', color: 'teal' },
    { name: 'Boo', shape: 'pentagon', emblem: 'ghost', color: 'purple' },
    { name: 'Jack-o\'-Lantern', shape: 'banner', emblem: 'pumpkin', color: 'orange' },
    { name: 'Potion', shape: 'star', emblem: 'flask', color: 'blue' },
    { name: 'Falling Leaf', shape: 'flathex', emblem: 'leaf', color: 'orange' },
    { name: 'Hot Lap', shape: 'crest', emblem: 'chili', color: 'red' },
    { name: 'Acorn', shape: 'cog', emblem: 'acorn', color: 'orange' },
    { name: 'Headphones', shape: 'scallop', emblem: 'headphones', color: 'teal' },
    { name: 'Horseshoe', shape: 'heptagon', emblem: 'horseshoe', color: 'pink' },
    { name: 'Photo Finish', shape: 'arch', emblem: 'camera', color: 'red' },
    { name: 'Evergreen', shape: 'shield', emblem: 'pine', color: 'green' },
    { name: 'Confetti', shape: 'hexagon', emblem: 'popper', color: 'pink' },
    { name: 'Snowman', shape: 'circle', emblem: 'snowman', color: 'blue' },
    { name: 'Bright Idea', shape: 'diamond', emblem: 'bulb', color: 'orange' },
    { name: 'Helmet', shape: 'octagon', emblem: 'helmet', color: 'teal' },
    { name: 'Puzzle', shape: 'rosette', emblem: 'puzzle', color: 'pink' },
    { name: 'Ace', shape: 'square', emblem: 'spade', color: 'red' },
    { name: 'Storm', shape: 'pentagon', emblem: 'storm', color: 'blue' },
    { name: 'Cupid', shape: 'banner', emblem: 'cupid', color: 'pink' },
    { name: 'Eagle Eye', shape: 'star', emblem: 'eye', color: 'purple' },
    { name: 'Wizard', shape: 'flathex', emblem: 'wizard', color: 'orange' },
    { name: 'Torch', shape: 'crest', emblem: 'torch', color: 'teal' },
    { name: 'Rainbow', shape: 'cog', emblem: 'rainbow', color: 'blue' },
    { name: 'Eruption', shape: 'scallop', emblem: 'volcano', color: 'red' },
    { name: 'Traffic Cone', shape: 'heptagon', emblem: 'cone', color: 'orange' },
    { name: 'Butterfly', shape: 'arch', emblem: 'butterfly', color: 'purple' },
    { name: 'Sprout', shape: 'shield', emblem: 'sprout', color: 'green' },
    { name: 'UFO', shape: 'hexagon', emblem: 'ufo', color: 'orange' },
    { name: 'Full Circle', shape: 'circle', emblem: 'lap', color: 'teal' },
    { name: 'Mushroom', shape: 'diamond', emblem: 'mushroom', color: 'pink' },
    { name: 'Cactus', shape: 'octagon', emblem: 'cactus', color: 'green' },
    { name: 'Skull', shape: 'rosette', emblem: 'skull', color: 'blue' },
    { name: 'Feather', shape: 'square', emblem: 'feather', color: 'green' },
    { name: 'Slam Dunk', shape: 'pentagon', emblem: 'basketball', color: 'purple' },
    { name: 'Bell', shape: 'banner', emblem: 'bell', color: 'orange' },
    { name: 'Hot Air', shape: 'star', emblem: 'balloon', color: 'teal' },
    { name: 'Infinity', shape: 'flathex', emblem: 'infinity', color: 'pink' },
    { name: 'Lighthouse', shape: 'crest', emblem: 'lighthouse', color: 'red' },
    { name: 'Sparkle', shape: 'cog', emblem: 'sparkle', color: 'blue' },
    { name: 'Fox', shape: 'scallop', emblem: 'fox', color: 'green' },
    { name: 'Sailboat', shape: 'heptagon', emblem: 'sailboat', color: 'purple' },
    { name: 'Kite', shape: 'arch', emblem: 'kite', color: 'orange' },
    { name: 'Donut', shape: 'shield', emblem: 'donut', color: 'teal' },
    { name: 'Pizza', shape: 'hexagon', emblem: 'pizza', color: 'orange' },
    { name: 'Cherries', shape: 'circle', emblem: 'cherries', color: 'red' },
    { name: 'Fish', shape: 'diamond', emblem: 'fish', color: 'blue' },
    { name: 'Fan Favorite', shape: 'octagon', emblem: 'turbine', color: 'green' },
    { name: 'Number One', shape: 'rosette', emblem: 'one', color: 'purple' },
    { name: 'Treasure Map', shape: 'square', emblem: 'map', color: 'orange' },
    { name: 'Treasure Chest', shape: 'pentagon', emblem: 'chest', color: 'teal' }
  ];

  // The week a challenge starting on this day ('2026-10-05') is, counted from
  // the first weekly one.
  function weekOf(starts) {
    var p = String(starts || '').split('-');
    var at = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return isNaN(at) ? 0 : Math.floor((at - FIRST_WEEK) / WEEK_MS);
  }

  function mod(n, m) { return ((n % m) + m) % m; }

  // What the badge for a week looks like.
  function design(starts) {
    var week = weekOf(starts);
    var type = TYPES[mod(week, TYPES.length)];
    return { name: type.name, shape: type.shape, emblem: type.emblem, color: COLORS[type.color] };
  }

  // Where the badge's owner finished. A badge with no place on it is first
  // if it is the winner's, and second otherwise.
  function place(badge) {
    if (badge.place >= 1 && badge.place <= 3) return badge.place;
    return badge.badge === 'challenge-winner' ? 1 : 2;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function weekName(starts) {
    var p = String(starts || '').split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    if (isNaN(d.getTime())) return '';
    return 'week of ' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  // What someone pointing at a badge reads.
  function label(badge) {
    var d = design(badge.starts);
    var finish = ['Won', '2nd on', '3rd on'][place(badge) - 1];
    var track = badge.title ? ' ' + badge.title : ' the Track of the Week';
    var week = weekName(badge.starts);
    return d.name + ' badge: ' + finish + track + (week ? ', ' + week : '');
  }

  // badge: {badge: 'challenge-winner' or 'challenge-top3', starts, title,
  // place}.
  function svg(badge, size) {
    var d = design(badge.starts);
    var finish = place(badge);
    var rim = RIMS[finish - 1];
    var shape = SHAPES[d.shape];
    // The place shows in the rim and the ring inside it. Third is darker all
    // over too, or bronze is hard to tell from gold on the warm colours.
    return '<svg class="gv-badge" width="' + size + '" height="' + size + '" viewBox="0 0 32 32"'
      + ' role="img" aria-label="' + esc(label(badge)) + '">'
      + '<title>' + esc(label(badge)) + '</title>'
      + '<path d="' + shape + '" fill="' + d.color + '" stroke="' + rim + '" stroke-width="2.2" stroke-linejoin="round"/>'
      + (finish === 3 ? '<path d="' + shape + '" fill="#2a1206" fill-opacity=".34"/>' : '')
      + '<path d="' + shape + '" fill="none" stroke="' + rim + '" stroke-opacity=".9" stroke-width="1.3"'
      + ' stroke-linejoin="round" transform="translate(16 16) scale(.8) translate(-16 -16)"/>'
      + EMBLEMS[d.emblem](d.color)
      + '</svg>';
  }

  var CSS =
    '.gv-badges{display:inline-flex;align-items:center;vertical-align:middle;flex-shrink:0;line-height:1}' +
    '.gv-badges:empty{display:none}' +
    '.gv-badges>.gv-badge{flex:none;filter:drop-shadow(-1px 0 1px rgba(0,0,0,.55))}' +
    '.gv-badges>.gv-badge:first-child{filter:none}' +
    '.gv-badges-more{margin-left:4px;font-size:.75em;font-weight:700;opacity:.7}';

  function style() {
    if (document.getElementById('gv-badges-css')) return;
    var el = document.createElement('style');
    el.id = 'gv-badges-css';
    el.textContent = CSS;
    (document.head || document.documentElement).appendChild(el);
  }

  // A player's badges as one row, newest first, each tucked a little under
  // the one before it.
  function stack(list, size) {
    style();
    var box = document.createElement('span');
    box.className = 'gv-badges';
    var shown = (list || []).slice(0, MAX_SHOWN);
    box.innerHTML = shown.map(function (b) { return svg(b, size); }).join('');
    Array.prototype.forEach.call(box.children, function (el, i) {
      if (i) el.style.marginLeft = -Math.round(size * 0.3) + 'px';
    });
    var more = (list || []).length - shown.length;
    if (more > 0) {
      var tag = document.createElement('span');
      tag.className = 'gv-badges-more';
      tag.textContent = '+' + more;
      tag.title = list.slice(MAX_SHOWN).map(label).join('\n');
      box.appendChild(tag);
    }
    return box;
  }

  // ── Who has which ─────────────────────────────────────────────────────
  // Asked for in batches: a chat window or a leaderboard page draws many
  // names at once, and they all go up in one request.

  var cache = {};
  var waiting = {};
  var timer = null;

  function rpc(name, args) {
    return fetch(SUPA_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    }).then(function (res) {
      if (!res.ok) throw new Error(name + ' ' + res.status);
      return res.json();
    });
  }

  function ask(keys, batch) {
    rpc('gv_badges_for', { p_keys: keys }).then(function (map) {
      keys.forEach(function (key) {
        var list = (map && map[key]) || [];
        cache[key] = { at: Date.now(), list: list };
        batch[key].forEach(function (done) { done(list); });
      });
    }, function (err) {
      console.error('[badges]', err);
      keys.forEach(function (key) { batch[key].forEach(function (done) { done([]); }); });
    });
  }

  function flush() {
    timer = null;
    var batch = waiting;
    waiting = {};
    var keys = Object.keys(batch);
    for (var i = 0; i < keys.length; i += BATCH) ask(keys.slice(i, i + BATCH), batch);
  }

  // key: an account's user id, or a guest's 'guest:' key from the board.
  function of(key) {
    if (!key) return Promise.resolve([]);
    var hit = cache[key];
    if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve(hit.list);
    return new Promise(function (done) {
      (waiting[key] = waiting[key] || []).push(done);
      if (!timer) timer = setTimeout(flush, 30);
    });
  }

  // A place beside a name that fills in with the player's badges once they
  // are known, and stays empty for a player who has none.
  function beside(key, size) {
    style();
    var box = document.createElement('span');
    box.className = 'gv-badges';
    of(key).then(function (list) {
      if (!list.length) return;
      var row = stack(list, size);
      while (row.firstChild) box.appendChild(row.firstChild);
    });
    return box;
  }

  window.GV = window.GV || {};
  window.GV.badges = {
    design: design,
    label: label,
    svg: svg,
    stack: stack,
    of: of,
    beside: beside
  };
})();
