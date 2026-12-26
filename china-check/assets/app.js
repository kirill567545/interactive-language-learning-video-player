(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var statusEl = $('status');
  var reportEl = $('report');
  var probeResults = {};
  var resourcesChecked = false;

  function fmtMs(ms) {
    if (ms == null || !isFinite(ms) || ms <= 0) return '—';
    if (ms < 1000) return Math.round(ms) + ' мс';
    return (ms / 1000).toFixed(2) + ' с';
  }

  function fmtBytes(n) {
    if (!n) return '—';
    if (n < 1024) return n + ' Б';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' КБ';
    return (n / (1024 * 1024)).toFixed(2) + ' МБ';
  }

  function esc(text) {
    var div = document.createElement('div');
    div.textContent = String(text == null ? '' : text);
    return div.innerHTML;
  }

  function setStatus(kind, text) {
    statusEl.className = 'pill ' + kind;
    statusEl.textContent = text;
  }

  function fillMeta() {
    $('meta-url').textContent = window.location.href;
    $('meta-time').textContent = new Date().toLocaleString('ru-RU');
    $('meta-lang').textContent = navigator.language || '—';
    var tz = '—';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '—'; } catch (e) { /* noop */ }
    $('meta-tz').textContent = tz;
    var conn = '—';
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (c) {
      conn = [c.effectiveType, c.downlink ? '~' + c.downlink + ' Мбит/с' : null, c.rtt ? 'RTT ~' + c.rtt + ' мс' : null]
        .filter(Boolean).join(', ');
    }
    $('meta-conn').textContent = conn;
  }

  function fillTiming() {
    var rows = [];
    var navs = window.performance && performance.getEntriesByType
      ? performance.getEntriesByType('navigation') : [];
    var n = navs && navs[0];
    if (n) {
      function stage(label, dur, comment) {
        if (dur > 0) rows.push([label, fmtMs(dur), comment]);
      }
      stage('DNS', n.domainLookupEnd - n.domainLookupStart, 'Поиск IP-адреса домена');
      stage('TCP', n.connectEnd - n.connectStart - (n.secureConnectionStart > 0 ? n.secureConnectionStart - n.connectStart : 0), 'Установка соединения');
      if (n.secureConnectionStart > 0) {
        stage('TLS', n.connectEnd - n.secureConnectionStart, 'HTTPS-рукопожатие');
      }
      stage('Ожидание ответа', n.responseStart - n.requestStart, 'Сервер принял запрос и начал отвечать');
      stage('Загрузка HTML', n.responseEnd - n.responseStart, 'Весь HTML документа');
      stage('До DOMContentLoaded', n.domContentLoadedEventEnd, 'Событие DOMContentLoaded');
      stage('Полная загрузка', n.loadEventEnd, 'Событие load, включая картинки');
      if (!rows.length) rows.push(['—', '—', 'Браузер не отдал Navigation Timing']);
    } else {
      rows.push(['—', '—', 'Браузер не поддерживает Performance API']);
    }
    $('timing-body').innerHTML = rows.map(function (r) {
      return '<tr><td>' + esc(r[0]) + '</td><td><strong>' + esc(r[1]) + '</strong></td><td class="muted">' + esc(r[2]) + '</td></tr>';
    }).join('');
  }

  function fillResources() {
    if (resourcesChecked) return;
    resourcesChecked = true;
    var entries = [];
    try { entries = performance.getEntriesByType('resource') || []; } catch (e) { entries = []; }
    var wanted = ['style.css', 'app.js', 'test-image.svg'];
    var byName = {};
    entries.forEach(function (e) {
      wanted.forEach(function (name) {
        if (e.name.indexOf(name) !== -1 && !byName[name]) byName[name] = e;
      });
    });
    var html = wanted.map(function (name) {
      var e = byName[name];
      if (!e) return '<tr><td>' + esc(name) + '</td><td colspan="2" class="muted">нет записи</td><td class="warn">нет данных</td></tr>';
      var size = e.transferSize || e.encodedBodySize || e.decodedBodySize || 0;
      var cls = e.duration > 3000 ? 'warn' : 'ok';
      return '<tr><td>' + esc(name) + '</td><td>' + fmtBytes(size) + '</td><td>' + fmtMs(e.duration) +
        '</td><td class="' + cls + '">' + (e.duration > 3000 ? 'медленно' : 'OK') + '</td></tr>';
    }).join('');
    $('resources-body').innerHTML = html;
  }

  function probeRow(key) {
    return document.querySelector('tr[data-probe="' + key + '"]');
  }

  function fetchProbe(url) {
    return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var total = 0;
      var started = performance.now();
      if (!res.body || !res.body.getReader) {
        return res.arrayBuffer().then(function (buf) {
          return { bytes: buf.byteLength, ms: performance.now() - started };
        });
      }
      var reader = res.body.getReader();
      function step() {
        return reader.read().then(function (chunk) {
          if (chunk.done) return { bytes: total, ms: performance.now() - started };
          total += chunk.value.byteLength;
          return step();
        });
      }
      return step();
    });
  }

  function runProbe(key, url, label, bust) {
    var row = probeRow(key);
    var startedAt = performance.now();
    var target = bust ? url + '?t=' + Date.now() : url;
    row.innerHTML = '<td>' + esc(url) + '</td><td>' + esc(label) + '</td><td colspan="2" class="muted">Скачиваю…</td><td class="muted">…</td>';
    return fetchProbe(target).then(function (r) {
      var sec = r.ms / 1000;
      var mbps = sec > 0 ? (r.bytes * 8) / sec / 1000000 : 0;
      var cls = sec > 4 ? 'warn' : 'ok';
      probeResults[key] = { url: url, bytes: r.bytes, sec: sec, mbps: mbps, ok: true };
      row.innerHTML = '<td>' + esc(url) + '</td><td>' + fmtBytes(r.bytes) + '</td><td>' + sec.toFixed(2) + ' с</td>' +
        '<td>' + mbps.toFixed(2) + ' Мбит/с</td><td class="' + cls + '">' + (sec > 4 ? 'медленно' : 'OK') + '</td>';
    }).catch(function (err) {
      probeResults[key] = { url: url, ok: false, error: String(err && err.message || err) };
      row.innerHTML = '<td>' + esc(url) + '</td><td>' + esc(label) + '</td><td colspan="2" class="err">Ошибка загрузки</td>' +
        '<td class="err">' + esc(String(err && err.message || err)) + '</td>';
    }).then(function () {
      var elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
      row.title = 'Вся проверка файла заняла ~' + elapsed + ' с';
      updateStatus();
      buildReport();
    });
  }

  function runProbes(bust) {
    var btn = $('rerun');
    btn.disabled = true;
    setStatus('pill-wait', 'Проверяю скорость…');
    return runProbe('256', 'assets/probe-256kb.txt', '256 КБ', bust)
      .then(function () { return runProbe('1024', 'assets/probe-1mb.txt', '1 МБ', bust); })
      .then(function () { btn.disabled = false; });
  }

  function updateStatus() {
    var a = probeResults['256'], b = probeResults['1024'];
    if (!a || !b) return;
    if (a.ok && b.ok) {
      var slow = a.sec > 4 || b.sec > 4;
      setStatus(slow ? 'pill-warn' : 'pill-ok',
        slow ? 'Открывается, но медленно' : 'Всё загружается нормально');
    } else {
      setStatus('pill-err', 'Есть ошибки загрузки');
    }
  }

  function buildReport() {
    var lines = [];
    lines.push('China reachability test — Bunny CDN');
    lines.push('URL: ' + window.location.href);
    lines.push('Checked: ' + new Date().toISOString());
    lines.push('Language: ' + (navigator.language || '—') + ' · TZ: ' + $('meta-tz').textContent);
    lines.push('Connection: ' + $('meta-conn').textContent);
    lines.push('User-Agent: ' + navigator.userAgent);
    ['256', '1024'].forEach(function (key) {
      var r = probeResults[key];
      if (!r) { lines.push(key + ': pending'); return; }
      if (r.ok) lines.push(key + ': OK, ' + fmtBytes(r.bytes) + ' in ' + r.sec.toFixed(2) + 's (' + r.mbps.toFixed(2) + ' Mbit/s)');
      else lines.push(key + ': ERROR ' + r.error);
    });
    reportEl.textContent = lines.join('\n');
  }

  function copyReport() {
    buildReport();
    var text = reportEl.textContent;
    function done() { setStatus('pill-ok', 'Отчёт скопирован'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* noop */ }
    document.body.removeChild(ta);
  }

  fillMeta();
  $('rerun').addEventListener('click', function () { runProbes(true); });
  $('copy').addEventListener('click', copyReport);

  window.addEventListener('load', function () {
    fillTiming();
    fillResources();
    buildReport();
    if (window.location.protocol === 'file:') {
      setStatus('pill-err', 'Откройте страницу по HTTP(S), не локальный файл');
      reportEl.textContent = 'Откройте эту страницу после загрузки на хостинг (https://…), а не как локальный файл.';
      return;
    }
    runProbes(false);
  });
})();
